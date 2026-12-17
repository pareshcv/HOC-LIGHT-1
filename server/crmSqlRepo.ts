import { normalizePartySearch } from '../src/utils/partySearch';
import { createHash } from 'node:crypto';
import {
  claimOrderWriteIdempotency,
  completeOrderWriteIdempotency,
  withCrmTransaction,
  type OrderWriteIdempotencyClaim
} from './mysqlAdapter';
import { canAccessSalesRecord, salesScopeIds } from './crmScope';

export const CRM_SQL_COLLECTIONS = [
  'enquiries', 'crmCalls', 'crmVisits', 'crmContacts', 'crmProspects',
  'crmOpportunities', 'crmFollowUps', 'crmTargets', 'auditLogs', 'notifications'
] as const;

export type CrmSqlCollection = typeof CRM_SQL_COLLECTIONS[number];
export type CrmSqlConnection = {
  execute(sql: string, values?: any[]): Promise<[any, any]>;
};

const TABLES: Record<CrmSqlCollection, string> = {
  enquiries: 'enquiries',
  crmCalls: 'crm_calls',
  crmVisits: 'crm_visits',
  crmContacts: 'crm_contacts',
  crmProspects: 'crm_prospects',
  crmOpportunities: 'crm_opportunities',
  crmFollowUps: 'crm_followups',
  crmTargets: 'crm_targets',
  auditLogs: 'audit_logs',
  notifications: 'notifications'
};

export class CrmRecordConflictError extends Error {
  readonly statusCode = 409;
  constructor(readonly currentRecord: any | null, message = 'The CRM record changed. Reload it and retry.') {
    super(message);
    this.name = 'CrmRecordConflictError';
  }
}

export class CrmRecordAccessError extends Error {
  readonly statusCode = 403;
  constructor() {
    super('You do not have access to this CRM record.');
    this.name = 'CrmRecordAccessError';
  }
}

export class CrmRecordNotFoundError extends Error {
  readonly statusCode = 404;
  constructor() {
    super('The CRM record was not found.');
    this.name = 'CrmRecordNotFoundError';
  }
}

export class CrmIdempotencyError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
    this.name = 'CrmIdempotencyError';
  }
}

export class CrmSqlUnavailableError extends Error {
  readonly statusCode = 503;
  constructor(message = 'CRM SQL persistence is unavailable.') {
    super(message);
    this.name = 'CrmSqlUnavailableError';
  }
}

export interface CrmListOptions {
  collection: CrmSqlCollection;
  actor: any;
  scopeDatabase?: any;
  limit?: number;
  cursor?: string | null;
  status?: string;
  customerId?: string;
  salesRepId?: string;
  month?: string;
  query?: string;
  slim?: boolean;
  accountingPiOnly?: boolean;
}

export interface CrmPage<T = any> {
  records: T[];
  totalMatches: number;
  hasMore: boolean;
  nextCursor: string | null;
  statusCounts?: Record<string, number>;
}

export interface CrmWriteOptions {
  collection: CrmSqlCollection;
  record: any;
  requestKey: string;
  expectedVersion?: number;
  requireAbsent?: boolean;
  idempotencyPayload?: any;
  incrementProductEnquiryCountId?: string;
  clearEnquiryTombstone?: boolean;
  auditLogs?: any[];
  notifications?: any[];
  deletedBy?: string;
  actor?: any;
  scopeDatabase?: any;
  relatedUpserts?: CrmWriteOptions[];
  relatedCustomers?: any[];
}

export interface CrmWriteResult {
  record: any;
  replayed: boolean;
  postCommit: {
    collection: CrmSqlCollection;
    id: string;
    deleted: boolean;
    record?: any;
  };
}

interface CrmSqlRepositoryDependencies {
  transaction?: (operation: (connection: CrmSqlConnection) => Promise<any>) => Promise<any>;
  claim?: (
    requestKey: string,
    operationScope: string,
    requestHash: string,
    options: { connection: CrmSqlConnection }
  ) => Promise<OrderWriteIdempotencyClaim | null>;
  complete?: (
    requestKey: string,
    operationScope: string,
    requestHash: string,
    status: number,
    response: any,
    options: { connection: CrmSqlConnection }
  ) => Promise<void>;
}

function normalizeRole(value: unknown): string {
  return String(value || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
}

function parseJson(value: unknown): any {
  if (value && typeof value === 'object') return value;
  try { return JSON.parse(String(value || 'null')); } catch { return null; }
}

function normalizeDate(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function createStableHash(value: unknown): string {
  const stable = (input: any): any => {
    if (Array.isArray(input)) return input.map(stable);
    if (input && typeof input === 'object') {
      return Object.keys(input).sort().reduce((output: any, key) => {
        output[key] = stable(input[key]);
        return output;
      }, {});
    }
    return input;
  };
  return createHash('sha256').update(JSON.stringify(stable(value)) || 'null').digest('hex');
}

export function encodeCrmCursor(createdAt: string | null, id: string): string {
  return Buffer.from(JSON.stringify({ createdAt, id }), 'utf8').toString('base64url');
}

export function decodeCrmCursor(cursor: string): { createdAt: string | null; id: string } {
  try {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.id !== 'string' || !decoded.id.trim()) throw new Error('invalid');
    if (decoded.createdAt !== null && typeof decoded.createdAt !== 'string') throw new Error('invalid');
    if (decoded.createdAt !== null && !normalizeDate(decoded.createdAt)) throw new Error('invalid');
    return { createdAt: decoded.createdAt, id: decoded.id };
  } catch {
    throw new TypeError('Invalid CRM pagination cursor.');
  }
}

function placeholders(values: string[]): string {
  return values.map(() => '?').join(', ');
}

function normalizedIdList(values: unknown[]): string[] {
  return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function representativeContext(actor: any, db: any): { ids: string[]; mobiles: string[]; customerIds: string[] } {
  const ids = normalizedIdList([
    ...Array.from(salesScopeIds(db || {}, actor) || []),
    actor?.userId,
    actor?.id
  ]);
  const idSet = new Set(ids.map(id => id.replace(/^member-/, '')));
  const reps = (db?.salesReps || []).filter((rep: any) =>
    idSet.has(String(rep?.id || '').replace(/^member-/, ''))
  );
  const mobiles = normalizedIdList(reps.map((rep: any) => String(rep.mobile || '').replace(/\D/g, '')));
  const customerIds = normalizedIdList((db?.customers || [])
    .filter((customer: any) => canAccessSalesRecord(db || {}, actor, customer, ['assignedSalesRepId']))
    .map((customer: any) => customer.id));
  return { ids, mobiles, customerIds };
}

function buildEnquiryScope(actor: any, db: any): { sql: string; params: any[] } {
  const role = normalizeRole(actor?.role);
  if (['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(role)) return { sql: '1 = 1', params: [] };
  if (!actor?.userId) return { sql: '1 = 0', params: [] };
  if (role === 'CUSTOMER') {
    return {
      sql: "JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.customerId')) = ?",
      params: [String(actor.userId)]
    };
  }
  if (role === 'ACCOUNTING' && actor?.allowEnquiryPi === true) return { sql: '1 = 1', params: [] };
  if (!['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(role)) return { sql: '1 = 0', params: [] };
  const scope = representativeContext(actor, db);
  if (!scope.ids.length && !scope.mobiles.length && !scope.customerIds.length) return { sql: '1 = 0', params: [] };
  const clauses: string[] = [];
  const params: any[] = [];
  if (scope.ids.length) {
    const inList = placeholders(scope.ids);
    clauses.push(
      "JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.salesRepId')) IN (" + inList + ')',
      "JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.assignedSalesRepId')) IN (" + inList + ')'
    );
    params.push(...scope.ids, ...scope.ids);
  }
  if (scope.mobiles.length) {
    const inList = placeholders(scope.mobiles);
    clauses.push("REGEXP_REPLACE(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.referenceId')), '[^0-9]', '') IN (" + inList + ')');
    params.push(...scope.mobiles);
  }
  if (scope.customerIds.length) {
    clauses.push("JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.customerId')) IN (" + placeholders(scope.customerIds) + ')');
    params.push(...scope.customerIds);
  }
  return { sql: '(' + clauses.join(' OR ') + ')', params };
}

function buildActivityScope(actor: any, db: any, collection?: CrmSqlCollection): { sql: string; params: any[] } {
  const role = normalizeRole(actor?.role);
  if (collection === 'notifications') {
    if (['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(role)) return { sql: '1 = 1', params: [] };
    if (!actor?.userId) return { sql: '1 = 0', params: [] };
    return {
      sql: "(recipient_id = '' OR recipient_id = ?) AND (recipient_role = 'ALL' OR recipient_role = ?)",
      params: [String(actor.userId), role]
    };
  }
  if (['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(role)) return { sql: '1 = 1', params: [] };
  if (!actor?.userId) return { sql: '1 = 0', params: [] };
  if (role === 'CUSTOMER') return { sql: 'customer_id = ?', params: [String(actor.userId)] };
  const scope = representativeContext(actor, db);
  if (!scope.ids.length && !scope.customerIds.length) return { sql: '1 = 0', params: [] };
  const clauses: string[] = [];
  const params: any[] = [];
  if (scope.ids.length) {
    clauses.push('user_id IN (' + placeholders(scope.ids) + ')');
    params.push(...scope.ids);
  }
  if (scope.customerIds.length) {
    clauses.push('customer_id IN (' + placeholders(scope.customerIds) + ')');
    params.push(...scope.customerIds);
  }
  return { sql: '(' + clauses.join(' OR ') + ')', params };
}

export function buildCrmListQuery(options: CrmListOptions): { sql: string; countSql: string; statusCountsSql: string | null; params: any[]; countParams: any[]; limit: number } {
  if (!CRM_SQL_COLLECTIONS.includes(options.collection)) throw new TypeError('Unsupported CRM collection.');
  const collection = options.collection;
  const table = TABLES[collection];
  const limit = Math.max(1, Math.min(100, Math.floor(Number(options.limit) || 50)));
  const scope = collection === 'enquiries'
    ? buildEnquiryScope(options.actor, options.scopeDatabase)
    : buildActivityScope(options.actor, options.scopeDatabase, collection);
  const filters: string[] = [scope.sql];
  const params: any[] = [...scope.params];

  if (options.accountingPiOnly && collection === 'enquiries') {
    // The accounting selector requires this field. Keep legacy values and
    // apply the exact truthiness check in the selector after reading.
    filters.push("JSON_CONTAINS_PATH(CASE WHEN JSON_VALID(data_json) THEN data_json ELSE '{}' END, 'one', '$.inquiryPiRequired') = 1");
  }

  if (options.status && collection === 'enquiries') {
    filters.push("LOWER(COALESCE(status, '')) = LOWER(?)");
    params.push(options.status);
  }
  if (options.customerId) {
    if (collection === 'enquiries') {
      filters.push("JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.customerId')) = ?");
    } else if (collection === 'notifications') {
      filters.push('recipient_id = ?');
    } else {
      filters.push('customer_id = ?');
    }
    params.push(String(options.customerId));
  }

  if (options.salesRepId && collection === 'enquiries') {
    const repId = String(options.salesRepId);
    const rep = (options.scopeDatabase?.salesReps || []).find((item: any) => String(item?.id || '') === repId);
    const mobile = String(rep?.mobile || '').replace(/\D/g, '');
    const clauses = ["JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.salesRepId')) = ?"];
    const repParams: any[] = [repId];
    if (mobile) {
      clauses.push("REGEXP_REPLACE(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.referenceId')), '[^0-9]', '') = ?");
      repParams.push(mobile);
    }
    filters.push('(' + clauses.join(' OR ') + ')');
    params.push(...repParams);
  }

  if (options.month && collection === 'enquiries' && /^\d{4}-\d{2}$/.test(options.month)) {
    const start = options.month + '-01 00:00:00';
    const year = Number(options.month.slice(0, 4));
    const month = Number(options.month.slice(5, 7));
    const next = month === 12 ? `${year + 1}-01-01 00:00:00` : `${year}-${String(month + 1).padStart(2, '0')}-01 00:00:00`;
    filters.push('created_at >= ? AND created_at < ?');
    params.push(start, next);
  }

  if (options.query && collection === 'enquiries') {
    const query = normalizePartySearch(options.query);
    if (query) {
      const fields = ["id", "customer_name", "mobile", "email", "shop_name", "status",
        ...['customerName','customerShopName','customerMobile','customerPhone','customerEmail','city','companyName',
          'contactPerson','message','productName','modelNumber'].map(key => "JSON_UNQUOTE(JSON_EXTRACT(data_json, '$." + key + "'))")];
      const normalizeSql = (expression: string) => "REGEXP_REPLACE(LOWER(COALESCE(" + expression + ", '')), '[^[:alnum:]]+', '')";
      const clauses = fields.map(field => normalizeSql(field) + ' LIKE ?');
      clauses.push("EXISTS (SELECT 1 FROM enquiry_entries qe WHERE qe.enquiry_id = enquiries.id AND " +
        normalizeSql('CAST(qe.data_json AS CHAR)') + " LIKE ?)");
      filters.push('(' + clauses.join(' OR ') + ')');
      const needles = /^91\d{10}$/.test(query) ? [query, query.slice(2)] : [query];
      // Match pasted +91 numbers against ten-digit stored numbers.
      if (needles.length === 2) {
        const last = filters.pop()!;
        filters.push('(' + last + ' OR ' + fields.map(field => normalizeSql(field) + ' LIKE ?').join(' OR ') + ')');
      }
      params.push(...clauses.map(() => '%' + query + '%'));
      if (needles.length === 2) params.push(...fields.map(() => '%' + needles[1] + '%'));
    }
  }

  const baseWhere = filters.join(' AND ');
  const countSql = 'SELECT COUNT(*) AS totalMatches FROM ' + table + ' WHERE ' + baseWhere;
  const statusCountsSql = collection === 'enquiries' && !options.accountingPiOnly
    ? "SELECT LOWER(COALESCE(status, 'pending')) AS status, COUNT(*) AS count FROM enquiries WHERE " + baseWhere + ' GROUP BY LOWER(COALESCE(status, \'pending\'))'
    : null;
  const pageFilters = [...filters];
  const pageParams = [...params];
  if (options.cursor) {
    const cursor = decodeCrmCursor(options.cursor);
    if (cursor.createdAt === null) {
      pageFilters.push('(created_at IS NULL AND id < ?)');
      pageParams.push(cursor.id);
    } else {
      pageFilters.push('(created_at < ? OR created_at IS NULL OR (created_at = ? AND id < ?))');
      pageParams.push(cursor.createdAt, cursor.createdAt, cursor.id);
    }
  }

  const slimProjection = options.slim === false
    ? 'data_json'
    : "CASE WHEN JSON_VALID(data_json) THEN JSON_REMOVE(data_json, '$.inquiryItems', '$.convertedOrderItems', '$.items', '$.photos', '$.visitPhotos') ELSE data_json END AS data_json";
  const projection = collection === 'enquiries'
    ? 'id, customer_name, mobile, email, shop_name, status, created_at, ' + slimProjection
    : collection === 'notifications'
      ? 'id, recipient_id, recipient_role, created_at, ' + slimProjection
      : 'id, user_id, customer_id, created_at, ' + slimProjection;
  const sql = 'SELECT ' + projection + ' FROM ' + table +
    ' WHERE ' + pageFilters.join(' AND ') +
    ' ORDER BY created_at DESC, id DESC LIMIT ?';
  pageParams.push(limit + 1);
  return { sql, countSql, statusCountsSql, params: pageParams, countParams: params, limit };
}

function mediaReferences(record: any): Array<{ path: string; value: string }> {
  const output: Array<{ path: string; value: string }> = [];
  const visit = (value: any, path: string) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, path + '[' + index + ']'));
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      const childPath = path ? path + '.' + key : key;
      if (/(photoUrl|gpsLocation|photoPath|mediaPath|imageUrl|relativePath)/i.test(key) && typeof child === 'string') {
        output.push({ path: childPath, value: child });
      } else if (child && typeof child === 'object') {
        visit(child, childPath);
      }
    }
  };
  visit(record, '');
  return output.sort((a, b) => a.path.localeCompare(b.path) || a.value.localeCompare(b.value));
}

function comparableRecord(record: any): any {
  return {
    id: String(record?.id || ''),
    status: String(record?.status || ''),
    ownerId: String(record?.userId || record?.salesRepId || record?.assignedSalesRepId || record?.createdById || ''),
    customerId: String(record?.customerId || ''),
    media: mediaReferences(record)
  };
}

export interface CrmParityCollection {
  collection: string;
  kvCount: number;
  sqlCount: number;
  kvOnlyIds: string[];
  sqlOnlyIds: string[];
  mismatchedIds: string[];
}

export interface CrmParityReport {
  collections: CrmParityCollection[];
  kvTombstoneCount: number;
  sqlTombstoneCount: number;
  kvOnlyTombstoneIds: string[];
  sqlOnlyTombstoneIds: string[];
  matches: boolean;
}

export function compareCrmParity(
  kvCollections: Record<string, any[]>,
  sqlCollections: Record<string, any[]>,
  kvTombstoneIds: string[],
  sqlTombstoneIds: string[]
): CrmParityReport {
  const collections = CRM_SQL_COLLECTIONS.map(collection => {
    const kvRecords = Array.isArray(kvCollections[collection]) ? kvCollections[collection] : [];
    const sqlRecords = Array.isArray(sqlCollections[collection]) ? sqlCollections[collection] : [];
    const kv = new Map(kvRecords.filter(row => row?.id).map(row => [String(row.id), comparableRecord(row)]));
    const sql = new Map(sqlRecords.filter(row => row?.id).map(row => [String(row.id), comparableRecord(row)]));
    const kvOnlyIds = [...kv.keys()].filter(id => !sql.has(id)).sort();
    const sqlOnlyIds = [...sql.keys()].filter(id => !kv.has(id)).sort();
    const mismatchedIds = [...kv.keys()].filter(id => sql.has(id) &&
      JSON.stringify(kv.get(id)) !== JSON.stringify(sql.get(id))).sort();
    return {
      collection,
      kvCount: kvRecords.length,
      sqlCount: sqlRecords.length,
      kvOnlyIds,
      sqlOnlyIds,
      mismatchedIds
    };
  });
  const kvTombstones = new Set(normalizedIdList(kvTombstoneIds));
  const sqlTombstones = new Set(normalizedIdList(sqlTombstoneIds));
  const kvOnlyTombstoneIds = [...kvTombstones].filter(id => !sqlTombstones.has(id)).sort();
  const sqlOnlyTombstoneIds = [...sqlTombstones].filter(id => !kvTombstones.has(id)).sort();
  const matches = collections.every(group =>
    group.kvCount === group.sqlCount &&
    group.kvOnlyIds.length === 0 &&
    group.sqlOnlyIds.length === 0 &&
    group.mismatchedIds.length === 0
  ) && kvOnlyTombstoneIds.length === 0 && sqlOnlyTombstoneIds.length === 0;
  return {
    collections,
    kvTombstoneCount: kvTombstones.size,
    sqlTombstoneCount: sqlTombstones.size,
    kvOnlyTombstoneIds,
    sqlOnlyTombstoneIds,
    matches
  };
}

export interface CrmBackfillDecision {
  apply: boolean;
  reason: 'missing' | 'sql_newer_or_equal' | 'kv_newer' | 'tombstone';
}

export function shouldApplyCrmBackfill(
  incoming: any,
  current: any | null,
  hasTombstone: boolean
): CrmBackfillDecision {
  if (hasTombstone) return { apply: false, reason: 'tombstone' };
  if (!current) return { apply: true, reason: 'missing' };
  const incomingVersion = Number(incoming?.version);
  const currentVersion = Number(current?.version);
  if (Number.isFinite(incomingVersion) && Number.isFinite(currentVersion)) {
    if (incomingVersion > currentVersion) return { apply: true, reason: 'kv_newer' };
    return { apply: false, reason: 'sql_newer_or_equal' };
  }
  const incomingUpdatedAt = Date.parse(String(incoming?.updatedAt || incoming?.updated_at || ''));
  const currentUpdatedAt = Date.parse(String(current?.updatedAt || current?.updated_at || ''));
  if (Number.isFinite(incomingUpdatedAt) && Number.isFinite(currentUpdatedAt) && incomingUpdatedAt > currentUpdatedAt) {
    return { apply: true, reason: 'kv_newer' };
  }
  return { apply: false, reason: 'sql_newer_or_equal' };
}

function idempotencyClaimError(claim: OrderWriteIdempotencyClaim | null): void {
  if (!claim) throw new CrmSqlUnavailableError('CRM idempotency storage is not ready.');
  if (claim.kind === 'key_conflict') throw new CrmIdempotencyError(409, 'The idempotency key was already used for a different CRM request.');
  if (claim.kind === 'in_flight') throw new CrmIdempotencyError(409, 'A CRM request with this idempotency key is still in progress.');
}

function recordFromRow(collection: CrmSqlCollection, row: any): any | null {
  const record = parseJson(row?.data_json);
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const output = { ...record, id: String(record.id || row.id || '') };
  if (collection === 'enquiries') {
    if (!output.status && row.status) output.status = row.status;
    if (!output.customerName && row.customer_name) output.customerName = row.customer_name;
    if (!output.mobile && row.mobile) output.mobile = row.mobile;
    if (!output.email && row.email) output.email = row.email;
    if (!output.shopName && row.shop_name) output.shopName = row.shop_name;
  } else if (collection === 'notifications') {
    if (!output.recipientId && row.recipient_id) output.recipientId = row.recipient_id;
    if (!output.recipientRole && row.recipient_role) output.recipientRole = row.recipient_role;
  } else {
    if (!output.userId && row.user_id) output.userId = row.user_id;
    if (!output.customerId && row.customer_id) output.customerId = row.customer_id;
  }
  return output;
}

function isRecordAllowed(collection: CrmSqlCollection, actor: any, db: any, record: any): boolean {
  const role = normalizeRole(actor?.role);
  if (['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(role)) return true;
  if (collection === 'enquiries' && role === 'ACCOUNTING' && actor?.allowEnquiryPi === true) return true;
  if (collection === 'notifications') {
    return Boolean(actor?.userId &&
      (!record?.recipientId || String(record.recipientId) === String(actor.userId)) &&
      (!record?.recipientRole || String(record.recipientRole).toUpperCase() === 'ALL' ||
        String(record.recipientRole).toUpperCase() === role));
  }
  if (role === 'CUSTOMER') return Boolean(actor?.userId && String(record?.customerId || '') === String(actor.userId));
  if (collection === 'enquiries' && !['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(role)) return false;
  if (!actor?.userId) return false;
  if (canAccessSalesRecord(db || {}, actor, record, ['userId', 'assignedSalesRepId', 'salesRepId', 'createdById', 'repId'])) return true;
  if (collection === 'enquiries') {
    const scope = representativeContext(actor, db);
    if (scope.ids.includes(String(record?.salesRepId || ''))) return true;
    const mobile = String(record?.referenceId || '').replace(/\D/g, '');
    if (mobile && scope.mobiles.includes(mobile)) return true;
    return scope.customerIds.includes(String(record?.customerId || ''));
  }
  return false;
}

function slimRecord(record: any): any {
  const output = { ...record };
  for (const key of ['inquiryItems', 'convertedOrderItems', 'items', 'photos', 'visitPhotos']) {
    delete output[key];
  }
  return output;
}

function dateForSql(record: any): string | null {
  return normalizeDate(record?.timestamp || record?.createdAt || record?.date || record?.dueDate || record?.updatedAt);
}

function activityOwner(record: any): string {
  return String(record?.userId || record?.createdById || record?.assignedSalesRepId ||
    record?.repId || record?.actorId || '');
}

async function insertRelatedRows(connection: CrmSqlConnection, collection: 'auditLogs' | 'notifications', records: any[]): Promise<void> {
  const table = TABLES[collection];
  for (const record of records) {
    if (!record?.id) throw new TypeError('CRM audit and notification records require an ID.');
    if (collection === 'notifications') {
      await connection.execute(
        'INSERT INTO notifications (id, recipient_id, recipient_role, created_at, data_json) VALUES (?, ?, ?, ?, ?) ' +
        'ON DUPLICATE KEY UPDATE recipient_id = VALUES(recipient_id), recipient_role = VALUES(recipient_role), data_json = VALUES(data_json)',
        [String(record.id), String(record.recipientId || ''), String(record.recipientRole || 'ALL').toUpperCase(),
          dateForSql(record), JSON.stringify(record)]
      );
    } else {
      await connection.execute(
        'INSERT INTO audit_logs (id, user_id, customer_id, created_at, data_json) VALUES (?, ?, ?, ?, ?) ' +
        'ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), customer_id = VALUES(customer_id), data_json = VALUES(data_json)',
        [String(record.id), activityOwner(record), String(record.customerId || ''),
          dateForSql(record), JSON.stringify(record)]
      );
    }
  }
}

async function writeRecord(connection: CrmSqlConnection, collection: CrmSqlCollection, record: any): Promise<void> {
  const table = TABLES[collection];
  if (collection === 'auditLogs' || collection === 'notifications') {
    await insertRelatedRows(connection, collection, [record]);
    return;
  }
  if (collection === 'enquiries') {
    const header = { ...record };
    delete header.inquiryItems;
    delete header.convertedOrderItems;
    await connection.execute(
      'INSERT INTO enquiries (id, customer_name, mobile, email, shop_name, status, data_json, created_at) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE ' +
      'customer_name = VALUES(customer_name), mobile = VALUES(mobile), email = VALUES(email), ' +
      'shop_name = VALUES(shop_name), status = VALUES(status), data_json = VALUES(data_json)',
      [String(record.id), String(record.customerName || record.name || ''), String(record.customerMobile || record.customerPhone || record.mobile || ''),
        String(record.customerEmail || record.email || ''), String(record.customerShopName || record.shopName || ''), String(record.status || 'new'),
        JSON.stringify(header), dateForSql(record) || new Date().toISOString()]
    );
    for (const [entryType, key] of [
      ['INQUIRY', 'inquiryItems'],
      ['CONVERTED_ORDER', 'convertedOrderItems']
    ] as const) {
      if (!Array.isArray(record[key])) continue;
      await connection.execute(
        'DELETE FROM enquiry_entries WHERE enquiry_id = ? AND entry_type = ?',
        [String(record.id), entryType]
      );
      const entries = record[key].map((entry: any, entryPosition: number) => [
        String(record.id), entryType, entryPosition, JSON.stringify(entry)
      ]);
      for (const row of entries) {
        await connection.execute(
          'INSERT INTO enquiry_entries (enquiry_id, entry_type, entry_position, data_json) VALUES (?, ?, ?, ?) ' +
          'ON DUPLICATE KEY UPDATE data_json = VALUES(data_json)',
          row
        );
      }
    }
    return;
  }

  await connection.execute(
    'INSERT INTO ' + table + ' (id, user_id, customer_id, created_at, data_json) VALUES (?, ?, ?, ?, ?) ' +
    'ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), customer_id = VALUES(customer_id), data_json = VALUES(data_json)',
    [String(record.id), activityOwner(record), String(record.customerId || ''), dateForSql(record), JSON.stringify(record)]
  );
}

async function writeCustomerRecord(connection: CrmSqlConnection, customer: any): Promise<void> {
  const id = String(customer?.id || '').trim();
  if (!id) throw new TypeError('Related customer rows require an ID.');
  await connection.execute(
    'INSERT INTO customers (id, shop_name, owner_name, mobile, email, status, data_json) VALUES (?, ?, ?, ?, ?, ?, ?) ' +
    'ON DUPLICATE KEY UPDATE shop_name = VALUES(shop_name), owner_name = VALUES(owner_name), mobile = VALUES(mobile), ' +
    'email = VALUES(email), status = VALUES(status), data_json = VALUES(data_json)',
    [id, String(customer.shopName || ''), String(customer.ownerName || customer.name || customer.fullName || ''),
      String(customer.mobile || ''), String(customer.email || ''), String(customer.status || 'approved'), JSON.stringify(customer)]
  );
}

function getEntityType(collection: CrmSqlCollection): string {
  const map: Record<string, string> = {
    enquiries: 'enquiry',
    crmCalls: 'crm_call',
    crmVisits: 'crm_visit',
    crmContacts: 'crm_contact',
    crmProspects: 'crm_prospect',
    crmOpportunities: 'crm_opportunity',
    crmFollowUps: 'crm_followup',
    crmTargets: 'crm_target'
  };
  return map[collection] || collection;
}

export function createCrmSqlRepository(dependencies: CrmSqlRepositoryDependencies = {}) {
  const transaction = dependencies.transaction ||
    ((operation: (connection: CrmSqlConnection) => Promise<any>) =>
      withCrmTransaction(connection => operation(connection as any)));
  const claim = dependencies.claim || ((requestKey: string, scope: string, hash: string, options: { connection: CrmSqlConnection }) =>
    claimOrderWriteIdempotency(requestKey, scope, hash, { connection: options.connection as any }));
  const complete = dependencies.complete || ((requestKey: string, scope: string, hash: string, status: number, response: any, options: { connection: CrmSqlConnection }) =>
    completeOrderWriteIdempotency(requestKey, scope, hash, status, response, { connection: options.connection as any }));

  const listCrmRecords = async (options: CrmListOptions): Promise<CrmPage> => {
    const query = buildCrmListQuery(options);
    return transaction(async connection => {
      const [countRows]: any = await connection.execute(query.countSql, query.countParams);
      const totalMatches = Number(countRows?.[0]?.totalMatches || 0);
      const statusCounts: Record<string, number> = {};
      if (query.statusCountsSql) {
        const [statusRows]: any = await connection.execute(query.statusCountsSql, query.countParams);
        for (const row of Array.isArray(statusRows) ? statusRows : []) statusCounts[String(row.status || 'pending')] = Number(row.count || 0);
      }
      const [rows]: any = await connection.execute(query.sql, query.params);
      const records = Array.isArray(rows) ? rows.map((row: any) => recordFromRow(options.collection, row)).filter(Boolean) : [];
      if (options.collection === 'enquiries' && options.slim === false && records.length) {
        const ids = records.map((record: any) => String(record.id));
        const [entryRows]: any = await connection.execute(
          'SELECT enquiry_id, entry_type, entry_position, data_json FROM enquiry_entries WHERE enquiry_id IN (' + placeholders(ids) + ') ORDER BY enquiry_id, entry_type, entry_position',
          ids
        );
        const grouped = new Map<string, { inquiryItems: any[]; convertedOrderItems: any[] }>();
        for (const row of Array.isArray(entryRows) ? entryRows : []) {
          const id = String(row.enquiry_id);
          const group = grouped.get(id) || { inquiryItems: [], convertedOrderItems: [] };
          const key = String(row.entry_type) === 'CONVERTED_ORDER' ? 'convertedOrderItems' : 'inquiryItems';
          group[key][Number(row.entry_position)] = parseJson(row.data_json);
          grouped.set(id, group);
        }
        for (const record of records as any[]) {
          const entries = grouped.get(String(record.id));
          if (!entries) continue;
          record.inquiryItems = entries.inquiryItems.filter(value => value !== undefined);
          record.convertedOrderItems = entries.convertedOrderItems.filter(value => value !== undefined);
        }
      }
      const allowed = records.filter((record: any) => isRecordAllowed(options.collection, options.actor, options.scopeDatabase, record));
      const pageRecords = (options.slim === false ? allowed : allowed.map(slimRecord));
      const hasMore = pageRecords.length > query.limit;
      const page = hasMore ? pageRecords.slice(0, query.limit) : pageRecords;
      const lastRow = Array.isArray(rows) && rows.length > query.limit ? rows[query.limit - 1] : null;
      const nextCursor = hasMore && lastRow
        ? encodeCrmCursor(normalizeDate(lastRow.created_at), String(lastRow.id))
        : null;
      return { records: page, totalMatches, hasMore, nextCursor, statusCounts };
    });
  };

  const getCrmRecord = async (
    collection: CrmSqlCollection,
    id: string,
    actor: any,
    scopeDatabase?: any
  ): Promise<any | null> => transaction(async connection => {
    const [rows]: any = await connection.execute(
      'SELECT id, ' + (collection === 'enquiries'
        ? 'customer_name, mobile, email, shop_name, status, created_at, data_json'
        : collection === 'notifications'
          ? 'recipient_id, recipient_role, created_at, data_json'
          : 'user_id, customer_id, created_at, data_json') +
      ' FROM ' + TABLES[collection] + ' WHERE id = ? LIMIT 1',
      [String(id)]
    );
    if (!Array.isArray(rows) || !rows.length) return null;
    const record = recordFromRow(collection, rows[0]);
    if (!record || !isRecordAllowed(collection, actor, scopeDatabase, record)) return null;
    if (collection === 'enquiries') {
      const [entryRows]: any = await connection.execute(
        'SELECT entry_type, entry_position, data_json FROM enquiry_entries WHERE enquiry_id = ? ORDER BY entry_type, entry_position',
        [String(id)]
      );
      const inquiryItems: any[] = [];
      const convertedOrderItems: any[] = [];
      for (const row of Array.isArray(entryRows) ? entryRows : []) {
        const entry = parseJson(row.data_json);
        if (String(row.entry_type) === 'INQUIRY') inquiryItems[Number(row.entry_position)] = entry;
        if (String(row.entry_type) === 'CONVERTED_ORDER') convertedOrderItems[Number(row.entry_position)] = entry;
      }
      if (entryRows?.length) {
        record.inquiryItems = inquiryItems.filter(value => value !== undefined);
        record.convertedOrderItems = convertedOrderItems.filter(value => value !== undefined);
      }
    }
    return record;
  });

  const upsertCrmRecords = async (writes: CrmWriteOptions[]): Promise<CrmWriteResult[]> => {
    if (!Array.isArray(writes) || writes.length === 0) throw new TypeError('At least one CRM mutation is required.');
    return transaction(async connection => {
      const results: CrmWriteResult[] = [];
      for (const options of writes) {
        const id = String(options.record?.id || '').trim();
        const requestKey = String(options.requestKey || '').trim();
        if (!id) throw new TypeError('A CRM record ID is required.');
        if (!requestKey) throw new TypeError('A per-attempt CRM idempotency key is required.');
        if (!CRM_SQL_COLLECTIONS.includes(options.collection)) throw new TypeError('Unsupported CRM mutation collection.');
        const operationScope = 'crm_' + options.collection + '_write';
        const requestHash = createStableHash(options.idempotencyPayload ?? {
          operation: 'upsert', collection: options.collection, record: options.record, expectedVersion: options.expectedVersion
        });
        const claimResult = await claim(requestKey, operationScope, requestHash, { connection });
        idempotencyClaimError(claimResult);
        const idempotency = claimResult as OrderWriteIdempotencyClaim;
        if (idempotency.kind === 'replay') {
          results.push({ ...(idempotency.response || {}), replayed: true } as CrmWriteResult);
          continue;
        }
        const [rows]: any = await connection.execute(
          'SELECT id, data_json FROM ' + TABLES[options.collection] + ' WHERE id = ? FOR UPDATE', [id]
        );
        const currentRow = Array.isArray(rows) ? rows[0] : null;
        const current = currentRow ? recordFromRow(options.collection, currentRow) : null;
        if (options.actor && current && !isRecordAllowed(options.collection, options.actor, options.scopeDatabase, current)) {
          throw new CrmRecordAccessError();
        }
        if (options.expectedVersion !== undefined && Number(options.expectedVersion) !== Number(current?.version || 0)) {
          const permittedCurrent = current && options.actor && isRecordAllowed(options.collection, options.actor, options.scopeDatabase, current) ? current : null;
          throw new CrmRecordConflictError(permittedCurrent);
        }
        if (options.requireAbsent && current) {
          const permittedCurrent = options.actor && isRecordAllowed(options.collection, options.actor, options.scopeDatabase, current) ? current : null;
          throw new CrmRecordConflictError(permittedCurrent, 'This CRM record ID already exists. Refresh and retry.');
        }
        const record = { ...options.record, id, version: Number(current?.version || 0) + 1, updatedAt: new Date().toISOString() };
        await writeRecord(connection, options.collection, record);
        for (const customer of options.relatedCustomers || []) {
          await writeCustomerRecord(connection, customer);
        }
        if (options.collection === 'enquiries' && options.clearEnquiryTombstone) {
          await connection.execute("DELETE FROM deleted_records WHERE id = ? AND entity_type = 'enquiry'", [id]);
        }
        if (options.collection === 'enquiries' && options.incrementProductEnquiryCountId) {
          await connection.execute(
            "UPDATE products SET data_json = JSON_SET(CASE WHEN JSON_VALID(data_json) THEN data_json ELSE JSON_OBJECT() END, '$.enquiriesCount', COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(CASE WHEN JSON_VALID(data_json) THEN data_json ELSE JSON_OBJECT() END, '$.enquiriesCount')) AS UNSIGNED), 0) + 1) WHERE id = ?",
            [String(options.incrementProductEnquiryCountId)]
          );
        }
        await insertRelatedRows(connection, 'auditLogs', options.auditLogs || []);
        await insertRelatedRows(connection, 'notifications', options.notifications || []);
        const response: CrmWriteResult = {
          record, replayed: false, postCommit: { collection: options.collection, id, deleted: false, record }
        };
        await complete(requestKey, operationScope, requestHash, 200, response, { connection });
        results.push(response);
      }
      return results;
    });
  };

  const upsertCrmRecord = async (options: CrmWriteOptions): Promise<CrmWriteResult> =>
    (await upsertCrmRecords([options]))[0];

  const deleteCrmRecordWithTombstone = async (
    options: CrmWriteOptions
  ): Promise<CrmWriteResult> => {
    const id = String(options.record?.id || '').trim();
    const requestKey = String(options.requestKey || '').trim();
    if (!id || !requestKey) throw new TypeError('A CRM record ID and per-attempt idempotency key are required.');
    if (!CRM_SQL_COLLECTIONS.includes(options.collection) || ['auditLogs', 'notifications'].includes(options.collection)) {
      throw new TypeError('Unsupported CRM deletion collection.');
    }
    const entityType = getEntityType(options.collection);
    const operationScope = 'crm_' + options.collection + '_delete';
    const requestHash = createStableHash(options.idempotencyPayload ?? { operation: 'delete', collection: options.collection, id, expectedVersion: options.expectedVersion });
    return transaction(async connection => {
      const claimResult = await claim(requestKey, operationScope, requestHash, { connection });
      idempotencyClaimError(claimResult);
      const idempotency = claimResult as OrderWriteIdempotencyClaim;
      if (idempotency.kind === 'replay') return { ...(idempotency.response || {}), replayed: true };
      const [rows]: any = await connection.execute(
        'SELECT id, data_json FROM ' + TABLES[options.collection] + ' WHERE id = ? FOR UPDATE',
        [id]
      );
      const row = Array.isArray(rows) ? rows[0] : null;
      const current = row ? recordFromRow(options.collection, row) : null;
      if (options.actor && current && !isRecordAllowed(options.collection, options.actor, options.scopeDatabase, current)) {
        throw new CrmRecordAccessError();
      }
      if (options.expectedVersion !== undefined && Number(options.expectedVersion) !== Number(current?.version || 0)) {
        const permittedCurrent = current && (!options.actor || isRecordAllowed(options.collection, options.actor, options.scopeDatabase, current))
          ? current
          : null;
        throw new CrmRecordConflictError(permittedCurrent);
      }
      if (!current) throw new CrmRecordNotFoundError();
      await connection.execute('DELETE FROM ' + TABLES[options.collection] + ' WHERE id = ?', [id]);
      if (options.collection === 'enquiries') {
        await connection.execute('DELETE FROM enquiry_entries WHERE enquiry_id = ?', [id]);
      }
      await connection.execute(
        'INSERT INTO deleted_records (id, entity_type, deleted_at, deleted_by) VALUES (?, ?, NOW(), ?) ' +
        'ON DUPLICATE KEY UPDATE entity_type = VALUES(entity_type), deleted_at = NOW(), deleted_by = VALUES(deleted_by)',
        [id, entityType, String(options.deletedBy || 'system')]
      );
      for (const related of options.relatedUpserts || []) {
        const relatedId = String(related.record?.id || '').trim();
        const relatedKey = String(related.requestKey || '').trim();
        if (!relatedId || !relatedKey || !CRM_SQL_COLLECTIONS.includes(related.collection)) {
          throw new TypeError('Related CRM mutations require a supported collection, ID, and idempotency key.');
        }
        const relatedScope = 'crm_' + related.collection + '_write';
        const relatedHash = createStableHash(related.idempotencyPayload ?? { operation: 'upsert', collection: related.collection, record: related.record });
        const relatedClaim = await claim(relatedKey, relatedScope, relatedHash, { connection });
        idempotencyClaimError(relatedClaim);
        const relatedIdempotency = relatedClaim as OrderWriteIdempotencyClaim;
        if (relatedIdempotency.kind === 'replay') continue;
        const [relatedRows]: any = await connection.execute(
          'SELECT id, data_json FROM ' + TABLES[related.collection] + ' WHERE id = ? FOR UPDATE', [relatedId]
        );
        const relatedRow = Array.isArray(relatedRows) ? relatedRows[0] : null;
        const relatedCurrent = relatedRow ? recordFromRow(related.collection, relatedRow) : null;
        if (!relatedCurrent) throw new CrmRecordNotFoundError();
        if (related.actor && !isRecordAllowed(related.collection, related.actor, related.scopeDatabase, relatedCurrent)) {
          throw new CrmRecordAccessError();
        }
        if (related.expectedVersion !== undefined && Number(related.expectedVersion) !== Number(relatedCurrent.version || 0)) {
          throw new CrmRecordConflictError(relatedCurrent);
        }
        const relatedRecord = {
          ...related.record, id: relatedId,
          version: Number(relatedCurrent.version || 0) + 1,
          updatedAt: new Date().toISOString()
        };
        await writeRecord(connection, related.collection, relatedRecord);
        await insertRelatedRows(connection, 'auditLogs', related.auditLogs || []);
        await insertRelatedRows(connection, 'notifications', related.notifications || []);
        const relatedResponse: CrmWriteResult = {
          record: relatedRecord, replayed: false,
          postCommit: { collection: related.collection, id: relatedId, deleted: false, record: relatedRecord }
        };
        await complete(relatedKey, relatedScope, relatedHash, 200, relatedResponse, { connection });
      }
      await insertRelatedRows(connection, 'auditLogs', options.auditLogs || []);
      await insertRelatedRows(connection, 'notifications', options.notifications || []);
      const response: CrmWriteResult = {
        record: current,
        replayed: false,
        postCommit: { collection: options.collection, id, deleted: true }
      };
      await complete(requestKey, operationScope, requestHash, 200, response, { connection });
      return response;
    });
  };

  const applyCrmBackfillRecord = async (collection: CrmSqlCollection, incoming: any): Promise<CrmBackfillDecision> => {
    const id = String(incoming?.id || '').trim();
    if (!id) throw new TypeError('Backfill records require an ID.');
    if (!CRM_SQL_COLLECTIONS.includes(collection)) {
      throw new TypeError('Unsupported CRM backfill collection.');
    }
    const contentHash = createStableHash({ collection, incoming });
    const requestKey = 'crm-backfill-' + createHash('sha256').update(collection + ':' + id + ':' + contentHash).digest('hex');
    const operationScope = 'crm_reconcile_backfill';
    return transaction(async connection => {
      const claimResult = await claim(requestKey, operationScope, contentHash, { connection });
      idempotencyClaimError(claimResult);
      const idempotency = claimResult as OrderWriteIdempotencyClaim;
      if (idempotency.kind === 'replay') return idempotency.response as CrmBackfillDecision;

      const [tombstoneRows]: any = await connection.execute(
        'SELECT id FROM deleted_records WHERE id = ? FOR UPDATE',
        [id]
      );
      const [rows]: any = await connection.execute(
        'SELECT id, data_json FROM ' + TABLES[collection] + ' WHERE id = ? FOR UPDATE',
        [id]
      );
      const currentRow = Array.isArray(rows) ? rows[0] : null;
      const current = currentRow ? recordFromRow(collection, currentRow) : null;
      const decision = shouldApplyCrmBackfill(incoming, current, Boolean(tombstoneRows?.length));
      if (decision.apply) {
        const record = {
          ...incoming,
          id,
          version: current
            ? Math.max(Number(current.version || 0) + 1, Number(incoming.version || 1))
            : Math.max(1, Number(incoming.version || 1))
        };
        await writeRecord(connection, collection, record);
      }
      await complete(requestKey, operationScope, contentHash, 200, decision, { connection });
      return decision;
    });
  };

  return { listCrmRecords, getCrmRecord, upsertCrmRecord, upsertCrmRecords, deleteCrmRecordWithTombstone, applyCrmBackfillRecord };
}

const defaultCrmSqlRepository = createCrmSqlRepository();
export const listCrmRecords = defaultCrmSqlRepository.listCrmRecords;
export const getCrmRecord = defaultCrmSqlRepository.getCrmRecord;
export const upsertCrmRecord = defaultCrmSqlRepository.upsertCrmRecord;
export const upsertCrmRecords = defaultCrmSqlRepository.upsertCrmRecords;
export const deleteCrmRecordWithTombstone = defaultCrmSqlRepository.deleteCrmRecordWithTombstone;
export const applyCrmBackfillRecord = defaultCrmSqlRepository.applyCrmBackfillRecord;

