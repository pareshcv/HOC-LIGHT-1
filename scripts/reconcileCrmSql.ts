import 'dotenv/config';
import { withReadOnlyMySQLConnection } from '../server/mysqlAdapter';
import {
  applyCrmBackfillRecord,
  compareCrmParity,
  CRM_SQL_COLLECTIONS,
  shouldApplyCrmBackfill,
  type CrmSqlCollection
} from '../server/crmSqlRepo';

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

const CRM_TOMBSTONE_TYPES = [
  'enquiry', 'crm_call', 'crm_visit', 'crm_contact', 'crm_prospect',
  'crm_opportunity', 'crm_followup', 'crm_target'
];

function parseJson(value: unknown): any {
  if (value && typeof value === 'object') return value;
  try { return JSON.parse(String(value || 'null')); } catch { return null; }
}

function parseArguments(argv: string[]): { mode: 'dry-run' | 'reconcile' | 'apply'; confirmBackup: boolean } {
  const modes = ['--dry-run', '--reconcile', '--apply'].filter(flag => argv.includes(flag));
  if (modes.length !== 1) {
    throw new TypeError('Choose exactly one mode: --dry-run, --reconcile, or --apply --confirm-backup.');
  }
  const mode = modes[0].slice(2) as 'dry-run' | 'reconcile' | 'apply';
  const confirmBackup = argv.includes('--confirm-backup');
  if (mode === 'apply' && !confirmBackup) {
    throw new TypeError('--apply requires the explicit --confirm-backup flag.');
  }
  if (mode !== 'apply' && confirmBackup) {
    throw new TypeError('--confirm-backup is only valid with --apply.');
  }
  const unknown = argv.filter(value => !['--dry-run', '--reconcile', '--apply', '--confirm-backup'].includes(value));
  if (unknown.length) throw new TypeError('Unsupported arguments: ' + unknown.join(', '));
  return { mode, confirmBackup };
}

async function readSnapshot(connection: any): Promise<any> {
  const [rows]: any = await connection.execute(
    "SELECT v FROM hoc_kv_store WHERE k = 'hoc_app_db' LIMIT 1"
  );
  if (!Array.isArray(rows) || !rows.length) throw new Error('The hoc_app_db KV snapshot row was not found.');
  const snapshot = parseJson(rows[0].v);
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new Error('The hoc_app_db KV snapshot could not be parsed.');
  }
  return snapshot;
}

function fromSqlRow(collection: CrmSqlCollection, row: any): any {
  const record = parseJson(row.data_json);
  if (!record || typeof record !== 'object' || Array.isArray(record)) return { id: String(row.id) };
  const result = { ...record, id: String(record.id || row.id) };
  if (collection === 'enquiries') {
    if (!result.status && row.status) result.status = row.status;
    if (!result.customerName && row.customer_name) result.customerName = row.customer_name;
    if (!result.mobile && row.mobile) result.mobile = row.mobile;
    if (!result.email && row.email) result.email = row.email;
    if (!result.shopName && row.shop_name) result.shopName = row.shop_name;
  } else if (collection === 'notifications') {
    if (!result.recipientId && row.recipient_id) result.recipientId = row.recipient_id;
    if (!result.recipientRole && row.recipient_role) result.recipientRole = row.recipient_role;
  } else {
    if (!result.userId && row.user_id) result.userId = row.user_id;
    if (!result.customerId && row.customer_id) result.customerId = row.customer_id;
  }
  return result;
}

async function readSqlState(connection: any): Promise<{ collections: Record<string, any[]>; tombstones: string[] }> {
  const collections: Record<string, any[]> = {};
  for (const collection of CRM_SQL_COLLECTIONS) {
    const [rows]: any = await connection.execute(
      'SELECT id, data_json, ' + (collection === 'enquiries'
        ? 'status, customer_name, mobile, email, shop_name'
        : collection === 'notifications'
          ? 'recipient_id, recipient_role'
          : 'user_id, customer_id') +
      ' FROM ' + TABLES[collection] + ' ORDER BY created_at ASC, id ASC'
    );
    collections[collection] = (Array.isArray(rows) ? rows : []).map((row: any) => fromSqlRow(collection, row));
  }

  const [entryRows]: any = await connection.execute(
    'SELECT enquiry_id, entry_type, entry_position, data_json FROM enquiry_entries ORDER BY enquiry_id, entry_type, entry_position'
  );
  const enquiryMap = new Map((collections.enquiries || []).map(record => [String(record.id), record]));
  for (const row of Array.isArray(entryRows) ? entryRows : []) {
    const record: any = enquiryMap.get(String(row.enquiry_id));
    if (!record) continue;
    const key = String(row.entry_type) === 'INQUIRY' ? 'inquiryItems' : 'convertedOrderItems';
    if (!Array.isArray(record[key])) record[key] = [];
    record[key][Number(row.entry_position)] = parseJson(row.data_json);
  }

  const [tombstoneRows]: any = await connection.execute(
    'SELECT id FROM deleted_records WHERE entity_type IN (' +
      CRM_TOMBSTONE_TYPES.map(() => '?').join(', ') + ') ORDER BY id',
    CRM_TOMBSTONE_TYPES
  );
  return {
    collections,
    tombstones: (Array.isArray(tombstoneRows) ? tombstoneRows : []).map((row: any) => String(row.id))
  };
}

function legacyCollections(snapshot: any): Record<string, any[]> {
  const result: Record<string, any[]> = {};
  for (const collection of CRM_SQL_COLLECTIONS) {
    result[collection] = Array.isArray(snapshot?.[collection]) ? snapshot[collection] : [];
  }
  return result;
}

async function main(): Promise<void> {
  const options = parseArguments(process.argv.slice(2));
  const data = await withReadOnlyMySQLConnection(async connection => {
    const snapshot = await readSnapshot(connection);
    const sql = await readSqlState(connection);
    return {
      snapshot,
      sql,
      report: compareCrmParity(
        legacyCollections(snapshot),
        sql.collections,
        (Array.isArray(snapshot.deletedRecordIds) ? snapshot.deletedRecordIds.map(String) : [])
          .filter((id: string) => sql.tombstones.includes(id)),
        sql.tombstones
      ),
      unclassifiedKvTombstoneCount: new Set(
        (Array.isArray(snapshot.deletedRecordIds) ? snapshot.deletedRecordIds.map(String) : [])
          .filter((id: string) => !sql.tombstones.includes(id))
      ).size
    };
  });

  if (options.mode === 'dry-run') {
    console.log(JSON.stringify({
      mode: 'dry-run',
      readOnly: true,
      plannedCollections: CRM_SQL_COLLECTIONS.length,
      parityMatches: data.report.matches && data.unclassifiedKvTombstoneCount === 0,
      collectionCounts: data.report.collections.map(item => ({
        collection: item.collection,
        kvCount: item.kvCount,
        sqlCount: item.sqlCount
      })),
      tombstoneCounts: {
        kvClassified: data.report.kvTombstoneCount,
        sqlCrm: data.report.sqlTombstoneCount,
        kvUnclassified: data.unclassifiedKvTombstoneCount
      },
      tombstoneParity: data.unclassifiedKvTombstoneCount ? 'indeterminate' : 'comparable'
    }, null, 2));
    return;
  }

  if (options.mode === 'reconcile') {
    console.log(JSON.stringify({
      mode: 'reconcile',
      readOnly: true,
      ...data.report,
      unclassifiedKvTombstoneCount: data.unclassifiedKvTombstoneCount,
      tombstoneParity: data.unclassifiedKvTombstoneCount ? 'indeterminate' : 'comparable',
      matches: data.report.matches && data.unclassifiedKvTombstoneCount === 0
    }, null, 2));
    if (!data.report.matches || data.unclassifiedKvTombstoneCount) process.exitCode = 2;
    return;
  }

  const kvTombstones = new Set(
    Array.isArray(data.snapshot.deletedRecordIds) ? data.snapshot.deletedRecordIds.map(String) : []
  );
  const sqlByCollection = data.sql.collections;
  const counts = { applied: 0, skipped: 0, tombstoned: 0 };
  for (const collection of CRM_SQL_COLLECTIONS) {
    const currentById = new Map((sqlByCollection[collection] || []).map((row: any) => [String(row.id), row]));
    for (const incoming of legacyCollections(data.snapshot)[collection]) {
      const id = String(incoming?.id || '');
      if (!id) { counts.skipped++; continue; }
      if (kvTombstones.has(id)) { counts.tombstoned++; continue; }
      const decision = shouldApplyCrmBackfill(incoming, currentById.get(id) || null, false);
      if (!decision.apply) { counts.skipped++; continue; }
      const applied = await applyCrmBackfillRecord(collection, incoming);
      if (applied.apply) counts.applied++;
      else if (applied.reason === 'tombstone') counts.tombstoned++;
      else counts.skipped++;
    }
  }
  console.log(JSON.stringify({
    mode: 'apply',
    backupConfirmation: 'owner-confirmed-by-flag',
    resumable: true,
    idempotencyScope: 'crm_reconcile_backfill',
    counts
  }, null, 2));
}

if (process.argv[1] && (process.argv[1].replace(/\\/g, '/').endsWith('/scripts/reconcileCrmSql.ts') || process.argv[1] === 'scripts/reconcileCrmSql.ts')) {
  main().catch(error => {
    console.error('CRM SQL reconciliation failed:', error?.message || error);
    process.exitCode = 1;
  });
}

export { parseArguments, readSqlState, legacyCollections };
