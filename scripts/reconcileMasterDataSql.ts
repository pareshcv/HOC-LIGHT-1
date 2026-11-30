import { withReadOnlyMySQLConnection } from '../server/mysqlAdapter';

export type ReconciliationMode = 'dry-run' | 'reconcile' | 'catalog-reconcile';

export function parseArguments(argv: string[]): ReconciliationMode {
  if (argv.length !== 1 || !['--dry-run', '--reconcile', '--catalog-reconcile'].includes(argv[0])) {
    throw new TypeError('Usage: npm run reconcile:master-data -- --dry-run | --reconcile | --catalog-reconcile');
  }
  if (argv[0] === '--dry-run') return 'dry-run';
  return argv[0] === '--catalog-reconcile' ? 'catalog-reconcile' : 'reconcile';
}

const READ_QUERIES = Object.freeze({
  snapshot: "SELECT v FROM hoc_kv_store WHERE k = 'hoc_app_db' LIMIT 1",
  products: 'SELECT id, model_number, name, category_id, category_name, wattage, price, status, main_image, updated_at, data_json FROM products ORDER BY id',
  categories: 'SELECT id, name, slug, description, updated_at, data_json FROM categories ORDER BY id',
  customers: 'SELECT id, shop_name, owner_name, mobile, email, status, updated_at, data_json FROM customers ORDER BY id',
  members: 'SELECT id, member_id, name, role, mobile, email, status, updated_at, data_json FROM members ORDER BY id',
  salesReps: 'SELECT id, created_at, data_json FROM sales_reps ORDER BY id',
  compatibilityRules: 'SELECT id, created_at, data_json FROM compatibility_rules ORDER BY id',
  settings: 'SELECT setting_key, setting_value FROM settings ORDER BY setting_key',
  tombstones: "SELECT id, entity_type, deleted_at FROM deleted_records WHERE entity_type IN ('product', 'customer', 'member', 'sales_rep') ORDER BY entity_type, id",
  productTombstones: "SELECT id, entity_type, deleted_at FROM deleted_records WHERE entity_type = 'product' ORDER BY id"
});

export const CATALOG_READ_QUERIES = Object.freeze({
  snapshot: READ_QUERIES.snapshot,
  products: READ_QUERIES.products,
  categories: READ_QUERIES.categories,
  productTombstones: READ_QUERIES.productTombstones
});

const ARRAY_DOMAINS = [
  { key: 'products', query: 'products' as const, columns: ['model_number', 'name', 'category_id', 'category_name', 'wattage', 'price', 'status', 'main_image'] },
  { key: 'categories', query: 'categories' as const, columns: ['name', 'slug', 'description'] },
  { key: 'customers', query: 'customers' as const, columns: ['shop_name', 'owner_name', 'mobile', 'email', 'status'] },
  { key: 'members', query: 'members' as const, columns: ['member_id', 'name', 'role', 'mobile', 'email', 'status'] },
  { key: 'salesReps', query: 'salesReps' as const, columns: [] },
  { key: 'compatibilityRules', query: 'compatibilityRules' as const, columns: [] }
] as const;

function parseJson(value: unknown): any {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
}

function normalize(value: any): any {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, normalize(value[key])]));
  }
  return value;
}

function serialized(value: any): string {
  return JSON.stringify(normalize(value));
}

function timestampSeconds(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const time = value instanceof Date ? value.getTime() : new Date(String(value)).getTime();
  return Number.isFinite(time) ? Math.floor(time / 1000) : null;
}

function asRecordRows(value: unknown): any[] {
  return Array.isArray(value) ? value.filter(item => item && typeof item === 'object' && !Array.isArray(item)) : [];
}

function snapshotRows(snapshot: any, key: string): { present: boolean; rows: any[] } {
  return { present: Array.isArray(snapshot?.[key]), rows: asRecordRows(snapshot?.[key]) };
}

function sqlRowsById(rows: any[]): Map<string, any> {
  const result = new Map<string, any>();
  for (const row of rows) {
    const id = String(row?.id ?? '').trim();
    if (id) result.set(id, row);
  }
  return result;
}

function recordFromSql(domain: string, row: any): any {
  const record = parseJson(row?.data_json);
  if (!record || typeof record !== 'object' || Array.isArray(record)) return { id: String(row?.id ?? '') };
  return { ...record, id: String(record.id || row.id) };
}

const COLUMN_FIELD_MAPPINGS: Record<string, Record<string, string>> = {
  products: { model_number: 'modelNumber', name: 'name', category_id: 'categoryId', category_name: 'categoryName', wattage: 'wattage', status: 'status', main_image: 'mainImage' },
  categories: { name: 'name', slug: 'slug', description: 'description' },
  customers: { shop_name: 'shopName', owner_name: 'fullName', mobile: 'mobile', email: 'email', status: 'status' },
  members: { member_id: 'memberId', name: 'name', role: 'role', mobile: 'mobile', email: 'email', status: 'status' }
};

function columnMismatchReason(sqlValue: unknown, payloadValue: unknown): string {
  const sqlPresent = sqlValue !== null && sqlValue !== undefined && sqlValue !== '';
  const payloadPresent = payloadValue !== null && payloadValue !== undefined && payloadValue !== '';
  if (!sqlPresent && payloadPresent) return 'sql_null_vs_kv_present';
  if (sqlPresent && !payloadPresent) return 'kv_null_vs_sql_present';
  return 'value_diff';
}

function timestampMillis(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const time = value instanceof Date ? value.getTime() : new Date(String(value)).getTime();
  return Number.isFinite(time) ? time : null;
}

function sqlColumnDiagnostics(domain: string, row: any, record: any): Array<{ column: string; bucket: string }> {
  const diagnostics: Array<{ column: string; bucket: string }> = [];
  for (const [column, field] of Object.entries(COLUMN_FIELD_MAPPINGS[domain] || {})) {
    const sqlValue = row?.[column];
    const payloadValue = record?.[field];
    const normalizedSql = sqlValue == null ? '' : String(sqlValue);
    const normalizedPayload = payloadValue == null ? '' : String(payloadValue);
    if (normalizedSql !== normalizedPayload) {
      diagnostics.push({ column, bucket: columnMismatchReason(sqlValue, payloadValue) });
    }
  }

  const timestampColumns: Array<[string, string]> = domain === 'salesReps' || domain === 'compatibilityRules'
    ? [['created_at', 'createdAt']]
    : ['products', 'customers', 'members'].includes(domain)
      ? [['updated_at', 'updatedAt']]
      : [];
  for (const [column, field] of timestampColumns) {
    const sqlValue = row?.[column];
    const payloadValue = record?.[field];
    const sqlSeconds = timestampSeconds(sqlValue);
    const payloadSeconds = timestampSeconds(payloadValue);
    const sqlMillis = timestampMillis(sqlValue);
    const payloadMillis = timestampMillis(payloadValue);
    if (sqlSeconds !== null && payloadSeconds !== null && sqlMillis !== null && payloadMillis !== null) {
      if (sqlSeconds !== payloadSeconds) diagnostics.push({ column, bucket: 'value_diff' });
      else if (sqlMillis !== payloadMillis) diagnostics.push({ column, bucket: 'timestamp_format_or_precision' });
    } else if (sqlSeconds !== payloadSeconds && (sqlSeconds !== null || payloadSeconds !== null)) {
      diagnostics.push({ column, bucket: columnMismatchReason(sqlValue, payloadValue) });
    }
  }

  if (domain === 'products') {
    const sqlPrice = Number(row?.price || 0);
    const jsonPrice = Number(record?.price || record?.mrpPrice || 0);
    if (!Number.isFinite(sqlPrice) || !Number.isFinite(jsonPrice) || Math.abs(sqlPrice - jsonPrice) > 0.005) {
      diagnostics.push({ column: 'price', bucket: columnMismatchReason(row?.price, record?.price ?? record?.mrpPrice) });
    }
  }
  return diagnostics;
}

function timestampBucket(kvValue: unknown, sqlValue: unknown): string | null {
  const kvPresent = kvValue !== null && kvValue !== undefined && kvValue !== '';
  const sqlPresent = sqlValue !== null && sqlValue !== undefined && sqlValue !== '';
  if (!kvPresent && !sqlPresent) return null;
  if (!kvPresent) return 'kv_missing_updatedAt';
  if (!sqlPresent) return 'sql_missing_updated_at';

  const kvTime = timestampMillis(kvValue);
  const sqlTime = timestampMillis(sqlValue);
  if (kvTime === null || sqlTime === null) return 'unparseable_timestamp';
  if (kvTime === sqlTime) {
    const canonical = new Date(kvTime).toISOString();
    const kvRaw = kvValue instanceof Date ? canonical : String(kvValue).trim();
    const sqlRaw = sqlValue instanceof Date ? canonical : String(sqlValue).trim();
    return kvRaw === sqlRaw ? null : 'same_instant_different_format';
  }
  return sqlTime > kvTime ? 'sql_newer_than_kv' : 'kv_newer_than_sql';
}

function addBucketCount(counts: Map<string, number>, bucket: string | null): void {
  if (bucket) counts.set(bucket, (counts.get(bucket) || 0) + 1);
}

function sortedBucketCounts(counts: Map<string, number>): Array<{ bucket: string; count: number }> {
  return [...counts.entries()].map(([bucket, count]) => ({ bucket, count })).sort((a, b) => a.bucket.localeCompare(b.bucket));
}

function timestampComparisonForDomain(snapshot: any, sqlRows: any[], domain: string) {
  if (!['products', 'customers', 'members'].includes(domain)) return undefined;
  const kvRows = snapshotRows(snapshot, domain).rows;
  const kvById = new Map(kvRows.map(row => [String(row?.id ?? '').trim(), row]));
  const sqlById = sqlRowsById(sqlRows);
  const payloadBuckets = new Map<string, number>();
  const columnBuckets = new Map<string, number>();

  for (const [id, kvRecord] of kvById) {
    if (!id) continue;
    const sqlRow = sqlById.get(id);
    if (!sqlRow) continue;
    const sqlRecord = recordFromSql(domain, sqlRow);
    addBucketCount(payloadBuckets, timestampBucket(kvRecord?.updatedAt, sqlRecord?.updatedAt));
    addBucketCount(columnBuckets, timestampBucket(kvRecord?.updatedAt, sqlRow?.updated_at));
  }

  const payload = sortedBucketCounts(payloadBuckets);
  const sqlColumn = sortedBucketCounts(columnBuckets);
  return payload.length || sqlColumn.length ? { payload, sqlColumn } : undefined;
}

function aggregateSqlColumnDiffs(counts: Map<string, Map<string, number>>) {
  return [...counts.entries()]
    .map(([column, reasons]) => ({
      column,
      count: [...reasons.values()].reduce((total, value) => total + value, 0),
      reasons: [...reasons.entries()]
        .map(([bucket, count]) => ({ bucket, count }))
        .sort((a, b) => a.bucket.localeCompare(b.bucket))
    }))
    .sort((a, b) => a.column.localeCompare(b.column));
}

function safeDiagnosticFieldName(value: string): string {
  const field = String(value || '');
  if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(field)) return '[other-field]';
  if (/(?:password|passwd|token|secret|credential|email|mobile|phone|otp|session)/i.test(field)) return '[sensitive-field]';
  return field;
}

function payloadFieldDiffCounts(kvRecord: any, sqlRecord: any): Array<{ field: string; count: number }> {
  const kvObject = kvRecord && typeof kvRecord === 'object' && !Array.isArray(kvRecord) ? kvRecord : {};
  const sqlObject = sqlRecord && typeof sqlRecord === 'object' && !Array.isArray(sqlRecord) ? sqlRecord : {};
  const fields = new Set([...Object.keys(kvObject), ...Object.keys(sqlObject)]);
  const counts = new Map<string, number>();
  for (const key of fields) {
    const kvHasField = Object.prototype.hasOwnProperty.call(kvObject, key);
    const sqlHasField = Object.prototype.hasOwnProperty.call(sqlObject, key);
    if (kvHasField === sqlHasField && (!kvHasField || serialized(kvObject[key]) === serialized(sqlObject[key]))) continue;
    const label = safeDiagnosticFieldName(key);
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return [...counts.entries()].map(([field, count]) => ({ field, count })).sort((a, b) => a.field.localeCompare(b.field));
}

function compareDomain(snapshot: any, sqlRows: any[], domain: typeof ARRAY_DOMAINS[number]) {
  const kv = snapshotRows(snapshot, domain.key);
  const sqlById = sqlRowsById(sqlRows);
  const kvById = new Map<string, any>();
  let duplicateKvIds = 0;
  const missingKvIdCount = kv.rows.filter(row => !String(row?.id ?? '').trim()).length;
  for (const row of kv.rows) {
    const id = String(row?.id ?? '').trim();
    if (!id) continue;
    if (kvById.has(id)) duplicateKvIds++;
    kvById.set(id, row);
  }
  const missingInSql = [...kvById.keys()].filter(id => !sqlById.has(id));
  const missingInKv = [...sqlById.keys()].filter(id => !kvById.has(id));
  const payloadMismatches: string[] = [];
  const payloadFieldCounts = new Map<string, number>();
  const columnMismatches: string[] = [];
  const sqlColumnCounts = new Map<string, Map<string, number>>();
  const diagnosticsByRecord: Array<{ id: string; diagnostics: Array<{ column: string; bucket: string }> }> = [];
  const invalidSqlJsonCount = sqlRows.filter(row => {
    const parsed = parseJson(row?.data_json);
    return !parsed || typeof parsed !== 'object' || Array.isArray(parsed);
  }).length;
  for (const [id, kvRecord] of kvById) {
    const sqlRow = sqlById.get(id);
    if (!sqlRow) continue;
    const sqlRecord = recordFromSql(domain.key, sqlRow);
    if (serialized(kvRecord) !== serialized(sqlRecord)) {
      payloadMismatches.push(id);
      for (const { field, count } of payloadFieldDiffCounts(kvRecord, sqlRecord)) {
        payloadFieldCounts.set(field, (payloadFieldCounts.get(field) || 0) + count);
      }
    }
    const columnDiagnostics = sqlColumnDiagnostics(domain.key, sqlRow, sqlRecord);
    if (columnDiagnostics.length) diagnosticsByRecord.push({ id, diagnostics: columnDiagnostics });
  }
  const productTimestampIsInformational = domain.key === 'products'
    && payloadMismatches.length === 0
    && diagnosticsByRecord.length > 0
    && diagnosticsByRecord.every(({ id, diagnostics }) => {
      const kvRecord = kvById.get(id);
      const sqlRow = sqlById.get(id);
      return diagnostics.length > 0
        && diagnostics.every(diagnostic => diagnostic.column === 'updated_at')
        && timestampBucket(kvRecord?.updatedAt, sqlRow?.updated_at) === 'sql_newer_than_kv';
    });
  let sqlNewerThanKvUpdatedAtCount = 0;
  for (const { id, diagnostics } of diagnosticsByRecord) {
    const accepted = productTimestampIsInformational
      ? diagnostics.filter(diagnostic => diagnostic.column !== 'updated_at')
      : diagnostics;
    if (accepted.length) columnMismatches.push(id);
    for (const { column, bucket } of accepted) {
      const reasons = sqlColumnCounts.get(column) || new Map<string, number>();
      reasons.set(bucket, (reasons.get(bucket) || 0) + 1);
      sqlColumnCounts.set(column, reasons);
    }
    if (productTimestampIsInformational) sqlNewerThanKvUpdatedAtCount += diagnostics.length;
  }
  const comparable = kv.present;
  const mismatchCount = duplicateKvIds + missingKvIdCount + invalidSqlJsonCount + missingInSql.length + missingInKv.length + payloadMismatches.length + columnMismatches.length;
  return {
    domain: domain.key,
    comparable,
    kvCount: kv.present ? kv.rows.length : null,
    sqlCount: sqlRows.length,
    duplicateKvIds,
    missingKvIdCount,
    invalidSqlJsonCount,
    missingInSqlCount: missingInSql.length,
    missingInKvCount: missingInKv.length,
    payloadMismatchCount: payloadMismatches.length,
    payloadFieldDiffs: [...payloadFieldCounts.entries()].map(([field, count]) => ({ field, count })).sort((a, b) => a.field.localeCompare(b.field)),
    sqlColumnMismatchCount: columnMismatches.length,
    sqlColumnDiffs: aggregateSqlColumnDiffs(sqlColumnCounts),
    ...(sqlNewerThanKvUpdatedAtCount ? { sqlNewerThanKvUpdatedAtCount } : {}),
    ...(timestampComparisonForDomain(snapshot, sqlRows, domain.key) ? { timestampComparison: timestampComparisonForDomain(snapshot, sqlRows, domain.key) } : {}),
    matches: comparable && mismatchCount === 0
  };
}

function compareSettings(snapshot: any, sqlRows: any[]) {
  const kvPresent = Boolean(snapshot?.settings && typeof snapshot.settings === 'object' && !Array.isArray(snapshot.settings));
  const kv = kvPresent ? snapshot.settings : {};
  const sql = Object.fromEntries(sqlRows.map(row => [String(row.setting_key), parseJson(row.setting_value)]));
  const kvKeys = Object.keys(kv);
  const sqlKeys = Object.keys(sql);
  const missingInSql = kvKeys.filter(key => !(key in sql));
  const missingInKv = sqlKeys.filter(key => !(key in kv));
  const mismatched = kvKeys.filter(key => key in sql && serialized(kv[key]) !== serialized(sql[key]));
  return {
    domain: 'settings',
    comparable: kvPresent,
    kvCount: kvPresent ? kvKeys.length : null,
    sqlCount: sqlKeys.length,
    missingInSqlCount: missingInSql.length,
    missingInKvCount: missingInKv.length,
    valueMismatchCount: mismatched.length,
    matches: kvPresent && missingInSql.length + missingInKv.length + mismatched.length === 0
  };
}

function compareTombstones(snapshot: any, sqlRows: any[]) {
  const typedKeys = [
    ['customer', 'deletedCustomerIds'],
    ['member', 'deletedMemberIds'],
    ['sales_rep', 'deletedSalesRepIds']
  ] as const;
  const reports: any[] = [];
  for (const [entityType, key] of typedKeys) {
    const kvPresent = Array.isArray(snapshot?.[key]);
    const kvIds = new Set((kvPresent ? snapshot[key] : []).map((id: unknown) => String(id).trim()).filter(Boolean));
    const sqlIds = new Set(sqlRows.filter(row => String(row.entity_type) === entityType).map(row => String(row.id)));
    const missingInSql = [...kvIds].filter(id => !sqlIds.has(id));
    const missingInKv = [...sqlIds].filter(id => !kvIds.has(id));
    reports.push({
      entityType,
      comparable: kvPresent,
      kvCount: kvPresent ? kvIds.size : null,
      sqlCount: sqlIds.size,
      missingInSqlCount: missingInSql.length,
      missingInKvCount: missingInKv.length,
      matches: kvPresent && missingInSql.length + missingInKv.length === 0
    });
  }

  // The legacy product tombstone array is untyped and also contains deleted
  // order/enquiry IDs. Only test that typed SQL product tombstones are present.
  const legacyIds = new Set((Array.isArray(snapshot?.deletedRecordIds) ? snapshot.deletedRecordIds : []).map((id: unknown) => String(id).trim()).filter(Boolean));
  const productIds = new Set(sqlRows.filter(row => String(row.entity_type) === 'product').map(row => String(row.id)));
  const missingInKv = [...productIds].filter(id => !legacyIds.has(id));
  reports.push({
    entityType: 'product',
    comparable: Array.isArray(snapshot?.deletedRecordIds),
    kvCount: Array.isArray(snapshot?.deletedRecordIds) ? legacyIds.size : null,
    sqlCount: productIds.size,
    missingInSqlCount: null,
    missingInKvCount: missingInKv.length,
    matches: Array.isArray(snapshot?.deletedRecordIds) && missingInKv.length === 0,
    note: 'KV tombstones are untyped and may include CRM or Orders IDs; extra KV IDs are not compared.'
  });
  return reports;
}

async function readOnlyCatalogScan() {
  return withReadOnlyMySQLConnection(async connection => {
    const [snapshotRowsResult]: any = await connection.execute(CATALOG_READ_QUERIES.snapshot);
    const snapshotRow = Array.isArray(snapshotRowsResult) ? snapshotRowsResult[0] : null;
    const snapshot = parseJson(snapshotRow?.v);
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      throw new Error('The canonical hoc_app_db snapshot is missing or invalid.');
    }
    const [productRows]: any = await connection.execute(CATALOG_READ_QUERIES.products);
    const [categoryRows]: any = await connection.execute(CATALOG_READ_QUERIES.categories);
    const [tombstoneRows]: any = await connection.execute(CATALOG_READ_QUERIES.productTombstones);
    return {
      snapshot,
      sql: {
        products: Array.isArray(productRows) ? productRows : [],
        categories: Array.isArray(categoryRows) ? categoryRows : []
      },
      tombstones: Array.isArray(tombstoneRows) ? tombstoneRows : []
    };
  });
}

async function readOnlyScan() {
  return withReadOnlyMySQLConnection(async connection => {
    const [snapshotRowsResult]: any = await connection.execute(READ_QUERIES.snapshot);
    const snapshotRow = Array.isArray(snapshotRowsResult) ? snapshotRowsResult[0] : null;
    const snapshot = parseJson(snapshotRow?.v);
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      throw new Error('The canonical hoc_app_db snapshot is missing or invalid.');
    }

    const sql: Record<string, any[]> = {};
    for (const domain of ARRAY_DOMAINS) {
      const [rows]: any = await connection.execute(READ_QUERIES[domain.query]);
      sql[domain.key] = Array.isArray(rows) ? rows : [];
    }
    const [settingsRows]: any = await connection.execute(READ_QUERIES.settings);
    const [tombstoneRows]: any = await connection.execute(READ_QUERIES.tombstones);
    return {
      snapshot,
      sql,
      settings: Array.isArray(settingsRows) ? settingsRows : [],
      tombstones: Array.isArray(tombstoneRows) ? tombstoneRows : []
    };
  });
}

function sqlOnlyMemberCount(snapshot: any, sqlRows: any[]): number {
  const kvIds = new Set(snapshotRows(snapshot, 'members').rows.map(row => String(row?.id ?? '').trim()).filter(Boolean));
  return sqlRows.filter(row => !kvIds.has(String(row?.id ?? '').trim())).length;
}

export function createReport(data: Awaited<ReturnType<typeof readOnlyScan>>, mode: ReconciliationMode) {
  const domainReports = ARRAY_DOMAINS.map(domain => compareDomain(data.snapshot, data.sql[domain.key] || [], domain));
  domainReports.push(compareSettings(data.snapshot, data.settings) as any);
  const tombstoneReports = compareTombstones(data.snapshot, data.tombstones);
  const allReports = [...domainReports, ...tombstoneReports];
  const relationships = relationshipReport(data.snapshot);
  const comparable = allReports.every(item => item.comparable);
  const matches = comparable && allReports.every(item => item.matches) && relationships.matches;
  const counts = domainReports.map(item => ({ domain: item.domain, kvCount: item.kvCount, sqlCount: item.sqlCount, comparable: item.comparable }));
  return mode === 'dry-run'
    ? { mode, readOnly: true, comparable, matches, counts, tombstoneDomainCount: tombstoneReports.length }
    : { mode, readOnly: true, comparable, matches, domains: domainReports, tombstones: tombstoneReports, relationships, diagnostics: { sqlOnlyMemberCount: sqlOnlyMemberCount(data.snapshot, data.sql.members || []) } };
}

function relationshipReport(
  snapshot: any,
  sql?: Record<string, any[]>,
  tombstoneRows: any[] = []
) {
  const products = Array.isArray(snapshot?.products) ? snapshot.products : [];
  const categories = new Set((Array.isArray(snapshot?.categories) ? snapshot.categories : []).map((row: any) => String(row?.id || '')));
  const customers = Array.isArray(snapshot?.customers) ? snapshot.customers : [];
  const reps = Array.isArray(snapshot?.salesReps) ? snapshot.salesReps : [];
  const members = Array.isArray(snapshot?.members) ? snapshot.members : [];
  const repIds = new Set<string>();
  for (const rep of reps) {
    for (const value of [rep?.id, rep?.employeeId, rep?.mobile, `member-${rep?.id || ''}`]) if (value) repIds.add(String(value));
  }
  for (const member of members) for (const value of [member?.id, member?.memberId, member?.mobile]) if (value) repIds.add(String(value));
  const productCategoryOrphans = products.filter((row: any) => row?.categoryId && !categories.has(String(row.categoryId))).length;
  const customerRepOrphans = customers.filter((row: any) => row?.assignedSalesRepId && !repIds.has(String(row.assignedSalesRepId))).length;

  const sqlCategories = new Set((sql?.categories || []).map((row: any) => String(row?.id || '').trim()).filter(Boolean));
  const sqlProductCategoryColumnOrphans = (sql?.products || []).filter((row: any) =>
    row?.category_id && !sqlCategories.has(String(row.category_id).trim())
  ).length;
  const sqlProductCategoryPayloadOrphans = (sql?.products || []).filter((row: any) => {
    const record = recordFromSql('products', row);
    return record?.categoryId && !sqlCategories.has(String(record.categoryId).trim());
  }).length;
  const sqlProductIds = new Set((sql?.products || []).map((row: any) => String(row?.id || '').trim()).filter(Boolean));
  const kvProductIds = new Set(products.map((row: any) => String(row?.id || '').trim()).filter(Boolean));
  const productTombstoneIds = new Set(tombstoneRows
    .filter((row: any) => String(row?.entity_type) === 'product')
    .map((row: any) => String(row?.id || '').trim())
    .filter(Boolean));
  const kvProductTombstoneCollisions = [...kvProductIds].filter(id => productTombstoneIds.has(id)).length;
  const sqlProductTombstoneCollisions = [...sqlProductIds].filter(id => productTombstoneIds.has(id)).length;

  const catalogChecksMatch = productCategoryOrphans === 0
    && sqlProductCategoryColumnOrphans === 0
    && sqlProductCategoryPayloadOrphans === 0
    && kvProductTombstoneCollisions === 0
    && sqlProductTombstoneCollisions === 0;
  return {
    productCategoryOrphans,
    customerRepOrphans,
    ...(sql ? {
      sqlProductCategoryColumnOrphans,
      sqlProductCategoryPayloadOrphans,
      kvProductTombstoneCollisions,
      sqlProductTombstoneCollisions
    } : {}),
    matches: catalogChecksMatch && customerRepOrphans === 0
  };
}

function createCatalogReport(data: Awaited<ReturnType<typeof readOnlyCatalogScan>>) {
  const snapshot = {
    products: data.snapshot.products,
    categories: data.snapshot.categories,
    deletedRecordIds: data.snapshot.deletedRecordIds
  };
  const domainReports = [
    compareDomain(snapshot, data.sql.products, ARRAY_DOMAINS[0]),
    compareDomain(snapshot, data.sql.categories, ARRAY_DOMAINS[1])
  ];
  const tombstoneReports = compareTombstones(snapshot, data.tombstones).filter(item => item.entityType === 'product');
  const relationships = relationshipReport(snapshot, data.sql, data.tombstones);
  const comparable = [...domainReports, ...tombstoneReports].every(item => item.comparable);
  const matches = comparable
    && domainReports.every(item => item.matches)
    && tombstoneReports.every(item => item.matches)
    && relationships.matches;
  return {
    mode: 'catalog-reconcile',
    readOnly: true,
    comparable,
    matches,
    domains: domainReports,
    tombstones: tombstoneReports,
    relationships
  };
}


async function main(): Promise<void> {
  let mode: ReconciliationMode;
  try {
    mode = parseArguments(process.argv.slice(2));
  } catch (error: any) {
    console.error(error?.message || 'Invalid arguments.');
    process.exitCode = 1;
    return;
  }

  try {
    const data = mode === 'catalog-reconcile' ? await readOnlyCatalogScan() : await readOnlyScan();
    const report = mode === 'catalog-reconcile'
      ? createCatalogReport(data as Awaited<ReturnType<typeof readOnlyCatalogScan>>)
      : createReport(data as Awaited<ReturnType<typeof readOnlyScan>>, mode);
    console.log(JSON.stringify(report, null, 2));
    if (mode === 'reconcile' && !report.matches) process.exitCode = 2;
    if (mode === 'catalog-reconcile' && report.comparable && !report.matches) process.exitCode = 2;
    if (mode === 'dry-run' && report.comparable && !report.matches) process.exitCode = 2;
  } catch (error: any) {
    const code = String(error?.code || 'READ_ONLY_SCAN_FAILED').replace(/[^A-Z0-9_]/gi, '').slice(0, 64);
    console.error(`Master-data reconciliation failed (${code}). No application data was changed.`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/scripts/reconcileMasterDataSql.ts')) {
  void main();
}

export { ARRAY_DOMAINS, READ_QUERIES, compareDomain, compareSettings, compareTombstones, relationshipReport, createCatalogReport };
