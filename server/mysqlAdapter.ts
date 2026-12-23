import { mergeNotificationReadState } from './notificationParity';
import { buildMonthlyOrderSummarySql, monthlySummaryFields } from './monthlyOrderSummarySql';
import { BoundedReadQueue } from './boundedReadQueue';
import { projectMixedOrderWorkflow } from '../src/utils/mixedOrderWorkflow';
import mysql from 'mysql2/promise';
import { createHash } from 'node:crypto';
import { TtlSingleFlightCache } from './ttlSingleFlightCache';
import {
  isEditableOrderSuggestionCategory,
  normalizeOrderSuggestionType,
  normalizeCustomOrderSuggestionCategory,
  normalizeOrderSuggestionValue,
  ORDER_SUGGESTION_CATEGORIES,
  OrderSuggestionCategory,
  OrderSuggestionType,
  searchSuggestionCandidates
} from './orderItemSuggestionUtils';
import { filterDeletedCustomerRecords, filterDeletedRecords } from './customerDeletionUtils';
import { getDefaultItemTaxPercentage, parseItemTaxPercentage, ItemTaxPercentage } from '../src/utils/orderItemTax';
import { getDefaultOrderUnit, normalizeOrderUnit } from '../src/utils/orderItemUnits';
import {
  applySqlOrderVersion,
  cloneSnapshotForPersistence,
  enqueueMySQLWrite,
  flushMySQLWriteQueue,
  getStableOrderItemId,
  mergeRecordWithSnapshot,
  mergeRelationalRecords,
  mergeRelationalSettings
} from './persistenceUtils';
export {
  cloneSnapshotForPersistence,
  enqueueMySQLWrite,
  flushMySQLWriteQueue,
  getStableOrderItemId,
  mergeRecordWithSnapshot,
  mergeRelationalRecords,
  mergeRelationalSettings
} from './persistenceUtils';
import { 
  loadPersistentMySQLConfig, 
  savePersistentMySQLConfig, 
  PersistentMySQLConfig
} from './mysqlConfigStore';


export interface MySQLConfig {
  host?: string;
  user?: string;
  password?: string;
  database?: string;
  port?: number;
}

let pool: mysql.Pool | null = null;
const orderSummaryTransactions = new WeakSet<object>();
let ordersSqlSchemaReady = false;
let ordersSnapshotBackfillReady = false;
let lastOrderIdempotencyCleanupAt = 0;
// Fail closed until every Orders route and required side effect uses the row-level transaction path.
const ORDERS_SQL_WRITE_PATHS_READY = true;
let lastFailedAttempt = 0;
let lastErrorMsg: string | null = null;
let lastAccessDeniedIp: string | null = null;
const RETRY_COOLDOWN_MS = 15000;
const USER_CONNECTION_QUOTA_COOLDOWN_MS = 60 * 60 * 1000;
let lastFailedRetryCooldownMs = RETRY_COOLDOWN_MS;

export function getMySQLPoolRetryCooldownMs(error: any): number {
  const code = String(error?.code || '').toUpperCase();
  const message = String(error?.message || error || '');
  return code === 'ER_USER_LIMIT_REACHED' || /max_connections_per_hour/i.test(message)
    ? USER_CONNECTION_QUOTA_COOLDOWN_MS
    : RETRY_COOLDOWN_MS;
}

type RelationalSnapshotSignatures = Map<string, Map<string, string>>;
const AUXILIARY_DOMAIN_TABLES = [
  ['salesReps', 'sales_reps'],
  ['otpLogs', 'otp_logs'],
  ['auditLogs', 'audit_logs'],
  ['orderRequests', 'order_requests'],
  ['approvalRequests', 'approval_requests'],
  ['materialRequests', 'material_requests'],
  ['stockGeneral', 'stock_general'],
  ['stockJvRecords', 'stock_jv_records'],
  ['mountingPcbItems', 'mounting_pcb_items'],
  ['mountingPcbSmdItems', 'mounting_pcb_smd_items'],
  ['mountingPcbTransactions', 'mounting_pcb_transactions'],
  ['mountingPcbParties', 'mounting_pcb_parties'],
  ['mountingPcbJobWorkTransactions', 'mounting_pcb_job_work_transactions'],
  ['mountingPcbReturnSubmissions', 'mounting_pcb_return_submissions'],
  ['mountingPcbPayables', 'mounting_pcb_payables'],
  ['mountingPcbPayments', 'mounting_pcb_payments'],
  ['mountingPcbStockJournals', 'mounting_pcb_stock_journals'],
  ['compatibilityRules', 'compatibility_rules'],
  ['pushSubscriptions', 'push_subscriptions']
] as const;
const RELATIONAL_COLLECTIONS = ['products', 'categories', 'orders', 'enquiries', 'members', 'customers', 'crmCalls', 'crmVisits', 'notifications', 'crmContacts', 'crmProspects', 'crmOpportunities', 'crmFollowUps', 'crmTargets', ...AUXILIARY_DOMAIN_TABLES.map(([collection]) => collection)] as const;
let lastRelationalSnapshotSignatures: RelationalSnapshotSignatures | null = null;

function isRetryableMySqlConnectionError(error: any): boolean {
  const code = String(error?.code || '').toUpperCase();
  const message = String(error?.message || error || '');
  return [
    'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE',
    'PROTOCOL_CONNECTION_LOST', 'PROTOCOL_ENQUEUE_AFTER_QUIT', 'POOL_CLOSED'
  ].includes(code) || /connection (?:is )?in (?:the )?closed state|connection lost|socket hang up|server has gone away|broken pipe/i.test(message);
}

function relationalRecordFingerprint(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value) || 'null').digest('hex');
}

function buildRelationalSnapshotSignatures(
  db: any,
  previous: RelationalSnapshotSignatures | null = null
): RelationalSnapshotSignatures {
  const signatures: RelationalSnapshotSignatures = new Map();
  for (const collection of RELATIONAL_COLLECTIONS) {
    if (!Array.isArray(db?.[collection]) && previous?.has(collection)) {
      signatures.set(collection, previous.get(collection)!);
      continue;
    }
    const records = Array.isArray(db?.[collection]) ? db[collection] : [];
    signatures.set(collection, new Map(records
      .filter((record: any) => record?.id)
      .map((record: any) => [String(record.id).trim(), relationalRecordFingerprint(record)] as [string, string])));
  }
  const settings = db?.settings && typeof db.settings === 'object' ? Object.entries(db.settings) : [];
  signatures.set('settings', new Map(settings.map(([key, value]) => [String(key), relationalRecordFingerprint(value)] as [string, string])));
  return signatures;
}

function hasRelationalCollectionChanged(
  db: any,
  collection: typeof RELATIONAL_COLLECTIONS[number],
  previousSignatures: RelationalSnapshotSignatures | null
): boolean {
  const previous = previousSignatures?.get(collection);
  if (!previous) return true;
  const records = Array.isArray(db?.[collection]) ? db[collection] : [];
  const current = new Map<string, string>();
  for (const record of records) {
    const id = String(record?.id || '').trim();
    if (id) current.set(id, relationalRecordFingerprint(record));
  }
  if (current.size !== previous.size) return true;
  for (const [id, fingerprint] of current) {
    if (previous.get(id) !== fingerprint) return true;
  }
  return false;
}

function getChangedRelationalRecords(
  db: any,
  collection: typeof RELATIONAL_COLLECTIONS[number],
  previousSignatures: RelationalSnapshotSignatures | null
): any[] {
  const records = Array.isArray(db?.[collection]) ? db[collection] : [];
  const previous = previousSignatures?.get(collection);
  if (!previous) return records;
  return records.filter((record: any) => {
    const id = String(record?.id || '').trim();
    return !id || previous.get(id) !== relationalRecordFingerprint(record);
  });
}

/** Recover legacy order deletions recorded in the durable audit snapshot. */
export function collectDeletedOrderIdsFromAuditLogs(auditLogs: any[]): Set<string> {
  const deletedIds = new Set<string>();
  for (const entry of Array.isArray(auditLogs) ? auditLogs : []) {
    const details = String(entry?.details || '');
    const match = details.match(/Deleted Order #([^\s(]+)/i);
    if (match?.[1]) deletedIds.add(match[1].trim());
  }
  return deletedIds;
}

export function resetMySQLPool() {
  if (pool) {
    try {
      pool.end().catch(() => {});
    } catch (e) {}
  }
  pool = null;
  lastFailedAttempt = 0;
  lastFailedRetryCooldownMs = RETRY_COOLDOWN_MS;
  lastErrorMsg = null;
  lastAccessDeniedIp = null;
}

export function getMySQLConfig(): MySQLConfig {
  const config = loadPersistentMySQLConfig();
  return {
    host: (config.host || '').trim(),
    user: (config.user || '').trim(),
    password: config.password || '',
    database: (config.database || '').trim(),
    port: Number(config.port) || 0
  };
}

export function getDashboardAlertAcknowledgementSettingKey(eventId: unknown, userId: unknown): string {
  const normalizedEventId = String(eventId || '').trim();
  const normalizedUserId = String(userId || '').trim();
  const digest = createHash('sha256').update(JSON.stringify([normalizedEventId, normalizedUserId])).digest('hex');
  return `dashboard_alert_ack:${digest}`;
}

/** Read durable per-user acknowledgements even when the process snapshot is stale. */
export async function loadDashboardAlertAcknowledgementsInSql(eventIds: string[], userId: string): Promise<Set<string> | null> {
  if (!isMySQLConfigured()) return null;
  const ids = Array.from(new Set(eventIds.map(id => String(id || '').trim()).filter(Boolean)));
  if (!ids.length || !userId) return new Set();
  const pool = await initMySQLPool();
  if (!pool) throw new Error('Alert acknowledgement storage is unavailable.');
  const found = new Set<string>();
  for (let offset = 0; offset < ids.length; offset += 200) {
    const batch = ids.slice(offset, offset + 200);
    const keys = batch.map(id => getDashboardAlertAcknowledgementSettingKey(id, userId));
    const [rows]: any = await pool.execute(
      `SELECT setting_key FROM settings WHERE setting_key IN (${keys.map(() => '?').join(', ')})`, keys
    );
    const present = new Set((rows || []).map((row: any) => String(row.setting_key)));
    batch.forEach((id, index) => { if (present.has(keys[index])) found.add(id); });
  }
  return found;
}

/** Resolve an alert event to the authenticated recipient's durable notification. */
export async function loadBlockingNotificationForEventInSql(eventId: string, userId: string, role: string): Promise<any | null> {
  if (!isSnapshotDomainCutoverEnabled() || !eventId || !userId || !role) return null;
  const pool = await initMySQLPool();
  if (!pool) throw new Error('Notification storage is unavailable.');
  const [rows]: any = await pool.execute(
    `SELECT data_json FROM notifications
     WHERE recipient_id = ? AND (recipient_role = 'ALL' OR recipient_role = ?)
       AND JSON_VALID(data_json)
       AND (id = ? OR JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.eventId')) = ?
         OR JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.alertId')) = ?)
     ORDER BY created_at DESC LIMIT 1`, [userId, role.toUpperCase(), eventId, eventId, eventId]
  );
  if (!Array.isArray(rows) || !rows.length) return null;
  const record = JSON.parse(String(rows[0].data_json || 'null'));
  if (!record || String(record.recipientId) !== userId ||
      !['ORDER_MODIFIED', 'ORDER_CANCELLED', 'ORDER_CANCELLATION_REQUESTED'].includes(String(record.eventType))) return null;
  return record;
}

export async function persistDashboardAlertAcknowledgementsInSql(
  eventIds: string[],
  userId: string,
  acknowledgedAt: string
): Promise<boolean | null> {
  if (!isMySQLConfigured()) return null;
  const normalizedUserId = String(userId || '').trim();
  const normalizedEventIds = Array.from(new Set((eventIds || []).map(value => String(value || '').trim()).filter(Boolean)));
  if (!normalizedUserId || !normalizedEventIds.length) return false;

  const currentPool = await initMySQLPool();
  if (!currentPool) return false;
  const rows = normalizedEventIds.map(eventId => [
    getDashboardAlertAcknowledgementSettingKey(eventId, normalizedUserId),
    JSON.stringify({ eventId, userId: normalizedUserId, acknowledgedAt })
  ]);
  const values = rows.flat();
  const placeholders = rows.map(() => '(?, ?)').join(', ');
  try {
    await currentPool.execute(
      `INSERT INTO settings (setting_key, setting_value) VALUES ${placeholders}
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      values
    );
    return true;
  } catch (error) {
    console.error('[Hostinger MySQL] Durable alert acknowledgement write failed:', error);
    return false;
  }
}

export function isMySQLConfigured(): boolean {
  const config = getMySQLConfig();
  return Boolean(
    config.host &&
    config.user &&
    config.password &&
    config.database &&
    Number.isInteger(config.port) &&
    config.port! > 0 &&
    config.port! <= 65535
  );
}

export function isOrdersSchemaMigrationEnabled(value: unknown = process.env.HOC_ENABLE_ORDERS_SCHEMA_MIGRATION): boolean {
  return ['true', '1'].includes(String(value ?? '').trim().toLowerCase());
}

const ORDER_ITEM_TOMBSTONES_CREATE_SQL = `CREATE TABLE IF NOT EXISTS order_item_tombstones (
  item_id VARCHAR(255) NOT NULL PRIMARY KEY,
  order_id VARCHAR(255) NOT NULL,
  deleted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_by VARCHAR(255) NOT NULL DEFAULT 'system',
  INDEX idx_order_item_tombstones_order_id (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const ORDER_WRITE_IDEMPOTENCY_CREATE_SQL = `CREATE TABLE IF NOT EXISTS order_write_idempotency (
  request_key VARCHAR(255) NOT NULL,
  operation_scope VARCHAR(120) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  response_status SMALLINT UNSIGNED NULL,
  response_json LONGTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (request_key, operation_scope),
  INDEX idx_order_write_idempotency_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

export type OrdersSqlSchemaConnection = {
  query: (sql: string, values?: any[]) => Promise<any>;
  execute: (sql: string, values?: any[]) => Promise<any>;
};

export async function getOrdersSqlSchemaMigrationPlan(connection: OrdersSqlSchemaConnection): Promise<string[]> {
  const [columns]: any = await connection.execute(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'version' LIMIT 1"
  );
  const [idempotencyTables]: any = await connection.execute(
    "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_write_idempotency' LIMIT 1"
  );
  const [tombstoneTables]: any = await connection.execute(
    "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_item_tombstones' LIMIT 1"
  );
  const statements: string[] = [];
  if (!Array.isArray(columns) || columns.length === 0) statements.push('ALTER TABLE orders ADD COLUMN version INT NOT NULL DEFAULT 1');
  if (!Array.isArray(idempotencyTables) || idempotencyTables.length === 0) statements.push(ORDER_WRITE_IDEMPOTENCY_CREATE_SQL);
  if (!Array.isArray(tombstoneTables) || tombstoneTables.length === 0) {
    statements.push(ORDER_ITEM_TOMBSTONES_CREATE_SQL);
    return statements;
  }

  const [tombstoneColumns]: any = await connection.execute(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_item_tombstones' AND COLUMN_NAME IN ('item_id', 'id')"
  );
  const columnNames = new Set((Array.isArray(tombstoneColumns) ? tombstoneColumns : []).map((row: any) => String(row.COLUMN_NAME || '').toLowerCase()));
  if (!columnNames.has('item_id')) {
    statements.push('ALTER TABLE order_item_tombstones ADD COLUMN item_id VARCHAR(255) NULL');
    if (columnNames.has('id')) {
      statements.push('UPDATE order_item_tombstones SET item_id = id WHERE item_id IS NULL AND id IS NOT NULL');
    }
  } else if (columnNames.has('id')) {
    const [missingValues]: any = await connection.execute(
      'SELECT COUNT(*) AS missing_count FROM order_item_tombstones WHERE item_id IS NULL AND id IS NOT NULL'
    );
    if (Number(missingValues?.[0]?.missing_count || 0) > 0) {
      statements.push('UPDATE order_item_tombstones SET item_id = id WHERE item_id IS NULL AND id IS NOT NULL');
    }
  }
  return statements;
}

export async function applyOrdersSqlSchemaMigration(connection: OrdersSqlSchemaConnection): Promise<{ appliedStatements: string[]; alreadyPresent: boolean }> {
  const statements = await getOrdersSqlSchemaMigrationPlan(connection);
  for (const statement of statements) await connection.query(statement);
  return { appliedStatements: statements, alreadyPresent: statements.length === 0 };
}

export async function withMySQLSchemaMigrationConnection<T>(operation: (connection: Awaited<ReturnType<typeof mysql.createConnection>>) => Promise<T>): Promise<T> {
  const config = getMySQLConfig();
  if (!isMySQLConfigured()) throw new Error('MySQL configuration is incomplete; schema migration access is unavailable.');
  const connection = await mysql.createConnection({
    host: config.host, user: config.user, password: config.password, database: config.database,
    port: config.port, connectTimeout: 5000, enableKeepAlive: true, keepAliveInitialDelay: 10000,
    multipleStatements: false
  });
  try { return await operation(connection); }
  finally { await connection.end(); }
}

/**
 * Opens a dedicated DDL-free connection for strictly read-only maintenance commands.
 * The next transaction is marked READ ONLY by MySQL before user queries run.
 */
export async function withReadOnlyMySQLConnection<T>(
  operation: (connection: Awaited<ReturnType<typeof mysql.createConnection>>) => Promise<T>
): Promise<T> {
  const config = getMySQLConfig();
  if (!isMySQLConfigured()) {
    throw new Error('MySQL configuration is incomplete; read-only SQL access is unavailable.');
  }

  const connection = await mysql.createConnection({
    host: config.host,
    user: config.user,
    password: config.password,
    database: config.database,
    port: config.port,
    connectTimeout: 5000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    multipleStatements: false
  });

  try {
    await connection.query('SET TRANSACTION READ ONLY');
    await connection.beginTransaction();
    const result = await operation(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try { await connection.rollback(); } catch {}
    throw error;
  } finally {
    await connection.end();
  }
}

// Live Connection Test for Admin Panel
export async function testMySQLConnection(customConfig?: Partial<PersistentMySQLConfig>): Promise<{
  success: boolean;
  latencyMs?: number;
  message: string;
  error?: string;
  accessDeniedIp?: string | null;
  database?: string;
  hostTested?: string;
  port?: number;
  tables?: string[];
  productCount?: number;
}> {
  const cfg = {
    host: String(customConfig?.host || '').trim(),
    user: String(customConfig?.user || '').trim(),
    password: String(customConfig?.password || ''),
    database: String(customConfig?.database || '').trim(),
    port: Number(customConfig?.port) || 0
  };

  if (!cfg.host || !cfg.user || !cfg.password || !cfg.database || !Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535) {
    return {
      success: false,
      message: 'Enter the host, port, username, password, and database explicitly.',
      error: 'MYSQL_CONFIG_INCOMPLETE',
      database: cfg.database || undefined,
      hostTested: cfg.host || undefined,
      port: cfg.port || undefined
    };
  }

  const startTime = Date.now();
  let testPool: mysql.Pool | null = null;
  try {
    testPool = mysql.createPool({
      host: cfg.host,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
      port: cfg.port,
      waitForConnections: false,
      connectionLimit: 1,
      connectTimeout: 5000,
    });

    const conn = await testPool.getConnection();
    const [rows] = await conn.query('SHOW TABLES;');
    const latency = Date.now() - startTime;

    let productCount = 0;
    try {
      const [pRows]: any = await conn.query('SELECT COUNT(*) as cnt FROM products;');
      if (Array.isArray(pRows) && pRows[0]) {
        productCount = Number(pRows[0].cnt) || 0;
      }
    } catch (error) {
      console.warn('[Hostinger MySQL] Optional product-count verification query failed:', error);
    }

    conn.release();
    await testPool.end();

    const tableNames = Array.isArray(rows) ? rows.map((r: any) => Object.values(r)[0] as string) : [];

    return {
      success: true,
      latencyMs: latency,
      message: `Successfully connected to Hostinger MySQL (${cfg.host}:${cfg.port}) in ${latency}ms! Found ${tableNames.length} tables, ${productCount} products.`,
      database: cfg.database,
      hostTested: cfg.host,
      port: cfg.port,
      tables: tableNames,
      productCount
    };
  } catch (err: any) {
    if (testPool) {
      testPool.end().catch(() => {});
    }
    const msg = err?.message || String(err);
    // MySQL's @'host' text alone does not prove a whitelist issue; errors can
    // also reflect credentials or a server-side fallback address.
    return {
      success: false,
      message: `Connection failed for the configured MySQL host: ${msg}`,
      error: msg,
      accessDeniedIp: null,
      database: cfg.database,
      hostTested: cfg.host,
      port: cfg.port
    };
  }
}

let mysqlPoolInitialization: Promise<mysql.Pool | null> | null = null;

/**
 * Read the next sequence while the caller holds the order workflow lock.
 * The counter is advanced with the order inside the Orders SQL transaction, so
 * failed validation or persistence does not consume a number.
 */
export async function getNextEnterpriseOrderSequence(): Promise<number | null> {
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;
  const [rows]: any = await currentPool.execute(
    `SELECT GREATEST(
       COALESCE((SELECT CAST(v AS UNSIGNED) FROM hoc_kv_store WHERE k = ?), 0),
       COALESCE(MAX(CAST(SUBSTRING_INDEX(id, '_', -1) AS UNSIGNED)), 0)
     ) + 1 AS next_sequence
       FROM orders WHERE id LIKE 'OD%'`,
    ['hoc_order_id_sequence']
  );
  const sequence = Number(rows?.[0]?.next_sequence);
  if (!Number.isSafeInteger(sequence) || sequence <= 0) {
    throw new Error('MySQL returned an invalid next enterprise order sequence.');
  }
  return sequence;
}

/**
 * Atomically reserve the next enterprise order sequence for legacy non-cutover writes.
 * The SQL orders table is consulted so an old counter cannot reuse an existing suffix.
 */
export async function allocateEnterpriseOrderSequence(minimumSequence = 0): Promise<number | null> {
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;
  const minimum = Number.isSafeInteger(Number(minimumSequence)) && Number(minimumSequence) > 0
    ? Number(minimumSequence)
    : 0;
  const key = 'hoc_order_id_sequence';
  const connection = await currentPool.getConnection();
  try {
    await connection.execute(
      `INSERT INTO hoc_kv_store (k, v)
       SELECT ?, CAST(LAST_INSERT_ID(GREATEST(COALESCE(MAX(CAST(SUBSTRING_INDEX(id, '_', -1) AS UNSIGNED)), 0), ?) + 1) AS CHAR)
         FROM orders
        WHERE id LIKE 'OD%'
       ON DUPLICATE KEY UPDATE
         v = CAST(LAST_INSERT_ID(GREATEST(CAST(v AS UNSIGNED) + 1, CAST(VALUES(v) AS UNSIGNED))) AS CHAR)`,
      [key, minimum]
    );
    const [rows]: any = await connection.execute('SELECT LAST_INSERT_ID() AS allocated');
    const allocated = Number(rows?.[0]?.allocated);
    if (!Number.isSafeInteger(allocated) || allocated <= 0) {
      throw new Error('MySQL returned an invalid enterprise order sequence.');
    }
    return allocated;
  } finally {
    connection.release();
  }
}

/**
 * Serializes all order-affecting API writes across Hostinger Node processes.
 * The dedicated pooled connection keeps the MariaDB advisory lock held until the
 * request confirms its SQL persistence and releases it from the response hook.
 */
export async function acquireOrderWorkflowWriteLock(
  timeoutSeconds = 45
): Promise<(() => Promise<void>) | null> {
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;
  const connection = await currentPool.getConnection();
  const lockName = 'hoc_order_workflow_write_v1';
  try {
    const [rows]: any = await connection.execute(
      'SELECT GET_LOCK(?, ?) AS acquired',
      [lockName, Math.max(1, Math.min(60, Math.floor(timeoutSeconds)))]
    );
    if (Number(rows?.[0]?.acquired) !== 1) {
      connection.release();
      return null;
    }

    let released = false;
    return async () => {
      if (released) return;
      released = true;
      try {
        await connection.execute('SELECT RELEASE_LOCK(?)', [lockName]);
      } finally {
        connection.release();
      }
    };
  } catch (error) {
    connection.release();
    throw error;
  }
}

export function initMySQLPool(force = false): Promise<mysql.Pool | null> {
  if (pool) {
    if ((pool as any)._closed) pool = null;
    else return Promise.resolve(pool);
  }
  if (mysqlPoolInitialization) return mysqlPoolInitialization;
  const attempt = createMySQLPool(force);
  let trackedAttempt: Promise<mysql.Pool | null>;
  trackedAttempt = attempt.finally(() => {
    if (mysqlPoolInitialization === trackedAttempt) mysqlPoolInitialization = null;
  });
  mysqlPoolInitialization = trackedAttempt;
  return trackedAttempt;
}

async function createMySQLPool(force = false): Promise<mysql.Pool | null> {
  if (pool) {
    if ((pool as any)._closed) {
      pool = null;
    } else {
      return pool;
    }
  }

  if (!force && Date.now() - lastFailedAttempt < lastFailedRetryCooldownMs) {
    return null;
  }

  const config = getMySQLConfig();
  if (!isMySQLConfigured()) {
    lastErrorMsg = 'MySQL configuration is incomplete; enter explicit database connection values.';
    console.log('[Hostinger MySQL] Explicit MySQL configuration is incomplete.');
    return null;
  }

  const targetHost = String(config.host).trim();
  let tempPool: mysql.Pool | null = null;
  let initializationConnection: any = null;
  {

    try {
      tempPool = mysql.createPool({
        host: targetHost,
        user: config.user,
        password: config.password,
        database: config.database,
        port: config.port,
        waitForConnections: true,
        connectionLimit: 5,
        maxIdle: 5,
        queueLimit: 0,
        connectTimeout: 4000,
        enableKeepAlive: true,
        keepAliveInitialDelay: 10000,
      });

      // Verify connection and setup comprehensive MySQL schema
      initializationConnection = await tempPool.getConnection();
      const connection = initializationConnection;
      console.log(`[Hostinger MySQL] Successfully connected to Hostinger MySQL Database "${config.database}" at ${targetHost}:${config.port}`);
      lastFailedAttempt = 0;
      
      // Auto-create all required database tables on server startup
      await connection.query(`
        CREATE TABLE IF NOT EXISTS hoc_kv_store (
          k VARCHAR(255) PRIMARY KEY,
          v LONGTEXT NOT NULL,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS products (
        id VARCHAR(255) PRIMARY KEY,
        model_number VARCHAR(255),
        name VARCHAR(255),
        category_id VARCHAR(255),
        category_name VARCHAR(255),
        wattage VARCHAR(100),
        price DECIMAL(12,2) DEFAULT 0,
        status VARCHAR(50) DEFAULT 'active',
        main_image TEXT,
        data_json LONGTEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255),
        slug VARCHAR(255),
        description TEXT,
        data_json LONGTEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id VARCHAR(255) PRIMARY KEY,
        customer_id VARCHAR(255),
        sales_rep_id VARCHAR(255) NOT NULL DEFAULT '',
        reference_mobile VARCHAR(10) NOT NULL DEFAULT '',
        shop_name VARCHAR(255),
        mobile VARCHAR(100),
        status VARCHAR(100),
        order_status VARCHAR(100) NOT NULL DEFAULT 'PENDING',
        terminal_at DATETIME NULL,
        archived_at DATETIME NULL,
        total_amount DECIMAL(12,2) DEFAULT 0,
        total_items INT DEFAULT 0,
        data_json LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_orders_status_created (order_status, created_at, id),
        INDEX idx_orders_terminal_at (terminal_at, id),
        INDEX idx_orders_archived (archived_at),
        INDEX idx_orders_customer_created (customer_id, created_at, id),
        INDEX idx_orders_sales_rep_created (sales_rep_id, created_at, id),
        INDEX idx_orders_reference_mobile_created (reference_mobile, created_at, id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Upgrade existing installations without assuming the orders table is new.
    for (const [column, definition] of [
      ['order_status', "VARCHAR(100) NOT NULL DEFAULT 'PENDING'"],
      ['terminal_at', 'DATETIME NULL'],
      ['archived_at', 'DATETIME NULL'],
      ['sales_rep_id', "VARCHAR(255) NOT NULL DEFAULT ''"],
      ['reference_mobile', "VARCHAR(10) NOT NULL DEFAULT ''"]
    ] as const) {
      const [columnRows]: any = await connection.execute(
        'SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1',
        ['orders', column]
      );
      if (!Array.isArray(columnRows) || columnRows.length === 0) {
        await connection.query(`ALTER TABLE orders ADD COLUMN ${column} ${definition}`);
      }
    }
    for (const [indexName, indexSql] of [
      ['idx_orders_status_created', 'CREATE INDEX idx_orders_status_created ON orders (order_status, created_at, id)'],
      ['idx_orders_terminal_at', 'CREATE INDEX idx_orders_terminal_at ON orders (terminal_at, id)'],
      ['idx_orders_archived', 'CREATE INDEX idx_orders_archived ON orders (archived_at)'],
      ['idx_orders_customer_created', 'CREATE INDEX idx_orders_customer_created ON orders (customer_id, created_at, id)'],
      ['idx_orders_sales_rep_created', 'CREATE INDEX idx_orders_sales_rep_created ON orders (sales_rep_id, created_at, id)'],
      ['idx_orders_reference_mobile_created', 'CREATE INDEX idx_orders_reference_mobile_created ON orders (reference_mobile, created_at, id)']
    ] as const) {
      const [indexRows]: any = await connection.execute(
        'SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1',
        ['orders', indexName]
      );
      if (!Array.isArray(indexRows) || indexRows.length === 0) {
        await connection.query(indexSql);
      }
    }

    await connection.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        id VARCHAR(255) PRIMARY KEY,
        order_id VARCHAR(255),
        product_id VARCHAR(255),
        model_number VARCHAR(255),
        item_name VARCHAR(255),
        quantity INT DEFAULT 1,
        unit_price DECIMAL(12,2) DEFAULT 0,
        wattage VARCHAR(100),
        data_json LONGTEXT,
        INDEX idx_order (order_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS enquiries (
        id VARCHAR(255) PRIMARY KEY,
        customer_name VARCHAR(255),
        mobile VARCHAR(100),
        email VARCHAR(255),
        shop_name VARCHAR(255),
        status VARCHAR(50) DEFAULT 'new',
        data_json LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    await connection.query(`
      CREATE TABLE IF NOT EXISTS enquiry_entries (
        enquiry_id VARCHAR(255) NOT NULL,
        entry_type VARCHAR(32) NOT NULL,
        entry_position INT UNSIGNED NOT NULL,
        data_json LONGTEXT NOT NULL,
        PRIMARY KEY (enquiry_id, entry_type, entry_position),
        INDEX idx_enquiry_entries_type_position (entry_type, entry_position, enquiry_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS crm_calls (
        id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL DEFAULT '',
        customer_id VARCHAR(255) NOT NULL DEFAULT '',
        created_at DATETIME NULL,
        data_json LONGTEXT NOT NULL,
        INDEX idx_crm_calls_user_created (user_id, created_at, id),
        INDEX idx_crm_calls_customer_created (customer_id, created_at, id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    await connection.query(`
      CREATE TABLE IF NOT EXISTS crm_visits (
        id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL DEFAULT '',
        customer_id VARCHAR(255) NOT NULL DEFAULT '',
        created_at DATETIME NULL,
        data_json LONGTEXT NOT NULL,
        INDEX idx_crm_visits_user_created (user_id, created_at, id),
        INDEX idx_crm_visits_customer_created (customer_id, created_at, id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    await connection.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id VARCHAR(255) PRIMARY KEY,
        recipient_id VARCHAR(255) NOT NULL DEFAULT '',
        recipient_role VARCHAR(100) NOT NULL DEFAULT 'ALL',
        created_at DATETIME NULL,
        data_json LONGTEXT NOT NULL,
        INDEX idx_notifications_recipient_created (recipient_id, recipient_role, created_at, id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    for (const table of ['crm_contacts', 'crm_prospects', 'crm_opportunities', 'crm_followups', 'crm_targets']) {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS ${table} (
          id VARCHAR(255) PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL DEFAULT '',
          customer_id VARCHAR(255) NOT NULL DEFAULT '',
          created_at DATETIME NULL,
          data_json LONGTEXT NOT NULL,
          INDEX idx_${table}_user_created (user_id, created_at, id),
          INDEX idx_${table}_customer_created (customer_id, created_at, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
    }
    for (const [, table] of AUXILIARY_DOMAIN_TABLES) {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS ${table} (
          id VARCHAR(255) PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL DEFAULT '',
          customer_id VARCHAR(255) NOT NULL DEFAULT '',
          created_at DATETIME NULL,
          data_json LONGTEXT NOT NULL,
          INDEX idx_${table}_user_created (user_id, created_at, id),
          INDEX idx_${table}_customer_created (customer_id, created_at, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
    }

    await connection.query(`
      CREATE TABLE IF NOT EXISTS members (
        id VARCHAR(255) PRIMARY KEY,
        member_id VARCHAR(255),
        name VARCHAR(255),
        role VARCHAR(100),
        mobile VARCHAR(100),
        email VARCHAR(255),
        status VARCHAR(50) DEFAULT 'ACTIVE',
        data_json LONGTEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS customers (
        id VARCHAR(255) PRIMARY KEY,
        shop_name VARCHAR(255),
        owner_name VARCHAR(255),
        mobile VARCHAR(100),
        email VARCHAR(255),
        status VARCHAR(50) DEFAULT 'pending',
        data_json LONGTEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS settings (
        setting_key VARCHAR(255) PRIMARY KEY,
        setting_value LONGTEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS admin_audit_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        admin_user VARCHAR(255),
        action_type VARCHAR(255),
        entity_type VARCHAR(255),
        entity_id VARCHAR(255),
        details LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS deleted_records (
        id VARCHAR(255) PRIMARY KEY,
        entity_type VARCHAR(50) NOT NULL,
        deleted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        deleted_by VARCHAR(255) DEFAULT 'admin'
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Additive HOC Lighting Simulator schema. Existing catalogue, CRM and order
    // tables are intentionally untouched by this feature migration.
    await connection.query(`
      CREATE TABLE IF NOT EXISTS hoc_lighting_simulators (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        description TEXT NOT NULL,
        button_names LONGTEXT NOT NULL,
        click_sound TINYINT(1) NOT NULL DEFAULT 0,
        is_published TINYINT(1) NOT NULL DEFAULT 0,
        is_archived TINYINT(1) NOT NULL DEFAULT 0,
        display_order INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_hoc_simulator_visible (is_published, is_archived, display_order)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS hoc_lighting_simulator_scenes (
        simulator_id VARCHAR(36) NOT NULL,
        scene_number TINYINT UNSIGNED NOT NULL,
        track_on TINYINT(1) NOT NULL,
        cob_on TINYINT(1) NOT NULL,
        strip_on TINYINT(1) NOT NULL,
        image_url TEXT,
        image_mime VARCHAR(32),
        image_width INT UNSIGNED,
        image_height INT UNSIGNED,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (simulator_id, scene_number),
        INDEX idx_hoc_simulator_scene_number (scene_number)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS hoc_lighting_simulator_settings (
        setting_key VARCHAR(64) PRIMARY KEY,
        setting_value VARCHAR(255) NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    await connection.query(
      `INSERT IGNORE INTO hoc_lighting_simulator_settings (setting_key, setting_value) VALUES ('master_visible', '0')`
    );

    await connection.query(`
      CREATE TABLE IF NOT EXISTS hoc_order_item_suggestions (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        supply_type VARCHAR(64) NOT NULL,
        suggestion_value VARCHAR(255) NOT NULL,
        normalized_value VARCHAR(255) NOT NULL,
        tax_percentage TINYINT UNSIGNED NOT NULL DEFAULT 18,
        source VARCHAR(24) NOT NULL DEFAULT 'manual',
        created_by VARCHAR(255) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_hoc_order_suggestion_type_value (supply_type, normalized_value),
        INDEX idx_hoc_order_suggestion_search (supply_type, normalized_value)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    const [supplyTypeColumnRows]: any = await connection.execute("SHOW COLUMNS FROM hoc_order_item_suggestions LIKE 'supply_type'");
    if (supplyTypeColumnRows.length && !String(supplyTypeColumnRows[0].Type || '').toLowerCase().includes('varchar(64)')) {
      await connection.query('ALTER TABLE hoc_order_item_suggestions MODIFY supply_type VARCHAR(64) NOT NULL');
    }
    const [taxColumnRows]: any = await connection.execute("SHOW COLUMNS FROM hoc_order_item_suggestions LIKE 'tax_percentage'");
    if (!taxColumnRows.length) {
      await connection.query('ALTER TABLE hoc_order_item_suggestions ADD COLUMN tax_percentage TINYINT UNSIGNED NOT NULL DEFAULT 18');
    }
    const [parentHousingColumn]: any = await connection.execute("SHOW COLUMNS FROM hoc_order_item_suggestions LIKE 'parent_housing_id'");
    if (!parentHousingColumn.length) await connection.query('ALTER TABLE hoc_order_item_suggestions ADD COLUMN parent_housing_id BIGINT UNSIGNED NULL');
    const [customFieldsColumn]: any = await connection.execute("SHOW COLUMNS FROM hoc_order_item_suggestions LIKE 'custom_fields_json'");
    if (!customFieldsColumn.length) await connection.query('ALTER TABLE hoc_order_item_suggestions ADD COLUMN custom_fields_json LONGTEXT NULL');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS hoc_order_item_suggestion_supply_types (
        supply_type VARCHAR(64) NOT NULL PRIMARY KEY,
        position INT UNSIGNED NOT NULL DEFAULT 1000,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    const [supplyTypeCountRows]: any = await connection.execute('SELECT COUNT(*) AS total FROM hoc_order_item_suggestion_supply_types');
    if (Number(supplyTypeCountRows[0]?.total || 0) === 0) {
      for (const [position, supplyType] of ORDER_SUGGESTION_CATEGORIES.entries()) {
        await connection.execute('INSERT IGNORE INTO hoc_order_item_suggestion_supply_types (supply_type, position) VALUES (?, ?)', [supplyType, position]);
      }
    }

    await connection.query(`
      CREATE TABLE IF NOT EXISTS hoc_order_item_suggestion_columns (
        column_key VARCHAR(64) NOT NULL PRIMARY KEY,
        label VARCHAR(120) NOT NULL,
        position INT UNSIGNED NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);


    await connection.query(`
      CREATE TABLE IF NOT EXISTS hoc_order_item_suggestion_imports (
        import_key VARCHAR(100) NOT NULL PRIMARY KEY,
        imported_count INT UNSIGNED NOT NULL DEFAULT 0,
        imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);



    // The column default covers legacy rows when it is added. Existing saved
    // rates must survive deploys, including databases with no backfill marker.

    // Migrations below are schema-only, versioned, and safe to retry. Data
    // backfills intentionally run as explicit resumable jobs, never on startup.
    await connection.query(`
      CREATE TABLE IF NOT EXISTS hoc_schema_migrations (
        version INT UNSIGNED NOT NULL PRIMARY KEY,
        name VARCHAR(160) NOT NULL,
        checksum CHAR(64) NOT NULL,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await connection.query(`
      CREATE TABLE IF NOT EXISTS hoc_migration_checkpoints (
        migration_key VARCHAR(120) NOT NULL PRIMARY KEY,
        checkpoint_value VARCHAR(255) NOT NULL DEFAULT '',
        status VARCHAR(24) NOT NULL DEFAULT 'pending',
        processed_count BIGINT UNSIGNED NOT NULL DEFAULT 0,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    const [lockRows]: any = await connection.query("SELECT GET_LOCK('hoc_schema_migrations', 10) AS acquired");
    if (Number(lockRows?.[0]?.acquired) !== 1) throw new Error('Could not acquire the schema migration lock.');
    try {
      const orderSchemaMigrationEnabled = isOrdersSchemaMigrationEnabled();
      const migrations: Array<{
        version: number;
        name: string;
        statements: readonly (readonly [string, string, string])[];
        columns: readonly (readonly [string, string, string])[];
        tables: readonly string[];
      }> = [{
        version: 1,
        name: 'add_domain_list_filter_indexes',
        statements: [
          ['members', 'idx_members_role_status', 'CREATE INDEX idx_members_role_status ON members (role, status, id)'],
          ['customers', 'idx_customers_status_mobile', 'CREATE INDEX idx_customers_status_mobile ON customers (status, mobile, id)'],
          ['enquiries', 'idx_enquiries_status_created', 'CREATE INDEX idx_enquiries_status_created ON enquiries (status, created_at, id)']
        ],
        columns: [],
        tables: []
      }];
      if (orderSchemaMigrationEnabled) {
        migrations.push({
          version: 2,
          name: 'add_orders_version_and_write_idempotency',
          statements: [],
          columns: [['orders', 'version', 'INT NOT NULL DEFAULT 1']],
          tables: [`
            CREATE TABLE IF NOT EXISTS order_write_idempotency (
              request_key VARCHAR(255) NOT NULL,
              operation_scope VARCHAR(120) NOT NULL,
              request_hash CHAR(64) NOT NULL,
              response_status SMALLINT UNSIGNED NULL,
              response_json LONGTEXT NULL,
              created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
              updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (request_key, operation_scope),
              INDEX idx_order_write_idempotency_created (created_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
          `]
        });
      }
      if (orderSchemaMigrationEnabled) {
        migrations.push({
          version: 3,
          name: 'add_order_item_tombstones',
          statements: [],
          columns: [],
          tables: [ORDER_ITEM_TOMBSTONES_CREATE_SQL]
        });
      }
      if (orderSchemaMigrationEnabled) {
        migrations.push({
          version: 4,
          name: 'add_order_item_tombstone_item_id',
          statements: [],
          columns: [['order_item_tombstones', 'item_id', 'VARCHAR(255) NULL']],
          tables: []
        });
      }
      for (const migration of migrations) {
        const checksumInput = [
          ...migration.statements.map((entry) => entry[2]),
          ...migration.columns.map(([table, column, definition]) => `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`),
          ...migration.tables
        ].join('\n');
        const checksum = createHash('sha256').update(checksumInput).digest('hex');
        const [appliedRows]: any = await connection.execute('SELECT checksum FROM hoc_schema_migrations WHERE version = ?', [migration.version]);
        if (appliedRows.length && String(appliedRows[0].checksum) !== checksum) {
          throw new Error(`Migration ${migration.version} checksum does not match the applied migration.`);
        }
        for (const [tableName, indexName, createSql] of migration.statements) {
          const [indexRows]: any = await connection.execute(
            'SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1',
            [tableName, indexName]
          );
          if (!indexRows.length) await connection.query(createSql);
        }
        for (const [tableName, columnName, definition] of migration.columns) {
          const [columnRows]: any = await connection.execute(
            'SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1',
            [tableName, columnName]
          );
          if (!Array.isArray(columnRows) || columnRows.length === 0) {
            await connection.query(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
          }
        }
        for (const createSql of migration.tables) await connection.query(createSql);
        if (!appliedRows.length) {
          await connection.execute('INSERT INTO hoc_schema_migrations (version, name, checksum) VALUES (?, ?, ?)', [migration.version, migration.name, checksum]);
        }
      }
      if (orderSchemaMigrationEnabled) await applyOrdersSqlSchemaMigration(connection);
      const [ordersVersionRows]: any = await connection.execute(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'version' LIMIT 1"
      );
      const [idempotencyTableRows]: any = await connection.execute(
        "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_write_idempotency' LIMIT 1"
      );
      const [orderItemTombstoneRows]: any = await connection.execute(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_item_tombstones' AND COLUMN_NAME = 'item_id' LIMIT 1"
      );
      ordersSqlSchemaReady = Array.isArray(ordersVersionRows) && ordersVersionRows.length > 0 &&
        Array.isArray(idempotencyTableRows) && idempotencyTableRows.length > 0 &&
        Array.isArray(orderItemTombstoneRows) && orderItemTombstoneRows.length > 0;
    } finally {
      await connection.query("SELECT RELEASE_LOCK('hoc_schema_migrations')");
    }
    
      connection.release();
      initializationConnection = null;
      pool = tempPool;
      lastErrorMsg = null;
      lastAccessDeniedIp = null;
      return pool;
    } catch (error: any) {
      if (initializationConnection) {
        try { initializationConnection.release(); } catch {}
        initializationConnection = null;
      }
      if (tempPool) {
        try { await tempPool.end(); } catch {}
      }
      const code = error?.code || '';
      const msg = error?.message || String(error);
      lastErrorMsg = msg;
      lastFailedRetryCooldownMs = getMySQLPoolRetryCooldownMs(error);
      
      lastAccessDeniedIp = null;

      // Store status info silently for admin UI diagnostics without emitting error strings to stdout/stderr
    }
  }

  console.log('[Hostinger MySQL] Operating in resilient local storage mode. Remote MySQL will auto-connect when available.');
  lastFailedAttempt = Date.now();
  pool = null;
  return null;
}

export function getMySQLStatusInfo() {
  const config = getMySQLConfig();
  return {
    configured: isMySQLConfigured(),
    connected: !!pool,
    database: config.database || null,
    host: config.host || null,
    port: config.port,
    user: config.user || null,
    lastError: lastErrorMsg,
    accessDeniedIp: lastAccessDeniedIp
  };
}

const SUGGESTION_CACHE_TTL_MS = 30_000;
type CachedSuggestion = { value: string; taxPercentage: ItemTaxPercentage; unit: string };
const suggestionListCache = new Map<OrderSuggestionType, { loadedAt: number; values: CachedSuggestion[] }>();

function suggestionSupplyTypeAliases(supplyType: string): string[] {
  return supplyType === 'Extra Item'
    ? ['Extra Item', 'Extra Items', 'Extra', 'Extras', 'Other Item', 'Other Items', 'Other', 'Others', 'Misc', 'Miscellaneous']
    : [supplyType];
}

async function loadSuggestionValuesForSearch(
  currentPool: mysql.Pool,
  supplyType: OrderSuggestionType
): Promise<CachedSuggestion[]> {
  const effectiveType: OrderSuggestionCategory = supplyType === 'SKD' ? 'Housing' : supplyType;
  const cached = suggestionListCache.get(effectiveType);
  if (cached && Date.now() - cached.loadedAt < SUGGESTION_CACHE_TTL_MS) {
    return cached.values;
  }
  const typeAliases = suggestionSupplyTypeAliases(effectiveType);
  const [rows]: any = await currentPool.execute(
    `SELECT suggestion_value, tax_percentage, custom_fields_json
       FROM hoc_order_item_suggestions
      WHERE supply_type IN (${typeAliases.map(() => '?').join(', ')})
      ORDER BY id ASC`,
    typeAliases
  );
  const values: CachedSuggestion[] = rows.map((row: any) => {
    let fields: Record<string, unknown> = {};
    try { fields = row.custom_fields_json ? JSON.parse(String(row.custom_fields_json)) : {}; } catch {}
    const value = String(row.suggestion_value || '');
    return {
      value,
      taxPercentage: parseItemTaxPercentage(row.tax_percentage) ?? getDefaultItemTaxPercentage(value),
      unit: normalizeOrderUnit(fields.__orderUnit, getDefaultOrderUnit(effectiveType, value))
    };
  }).filter((row: CachedSuggestion) => Boolean(row.value));
  suggestionListCache.set(effectiveType, { loadedAt: Date.now(), values });
  return values;
}

export async function searchOrderItemSuggestions(supplyTypeValue: unknown, queryValue: unknown): Promise<CachedSuggestion[]> {
  const supplyType = await resolveOrderItemSuggestionType(supplyTypeValue);
  const query = normalizeOrderSuggestionValue(queryValue);
  if (!supplyType || query.length < 2) return [];
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const rows = await loadSuggestionValuesForSearch(currentPool, supplyType);
  const rowsByValue = new Map(rows.map(row => [normalizeOrderSuggestionValue(row.value), row]));
  return searchSuggestionCandidates(rows.map(row => row.value), queryValue).map(value => ({
    value,
    taxPercentage: rowsByValue.get(normalizeOrderSuggestionValue(value))?.taxPercentage ?? getDefaultItemTaxPercentage(value),
    unit: rowsByValue.get(normalizeOrderSuggestionValue(value))?.unit ?? getDefaultOrderUnit(supplyType, value)
  }));
}

export async function listOrderItemSuggestions(supplyTypeValue: unknown): Promise<Array<{ id: string; supplyType: OrderSuggestionType; value: string; taxPercentage: ItemTaxPercentage; unit: string; parentHousingId?: string; customFields: Record<string, string> }>> {
  const supplyType = await resolveOrderItemSuggestionType(supplyTypeValue);
  if (!supplyType) throw new Error('Invalid suggestion supply type.');
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const typeAliases = suggestionSupplyTypeAliases(supplyType);
  const [rows]: any = await currentPool.execute(
    `SELECT s.id, s.supply_type, s.suggestion_value, s.tax_percentage, s.parent_housing_id, s.custom_fields_json,
            h.suggestion_value AS parent_housing_value
       FROM hoc_order_item_suggestions s
       LEFT JOIN hoc_order_item_suggestions h ON h.id = s.parent_housing_id
      WHERE s.supply_type IN (${typeAliases.map(() => '?').join(', ')})
      ORDER BY s.id ASC`,
    typeAliases
  );
  return rows.map((row: any) => {
    let customFields: Record<string, string> = {};
    try { customFields = row.custom_fields_json ? JSON.parse(String(row.custom_fields_json)) : {}; } catch {}
    const parentHousingValue = String(row.parent_housing_value || customFields.__parentHousingText || '');
    delete customFields.__parentHousingText;
    const unit = normalizeOrderUnit(customFields.__orderUnit, getDefaultOrderUnit(supplyType, row.suggestion_value));
    delete customFields.__orderUnit;
    return {
      id: String(row.id), supplyType, value: String(row.suggestion_value || ''),
      taxPercentage: parseItemTaxPercentage(row.tax_percentage) ?? 18,
      unit,
      ...(row.parent_housing_id ? { parentHousingId: String(row.parent_housing_id) } : {}),
      parentHousingValue,
      customFields
    };
  });
}

export async function updateOrderItemSuggestionRows(
  entries: Array<{ originalId?: unknown; id?: unknown; supplyType: unknown; value: unknown; taxPercentage: unknown; unit?: unknown; parentHousingId?: unknown; customFields?: unknown; parentHousingValue?: unknown; original?: any }>,
  createdBy = ''
): Promise<{ updated: number; created: number }> {
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 1000) throw new Error('Submit between 1 and 1,000 suggestion rows.');
  const normalizedEntries = entries.map(entry => {
    const originalId = String(entry?.originalId ?? '').trim();
    const id = String(entry?.id ?? '').trim();
    const supplyTypeRaw = String(entry?.supplyType ?? '').trim();
    const value = String(entry?.value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
    const supplyType = normalizeOrderSuggestionType(supplyTypeRaw) || normalizeCustomOrderSuggestionCategory(supplyTypeRaw);
    const normalized = normalizeOrderSuggestionValue(value).slice(0, 255);
    if (originalId && !/^\d+$/.test(originalId)) throw new Error('Original suggestion IDs must be whole numbers.');
    if (id && !/^\d+$/.test(id)) throw new Error('Suggestion IDs must be whole numbers or blank for new rows.');
    if (!supplyType || supplyType === 'SKD') throw new Error('Choose one of the configured supply types.');
    if (value.length < 2 || value.length > 255 || !normalized) throw new Error('Suggestion descriptions must be 2–255 characters.');
    const taxPercentage = Number(entry?.taxPercentage);
    if (!Number.isInteger(taxPercentage) || taxPercentage < 0 || taxPercentage > 100) throw new Error('Tax percentage must be a whole percentage.');
    const parentHousingId = String(entry?.parentHousingId ?? '').trim();
    const unit = normalizeOrderUnit(entry?.unit, getDefaultOrderUnit(supplyType, value));
    const parentHousingValue = String(entry?.parentHousingValue ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').slice(0, 255);
    const rawFields = entry?.customFields && typeof entry.customFields === 'object' ? entry.customFields : {};
    const customFields = Object.fromEntries(Object.entries(rawFields).slice(0, 30).map(([key, field]) => [String(key).slice(0, 64), String(field ?? '').slice(0, 500)]));
    if (!originalId && entry?.original) throw new Error('New rows must not include an original record snapshot.');
    if (originalId && !entry?.original) throw new Error('Reload the list before editing saved suggestions.');
    if (originalId && !id) throw new Error('An existing suggestion ID cannot be blank.');
    return { originalId, id, supplyType, value, normalized, taxPercentage, unit, parentHousingId, parentHousingValue, customFields, original: entry?.original };
  });
  const originalIds = normalizedEntries.map(row => row.originalId).filter(Boolean);
  if (new Set(originalIds).size !== originalIds.length) throw new Error('A saved suggestion row was submitted more than once.');
  const targetIds = normalizedEntries.map(row => row.id).filter(Boolean);
  if (new Set(targetIds).size !== targetIds.length) throw new Error('Suggestion IDs must be unique.');
  const valueKeys = normalizedEntries.map(row => row.supplyType + ':' + row.normalized);
  if (new Set(valueKeys).size !== valueKeys.length) throw new Error('Duplicate suggestion text in the same supply type is not allowed.');

  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const connection = await currentPool.getConnection();
  try {
    await connection.beginTransaction();
    const selectedRows: any[] = [];
    if (originalIds.length) {
      const [rows]: any = await connection.execute(
        'SELECT s.id, s.supply_type, s.suggestion_value, s.normalized_value, s.tax_percentage, s.parent_housing_id, s.custom_fields_json, h.suggestion_value AS parent_housing_value FROM hoc_order_item_suggestions s LEFT JOIN hoc_order_item_suggestions h ON h.id = s.parent_housing_id WHERE s.id IN (' + originalIds.map(() => '?').join(', ') + ') FOR UPDATE',
        originalIds
      );
      selectedRows.push(...rows);
      if (selectedRows.length !== originalIds.length) throw new Error('A suggestion row no longer exists. Reload and try again.');
    }
    const byId = new Map(selectedRows.map(row => [String(row.id), row]));
    const originalSet = new Set(originalIds);
    for (const row of normalizedEntries) {
      if (!row.originalId) { if (row.id && originalSet.has(row.id)) throw new Error('A new row cannot reuse an ID from another selected suggestion.'); if (![5, 18].includes(row.taxPercentage)) throw new Error('Tax percentage must be either 5 or 18.'); continue; }
      const current = byId.get(row.originalId);
      if (!current) throw new Error('A suggestion row no longer exists. Reload and try again.');
      const original = row.original || {};
      let currentCustom: Record<string, string> = {};
      try { currentCustom = current.custom_fields_json ? JSON.parse(String(current.custom_fields_json)) : {}; } catch {}
      const currentParentText = String(current.parent_housing_value || currentCustom.__parentHousingText || '');
      const currentType = normalizeOrderSuggestionType(current.supply_type) || normalizeCustomOrderSuggestionCategory(current.supply_type);
      const currentUnit = normalizeOrderUnit(currentCustom.__orderUnit, getDefaultOrderUnit(currentType, current.suggestion_value));
      delete currentCustom.__parentHousingText;
      delete currentCustom.__orderUnit;
      if (String(original.id) !== row.originalId ||
          String(original.value ?? '') !== String(current.suggestion_value ?? '') ||
          Number(original.taxPercentage) !== Number(current.tax_percentage) ||
          normalizeOrderUnit(original.unit, currentUnit) !== currentUnit ||
          String(original.parentHousingId || '') !== String(current.parent_housing_id || '') ||
          String(original.parentHousingValue || '') !== currentParentText ||
          JSON.stringify(original.customFields || {}) !== JSON.stringify(currentCustom)) {
        throw new Error('A suggestion changed after it was loaded. Reload the list before saving.');
      }
      if (row.id !== row.originalId && originalSet.has(row.id)) throw new Error('Changing IDs to another selected row ID is not supported. Save ID changes one row at a time.');
      if (Number(row.taxPercentage) !== Number(current.tax_percentage) && ![5, 18].includes(row.taxPercentage)) {
        throw new Error('Tax percentage must be either 5 or 18.');
      }
    }
    const explicitTargetIds = normalizedEntries.filter(row => row.id && row.id !== row.originalId).map(row => row.id);
    if (explicitTargetIds.length) {
      const [collisions]: any = await connection.execute(
        'SELECT id FROM hoc_order_item_suggestions WHERE id IN (' + explicitTargetIds.map(() => '?').join(', ') + ') AND id NOT IN (' + (originalIds.length ? originalIds.map(() => '?').join(', ') : '0') + ') FOR UPDATE',
        [...explicitTargetIds, ...originalIds]
      );
      if (collisions.length) throw new Error('One or more entered IDs already belong to another suggestion.');
    }
    const housingAliases = suggestionSupplyTypeAliases('Housing');
    const [housingRows]: any = await connection.execute(
      'SELECT id, suggestion_value FROM hoc_order_item_suggestions WHERE supply_type IN (' + housingAliases.map(() => '?').join(', ') + ')',
      housingAliases
    );
    const housingKey = (value: string) => normalizeOrderSuggestionValue(value)
      .replace(/^\s*(finish|housing)\b\s*/i, '')
      .replace(/\b(?:3000k|3500k|4000k|5000k|5700k|6000k|6500k|2700k|3k|4k|5k|6k|ww|nw|cw|daylight|warm\s+white|natural\s+white|cool\s+white|3\s*in\s*1|tunable|dnt|rgb)\b/gi, ' ')
      .replace(/\s+/g, ' ').trim();
    const housingByKey = new Map<string, any[]>();
    for (const housing of housingRows) {
      const key = housingKey(String(housing.suggestion_value || ''));
      if (key) housingByKey.set(key, [...(housingByKey.get(key) || []), housing]);
    }
    let updated = 0;
    let created = 0;
    const changedTypes = new Set<string>();
    for (const row of normalizedEntries) {
      let parentId = row.supplyType === 'Finish' ? (row.parentHousingId || null) : null;
      const fieldsToSave: Record<string, string> = { ...row.customFields, __orderUnit: row.unit };
      if (row.supplyType === 'Finish' && row.parentHousingValue) {
        const exactMatches = housingRows.filter(housing => normalizeOrderSuggestionValue(housing.suggestion_value) === normalizeOrderSuggestionValue(row.parentHousingValue));
        if (exactMatches.length === 1) { parentId = String(exactMatches[0].id); delete fieldsToSave.__parentHousingText; }
        else { parentId = null; fieldsToSave.__parentHousingText = row.parentHousingValue; }
      } else if (row.supplyType === 'Finish' && !parentId) {
        const matches = housingByKey.get(housingKey(row.value)) || [];
        if (matches.length === 1) parentId = String(matches[0].id);
        delete fieldsToSave.__parentHousingText;
      } else if (row.supplyType !== 'Finish') {
        delete fieldsToSave.__parentHousingText;
      }
      if (parentId) {
        const parent = housingRows.find(housing => String(housing.id) === parentId);
        if (!parent) throw new Error('Parent Housing must reference an existing Housing suggestion.');
      }
      const serializedFields = JSON.stringify(fieldsToSave);
      if (row.originalId) {
        const current = byId.get(row.originalId);
        const oldTypeForLinks = normalizeOrderSuggestionType(current?.supply_type) || normalizeCustomOrderSuggestionCategory(current?.supply_type);
        if (oldTypeForLinks === 'Housing' && row.id !== row.originalId) {
          await connection.execute('UPDATE hoc_order_item_suggestions SET parent_housing_id = ? WHERE parent_housing_id = ?', [row.id, row.originalId]);
        }
        if (oldTypeForLinks === 'Housing' && row.supplyType !== 'Housing') {
          await connection.execute('UPDATE hoc_order_item_suggestions SET parent_housing_id = NULL WHERE parent_housing_id = ?', [row.originalId]);
        }
        await connection.execute(
          'UPDATE hoc_order_item_suggestions SET id = ?, supply_type = ?, suggestion_value = ?, normalized_value = ?, tax_percentage = ?, parent_housing_id = ?, custom_fields_json = ? WHERE id = ?',
          [row.id, row.supplyType, row.value, row.normalized, row.taxPercentage, parentId, serializedFields, row.originalId]
        );
        const oldType = normalizeOrderSuggestionType(byId.get(row.originalId)?.supply_type) || normalizeCustomOrderSuggestionCategory(byId.get(row.originalId)?.supply_type);
        if (oldType) changedTypes.add(String(oldType));
        updated++;
      } else {
        if (row.id) {
          await connection.execute(
            'INSERT INTO hoc_order_item_suggestions (id, supply_type, suggestion_value, normalized_value, tax_percentage, parent_housing_id, custom_fields_json, source, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [row.id, row.supplyType, row.value, row.normalized, row.taxPercentage, parentId, serializedFields, 'manual', createdBy.slice(0, 255) || null]
          );
        } else {
          await connection.execute(
            'INSERT INTO hoc_order_item_suggestions (supply_type, suggestion_value, normalized_value, tax_percentage, parent_housing_id, custom_fields_json, source, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [row.supplyType, row.value, row.normalized, row.taxPercentage, parentId, serializedFields, 'manual', createdBy.slice(0, 255) || null]
          );
        }
        created++;
      }
      changedTypes.add(String(row.supplyType));
    }
    await connection.commit();
    for (const type of changedTypes) suggestionListCache.delete(type as OrderSuggestionType);
    return { updated, created };
  } catch (error) {
    await connection.rollback();
    const message = String((error as any)?.message || '');
    if (/Duplicate entry/i.test(message)) throw new Error('A suggestion with the same ID or description already exists in that supply type.');
    throw error;
  } finally {
    connection.release();
  }
}

export async function replaceOrderItemSuggestions(
  supplyTypeValue: unknown,
  entries: Array<{ id?: unknown; value: unknown; taxPercentage?: unknown; unit?: unknown; parentHousingId?: unknown; customFields?: unknown }>,
  createdBy = ''
): Promise<{ total: number; created: number; updated: number; removed: number }> {
  const supplyType = await resolveOrderItemSuggestionType(supplyTypeValue);
  if (!supplyType || supplyType === 'SKD') {
    throw new Error(`Choose a valid suggestion division (${ORDER_SUGGESTION_CATEGORIES.join(', ')}).`);
  }
  if (!Array.isArray(entries) || entries.length > 10000) throw new Error('Import must contain at most 10,000 rows.');

  const normalizedEntries = new Map<string, { id?: string; value: string; normalized: string; taxPercentage: ItemTaxPercentage; unit?: string; parentHousingId?: string; customFields: Record<string, string> }>();
  const seenIds = new Set<string>();
  for (const entry of entries) {
    const value = String(entry?.value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
    const normalized = normalizeOrderSuggestionValue(value).slice(0, 255);
    const rawId = entry?.id === undefined || entry?.id === null ? '' : String(entry.id).trim();
    if (value.length < 2 || value.length > 255 || !normalized) throw new Error('Each suggestion must be 2–255 characters.');
    if (rawId && !/^\d+$/.test(rawId)) throw new Error('Suggestion IDs must be whole numbers.');
    if (rawId && seenIds.has(rawId)) throw new Error('A suggestion ID appears more than once.');
    if (rawId) seenIds.add(rawId);
    if (normalizedEntries.has(normalized)) throw new Error('Duplicate suggestion text is not allowed.');
    const parsedTaxPercentage = parseItemTaxPercentage(entry?.taxPercentage);
    if (entry?.taxPercentage !== undefined && entry?.taxPercentage !== null && parsedTaxPercentage === null) {
      throw new Error('Tax percentage must be either 5 or 18.');
    }
    const taxPercentage = parsedTaxPercentage ?? 18;
    const parentHousingId = String(entry?.parentHousingId || '').trim();
    const rawFields = entry?.customFields && typeof entry.customFields === 'object' ? entry.customFields as Record<string, unknown> : {};
    const customFields = Object.fromEntries(Object.entries(rawFields).slice(0, 30).map(([key, field]) => [key.slice(0, 64), String(field ?? '').slice(0, 500)]));
    const unit = entry?.unit === undefined || entry?.unit === null || String(entry.unit).trim() === ''
      ? undefined
      : normalizeOrderUnit(entry.unit, getDefaultOrderUnit(supplyType, value));
    normalizedEntries.set(normalized, { ...(rawId ? { id: rawId } : {}), value, normalized, taxPercentage, ...(unit ? { unit } : {}), ...(parentHousingId ? { parentHousingId } : {}), customFields });
  }

  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const connection = await currentPool.getConnection();
  try {
    await connection.beginTransaction();
    const typeAliases = suggestionSupplyTypeAliases(supplyType);
    const [currentRows]: any = await connection.execute(
      `SELECT id, suggestion_value, normalized_value, tax_percentage, custom_fields_json
         FROM hoc_order_item_suggestions
        WHERE supply_type IN (${typeAliases.map(() => '?').join(', ')})
        FOR UPDATE`,
      typeAliases
    );
    const currentById = new Map<string, { value: string; normalized: string; taxPercentage: ItemTaxPercentage; unit: string; customFields: Record<string, string> }>(
      currentRows.map((row: any) => [String(row.id), {
        value: String(row.suggestion_value || ''),
        normalized: String(row.normalized_value || ''),
        taxPercentage: parseItemTaxPercentage(row.tax_percentage) ?? getDefaultItemTaxPercentage(row.suggestion_value),
        unit: (() => { try { return normalizeOrderUnit(JSON.parse(String(row.custom_fields_json || '{}')).__orderUnit, getDefaultOrderUnit(supplyType, row.suggestion_value)); } catch { return getDefaultOrderUnit(supplyType, row.suggestion_value); } })(),
        customFields: (() => { try { const fields = JSON.parse(String(row.custom_fields_json || '{}')); delete fields.__orderUnit; return fields; } catch { return {}; } })()
      }])
    );

    for (const entry of normalizedEntries.values()) {
      if (entry.unit === undefined && entry.id) entry.unit = currentById.get(entry.id)?.unit;
      if (entry.unit === undefined) entry.unit = getDefaultOrderUnit(supplyType, entry.value);
      if (entry.id && !currentById.has(entry.id)) {
        throw new Error(`Suggestion ID ${entry.id} does not belong to the current ${supplyType} list.`);
      }
    }

    const retainedIds = new Set(Array.from(normalizedEntries.values()).filter(item => item.id).map(item => item.id as string));
    const removed = currentRows.filter((row: any) => !retainedIds.has(String(row.id))).length;
    let created = 0;
    let updated = 0;

    await connection.execute(`DELETE FROM hoc_order_item_suggestions WHERE supply_type IN (${typeAliases.map(() => '?').join(', ')})`, typeAliases);
    for (const entry of normalizedEntries.values()) {
      const old = entry.id ? currentById.get(entry.id) : undefined;
      if (old) {
        if (old.value !== entry.value || old.normalized !== entry.normalized || old.taxPercentage !== entry.taxPercentage || old.unit !== entry.unit) updated++;
        const fieldsToSave = { ...entry.customFields, __orderUnit: entry.unit };
        await connection.execute(
          `INSERT INTO hoc_order_item_suggestions
             (id, supply_type, suggestion_value, normalized_value, tax_percentage, parent_housing_id, custom_fields_json, source, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', ?)`,
          [entry.id, supplyType, entry.value, entry.normalized, entry.taxPercentage, entry.parentHousingId || null, JSON.stringify(fieldsToSave), createdBy.slice(0, 255) || null]
        );
      } else {
        created++;
        const fieldsToSave = { ...entry.customFields, __orderUnit: entry.unit };
        await connection.execute(
          `INSERT INTO hoc_order_item_suggestions
             (supply_type, suggestion_value, normalized_value, tax_percentage, parent_housing_id, custom_fields_json, source, created_by)
           VALUES (?, ?, ?, ?, ?, ?, 'manual', ?)`,
          [supplyType, entry.value, entry.normalized, entry.taxPercentage, entry.parentHousingId || null, JSON.stringify(fieldsToSave), createdBy.slice(0, 255) || null]
        );
      }
    }
    await connection.commit();
    suggestionListCache.delete(supplyType);
    return { total: normalizedEntries.size, created, updated, removed };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export function normalizeSelectedSuggestionIds(idsValue: unknown): string[] {
  if (!Array.isArray(idsValue) || idsValue.length < 1 || idsValue.length > 10000) {
    throw new Error('Select between 1 and 10,000 suggestion rows.');
  }
  const ids = idsValue.map(value => String(value ?? '').trim());
  if (ids.some(id => !/^[1-9][0-9]*$/.test(id)) || new Set(ids).size !== ids.length) {
    throw new Error('Suggestion IDs must be unique whole numbers.');
  }
  return ids;
}

export async function deleteOrderItemSuggestionRows(idsValue: unknown): Promise<{ removed: number }> {
  const ids = normalizeSelectedSuggestionIds(idsValue);
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const connection = await currentPool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows]: any = await connection.execute(
      `SELECT id, supply_type FROM hoc_order_item_suggestions WHERE id IN (${ids.map(() => '?').join(', ')}) FOR UPDATE`,
      ids
    );
    if (rows.length !== ids.length) throw new Error('One or more selected suggestions no longer exist. Reload the list and try again.');
    const [result]: any = await connection.execute(
      `DELETE FROM hoc_order_item_suggestions WHERE id IN (${ids.map(() => '?').join(', ')})`,
      ids
    );
    const removed = Number(result?.affectedRows || 0);
    if (removed !== ids.length) throw new Error('The selected suggestion list changed. Reload and try again.');
    await connection.commit();
    for (const row of rows) {
      const type = normalizeOrderSuggestionType(row.supply_type) || normalizeCustomOrderSuggestionCategory(row.supply_type);
      if (type) suggestionListCache.delete(type as OrderSuggestionType);
    }
    return { removed };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function cloneOrderItemSuggestionVariants(
  idsValue: unknown,
  sourceModelValue: unknown,
  targetModelValue: unknown,
  createdBy = ''
): Promise<{ selected: number; created: number; skipped: number }> {
  if (!Array.isArray(idsValue) || idsValue.length < 1 || idsValue.length > 500) {
    throw new Error('Select between 1 and 500 saved suggestion rows.');
  }
  const ids = idsValue.map(value => String(value ?? '').trim());
  if (ids.some(id => !/^\\d+$/.test(id)) || new Set(ids).size !== ids.length) {
    throw new Error('Suggestion IDs must be unique whole numbers.');
  }
  const sourceModel = String(sourceModelValue ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
  const targetModel = String(targetModelValue ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!sourceModel || sourceModel.length > 64 || !targetModel || targetModel.length > 64) {
    throw new Error('Model numbers must contain 1–64 characters.');
  }
  if (normalizeOrderSuggestionValue(sourceModel) === normalizeOrderSuggestionValue(targetModel)) {
    throw new Error('Choose a different new model number.');
  }

  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const connection = await currentPool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows]: any = await connection.execute(
      `SELECT id, supply_type, suggestion_value, tax_percentage, parent_housing_id, custom_fields_json
         FROM hoc_order_item_suggestions WHERE id IN (${ids.map(() => '?').join(', ')}) FOR UPDATE`,
      ids
    );
    if (rows.length !== ids.length) throw new Error('One or more selected suggestions no longer exist. Reload the list and try again.');

    const grouped = new Map<string, any[]>();
    for (const row of rows) {
      const value = String(row.suggestion_value || '');
      const prefixMatches = value.slice(0, sourceModel.length).toLocaleLowerCase('en') === sourceModel.toLocaleLowerCase('en');
      const boundaryMatches = value.length === sourceModel.length || /\s/.test(value[sourceModel.length] || '');
      if (!prefixMatches || !boundaryMatches) throw new Error('Every selected suggestion must begin with the existing model number.');
      const type = normalizeOrderSuggestionType(row.supply_type) || normalizeCustomOrderSuggestionCategory(row.supply_type);
      if (!type || type === 'SKD') throw new Error('One or more selected suggestions use an invalid supply type.');
      const nextValue = (targetModel + value.slice(sourceModel.length)).normalize('NFKC').trim().replace(/\s+/g, ' ');
      if (nextValue.length < 2 || nextValue.length > 255) throw new Error('Copied suggestion text must be 2–255 characters.');
      const key = String(type) + ':' + normalizeOrderSuggestionValue(nextValue).slice(0, 255);
      const list = grouped.get(String(type)) || [];
      list.push({ row, type, nextValue, key });
      grouped.set(String(type), list);
    }

    let created = 0;
    let skipped = 0;
    for (const [type, entries] of grouped) {
      const aliases = suggestionSupplyTypeAliases(type);
      const [existingRows]: any = await connection.execute(
        `SELECT normalized_value FROM hoc_order_item_suggestions WHERE supply_type IN (${aliases.map(() => '?').join(', ')}) FOR UPDATE`,
        aliases
      );
      const existing = new Set<string>(existingRows.map((row: any) => String(row.normalized_value || '')));
      for (const entry of entries) {
        const normalized = normalizeOrderSuggestionValue(entry.nextValue).slice(0, 255);
        if (existing.has(normalized)) { skipped++; continue; }
        let customFields: Record<string, unknown> = {};
        try { customFields = entry.row.custom_fields_json ? JSON.parse(String(entry.row.custom_fields_json)) : {}; } catch {}
        await connection.execute(
          `INSERT INTO hoc_order_item_suggestions
             (supply_type, suggestion_value, normalized_value, tax_percentage, parent_housing_id, custom_fields_json, source, created_by)
           VALUES (?, ?, ?, ?, ?, ?, 'manual', ?)`,
          [type, entry.nextValue, normalized, parseItemTaxPercentage(entry.row.tax_percentage) ?? getDefaultItemTaxPercentage(entry.nextValue),
            entry.row.parent_housing_id || null, JSON.stringify(customFields), createdBy.slice(0, 255) || null]
        );
        existing.add(normalized);
        created++;
      }
      suggestionListCache.delete(type as OrderSuggestionType);
    }
    await connection.commit();
    return { selected: rows.length, created, skipped };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function listOrderItemSuggestionCategories(): Promise<string[]> {
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const [rows]: any = await currentPool.execute('SELECT supply_type FROM hoc_order_item_suggestion_supply_types ORDER BY position, supply_type');
  return rows.map((row: any) => String(row.supply_type));
}

export async function resolveOrderItemSuggestionType(value: unknown): Promise<OrderSuggestionType | null> {
  const known = normalizeOrderSuggestionType(value);
  if (known) return known;
  const custom = normalizeCustomOrderSuggestionCategory(value);
  if (!custom) return null;
  const categories = await listOrderItemSuggestionCategories();
  const match = categories.find(category => category.toLocaleLowerCase('en') === custom.toLocaleLowerCase('en'));
  return (match as OrderSuggestionType | undefined) || null;
}

export async function addOrderItemSuggestionCategory(value: unknown): Promise<string[]> {
  const supplyType = String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
  const normalized = normalizeOrderSuggestionType(supplyType) || normalizeCustomOrderSuggestionCategory(supplyType);
  if (!normalized || normalized === 'SKD' || supplyType.length > 64) {
    throw new Error('Supply type must contain 2–64 letters or numbers.');
  }
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  await currentPool.execute('INSERT INTO hoc_order_item_suggestion_supply_types (supply_type, position) VALUES (?, 1000)', [normalized]);
  return listOrderItemSuggestionCategories();
}

export async function deleteOrderItemSuggestionCategory(value: unknown): Promise<string[]> {
  const supplyType = normalizeOrderSuggestionType(value) || normalizeCustomOrderSuggestionCategory(value);
  if (!supplyType || supplyType === 'SKD') throw new Error('Choose a valid supply type.');
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const [categoryRows]: any = await currentPool.execute('SELECT supply_type FROM hoc_order_item_suggestion_supply_types');
  if (categoryRows.length <= 1) throw new Error('At least one supply type must remain.');
  const connection = await currentPool.getConnection();
  try {
    await connection.beginTransaction();
    const aliases = suggestionSupplyTypeAliases(supplyType);
    await connection.execute(`DELETE FROM hoc_order_item_suggestions WHERE supply_type IN (${aliases.map(() => '?').join(', ')})`, aliases);
    await connection.execute('DELETE FROM hoc_order_item_suggestion_supply_types WHERE supply_type = ?', [supplyType]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  suggestionListCache.delete(supplyType as OrderSuggestionType);
  return listOrderItemSuggestionCategories();
}

export async function listOrderItemSuggestionColumns(): Promise<Array<{ key: string; label: string; position: number }>> {
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const [rows]: any = await currentPool.execute('SELECT column_key, label, position FROM hoc_order_item_suggestion_columns ORDER BY position, column_key');
  return rows.map((row: any) => ({ key: String(row.column_key), label: String(row.label), position: Number(row.position || 0) }));
}

export async function replaceOrderItemSuggestionColumns(entries: Array<{ key?: unknown; label: unknown }>): Promise<Array<{ key: string; label: string; position: number }>> {
  if (!Array.isArray(entries) || entries.length > 30) throw new Error('Add up to 30 custom columns.');
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const normalized = new Map<string, string>();
  for (const entry of entries) {
    const label = String(entry?.label || '').trim().slice(0, 120);
    if (!label) continue;
    const key = String(entry?.key || label.toLocaleLowerCase('en').normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')).slice(0, 64);
    if (!key) throw new Error('Each custom column needs a name.');
    normalized.set(key, label);
  }
  const connection = await currentPool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('DELETE FROM hoc_order_item_suggestion_columns');
    let position = 0;
    for (const [key, label] of normalized) {
      await connection.execute('INSERT INTO hoc_order_item_suggestion_columns (column_key, label, position) VALUES (?, ?, ?)', [key, label, position++]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
  return listOrderItemSuggestionColumns();
}

/** Permanently clear all seven editable suggestion divisions and restart generated IDs. */
export async function clearAllOrderItemSuggestions(): Promise<{ removed: number }> {
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const [countRows]: any = await currentPool.execute(
    'SELECT COUNT(*) AS total FROM hoc_order_item_suggestions'
  );
  const removed = Number(countRows?.[0]?.total || 0);

  // TRUNCATE clears the suggestion-only table and resets its AUTO_INCREMENT counter.
  await currentPool.execute('TRUNCATE TABLE hoc_order_item_suggestions');

  suggestionListCache.clear();
  return { removed };
}

export async function saveOrderItemSuggestions(
  entries: Array<{ supplyType: unknown; value: unknown; taxPercentage?: unknown; unit?: unknown }>,
  source: 'manual' | 'order' = 'manual',
  createdBy = ''
): Promise<{ created: number; accepted: number }> {
  const uniqueEntries = new Map<string, { supplyType: OrderSuggestionType; value: string; normalized: string; taxPercentage: ItemTaxPercentage; unit: string }>();
  for (const entry of entries) {
    const supplyType = await resolveOrderItemSuggestionType(entry?.supplyType);
    const value = String(entry?.value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').slice(0, 255);
    const normalized = normalizeOrderSuggestionValue(value).slice(0, 255);
    if (!supplyType || value.length < 2 || !normalized) continue;
    const taxPercentage = parseItemTaxPercentage(entry?.taxPercentage) ?? getDefaultItemTaxPercentage(value);
    const unit = normalizeOrderUnit(entry?.unit, getDefaultOrderUnit(supplyType, value));
    uniqueEntries.set(`${supplyType}:${normalized}`, { supplyType, value, normalized, taxPercentage, unit });
  }
  if (!uniqueEntries.size) return { created: 0, accepted: 0 };

  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');

  const rows = Array.from(uniqueEntries.values());
  const tuples = rows.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ');
  const values = rows.flatMap(row => [row.supplyType, row.value, row.normalized, row.taxPercentage, JSON.stringify({ __orderUnit: row.unit }), source, createdBy.slice(0, 255) || null]);
  const [result]: any = await currentPool.execute(
    `INSERT IGNORE INTO hoc_order_item_suggestions (supply_type, suggestion_value, normalized_value, tax_percentage, custom_fields_json, source, created_by) VALUES ${tuples}`,
    values
  );
  for (const row of rows) {
    suggestionListCache.delete(row.supplyType);
  }
  return { created: Number(result?.affectedRows || 0), accepted: rows.length };
}

// Log admin/member actions into admin_audit_logs table
export async function logAdminAuditAction(
  adminUser: string,
  actionType: string,
  entityType: string,
  entityId: string,
  details: any
): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool) return false;

  try {
    const detailsJson = typeof details === 'string' ? details : JSON.stringify(details || {});
    await currentPool.execute(
      `INSERT INTO admin_audit_logs (admin_user, action_type, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)`,
      [adminUser || 'Admin/System', actionType, entityType, entityId || '', detailsJson]
    );
    console.log(`[Hostinger MySQL Audit] Logged action: ${actionType} on ${entityType} (${entityId}) by ${adminUser}`);
    return true;
  } catch (error) {
    console.error(`[Hostinger MySQL Audit] Error logging audit action:`, error);
    return false;
  }
}

// Sync relational tables for products, categories, orders, enquiries, members, customers, settings
async function executeBulkUpsert(
  currentPool: any,
  table: string,
  columns: string[],
  rows: any[][],
  updateColumns: string[],
  batchSize = 100
): Promise<void> {
  const rowPlaceholder = `(${columns.map(() => '?').join(', ')})`;
  const updateClause = updateColumns.map(column => `${column} = VALUES(${column})`).join(', ');
  // Upserts for distinct primary keys are independent. Keep a small fixed
  // concurrency so large whole-database syncs do not issue hundreds of
  // sequential round trips, while staying within the configured pool budget.
  const concurrentBatches = 4;
  for (let offset = 0; offset < rows.length; offset += batchSize * concurrentBatches) {
    const writes: Promise<unknown>[] = [];
    for (let batchOffset = offset; batchOffset < Math.min(rows.length, offset + batchSize * concurrentBatches); batchOffset += batchSize) {
      const batch = rows.slice(batchOffset, batchOffset + batchSize);
      if (batch.length === 0) continue;
      const placeholders = batch.map(() => rowPlaceholder).join(', ');
      writes.push(currentPool.execute(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${placeholders} ON DUPLICATE KEY UPDATE ${updateClause}`,
        batch.flat()
      ));
    }
    const batchResults = await Promise.allSettled(writes);
    const failedBatch = batchResults.find(result => result.status === 'rejected');
    if (failedBatch?.status === 'rejected') throw failedBatch.reason;
  }
}

function normalizeOrderReferenceMobile(value: unknown): string {
  return String(value || '').replace(/[^0-9]/g, '').slice(-10);
}

/** Candidate values used by detail links that carry either a primary ID or a legacy order number. */
export function buildOrderReferenceCandidates(value: unknown): string[] {
  const raw = String(value || '').trim();
  if (!raw) return [];
  const unprefixed = raw.replace(/^#\s*/, '').trim();
  const digits = unprefixed.replace(/\D/g, '');
  const normalizedDigits = digits.replace(/^0+(?=\d)/, '');
  return Array.from(new Set([raw, unprefixed, digits, normalizedDigits].filter(Boolean)));
}

function getOrderTerminalStatus(order: any): 'COMPLETED' | 'CANCELLED' | 'REJECTED' | null {
  const status = String(order?.orderStatus || order?.status || '').trim().toUpperCase();
  const stage = String(order?.factoryStage || '').trim().toUpperCase();
  if (status === 'CANCELLED' || stage === 'CANCELLED' || String(order?.cancellationStatus || '').toUpperCase() === 'APPROVED') return 'CANCELLED';
  if (status === 'REJECTED' || stage === 'REJECTED' || String(order?.factoryAcceptanceStatus || '').toUpperCase() === 'REJECTED') return 'REJECTED';
  if (status === 'COMPLETED' || stage === 'COMPLETED') return 'COMPLETED';
  return null;
}

/** Applies the same snapshot-field precedence for SQL order_status writes and parity checks. */
export function normalizeOrderStatusForSql(order: any): string {
  return String(order?.orderStatus || order?.status || order?.factoryStage || 'PENDING').trim().toUpperCase();
}

function getOrderTerminalAt(order: any, terminalStatus: string | null): Date | null {
  if (!terminalStatus) return null;
  const candidates = [
    order?.terminalAt,
    terminalStatus === 'COMPLETED' ? order?.completedAt : undefined,
    terminalStatus === 'CANCELLED' ? order?.cancelledAt || order?.cancellationAt : undefined,
    terminalStatus === 'REJECTED' ? order?.rejectedAt : undefined,
    ...(Array.isArray(order?.orderAuditTrail) ? order.orderAuditTrail
      .filter((entry: any) => String(entry?.stage || '').toUpperCase().includes(terminalStatus))
      .map((entry: any) => entry?.timestamp || entry?.date) : []),
    ...(Array.isArray(order?.approvalHistory) ? order.approvalHistory
      .filter((entry: any) => String(entry?.type || '').toUpperCase() === (terminalStatus === 'CANCELLED' ? 'CANCEL' : 'REJECT'))
      .map((entry: any) => entry?.adminDecisionAt || entry?.requestedAt) : []),
    order?.updatedAt
  ];
  for (const candidate of candidates) {
    const date = candidate ? new Date(candidate) : null;
    if (date && Number.isFinite(date.getTime())) return date;
  }
  return null;
}

function toSqlDateOrNull(value: unknown): Date | null {
  if (!value) return null;
  const parsed = new Date(value as any);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

async function syncActivityRows(
  db: any,
  currentPool: mysql.Pool,
  previousSignatures: RelationalSnapshotSignatures | null,
  collection: typeof RELATIONAL_COLLECTIONS[number],
  table: string,
  mapRow: (record: any) => any[]
): Promise<void> {
  const allRecords = Array.isArray(db?.[collection]) ? db[collection] : [];
  const records = allRecords;
  const previousIds = previousSignatures?.get(collection);
  const currentIds = new Set(records.map((record: any) => String(record?.id || '').trim()).filter(Boolean));
  const removedIds = previousIds
    ? Array.from(previousIds.keys()).filter(id => !currentIds.has(id))
    : [];
  const rows = getChangedRelationalRecords(db, collection, previousSignatures)
    .filter((record: any) => record?.id)
    .filter((record: any) => !((collection === 'notifications' || collection === 'auditLogs') && isExpiredRetentionRecord(record)))
    .map(mapRow);
  const columns = table === 'notifications'
    ? ['id', 'recipient_id', 'recipient_role', 'created_at', 'data_json']
    : ['id', 'user_id', 'customer_id', 'created_at', 'data_json'];
  const updates = columns.slice(1);
  const connection = await currentPool.getConnection();
  try {
    await connection.beginTransaction();
    if (table === 'notifications' && rows.length) {
      // SQL is authoritative for per-user read state after cutover. Merge it
      // into changed snapshot rows so a stale hoc_app_db copy cannot mark reads unread.
      for (let offset = 0; offset < rows.length; offset += 200) {
        const batchRows = rows.slice(offset, offset + 200);
        const ids = batchRows.map((row: any[]) => String(row[0]));
        const [storedRows]: any = await connection.execute(
          `SELECT id, data_json FROM notifications WHERE id IN (${ids.map(() => '?').join(', ')}) FOR UPDATE`,
          ids
        );
        const storedById = new Map<string, any>();
        for (const stored of Array.isArray(storedRows) ? storedRows : []) {
          try { storedById.set(String(stored.id), JSON.parse(String(stored.data_json || 'null'))); } catch {}
        }
        for (const row of batchRows) {
          let incoming: any;
          try { incoming = JSON.parse(String(row[4] || 'null')); } catch { continue; }
          const persisted = storedById.get(String(row[0]));
          if (!incoming || !persisted) continue;
          incoming = mergeNotificationReadState(incoming, persisted);
          row[4] = JSON.stringify(incoming);
        }
      }
    }
    if (previousIds) {
      for (let offset = 0; offset < removedIds.length; offset += 200) {
        const batch = removedIds.slice(offset, offset + 200);
        await connection.execute(`DELETE FROM ${table} WHERE id IN (${batch.map(() => '?').join(', ')})`, batch);
      }
    }
    await executeBulkUpsert(connection, table, columns, rows, updates);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export interface OrderItemSyncPlan {
  retainedIds: string[];
  removedIds: string[];
}

/** Resolve child row identity without ever treating array position as a replacement ID. */
export function buildOrderItemSyncPlan(
  orderIdValue: string,
  items: any[],
  existingIds: ReadonlySet<string>,
  existingOrderIdByItemId: ReadonlyMap<string, string>
): OrderItemSyncPlan {
  const orderId = String(orderIdValue || '').trim();
  if (!orderId) throw new Error('Order ID is required to reconcile order items.');
  const retained = new Set<string>();
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const suppliedId = String(item?.id || '').trim();
    const itemId = getStableOrderItemId(orderId, item, index);
    if (!suppliedId && existingIds.size > 0 && !existingIds.has(itemId)) {
      throw new Error(`Order item ID is required to safely match an existing line for order ${orderId}.`);
    }
    if (existingOrderIdByItemId.has(itemId) && existingOrderIdByItemId.get(itemId) !== orderId) {
      throw new Error(`Order item ID ${itemId} belongs to a different order.`);
    }
    if (retained.has(itemId)) throw new Error(`Duplicate order item ID ${itemId} for order ${orderId}.`);
    retained.add(itemId);
  }
  return {
    retainedIds: Array.from(retained),
    removedIds: Array.from(existingIds).filter(id => !retained.has(id))
  };
}

async function syncRelationalTables(
  db: any,
  currentPool: mysql.Pool,
  previousSignatures: RelationalSnapshotSignatures | null,
  onlyCollection?: string,
  includeOrderSideEffects = false,
  transactionOptions: { connection?: mysql.PoolConnection; orderIds?: ReadonlySet<string> } = {}
): Promise<boolean> {
  try {
    if (transactionOptions.connection && onlyCollection !== 'orders') {
      throw new Error('A caller-owned connection may only be used for the Orders-only relational write path.');
    }
    if ((!onlyCollection || onlyCollection === 'products') && Array.isArray(db.products)) {
      const rows = getChangedRelationalRecords(db, 'products', previousSignatures).filter((p: any) => p?.id).map((p: any) => [
        String(p.id), p.modelNumber || '', p.name || '', p.categoryId || '', p.categoryName || '',
        p.wattage || '', Number(p.price || p.mrpPrice || 0), p.status || 'active', p.mainImage || '', JSON.stringify(p)
      ]);
      await executeBulkUpsert(currentPool, 'products',
        ['id', 'model_number', 'name', 'category_id', 'category_name', 'wattage', 'price', 'status', 'main_image', 'data_json'],
        rows, ['model_number', 'name', 'category_id', 'category_name', 'wattage', 'price', 'status', 'main_image', 'data_json']);
      const previousIds = previousSignatures?.get('products');
      if (previousIds) {
        const currentIds = new Set(db.products.map((product: any) => String(product?.id || '').trim()).filter(Boolean));
        const removedIds = Array.from(previousIds.keys()).filter(id => !currentIds.has(id));
        for (let offset = 0; offset < removedIds.length; offset += 200) {
          const batch = removedIds.slice(offset, offset + 200);
          await currentPool.execute(`DELETE FROM products WHERE id IN (${batch.map(() => '?').join(', ')})`, batch);
        }
      }
    }

    if ((!onlyCollection || onlyCollection === 'categories') && Array.isArray(db.categories)) {
      const rows = getChangedRelationalRecords(db, 'categories', previousSignatures).filter((c: any) => c?.id).map((c: any) => [
        String(c.id), c.name || '', c.slug || '', c.description || '', JSON.stringify(c)
      ]);
      await executeBulkUpsert(currentPool, 'categories',
        ['id', 'name', 'slug', 'description', 'data_json'],
        rows, ['name', 'slug', 'description', 'data_json']);
      const previousIds = previousSignatures?.get('categories');
      if (previousIds) {
        const currentIds = new Set(db.categories.map((category: any) => String(category?.id || '').trim()).filter(Boolean));
        const removedIds = Array.from(previousIds.keys()).filter(id => !currentIds.has(id));
        for (let offset = 0; offset < removedIds.length; offset += 200) {
          const batch = removedIds.slice(offset, offset + 200);
          await currentPool.execute(`DELETE FROM categories WHERE id IN (${batch.map(() => '?').join(', ')})`, batch);
        }
      }
    }

    if ((!onlyCollection || onlyCollection === 'orders') && Array.isArray(db.orders)) {
      const orderRows: any[][] = [];
      const orderItemRows: any[][] = [];
      const orderAuditRecords = includeOrderSideEffects && Array.isArray(db.auditLogs)
        ? getChangedRelationalRecords(db, 'auditLogs', previousSignatures).filter((record: any) =>
            /order/i.test([record?.action, record?.details, record?.description, record?.masterOrderId, record?.orderId].map(value => String(value || '')).join(' ')) &&
            (!transactionOptions.orderIds || transactionOptions.orderIds.has(String(record?.orderId || record?.masterOrderId || '').trim()))
          )
        : [];
      const candidateOrderTombstoneIds = new Set<string>([
        ...(includeOrderSideEffects && Array.isArray(db.deletedOrderIds) ? db.deletedOrderIds : []).map((id: any) => String(id || '').trim()).filter(Boolean),
        ...collectDeletedOrderIdsFromAuditLogs(orderAuditRecords)
      ]);
      const orderTombstoneIds = transactionOptions.orderIds
        ? new Set(Array.from(candidateOrderTombstoneIds).filter(id => transactionOptions.orderIds?.has(id)))
        : candidateOrderTombstoneIds;
      const changedOrders = getChangedRelationalRecords(db, 'orders', previousSignatures)
        .filter((order: any) => !orderTombstoneIds.has(String(order?.id || '').trim()))
        .filter((order: any) => !transactionOptions.orderIds || transactionOptions.orderIds.has(String(order?.id || '').trim()));
      const orderRelatedIds = new Set<string>();
      const linkedEnquiryIds = new Set<string>();
      for (const order of changedOrders) {
        for (const value of [order?.id, order?.masterOrderId, order?.orderId]) {
          const id = String(value || '').trim();
          if (id) orderRelatedIds.add(id);
        }
        for (const value of [order?.sourceInquiryId, order?.sourceEnquiryId, order?.inquiryId, order?.enquiryId]) {
          const id = String(value || '').trim();
          if (id) linkedEnquiryIds.add(id);
        }
        for (const event of Array.isArray(order?.orderAuditTrail) ? order.orderAuditTrail : []) {
          const id = String(event?.metadata?.inquiryId || event?.metadata?.enquiryId || '').trim();
          if (id) linkedEnquiryIds.add(id);
        }
      }
      const isOrderLinkedRecord = (record: any) =>
        orderRelatedIds.has(String(record?.masterOrderId || '').trim()) ||
        orderRelatedIds.has(String(record?.orderId || '').trim());
      for (const order of changedOrders) {
        if (!order?.id) continue;
        const terminalStatus = getOrderTerminalStatus(order);
        const terminalAt = getOrderTerminalAt(order, terminalStatus);
        const orderStatus = normalizeOrderStatusForSql(order);
        const { items: _items, ...orderHeader } = order;
        orderRows.push([
          String(order.id), order.customerId || '', String(order.salesRepId || ''), normalizeOrderReferenceMobile(order.referenceId), order.shopName || '', order.mobile || '',
          orderStatus, orderStatus, terminalAt, order.archivedAt ? new Date(order.archivedAt) : null,
          Number(order.totalAmount || 0),
          Number(order.totalItems || (order.items ? order.items.length : 0)),
          Number(order.version) || 1, JSON.stringify(orderHeader)
        ]);
        if (Array.isArray(order.items)) {
          order.items.forEach((item: any, itemIndex: number) => {
            orderItemRows.push([
              getStableOrderItemId(String(order.id), item, itemIndex),
              String(order.id), item.productId || '', item.modelNumber || '',
              item.name || item.itemName || '', Number(item.quantity || 1),
              Number(item.unitPrice || item.price || 0), item.wattage || '', JSON.stringify({ ...item, linePosition: itemIndex })
            ]);
          });
        }
      }
      const ownsOrderConnection = !transactionOptions.connection;
      const orderConnection = transactionOptions.connection || await currentPool.getConnection();
      try {
        if (ownsOrderConnection) await orderConnection.beginTransaction();
        const changedOrderIds = changedOrders.map((order: any) => String(order?.id || '')).filter(Boolean);
        const currentVersionById = new Map<string, number>();
        for (let offset = 0; offset < changedOrderIds.length; offset += 200) {
          const batch = changedOrderIds.slice(offset, offset + 200);
          const [versionRows]: any = await orderConnection.execute(
            `SELECT id, version FROM orders WHERE id IN (${batch.map(() => '?').join(', ')}) FOR UPDATE`,
            batch
          );
          for (const row of Array.isArray(versionRows) ? versionRows : []) {
            currentVersionById.set(String(row.id), Number(row.version) || 1);
          }
        }
        for (const order of changedOrders) {
          if (!order?.id) continue;
          const id = String(order.id);
          const currentVersion = currentVersionById.get(id);
          const nextVersion = Number(order.version) || 1;
          if (currentVersion === undefined) {
            if (nextVersion !== 1) throw new Error(`New order ${id} must start at version 1.`);
          } else if (nextVersion <= currentVersion && onlyCollection !== 'orders' && !transactionOptions.connection) {
            // A generic background snapshot can lag behind an order mutation
            // already committed to SQL. Keep SQL authoritative and omit that
            // stale header and its items from this snapshot sync.
            const rowIndex = orderRows.findIndex(row => String(row[0]) === id);
            if (rowIndex >= 0) orderRows.splice(rowIndex, 1);
            for (let itemIndex = orderItemRows.length - 1; itemIndex >= 0; itemIndex--) {
              if (String(orderItemRows[itemIndex][1]) === id) orderItemRows.splice(itemIndex, 1);
            }
            console.info(`[Hostinger MySQL] Skipping stale order snapshot ${id} (snapshot version ${nextVersion}, SQL version ${currentVersion}).`);
          } else if (nextVersion !== currentVersion + 1) {
            const conflict: any = new Error(`Order ${id} version conflict: expected ${currentVersion + 1}, received ${nextVersion}.`);
            conflict.code = 'ORDER_VERSION_CONFLICT';
            conflict.orderId = id;
            conflict.currentVersion = currentVersion;
            throw conflict;
          }
        }
        await executeBulkUpsert(orderConnection, 'orders',
          ['id', 'customer_id', 'sales_rep_id', 'reference_mobile', 'shop_name', 'mobile', 'status', 'order_status', 'terminal_at', 'archived_at', 'total_amount', 'total_items', 'version', 'data_json'],
          orderRows, ['customer_id', 'sales_rep_id', 'reference_mobile', 'shop_name', 'mobile', 'status', 'order_status', 'terminal_at', 'archived_at', 'total_amount', 'total_items', 'version', 'data_json']);
        const existingItemIdsByOrder = new Map<string, Set<string>>();
        for (let offset = 0; offset < changedOrderIds.length; offset += 200) {
          const batch = changedOrderIds.slice(offset, offset + 200);
          const [existingRows]: any = await orderConnection.execute(
            `SELECT id, order_id FROM order_items WHERE order_id IN (${batch.map(() => '?').join(', ')}) FOR UPDATE`,
            batch
          );
          for (const row of Array.isArray(existingRows) ? existingRows : []) {
            const orderId = String(row.order_id || '');
            const ids = existingItemIdsByOrder.get(orderId) || new Set<string>();
            ids.add(String(row.id));
            existingItemIdsByOrder.set(orderId, ids);
          }
        }

        const incomingItemIds = orderItemRows.map((row: any[]) => String(row[0]));
        if (new Set(incomingItemIds).size !== incomingItemIds.length) {
          throw new Error('Duplicate order item IDs were submitted across the changed orders.');
        }
        const existingOrderIdByItemId = new Map<string, string>();
        for (let offset = 0; offset < incomingItemIds.length; offset += 200) {
          const batch = incomingItemIds.slice(offset, offset + 200);
          const [ownerRows]: any = await orderConnection.execute(
            `SELECT id, order_id FROM order_items WHERE id IN (${batch.map(() => '?').join(', ')}) FOR UPDATE`,
            batch
          );
          for (const row of Array.isArray(ownerRows) ? ownerRows : []) {
            existingOrderIdByItemId.set(String(row.id), String(row.order_id || ''));
          }
        }

        const retainedItemIdsByOrder = new Map<string, Set<string>>();
        for (const order of changedOrders) {
          if (!order?.id || !Array.isArray(order.items)) continue;
          const orderId = String(order.id);
          const existingIds = existingItemIdsByOrder.get(orderId) || new Set<string>();
          const plan = buildOrderItemSyncPlan(orderId, order.items, existingIds, existingOrderIdByItemId);
          retainedItemIdsByOrder.set(orderId, new Set(plan.retainedIds));
        }

        await executeBulkUpsert(orderConnection, 'order_items',
          ['id', 'order_id', 'product_id', 'model_number', 'item_name', 'quantity', 'unit_price', 'wattage', 'data_json'],
          orderItemRows, ['order_id', 'product_id', 'model_number', 'item_name', 'quantity', 'unit_price', 'wattage', 'data_json']);

        for (const [orderId, existingIds] of existingItemIdsByOrder) {
          const retainedIds = retainedItemIdsByOrder.get(orderId);
          if (!retainedIds) continue;
          const removedIds = Array.from(existingIds).filter(id => !retainedIds.has(id));
          for (let offset = 0; offset < removedIds.length; offset += 200) {
            const batch = removedIds.slice(offset, offset + 200);
            await orderConnection.execute(
              `DELETE FROM order_items WHERE order_id = ? AND id IN (${batch.map(() => '?').join(', ')})`,
              [orderId, ...batch]
            );
          }
        }
        if (includeOrderSideEffects) {
          const auditRows = orderAuditRecords.filter((record: any) => record?.id).map((record: any) => [
            String(record.id),
            String(record.userId || record.user || record.userName || ''),
            String(record.orderId || record.masterOrderId || ''),
            toSqlDateOrNull(record.timestamp || record.createdAt || record.date),
            JSON.stringify(record)
          ]);
          await executeBulkUpsert(orderConnection, 'audit_logs',
            ['id', 'user_id', 'customer_id', 'created_at', 'data_json'],
            auditRows, ['user_id', 'customer_id', 'created_at', 'data_json']);

          for (const [collection, table] of [['stockGeneral', 'stock_general'], ['materialRequests', 'material_requests']] as const) {
            const records = (Array.isArray(db[collection]) ? getChangedRelationalRecords(db, collection, previousSignatures) : [])
              .filter((record: any) => record?.id && isOrderLinkedRecord(record));
            const rows = records.map((record: any) => [
              String(record.id),
              String(record.userId || record.createdById || record.requesterId || record.postedById || ''),
              String(record.customerId || record.partyId || record.masterOrderId || record.orderId || ''),
              toSqlDateOrNull(record.timestamp || record.createdAt || record.date || record.postedAt || record.updatedAt || record.issuedAt),
              JSON.stringify(record)
            ]);
            await executeBulkUpsert(orderConnection, table,
              ['id', 'user_id', 'customer_id', 'created_at', 'data_json'],
              rows, ['user_id', 'customer_id', 'created_at', 'data_json']);
          }

          for (const [collection, table] of [
            ['orderRequests', 'order_requests'],
            ['approvalRequests', 'approval_requests'],
            ['stockJvRecords', 'stock_jv_records']
          ] as const) {
            const records = (Array.isArray(db[collection]) ? getChangedRelationalRecords(db, collection, previousSignatures) : [])
              .filter((record: any) => record?.id && isOrderLinkedRecord(record));
            const rows = records.map((record: any) => [
              String(record.id),
              String(record.userId || record.createdById || record.requesterId || record.postedById || ''),
              String(record.customerId || record.partyId || record.masterOrderId || record.orderId || ''),
              toSqlDateOrNull(record.timestamp || record.createdAt || record.date || record.postedAt || record.updatedAt || record.issuedAt),
              JSON.stringify(record)
            ]);
            await executeBulkUpsert(orderConnection, table,
              ['id', 'user_id', 'customer_id', 'created_at', 'data_json'],
              rows, ['user_id', 'customer_id', 'created_at', 'data_json']);
          }
          if (db.settings && Object.prototype.hasOwnProperty.call(db.settings, 'dashboardAlerts')) {
            await executeBulkUpsert(orderConnection, 'settings',
              ['setting_key', 'setting_value'],
              [['dashboardAlerts', JSON.stringify(db.settings.dashboardAlerts)]],
              ['setting_value']);
          }

          const orderNotifications = (Array.isArray(db.notifications) ? getChangedRelationalRecords(db, 'notifications', previousSignatures) : [])
            .filter((record: any) => record?.id && isOrderLinkedRecord(record) && !isExpiredRetentionRecord(record));
          const notificationRows = orderNotifications.map((record: any) => [
            String(record.id), String(record.recipientId || ''),
            String(record.recipientRole || 'ALL').toUpperCase(),
            toSqlDateOrNull(record.createdAt), JSON.stringify(record)
          ]);
          if (notificationRows.length) {
            for (let offset = 0; offset < notificationRows.length; offset += 200) {
              const batchRows = notificationRows.slice(offset, offset + 200);
              const ids = batchRows.map((row: any[]) => String(row[0]));
              const [storedRows]: any = await orderConnection.execute(
                `SELECT id, data_json FROM notifications WHERE id IN (${ids.map(() => '?').join(', ')}) FOR UPDATE`,
                ids
              );
              const storedById = new Map<string, any>();
              for (const stored of Array.isArray(storedRows) ? storedRows : []) {
                try { storedById.set(String(stored.id), JSON.parse(String(stored.data_json || 'null'))); } catch {}
              }
              for (const row of batchRows) {
                let incoming: any;
                try { incoming = JSON.parse(String(row[4] || 'null')); } catch { continue; }
                const persisted = storedById.get(String(row[0]));
                if (!incoming || !persisted) continue;
                for (const key of ['readBy', 'acknowledgedBy']) {
                  const values = [...(Array.isArray(incoming[key]) ? incoming[key] : []), ...(Array.isArray(persisted[key]) ? persisted[key] : [])];
                  if (values.length) incoming[key] = Array.from(new Set(values.map((value: any) => String(value))));
                }
                if (persisted.read === true) incoming.read = true;
                row[4] = JSON.stringify(incoming);
              }
              await executeBulkUpsert(orderConnection, 'notifications',
                ['id', 'recipient_id', 'recipient_role', 'created_at', 'data_json'],
                batchRows, ['recipient_id', 'recipient_role', 'created_at', 'data_json']);
            }
          }

          const linkedEnquiries = (Array.isArray(db.enquiries) ? getChangedRelationalRecords(db, 'enquiries', previousSignatures) : [])
            .filter((entry: any) => entry?.id && (
              linkedEnquiryIds.has(String(entry.id)) ||
              orderRelatedIds.has(String(entry.wonOrderId || '').trim())
            ));
          if (linkedEnquiries.length) {
            const enquiryRows = linkedEnquiries.map((entry: any) => {
              const { inquiryItems: _inquiryItems, convertedOrderItems: _convertedOrderItems, ...enquiryHeader } = entry;
              return [
                String(entry.id), entry.customerName || entry.name || '', entry.mobile || '', entry.email || '',
                entry.shopName || '', entry.status || 'new', JSON.stringify(enquiryHeader)
              ];
            });
            const entryRows: any[][] = [];
            for (const enquiry of linkedEnquiries) {
              for (const [entryType, entries] of [
                ['INQUIRY', enquiry.inquiryItems],
                ['CONVERTED_ORDER', enquiry.convertedOrderItems]
              ] as const) {
                if (!Array.isArray(entries)) continue;
                entries.forEach((entry: any, entryPosition: number) => {
                  entryRows.push([String(enquiry.id), entryType, entryPosition, JSON.stringify(entry)]);
                });
              }
            }
            await executeBulkUpsert(orderConnection, 'enquiries',
              ['id', 'customer_name', 'mobile', 'email', 'shop_name', 'status', 'data_json'],
              enquiryRows, ['customer_name', 'mobile', 'email', 'shop_name', 'status', 'data_json']);
            for (const enquiry of linkedEnquiries) {
              await orderConnection.execute('DELETE FROM enquiry_entries WHERE enquiry_id = ?', [String(enquiry.id)]);
            }
            await executeBulkUpsert(orderConnection, 'enquiry_entries',
              ['enquiry_id', 'entry_type', 'entry_position', 'data_json'], entryRows, ['data_json']);
          }

          const tombstoneIds = Array.from(orderTombstoneIds);
          for (let offset = 0; offset < tombstoneIds.length; offset += 250) {
            const batch = tombstoneIds.slice(offset, offset + 250);
            await orderConnection.execute(
              `INSERT INTO deleted_records (id, entity_type) VALUES ${batch.map(() => '(?, ?)').join(', ')}
               ON DUPLICATE KEY UPDATE entity_type = VALUES(entity_type)`,
              batch.flatMap(id => [id, 'order'])
            );
            await orderConnection.execute(
              `DELETE FROM order_items WHERE order_id IN (${batch.map(() => '?').join(', ')})`,
              batch
            );
            await orderConnection.execute(
              `DELETE FROM orders WHERE id IN (${batch.map(() => '?').join(', ')})`,
              batch
            );
          }
        }
        const highestCommittedOrderSequence = changedOrderIds.reduce((highest, id) => {
          const match = id.match(/_(\d+)$/);
          const sequence = match ? Number(match[1]) : 0;
          return Number.isSafeInteger(sequence) ? Math.max(highest, sequence) : highest;
        }, 0);
        if (highestCommittedOrderSequence > 0) {
          await orderConnection.execute(
            `INSERT INTO hoc_kv_store (k, v) VALUES (?, CAST(? AS CHAR))
             ON DUPLICATE KEY UPDATE v = CAST(GREATEST(CAST(v AS UNSIGNED), CAST(VALUES(v) AS UNSIGNED)) AS CHAR)`,
            ['hoc_order_id_sequence', highestCommittedOrderSequence]
          );
        }
        if (ownsOrderConnection) {
          await orderConnection.commit();
          invalidateMonthlyOrderSummaryCache();
        }
      } catch (error) {
        if (ownsOrderConnection) await orderConnection.rollback();
        throw error;
      } finally {
        if (ownsOrderConnection) orderConnection.release();
      }
    }

    if ((!onlyCollection || onlyCollection === 'enquiries') && Array.isArray(db.enquiries)) {
      const changedEnquiries = getChangedRelationalRecords(db, 'enquiries', previousSignatures).filter((e: any) => e?.id);
      const rows = changedEnquiries.map((e: any) => {
        const { inquiryItems: _inquiryItems, convertedOrderItems: _convertedOrderItems, ...enquiryHeader } = e;
        return [
        String(e.id), e.customerName || e.name || '', e.mobile || '', e.email || '',
        e.shopName || '', e.status || 'new', JSON.stringify(enquiryHeader)
        ];
      });
      const entryRows: any[][] = [];
      for (const enquiry of changedEnquiries) {
        for (const [entryType, entries] of [
          ['INQUIRY', enquiry.inquiryItems],
          ['CONVERTED_ORDER', enquiry.convertedOrderItems]
        ] as const) {
          if (!Array.isArray(entries)) continue;
          entries.forEach((entry: any, entryPosition: number) => {
            entryRows.push([String(enquiry.id), entryType, entryPosition, JSON.stringify(entry)]);
          });
        }
      }
      const previousEnquiries = previousSignatures?.get('enquiries');
      const currentIds = new Set(db.enquiries.map((entry: any) => String(entry?.id || '').trim()).filter(Boolean));
      const removedIds = previousEnquiries
        ? Array.from(previousEnquiries.keys()).filter(id => !currentIds.has(id))
        : [];
      const enquiryConnection = await currentPool.getConnection();
      try {
        await enquiryConnection.beginTransaction();
        await executeBulkUpsert(enquiryConnection, 'enquiries',
          ['id', 'customer_name', 'mobile', 'email', 'shop_name', 'status', 'data_json'],
          rows, ['customer_name', 'mobile', 'email', 'shop_name', 'status', 'data_json']);
        for (const enquiry of changedEnquiries) {
          await enquiryConnection.execute('DELETE FROM enquiry_entries WHERE enquiry_id = ?', [String(enquiry.id)]);
        }
        await executeBulkUpsert(enquiryConnection, 'enquiry_entries',
          ['enquiry_id', 'entry_type', 'entry_position', 'data_json'], entryRows,
          ['data_json']);
        for (let offset = 0; offset < removedIds.length; offset += 200) {
          const batch = removedIds.slice(offset, offset + 200);
          const placeholders = batch.map(() => '?').join(', ');
          await enquiryConnection.execute(`DELETE FROM enquiry_entries WHERE enquiry_id IN (${placeholders})`, batch);
          await enquiryConnection.execute(`DELETE FROM enquiries WHERE id IN (${placeholders})`, batch);
        }
        await enquiryConnection.commit();
      } catch (error) {
        await enquiryConnection.rollback();
        throw error;
      } finally {
        enquiryConnection.release();
      }
    }

    if ((!onlyCollection || onlyCollection === 'members') && Array.isArray(db.members)) {
      const rows = getChangedRelationalRecords(db, 'members', previousSignatures).filter((member: any) => member?.id).map((member: any) => [
        String(member.id), member.memberId || '', member.name || '', member.role || '',
        member.mobile || '', member.email || '', member.status || 'ACTIVE', JSON.stringify(member)
      ]);
      await executeBulkUpsert(currentPool, 'members',
        ['id', 'member_id', 'name', 'role', 'mobile', 'email', 'status', 'data_json'],
        rows, ['member_id', 'name', 'role', 'mobile', 'email', 'status', 'data_json']);
    }

    if ((!onlyCollection || onlyCollection === 'customers') && Array.isArray(db.customers)) {
      const rows = getChangedRelationalRecords(db, 'customers', previousSignatures).filter((customer: any) => customer?.id).map((customer: any) => [
        String(customer.id), customer.shopName || '', customer.ownerName || customer.name || '',
        customer.mobile || '', customer.email || '', customer.status || 'approved', JSON.stringify(customer)
      ]);
      await executeBulkUpsert(currentPool, 'customers',
        ['id', 'shop_name', 'owner_name', 'mobile', 'email', 'status', 'data_json'],
        rows, ['shop_name', 'owner_name', 'mobile', 'email', 'status', 'data_json']);
    }

    if ((!onlyCollection || onlyCollection === 'crmCalls') && Array.isArray(db.crmCalls)) {
      await syncActivityRows(db, currentPool, previousSignatures, 'crmCalls', 'crm_calls', (call: any) => [
        String(call.id), String(call.userId || ''), String(call.customerId || ''),
        toSqlDateOrNull(call.timestamp || call.createdAt || call.date), JSON.stringify(call)
      ]);
    }

    if ((!onlyCollection || onlyCollection === 'crmVisits') && Array.isArray(db.crmVisits)) {
      await syncActivityRows(db, currentPool, previousSignatures, 'crmVisits', 'crm_visits', (visit: any) => [
        String(visit.id), String(visit.userId || ''), String(visit.customerId || ''),
        toSqlDateOrNull(visit.timestamp || visit.createdAt || visit.date), JSON.stringify(visit)
      ]);
    }

    if ((!onlyCollection || onlyCollection === 'notifications') && Array.isArray(db.notifications)) {
      await syncActivityRows(db, currentPool, previousSignatures, 'notifications', 'notifications', (notification: any) => [
        String(notification.id), String(notification.recipientId || ''),
        String(notification.recipientRole || 'ALL').toUpperCase(),
        toSqlDateOrNull(notification.createdAt), JSON.stringify(notification)
      ]);
    }

    const crmDomains = [
      ['crmContacts', 'crm_contacts'],
      ['crmProspects', 'crm_prospects'],
      ['crmOpportunities', 'crm_opportunities'],
      ['crmFollowUps', 'crm_followups'],
      ['crmTargets', 'crm_targets']
    ] as const;
    for (const [collection, table] of crmDomains) {
      if ((!onlyCollection || onlyCollection === collection) && Array.isArray(db[collection])) {
        await syncActivityRows(db, currentPool, previousSignatures, collection, table, (record: any) => [
          String(record.id), String(record.userId || record.createdById || record.assignedSalesRepId || record.repId || record.actorId || ''), String(record.customerId || ''),
          toSqlDateOrNull(record.timestamp || record.createdAt || record.date || record.dueDate), JSON.stringify(record)
        ]);
      }
    }

    for (const [collection, table] of AUXILIARY_DOMAIN_TABLES) {
      if ((!onlyCollection || onlyCollection === collection) && Array.isArray(db[collection])) {
        await syncActivityRows(db, currentPool, previousSignatures, collection, table, (record: any) => [
          String(record.id),
          String(record.userId || record.createdById || record.requesterId || record.postedById || ''),
          String(record.customerId || record.partyId || record.masterOrderId || record.orderId || ''),
          toSqlDateOrNull(record.timestamp || record.createdAt || record.date || record.postedAt || record.updatedAt || record.issuedAt),
          JSON.stringify(record)
        ]);
      }
    }

    if ((!onlyCollection || onlyCollection === 'settings') && db.settings && typeof db.settings === 'object') {
      const previousSettings = previousSignatures?.get('settings');
      const currentKeys = new Set(Object.keys(db.settings).map(String));
      const removedKeys = previousSettings
        ? Array.from(previousSettings.keys()).filter(settingKey => !currentKeys.has(settingKey))
        : [];
      for (let offset = 0; offset < removedKeys.length; offset += 200) {
        const batch = removedKeys.slice(offset, offset + 200);
        await currentPool.execute(`DELETE FROM settings WHERE setting_key IN (${batch.map(() => '?').join(', ')})`, batch);
      }
      const rows = Object.entries(db.settings)
        .filter(([key, value]) => !previousSettings || previousSettings.get(String(key)) !== relationalRecordFingerprint(value))
        .map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]);
      await executeBulkUpsert(currentPool, 'settings',
        ['setting_key', 'setting_value'], rows, ['setting_value']);
    }
    return true;
  } catch (err: any) {
    console.error('[Hostinger MySQL] Error synchronizing relational tables:', err);
    if (err?.code === 'ORDER_VERSION_CONFLICT' || isRetryableMySqlConnectionError(err)) throw err;
    return false;
  }
}

const ORDER_LIST_BACKFILL_KEY = 'orders_list_columns_v2';
let orderListBackfillReady = false;
let orderListBackfillRunning = false;
let orderListBackfillTask: Promise<void> | null = null;

export function isOrderListBackfillReady(): boolean {
  return orderListBackfillReady;
}

/** The list-column checkpoint protects these values, so verify the values themselves on restart. */
export type OrderListColumnParityAudit = {
  matches: boolean;
  checkedOrderCount: number;
  mismatchCounts: Record<string, number>;
  mismatchSamples: Array<{ orderId: string; field: string }>;
  readFailed: boolean;
};

export async function auditOrderListColumnParity(connectionOverride?: any): Promise<OrderListColumnParityAudit> {
  const currentPool = connectionOverride || pool;
  const mismatchCounts: Record<string, number> = {};
  const mismatchSamples: Array<{ orderId: string; field: string }> = [];
  let checkedOrderCount = 0;
  const mismatch = (orderId: unknown, field: string) => {
    mismatchCounts[field] = (mismatchCounts[field] || 0) + 1;
    if (mismatchSamples.length < 20) mismatchSamples.push({ orderId: String(orderId || ''), field });
  };
  if (!currentPool) return { matches: false, checkedOrderCount, mismatchCounts, mismatchSamples, readFailed: true };
  try {
    const [rows]: any = await currentPool.execute(
      'SELECT id, status, order_status, terminal_at, archived_at, sales_rep_id, reference_mobile, data_json FROM orders ORDER BY id'
    );
    for (const row of Array.isArray(rows) ? rows : []) {
      checkedOrderCount++;
      let order: any;
      try { order = JSON.parse(String(row.data_json || 'null')); } catch { mismatch(row.id, 'data_json'); continue; }
      if (!order || typeof order !== 'object') { mismatch(row.id, 'data_json'); continue; }
      const terminal = getOrderTerminalStatus(order);
      const expectedTerminalAt = getOrderTerminalAt(order, terminal);
      const sameDate = (left: any, right: any) => {
        if (left == null || left === '') return right == null || right === '';
        const a = new Date(left).getTime();
        const b = right == null || right === '' ? Number.NaN : new Date(right).getTime();
        // These columns are DATETIME (no fractional-second precision). MySQL
        // drops milliseconds on write, so compare at the precision it stores.
        return Number.isFinite(a) && Number.isFinite(b) && Math.floor(a / 1000) === Math.floor(b / 1000);
      };
      if (String(row.order_status || '').trim().toUpperCase() !== normalizeOrderStatusForSql(order)) mismatch(row.id, 'order_status');
      if (!sameDate(row.terminal_at, expectedTerminalAt)) mismatch(row.id, 'terminal_at');
      if (!sameDate(row.archived_at, order.archivedAt || null)) mismatch(row.id, 'archived_at');
      if (String(row.sales_rep_id || '') !== String(order.salesRepId || '')) mismatch(row.id, 'sales_rep_id');
      if (String(row.reference_mobile || '') !== normalizeOrderReferenceMobile(order.referenceId)) mismatch(row.id, 'reference_mobile');
    }
    return { matches: mismatchSamples.length === 0 && Object.values(mismatchCounts).every(count => count === 0), checkedOrderCount, mismatchCounts, mismatchSamples, readFailed: false };
  } catch (error) {
    console.error('[Hostinger MySQL] Could not verify order-list column parity:', error);
    return { matches: false, checkedOrderCount, mismatchCounts, mismatchSamples, readFailed: true };
  }
}

export async function hasOrderListColumnParity(connectionOverride?: any): Promise<boolean> {
  return (await auditOrderListColumnParity(connectionOverride)).matches;
}

export function getOrderListBackfillFailureProgress(
  checkpoint: string,
  processedCount: number,
  parityFailed: boolean
): { checkpoint: string; processedCount: number } {
  return parityFailed ? { checkpoint: '', processedCount: 0 } : { checkpoint, processedCount };
}

/**
 * Start the order-list index backfill outside the request path. Progress is
 * checkpointed after small primary-key batches so deploy restarts can resume.
 */
export function startOrderListColumnBackfill(): Promise<void> {
  if (orderListBackfillReady) return Promise.resolve();
  if (orderListBackfillTask) return orderListBackfillTask;
  const task = runOrderListColumnBackfill();
  const sharedTask = task.finally(() => {
    if (orderListBackfillTask === sharedTask) orderListBackfillTask = null;
  });
  orderListBackfillTask = sharedTask;
  return sharedTask;
}

/** Run the list read only after the checkpoint's parity invariant is verified. */
export async function loadOrderListAfterBackfill<T>(
  isReady: () => boolean,
  backfill: () => Promise<void>,
  read: () => Promise<T | null>
): Promise<T | null> {
  if (!isReady()) await backfill();
  if (!isReady()) return null;
  return read();
}

async function runOrderListColumnBackfill(): Promise<void> {
  if (orderListBackfillReady) return;
  orderListBackfillRunning = true;
  let currentPool: mysql.Pool | null = null;
  let stateRows: any;
  try {
    currentPool = await initMySQLPool();
    if (!currentPool) {
      orderListBackfillRunning = false;
      return;
    }
    [stateRows] = await currentPool.execute(
      'SELECT checkpoint_value, status, processed_count FROM hoc_migration_checkpoints WHERE migration_key = ? LIMIT 1',
      [ORDER_LIST_BACKFILL_KEY]
    );
  } catch (error) {
    orderListBackfillRunning = false;
    console.error('[Hostinger MySQL] Unable to start order-list index backfill:', error);
    return;
  }
  if (String(stateRows?.[0]?.status || '') === 'complete' && await hasOrderListColumnParity(currentPool)) {
    orderListBackfillReady = true;
    orderListBackfillRunning = false;
    return;
  }

  await (async () => {
    let checkpoint = String(stateRows?.[0]?.status || '') === 'complete' ? '' : String(stateRows?.[0]?.checkpoint_value || '');
    let processedCount = checkpoint ? Number(stateRows?.[0]?.processed_count || 0) : 0;
    let parityFailureCheckpointReset = false;
    try {
      if (!String(stateRows?.[0]?.status || '').match(/^(running|pending)$/)) {
        await currentPool.execute(
          `INSERT INTO hoc_migration_checkpoints (migration_key, checkpoint_value, status, processed_count)
           VALUES (?, ?, 'pending', 0)
           ON DUPLICATE KEY UPDATE checkpoint_value = VALUES(checkpoint_value), status = 'pending', processed_count = 0`,
          [ORDER_LIST_BACKFILL_KEY, '']
        );
      }
      for (;;) {
        const [rows]: any = await currentPool.execute(
          'SELECT id, status, order_status, archived_at, data_json, updated_at FROM orders WHERE id > ? ORDER BY id ASC LIMIT 100',
          [checkpoint]
        );
        const batch = Array.isArray(rows) ? rows : [];
        if (!batch.length) {
          const parityAudit = await auditOrderListColumnParity(currentPool);
          if (!parityAudit.matches) {
            const retryProgress = getOrderListBackfillFailureProgress(checkpoint, processedCount, true);
            await currentPool.execute(
              `INSERT INTO hoc_migration_checkpoints (migration_key, checkpoint_value, status, processed_count)
               VALUES (?, '', 'pending', 0)
               ON DUPLICATE KEY UPDATE checkpoint_value = '', status = 'pending', processed_count = 0`,
              [ORDER_LIST_BACKFILL_KEY]
            );
            checkpoint = retryProgress.checkpoint;
            processedCount = retryProgress.processedCount;
            parityFailureCheckpointReset = true;
            console.error('[Hostinger MySQL] Order-list column parity still differs after backfill:', JSON.stringify({
              checkedOrderCount: parityAudit.checkedOrderCount,
              mismatchCounts: parityAudit.mismatchCounts,
              mismatchSamples: parityAudit.mismatchSamples,
              readFailed: parityAudit.readFailed
            }));
            throw new Error('Order-list indexed-column invariant failed after backfill; checkpoint reset to restart from the first order.');
          }
          await currentPool.execute(
            `INSERT INTO hoc_migration_checkpoints (migration_key, checkpoint_value, status, processed_count)
             VALUES (?, ?, 'complete', ?)
             ON DUPLICATE KEY UPDATE status = 'complete', processed_count = VALUES(processed_count)`,
            [ORDER_LIST_BACKFILL_KEY, checkpoint, processedCount]
          );
          orderListBackfillReady = true;
          return;
        }

        for (let start = 0; start < batch.length; start += 10) {
          const writes = batch.slice(start, start + 10).map(async (row: any) => {
            let order: any = {
              status: row.status,
              orderStatus: row.order_status,
              archivedAt: row.archived_at
            };
            try {
              order = row.data_json ? JSON.parse(String(row.data_json)) : {
                status: row.order_status || row.status,
                orderStatus: row.order_status || row.status,
                archivedAt: row.archived_at
              };
            } catch {
              // Keep legacy indexed columns authoritative when one row's JSON is malformed.
              order = {
                status: row.order_status || row.status,
                orderStatus: row.order_status || row.status,
                archivedAt: row.archived_at
              };
            }
            const terminalStatus = getOrderTerminalStatus(order);
            const terminalAt = getOrderTerminalAt(order, terminalStatus);
            const orderStatus = normalizeOrderStatusForSql(order);
            await currentPool.execute(
              'UPDATE orders SET order_status = ?, terminal_at = ?, archived_at = ?, sales_rep_id = ?, reference_mobile = ? WHERE id = ? AND updated_at = ?',
              [orderStatus, terminalAt, order.archivedAt ? new Date(order.archivedAt) : null, String(order.salesRepId || ''), normalizeOrderReferenceMobile(order.referenceId), String(row.id), row.updated_at]
            );
          });
          await Promise.all(writes);
        }

        checkpoint = String(batch[batch.length - 1].id);
        processedCount += batch.length;
        await currentPool.execute(
          `INSERT INTO hoc_migration_checkpoints (migration_key, checkpoint_value, status, processed_count)
           VALUES (?, ?, 'running', ?)
           ON DUPLICATE KEY UPDATE checkpoint_value = VALUES(checkpoint_value), status = 'running', processed_count = VALUES(processed_count)`,
          [ORDER_LIST_BACKFILL_KEY, checkpoint, processedCount]
        );
        await new Promise(resolve => setTimeout(resolve, 75));
      }
    } catch (error) {
      console.error('[Hostinger MySQL] Order-list index backfill paused at checkpoint:', checkpoint, error);
      if (!parityFailureCheckpointReset) {
        try {
          await currentPool.execute(
            `INSERT INTO hoc_migration_checkpoints (migration_key, checkpoint_value, status, processed_count)
             VALUES (?, ?, 'pending', ?)
             ON DUPLICATE KEY UPDATE checkpoint_value = VALUES(checkpoint_value), status = 'pending', processed_count = VALUES(processed_count)`,
            [ORDER_LIST_BACKFILL_KEY, checkpoint, processedCount]
          );
        } catch (checkpointError) {
          console.error('[Hostinger MySQL] Could not persist the order-list backfill retry checkpoint:', {
            checkpoint, processedCount, error: checkpointError
          });
        }
      }
    } finally {
      orderListBackfillRunning = false;
    }
  })();
}

export interface OrderListWindowResult {
  orders: any[];
  totalMatches: number;
  statusCounts: Record<string, number>;
  factoryOrderCounts: { total: number; running: number; completed: number; cancelled: number; rejected: number };
  hasMore: boolean;
  nextCursor: string | null;
}

// The production pool has five connections. Reserve capacity for writes and
// other requests while reading large order lists in bounded batches.
const orderItemReadQueue = new BoundedReadQueue(2);

export async function hydrateOrderItems(currentPool: mysql.Pool, orders: any[]): Promise<void> {
  // Legacy headers already carrying lines are authoritative in this read path.
  // Avoid issuing item queries for those orders; the assignment below already
  // leaves their items unchanged.
  const orderIds = Array.from(new Set(orders
    .filter(order => !Array.isArray(order?.items) || order.items.length === 0)
    .map(order => String(order?.id || '')).filter(Boolean)));
  const itemsByOrder = new Map<string, any[]>();
  const batches: string[][] = [];
  for (let offset = 0; offset < orderIds.length; offset += 400) batches.push(orderIds.slice(offset, offset + 400));
  // Limit both queued work per request and active work across requests.
  for (let offset = 0; offset < batches.length; offset += 2) {
    const results = await Promise.all(batches.slice(offset, offset + 2).map(batch => orderItemReadQueue.run(() =>
      currentPool.execute(
        `SELECT id, order_id, product_id, model_number, item_name, quantity, unit_price, wattage, data_json
           FROM order_items WHERE order_id IN (${batch.map(() => '?').join(', ')}) ORDER BY order_id, id`,
        batch
      )
    )));
    for (const [rows] of results as any[]) {
      for (const row of Array.isArray(rows) ? rows : []) {
        let item: any = null;
        try { item = row.data_json ? JSON.parse(String(row.data_json)) : null; } catch {}
        if (!item || typeof item !== 'object') item = {
          productId: row.product_id || '', modelNumber: row.model_number || '',
          name: row.item_name || '', quantity: Number(row.quantity || 1),
          unitPrice: Number(row.unit_price || 0), wattage: row.wattage || ''
        };
        item.id = String(row.id);
        const orderId = String(row.order_id || '');
        const entries = itemsByOrder.get(orderId) || [];
        entries.push(item);
        itemsByOrder.set(orderId, entries);
      }
    }
  }
  for (const order of orders) {
    const items = itemsByOrder.get(String(order?.id || ''));
    // Legacy headers can contain the latest edited items. Prefer those when
    // present; current writes store lines separately in order_items.
    if ((!Array.isArray(order.items) || order.items.length === 0) && items?.length) {
      if (items.every(item => Number.isInteger(item.linePosition) && item.linePosition >= 0)) {
        items.sort((a, b) => a.linePosition - b.linePosition);
      }
      order.items = items;
    }
  }
}

/** Read one customer's order history from relational headers and item rows. */
async function readOrdersForCustomer(customerId: string): Promise<any[] | null> {
  const normalizedCustomerId = String(customerId || '').trim();
  if (!isOrdersSqlCutoverEnabled() || !normalizedCustomerId) return null;
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;

  try {
    const [rows]: any = await currentPool.execute(
      'SELECT id, data_json, version FROM orders WHERE customer_id = ? ORDER BY created_at DESC, id DESC',
      [normalizedCustomerId]
    );
    const orders = (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
      try {
        const order = JSON.parse(String(row.data_json || 'null'));
        if (!order || typeof order !== 'object') return [];
        return [applySqlOrderVersion(order, row)];
      } catch {
        return [];
      }
    });
    await retryTransientOrderSqlRead(() => hydrateOrderItems(currentPool, orders), 'staff order item details');
    return orders;
  } catch (error) {
    console.error('[Hostinger MySQL] Customer-scoped order read failed; using the in-memory fallback:', error);
    return null;
  }
}

// Scope caches never share mutable order objects with request handlers.
const scopedOrderReadCache = new TtlSingleFlightCache<any[] | null>(5_000);

export async function loadOrdersForCustomer(customerId: string): Promise<any[] | null> {
  const id = String(customerId || '').trim();
  if (!id || !isOrdersSqlCutoverEnabled()) return null;
  const { value } = await scopedOrderReadCache.getOrLoad(JSON.stringify(['customer', id]), () => readOrdersForCustomer(id));
  return value === null ? null : structuredClone(value);
}

const TRANSIENT_ORDER_SQL_READ_CODES = new Set([
  'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE', 'EHOSTUNREACH', 'ENETUNREACH',
  'PROTOCOL_CONNECTION_LOST', 'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR', 'ER_CON_COUNT_ERROR', 'ER_SERVER_SHUTDOWN'
]);

/** Retry only transient connection failures around idempotent SQL reads; never retry writes. */
export async function retryTransientOrderSqlRead<T>(
  read: () => Promise<T>,
  operation: string,
  maxAttempts = 2
): Promise<T> {
  let lastError: any;
  for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt += 1) {
    try {
      return await read();
    } catch (error: any) {
      lastError = error;
      const code = String(error?.code || '').toUpperCase();
      if (!TRANSIENT_ORDER_SQL_READ_CODES.has(code) || attempt >= maxAttempts) throw error;
      console.warn('[Hostinger MySQL] Retrying transient order read', JSON.stringify({ operation, code, attempt }));
      await new Promise(resolve => setTimeout(resolve, 100 * attempt));
    }
  }
  throw lastError;
}

/** Read one SQL order set without making list-column backfill readiness a read prerequisite. */
export async function loadOrdersFromPool(currentPool: mysql.Pool): Promise<any[] | null> {
  try {
    const [rows]: any = await retryTransientOrderSqlRead(
      () => currentPool.execute('SELECT id, data_json, version FROM orders ORDER BY created_at DESC, id DESC'),
      'staff order list'
    );
    const orders = (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
      try {
        const order = JSON.parse(String(row.data_json || 'null'));
        if (!order || typeof order !== 'object') return [];
        return [applySqlOrderVersion(order, row)];
      } catch {
        return [];
      }
    });
    await hydrateOrderItems(currentPool, orders);
    return orders;
  } catch (error) {
    console.error('[Hostinger MySQL] Staff order read failed:', error);
    return null;
  }
}

/** Read only orders carrying approval records or referenced by a recorded request. */
export async function loadOrderApprovalSourcesFromMySQL(references: string[]): Promise<any[] | null> {
  if (!isOrdersSqlCutoverEnabled()) return null;
  const pool = await initMySQLPool();
  if (!pool) return null;
  const ids = Array.from(new Set(references.map(String).filter(Boolean)));
  const json = "(CASE WHEN JSON_VALID(data_json) THEN data_json ELSE '{}' END)";
  const predicates = [
    `JSON_LENGTH(JSON_EXTRACT(${json}, '$.approvalHistory')) > 0`,
    `JSON_LENGTH(JSON_EXTRACT(${json}, '$.modificationRequests')) > 0`,
    `JSON_EXTRACT(${json}, '$.pendingApproval') IS NOT NULL`
  ];
  const params: string[] = [];
  if (ids.length) {
    const marks = ids.map(() => '?').join(', ');
    predicates.push(`id IN (${marks})`, `JSON_UNQUOTE(JSON_EXTRACT(${json}, '$.masterOrderId')) IN (${marks})`);
    params.push(...ids, ...ids);
  }
  try {
    const [rows]: any = await retryTransientOrderSqlRead(
      () => pool.execute(`SELECT id, data_json FROM orders WHERE ${predicates.join(' OR ')}`, params),
      'order approval sources'
    );
    return (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
      try {
        const order = JSON.parse(String(row.data_json || 'null'));
        return order && typeof order === 'object' ? [{ ...order, id: String(row.id) }] : [];
      } catch { return []; }
    });
  } catch (error) {
    console.error('[Hostinger MySQL] Order approval source read failed:', error);
    return null;
  }
}

/**
 * Keep ordinary order reads available while the resumable indexed-column backfill
 * runs in the background. The full SQL order rows remain authoritative meanwhile.
 */
export async function readOrderListWithoutBackfillGate(
  currentPool: mysql.Pool | null,
  isReady: () => boolean,
  startBackfill: () => Promise<void>
): Promise<any[] | null> {
  if (!currentPool) return null;
  if (!isReady()) {
    void startBackfill().catch(error => {
      console.error('[Hostinger MySQL] Background order-list backfill failed:', error);
    });
  }
  return loadOrdersFromPool(currentPool);
}

// Keep summary inputs in their original JSON types. SQL list columns can still
// be missing for legacy rows and are not the authority for these predicates.


type MonthlyOrderSummaryResult = {
  orders: any[];
  timing: { pool: number; acquire: number; sql: number; decode: number; cache?: number };
  metrics: { rows: number; projectedBytes: number };
};

const MONTHLY_ORDER_SUMMARY_CACHE_TTL_MS = 10_000;
const monthlyOrderSummaryCache = new TtlSingleFlightCache<MonthlyOrderSummaryResult | null>(MONTHLY_ORDER_SUMMARY_CACHE_TTL_MS);
const orderListReadCache = new TtlSingleFlightCache<any[] | null>(5_000);
const orderWindowReadCache = new TtlSingleFlightCache<OrderListWindowResult | null>(1_000, Date.now, 32);
const sideEffectDisplayCache = new TtlSingleFlightCache<any[] | null>(1_000, Date.now, 5);
const CATALOG_READ_CACHE_TTL_MS = 5_000;
const productsCatalogReadCache = new TtlSingleFlightCache<any[]>(CATALOG_READ_CACHE_TTL_MS);
const categoriesCatalogReadCache = new TtlSingleFlightCache<any[]>(CATALOG_READ_CACHE_TTL_MS);

export function invalidateMonthlyOrderSummaryCache(): void {
  monthlyOrderSummaryCache.clear();
  orderListReadCache.clear();
  orderWindowReadCache.clear();
  sideEffectDisplayCache.clear();
  scopedOrderReadCache.clear();
}

export function invalidateCatalogReadCaches(): void {
  productsCatalogReadCache.clear();
  categoriesCatalogReadCache.clear();
}

export async function loadMonthlyOrderSummaryRows(scope = 'all'): Promise<MonthlyOrderSummaryResult | null> {
  const normalizedScope = String(scope || 'all').toLowerCase();
  const started = performance.now();
  const { value, cacheHit, shared } = await monthlyOrderSummaryCache.getOrLoad(
    normalizedScope,
    () => loadMonthlyOrderSummaryRowsUncached(normalizedScope)
  );
  if (!value) return null;
  if (cacheHit || shared) {
    const cacheMs = performance.now() - started;
    console.info('[Orders Perf] Monthly summary cache reuse', JSON.stringify({
      scope: normalizedScope, cacheHit, shared, rows: value.metrics.rows, cacheMs: Math.round(cacheMs)
    }));
    return { ...value, timing: { pool: 0, acquire: 0, sql: 0, decode: 0, cache: cacheMs } };
  }
  return value;
}

async function loadMonthlyOrderSummaryRowsUncached(scope = 'all'): Promise<MonthlyOrderSummaryResult | null> {
  const started = performance.now();
  const pool = await initMySQLPool();
  if (!pool) return null;
  const poolReady = performance.now();
  try {
    const connection = await pool.getConnection();
    const acquired = performance.now();
    let rows: mysql.RowDataPacket[];
    try {
      [rows] = await connection.query<mysql.RowDataPacket[]>(
        buildMonthlyOrderSummarySql(scope)
      );
    } finally {
      connection.release();
    }
    const fetched = performance.now();
    const orders = rows.map(row => {
      const order: Record<string, unknown> = { id: String(row.id).trim() };
      for (const field of monthlySummaryFields) {
        if (row[field] !== null) order[field] = JSON.parse(row[field]);
      }
      return order;
    });
    const timing = {
      pool: poolReady - started, acquire: acquired - poolReady,
      sql: fetched - acquired, decode: performance.now() - fetched
    };
    const projectedBytes = Buffer.byteLength(JSON.stringify(orders));
    if (timing.sql >= 100 || timing.decode >= 100) {
      console.info('[Orders Perf] Monthly summary projection', JSON.stringify({
        scope: String(scope || 'all').toLowerCase(), rows: rows.length, projectedBytes,
        sqlMs: Math.round(timing.sql), decodeMs: Math.round(timing.decode)
      }));
    }
    return { orders, timing, metrics: { rows: rows.length, projectedBytes } };
  } catch (error) {
    console.error('[Hostinger MySQL] Monthly order summary read failed:', error);
    return null;
  }
}

/** Read the staff order dashboard from relational order headers and entries after cutover. */
export async function loadOrdersFromRelational(): Promise<any[] | null> {
  if (!isOrdersSqlCutoverEnabled()) return null;
  const { value } = await orderListReadCache.getOrLoad('all', async () => {
    const currentPool = await initMySQLPool();
    return readOrderListWithoutBackfillGate(currentPool, isOrderListBackfillReady, startOrderListColumnBackfill);
  });
  // Request handlers project and normalize orders in place. Keep cached SQL rows private.
  return value === null ? null : structuredClone(value);
}

/** Read sales-owned orders by indexed rep, customer, and normalized mobile keys. */
export type OrderSideEffectCollection = 'stockGeneral' | 'stockJvRecords' | 'materialRequests' | 'orderRequests' | 'approvalRequests';

export async function loadOrderByIdFromRelational(id: string): Promise<{ order: any | null; available: boolean }> {
  if (!isOrdersSqlCutoverEnabled()) return { order: null, available: false };
  if (!isOrderListBackfillReady()) {
    void startOrderListColumnBackfill().catch(error => console.error('[Hostinger MySQL] Background order-list backfill failed:', error));
  }
  const currentPool = await initMySQLPool();
  if (!currentPool) return { order: null, available: false };
  try {
    const references = buildOrderReferenceCandidates(id);
    if (!references.length) return { order: null, available: true };
    const marks = references.map(() => '?').join(', ');
    // Resolve exact IDs first. A child may share the master's order number.
    let [rows]: any = await retryTransientOrderSqlRead(
      () => currentPool.execute(
        `SELECT id, data_json, version FROM orders WHERE id IN (${marks})
         ORDER BY (id = ?) DESC LIMIT 1`,
        [...references, String(id)]
      ),
      'exact order detail'
    );
    if (!Array.isArray(rows) || !rows.length) {
      const lookup = ['masterOrderId', 'orderNumber', 'orderNo']
        .map(field => `(JSON_VALID(data_json) AND JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.${field}')) IN (${marks}))`).join(' OR ');
      [rows] = await retryTransientOrderSqlRead(
        () => currentPool.execute(
          `SELECT id, data_json, version FROM orders WHERE ${lookup}
           ORDER BY (RIGHT(id, 8) IN ('__PART_A', '__PART_B')) ASC, created_at DESC, id DESC LIMIT 1`,
          [...references, ...references, ...references]
        ),
        'order reference detail'
      );
    }
    if (!Array.isArray(rows) || !rows.length) return { order: null, available: true };
    const order = JSON.parse(String(rows[0].data_json || 'null'));
    if (!order || typeof order !== 'object') return { order: null, available: false };
    const canonicalOrder = applySqlOrderVersion(order, rows[0]);
    await retryTransientOrderSqlRead(() => hydrateOrderItems(currentPool, [canonicalOrder]), 'single order item details');
    return { order: canonicalOrder, available: true };
  } catch (error) {
    console.error('[Hostinger MySQL] Order detail read failed.', error);
    return { order: null, available: false };
  }
}

/** Load the two operational child records used by Mixed Line order history. */
export async function loadMixedChildOrdersFromRelational(parentId: string, parentMasterOrderId?: string, explicitChildIds?: { A?: string; B?: string }, searchLinkedChildren = false): Promise<{ orders: any[]; available: boolean }> {
  if (!isOrdersSqlCutoverEnabled()) return { orders: [], available: false };
  const currentPool = await initMySQLPool();
  if (!currentPool) return { orders: [], available: false };
  try {
    const parentReferences = Array.from(new Set([String(parentId || '').trim(), String(parentMasterOrderId || '').trim()].filter(Boolean)));
    // Bind complete IDs. Comparing two bound strings in SQL can fail when
    // connection and column collations differ on MariaDB.
    const childIds = Array.from(new Set([...parentReferences.flatMap(reference => [`${reference}__PART_A`, `${reference}__PART_B`]), ...Object.values(explicitChildIds || {}).filter((value): value is string => Boolean(value))]));
    if (!childIds.length) return { orders: [], available: true };
    let [rows]: any = await retryTransientOrderSqlRead(
      () => currentPool.execute(
        `SELECT id, data_json, version FROM orders
         WHERE id IN (${childIds.map(() => '?').join(', ')})
         ORDER BY id ASC`,
        childIds
      ),
      'mixed order child history'
    );
    if (searchLinkedChildren && rows.length < 2) {
      // Older splits can have nonstandard child IDs. Only scan linked JSON
      // for known Mixed Line masters, using binary comparison across collations.
      const [linked]: any = await retryTransientOrderSqlRead(
        () => currentPool.execute(
          `SELECT id, data_json, version FROM orders WHERE JSON_VALID(data_json)
           AND CAST(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.mixedParentOrderId')) AS BINARY)
             IN (${parentReferences.map(() => 'CAST(? AS BINARY)').join(', ')})`,
          parentReferences
        ),
        'legacy mixed order links'
      );
      const combined = new Map((Array.isArray(rows) ? rows : []).map((row: any) => [String(row.id), row]));
      for (const row of Array.isArray(linked) ? linked : []) combined.set(String(row.id), row);
      rows = Array.from(combined.values());
    }
    if (!Array.isArray(rows)) return { orders: [], available: false };
    const orders = rows.map((row: any) => {
      const parsed = JSON.parse(String(row.data_json || 'null'));
      if (!parsed || typeof parsed !== 'object') return null;
      const rowId = String(row.id || parsed.id || '');
      const inferredPartCode = /__PART_A$/i.test(rowId) ? 'A' : /__PART_B$/i.test(rowId) ? 'B' : '';
      const partCode = String(parsed.mixedPartCode || inferredPartCode).toUpperCase();
      return applySqlOrderVersion({
        ...parsed,
        id: rowId,
        mixedParentOrderId: parsed.mixedParentOrderId || String(parentId),
        ...(partCode === 'A' || partCode === 'B' ? { mixedPartCode: partCode } : {})
      }, row);
    }).filter(Boolean);
    await retryTransientOrderSqlRead(() => hydrateOrderItems(currentPool, orders), 'mixed order child items');
    return { orders, available: true };
  } catch (error) {
    console.error('[Hostinger MySQL] Mixed Line child history read failed.', error);
    return { orders: [], available: false };
  }
}

export async function loadOrderSideEffectRecordsFromMySQL(
  collection: OrderSideEffectCollection
): Promise<any[] | null> {
  if (!isOrdersSqlCutoverEnabled()) return null;
  const tables: Record<OrderSideEffectCollection, string> = {
    stockGeneral: 'stock_general',
    stockJvRecords: 'stock_jv_records',
    materialRequests: 'material_requests',
    orderRequests: 'order_requests',
    approvalRequests: 'approval_requests'
  };
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;
  try {
    const [rows]: any = await retryTransientOrderSqlRead(
      () => currentPool.execute(`SELECT id, data_json FROM ${tables[collection]} ORDER BY created_at DESC, id DESC`),
      `${collection} side effects`
    );
    return (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
      try {
        const record = JSON.parse(String(row.data_json || 'null'));
        if (!record || typeof record !== 'object') return [];
        record.id = String(row.id);
        return [record];
      } catch {
        return [];
      }
    });
  } catch (error) {
    console.error(`[Hostinger MySQL] Failed loading ${collection} from relational storage.`, error);
    return null;
  }
}

/**
 * Short-lived sharing for read-only dashboards. Mutation preflight must use
 * loadOrderSideEffectRecordsFromMySQL directly to read current SQL state.
 */
export async function loadOrderSideEffectRecordsForDisplay(collection: OrderSideEffectCollection): Promise<any[] | null> {
  const { value } = await sideEffectDisplayCache.getOrLoad(collection, () => loadOrderSideEffectRecordsFromMySQL(collection));
  return value === null ? null : structuredClone(value);
}

export function invalidateOrderSideEffectDisplayCache(): void {
  sideEffectDisplayCache.clear();
}

export function mergeSqlRowsOverSnapshot<T extends { id?: unknown }>(sqlRows: T[], snapshotRows: T[]): T[] {
  const sqlIds = new Set(sqlRows.map(row => String(row?.id || '').trim()).filter(Boolean));
  const legacyRows = snapshotRows.filter(row => !String(row?.id || '').trim() || !sqlIds.has(String(row.id).trim()));
  return [...sqlRows, ...legacyRows];
}

export function createSalesOrderScopeMatcher(options: {
  salesRepIds?: string[];
  customerIds?: string[];
  referenceMobiles?: string[];
}): (order: any) => boolean {
  const salesRepIds = new Set((options.salesRepIds || []).map(id => String(id || '').trim()).filter(Boolean));
  const customerIds = new Set((options.customerIds || []).map(id => String(id || '').trim()).filter(Boolean));
  const referenceMobiles = new Set((options.referenceMobiles || []).map(normalizeOrderReferenceMobile).filter(Boolean));
  return (order: any) => Boolean(order && !order.archivedAt && (
    salesRepIds.has(String(order.salesRepId || '').trim()) ||
    customerIds.has(String(order.customerId || '').trim()) ||
    referenceMobiles.has(normalizeOrderReferenceMobile(order.referenceId))
  ));
}

async function readOrdersForSalesScope(options: {
  salesRepIds?: string[];
  customerIds?: string[];
  referenceMobiles?: string[];
}): Promise<any[] | null> {
  if (!isOrdersSqlCutoverEnabled()) return null;
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;

  if (!isOrderListBackfillReady()) {
    const orders = await readOrderListWithoutBackfillGate(currentPool, isOrderListBackfillReady, startOrderListColumnBackfill);
    const matchesScope = createSalesOrderScopeMatcher(options);
    return orders?.filter(matchesScope) ?? null;
  }

  const salesRepIds = Array.from(new Set((options.salesRepIds || []).map(id => String(id || '').trim()).filter(Boolean)));
  const customerIds = Array.from(new Set((options.customerIds || []).map(id => String(id || '').trim()).filter(Boolean)));
  const referenceMobiles = Array.from(new Set((options.referenceMobiles || []).map(normalizeOrderReferenceMobile).filter(Boolean)));
  const predicates: string[] = [];
  const parameters: any[] = [];
  if (salesRepIds.length) {
    predicates.push(`sales_rep_id IN (${salesRepIds.map(() => '?').join(', ')})`);
    parameters.push(...salesRepIds);
  }
  if (customerIds.length) {
    predicates.push(`customer_id IN (${customerIds.map(() => '?').join(', ')})`);
    parameters.push(...customerIds);
  }
  if (referenceMobiles.length) {
    predicates.push(`reference_mobile IN (${referenceMobiles.map(() => '?').join(', ')})`);
    parameters.push(...referenceMobiles);
  }
  if (!predicates.length) return [];
  try {
    const [rows]: any = await currentPool.execute(
      `SELECT id, data_json, version FROM orders WHERE archived_at IS NULL AND (${predicates.join(' OR ')}) ORDER BY created_at DESC, id DESC`,
      parameters
    );
    const orders = (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
      try {
        const order = JSON.parse(String(row.data_json || 'null'));
        if (!order || typeof order !== 'object') return [];
        return [applySqlOrderVersion(order, row)];
      } catch {
        return [];
      }
    });
    await hydrateOrderItems(currentPool, orders);
    return orders;
  } catch (error) {
    console.error('[Hostinger MySQL] Sales-scoped order read failed:', error);
    return null;
  }
}

export async function loadOrdersForSalesScope(options: {
  salesRepIds?: string[];
  customerIds?: string[];
  referenceMobiles?: string[];
}): Promise<any[] | null> {
  if (!isOrdersSqlCutoverEnabled()) return null;
  const normalizeIds = (ids: string[] = []) => Array.from(new Set(ids.map(id => String(id || '').trim()).filter(Boolean))).sort();
  const scope = {
    salesRepIds: normalizeIds(options.salesRepIds),
    customerIds: normalizeIds(options.customerIds),
    referenceMobiles: normalizeIds((options.referenceMobiles || []).map(normalizeOrderReferenceMobile))
  };
  const key = JSON.stringify(['sales', scope]);
  const { value } = await scopedOrderReadCache.getOrLoad(key, () => readOrdersForSalesScope(scope));
  return value === null ? null : structuredClone(value);
}

/** Load a small terminal-history window directly from the indexed relational table. */
function orderJsonFieldSql(field: string): string {
  return `CASE WHEN JSON_VALID(data_json) THEN NULLIF(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.${field}')), '') ELSE NULL END`;
}

function orderJsonTerminalStatusSql(): string {
  const orderStatus = `UPPER(TRIM(COALESCE(${orderJsonFieldSql('orderStatus')}, ${orderJsonFieldSql('status')}, '')))`;
  const factoryStage = `UPPER(TRIM(COALESCE(${orderJsonFieldSql('factoryStage')}, '')))`;
  const cancellationStatus = `UPPER(TRIM(COALESCE(${orderJsonFieldSql('cancellationStatus')}, '')))`;
  const factoryAcceptanceStatus = `UPPER(TRIM(COALESCE(${orderJsonFieldSql('factoryAcceptanceStatus')}, '')))`;
  return `CASE
    WHEN ${orderStatus} = 'CANCELLED' OR ${factoryStage} = 'CANCELLED' OR ${cancellationStatus} = 'APPROVED' THEN 'CANCELLED'
    WHEN ${orderStatus} = 'REJECTED' OR ${factoryStage} = 'REJECTED' OR ${factoryAcceptanceStatus} = 'REJECTED' THEN 'REJECTED'
    WHEN ${orderStatus} = 'COMPLETED' OR ${factoryStage} = 'COMPLETED' THEN 'COMPLETED'
    ELSE NULL
  END`;
}

type OrderListWindowOptions = {
  window: 'initial' | 'older';
  limit?: number;
  cursor?: string | null;
  now?: Date;
  masterOnly?: boolean;
};

/** Share identical SQL window reads while keeping request projections isolated. */
export async function loadOrderListWindow(options: OrderListWindowOptions): Promise<OrderListWindowResult | null> {
  const limit = Math.max(1, Math.min(50, Math.floor(options.limit || 50)));
  const cursor = options.cursor || null;
  // Untrusted, oversized cursors must not occupy cache keys.
  if (cursor && cursor.length > 2048) return null;
  const key = JSON.stringify([options.window, Boolean(options.masterOnly), limit, cursor]);
  const { value } = await orderWindowReadCache.getOrLoad(key, () =>
    loadOrderListWindowUncached({ ...options, limit, cursor })
  );
  // Callers normalize and project the returned orders in place.
  return value === null ? null : structuredClone(value);
}

async function loadOrderListWindowUncached(options: OrderListWindowOptions): Promise<OrderListWindowResult | null> {
  if (!isOrdersSqlCutoverEnabled()) return null;
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;
  const limit = Math.max(1, Math.min(50, Math.floor(options.limit || 50)));

  try {
    const masterFilter = options.masterOnly
      ? "AND RIGHT(id, 8) NOT IN ('__PART_A', '__PART_B') AND COALESCE(" + orderJsonFieldSql('mixedParentOrderId') + ", '') = ''"
      : '';
    const terminalStatusSql = orderJsonTerminalStatusSql();
    const statusBucketSql = `COALESCE(${terminalStatusSql}, UPPER(TRIM(COALESCE(${orderJsonFieldSql('orderStatus')}, ${orderJsonFieldSql('status')}, ${orderJsonFieldSql('factoryStage')}, 'PENDING'))))`;
    const [summaryRows]: any = await currentPool.execute(
      `SELECT ${statusBucketSql} AS order_status, COUNT(*) AS row_count FROM orders WHERE archived_at IS NULL ${masterFilter} GROUP BY order_status`
    );
    const statusCounts: Record<string, number> = {};
    let totalMatches = 0;
    for (const row of Array.isArray(summaryRows) ? summaryRows : []) {
      const status = String(row.order_status || 'PENDING').toUpperCase();
      const count = Number(row.row_count) || 0;
      statusCounts[status] = count;
      totalMatches += count;
    }
    const factoryOrderCounts = {
      total: totalMatches,
      completed: statusCounts.COMPLETED || 0,
      cancelled: statusCounts.CANCELLED || 0,
      rejected: statusCounts.REJECTED || 0,
      running: 0
    };
    factoryOrderCounts.running = Math.max(0, factoryOrderCounts.total - factoryOrderCounts.completed - factoryOrderCounts.cancelled - factoryOrderCounts.rejected);

    let cursorAt: Date | null = null;
    let cursorId = '';
    if (options.window === 'older' && options.cursor) {
      try {
        const cursor = JSON.parse(decodeURIComponent(options.cursor));
        const parsed = new Date(cursor.at);
        if (cursor.id && Number.isFinite(parsed.getTime())) {
          cursorAt = parsed;
          cursorId = String(cursor.id);
        }
      } catch {}
    }
    const limitSql = options.masterOnly
      ? `SELECT id, data_json, version, created_at FROM orders
         WHERE archived_at IS NULL ${masterFilter}
         ${cursorAt ? 'AND (created_at < ? OR (created_at = ? AND id < ?))' : ''}
         ORDER BY created_at DESC, id DESC LIMIT ?`
      : options.window === 'older'
        ? `SELECT id, data_json, version, created_at FROM orders
           WHERE archived_at IS NULL AND (${terminalStatusSql}) IS NOT NULL
           AND (created_at < ? OR (created_at = ? AND id < ?))
           ORDER BY created_at DESC, id DESC LIMIT ?`
        : `SELECT id, data_json, version, created_at FROM orders
           WHERE archived_at IS NULL AND (${terminalStatusSql}) IS NOT NULL
           ORDER BY ${retentionCreatedAtSql} DESC, id DESC LIMIT ?`;
    const [resultRows]: any = cursorAt
      ? await currentPool.execute(limitSql, [cursorAt, cursorAt, cursorId, limit + 1])
      : options.window === 'older' && !options.masterOnly
        ? [[], []]
        : await currentPool.execute(limitSql, [limit + 1]);
    const rows = Array.isArray(resultRows) ? resultRows : [];
    const hasMore = rows.length > limit;
    const pageRows = rows.slice(0, limit);
    const last = pageRows[pageRows.length - 1];
    const nextCursor = hasMore && last?.created_at
      ? encodeURIComponent(JSON.stringify({ at: new Date(last.created_at).toISOString(), id: last.id }))
      : null;
    const completedPage = pageRows.map((row: any) => {
      const order = JSON.parse(row.data_json || '{}');
      return applySqlOrderVersion(order, row);
    });
    let pendingOrders: any[] = [];
    if (options.window === 'initial' && !options.masterOnly) {
      const [pendingRows]: any = await currentPool.execute(
        `SELECT id, data_json, version FROM orders WHERE archived_at IS NULL
         AND (${terminalStatusSql}) IS NULL
         ORDER BY created_at DESC, id DESC`
      );
      pendingOrders = (Array.isArray(pendingRows) ? pendingRows : []).map((row: any) => {
        const order = JSON.parse(row.data_json || '{}');
        return applySqlOrderVersion(order, row);
      });
    }
    const visibleOrders = options.window === 'initial' && !options.masterOnly ? [...pendingOrders, ...completedPage] : completedPage;
    await hydrateOrderItems(currentPool, visibleOrders);
    if (options.masterOnly && visibleOrders.length) {
      // Legacy masters may lack the Mixed Line flag. Probe indexed child IDs
      // in batches without scanning the orders JSON column.
      const candidates = visibleOrders.flatMap((order: any) => [
        `${order.id}__PART_A`, `${order.id}__PART_B`,
        ...Object.values(order.mixedPartOrderIds || {}).filter((id): id is string => typeof id === 'string')
      ]);
      const found = new Map<string, any>();
      const unique = Array.from(new Set(candidates));
      for (let offset = 0; offset < unique.length; offset += 400) {
        const ids = unique.slice(offset, offset + 400);
        const [children]: any = await currentPool.execute(
          `SELECT id, data_json FROM orders WHERE id IN (${ids.map(() => '?').join(', ')})`, ids
        );
        for (const row of Array.isArray(children) ? children : []) {
          try { found.set(String(row.id), JSON.parse(String(row.data_json || '{}'))); } catch {}
        }
      }
      // Populate the master line quantities from the same operational facts used
      // by the full order history. Child records remain read-only projections.
      const children = Array.from(found.values());
      await hydrateOrderItems(currentPool, children);
      if (children.length) projectMixedOrderWorkflow([...visibleOrders, ...children]);
      for (const order of visibleOrders) {
        const parts: Record<string, any> = {};
        for (const code of ['A', 'B']) {
          const id = order.mixedPartOrderIds?.[code] || `${order.id}__PART_${code}`;
          const child = found.get(id);
          if (child) parts[code] = { id, factoryDivision: child.factoryDivision, factoryStage: child.factoryStage, orderStatus: child.orderStatus };
        }
        if (parts.A && parts.B) {
          order.factoryDivision = 'MIXED';
          order.mixedPartOrderIds = { A: parts.A.id, B: parts.B.id };
          order.mixedPartStatuses = parts;
        }
      }
    }
    if (options.masterOnly) {
      // Detail and media are fetched when the timeline is opened.
      for (const order of visibleOrders) {
        for (const key of ['orderAuditTrail', 'sourceInquiryTimeline', 'factoryPhotos', 'piRevisions', 'mixedChildren', 'workflowInstructions']) delete order[key];
      }
    }
    return {
      orders: visibleOrders,
      totalMatches,
      statusCounts,
      factoryOrderCounts,
      hasMore,
      nextCursor
    };
  } catch (error) {
    console.error('[Hostinger MySQL] Failed loading paginated order window:', error);
    return null;
  }
}

// Only identical adjacent queued snapshots may share a commit. Any other
// persistence request breaks the chain, preserving write order.
let pendingIdenticalSnapshot: { serialized: string; promise: Promise<boolean> } | null = null;

export function saveToMySQL(
  key: string,
  value: any,
  serializedSnapshot?: string,
  ordersSnapshot?: any[],
  relationalOnly = false,
  orderIds?: string[],
  requestId?: string
): Promise<boolean> {
  const shareable = key === 'hoc_app_db' && serializedSnapshot !== undefined &&
    ordersSnapshot === undefined && !relationalOnly && orderIds === undefined;
  if (shareable && pendingIdenticalSnapshot?.serialized === serializedSnapshot) {
    return pendingIdenticalSnapshot.promise;
  }
  pendingIdenticalSnapshot = null;
  let stableValue: any;
  let stableOrders: any[] | undefined;
  try {
    // Capture the exact request-time snapshot before it enters the async queue.
    stableValue = serializedSnapshot === undefined ? cloneSnapshotForPersistence(value) : JSON.parse(serializedSnapshot);
    stableOrders = ordersSnapshot === undefined ? undefined : JSON.parse(JSON.stringify(ordersSnapshot));
  } catch (error) {
    console.error(`[Hostinger MySQL] Refusing to queue unserializable snapshot for key "${key}".`, error);
    return Promise.resolve(false);
  }
  const queuedAt = Date.now();
  const write = enqueueMySQLWrite(async () => {
    const persistenceStartedAt = Date.now();
    const queueWaitMs = persistenceStartedAt - queuedAt;
    const saved = await saveToMySQLNow(key, stableValue, false, stableOrders, relationalOnly, orderIds);
    const mysqlPersistenceMs = Date.now() - persistenceStartedAt;
    if (queueWaitMs >= 1000 || mysqlPersistenceMs >= 500 || !saved) {
      console.warn('[Hostinger MySQL Perf] Snapshot persistence timing', JSON.stringify({
        requestId,
        key,
        queueWaitMs,
        mysqlPersistenceMs,
        outcome: saved ? 'confirmed' : 'failed'
      }));
    }
    return saved;
  }).then(saved => {
    if (saved && Array.isArray(stableOrders)) invalidateMonthlyOrderSummaryCache();
    return saved;
  });
  if (shareable) {
    pendingIdenticalSnapshot = { serialized: serializedSnapshot!, promise: write };
    const clear = () => {
      if (pendingIdenticalSnapshot?.promise === write) pendingIdenticalSnapshot = null;
    };
    void write.then(clear, clear);
  }
  return write;
}

const TOMBSTONE_BATCH_SIZE = 250;

async function persistDeletionTombstones(
  currentPool: mysql.Pool,
  ids: Iterable<string>,
  entityType: 'customer' | 'member' | 'sales_rep' | 'order',
  existingIds: ReadonlySet<string>
): Promise<void> {
  // SQL tombstones are durable. Only newly observed IDs need stale-row cleanup.
  const newIds = Array.from(ids).map(id => String(id || '').trim()).filter(Boolean)
    .filter((id, index, all) => all.indexOf(id) === index && !existingIds.has(id));
  for (let offset = 0; offset < newIds.length; offset += TOMBSTONE_BATCH_SIZE) {
    const batch = newIds.slice(offset, offset + TOMBSTONE_BATCH_SIZE);
    if (entityType === 'customer') {
      await currentPool.execute(
        `DELETE FROM customers WHERE id IN (${batch.map(() => '?').join(', ')})`,
        batch
      );
    } else if (entityType === 'member') {
      await currentPool.execute(
        `DELETE FROM members WHERE id IN (${batch.map(() => '?').join(', ')})`,
        batch
      );
    } else if (entityType === 'sales_rep') {
      await currentPool.execute(
        `DELETE FROM sales_reps WHERE id IN (${batch.map(() => '?').join(', ')})`,
        batch
      );
    } else if (entityType === 'order') {
      await currentPool.execute(
        `DELETE FROM order_items WHERE order_id IN (${batch.map(() => '?').join(', ')})`,
        batch
      );
      await currentPool.execute(
        `DELETE FROM orders WHERE id IN (${batch.map(() => '?').join(', ')})`,
        batch
      );
    }

    const values = batch.map(() => '(?, ?)').join(', ');
    const parameters = batch.flatMap(id => [id, entityType]);
    await currentPool.execute(
      `INSERT INTO deleted_records (id, entity_type) VALUES ${values}
       ON DUPLICATE KEY UPDATE entity_type = VALUES(entity_type), deleted_at = CURRENT_TIMESTAMP`,
      parameters
    );
  }
}

let queuedRelationalSnapshot: any | null = null;
let relationalSnapshotSyncRunning = false;
let relationalSnapshotRetryCount = 0;
let relationalSyncChain: Promise<unknown> = Promise.resolve();

function runRelationalSync(snapshot: any, pool: mysql.Pool, forceFull = false, onlyCollection?: string, includeOrderSideEffects = false, targetOrderIds?: ReadonlySet<string>): Promise<boolean> {
  const pending = relationalSyncChain.then(async () => {
    const previousSignatures = forceFull ? null : lastRelationalSnapshotSignatures;
    const synced = await syncRelationalTables(snapshot, pool, previousSignatures, onlyCollection, includeOrderSideEffects, { orderIds: targetOrderIds });
    if (synced) {
      if (!onlyCollection || includeOrderSideEffects || ['stockGeneral', 'stockJvRecords', 'materialRequests'].includes(onlyCollection)) {
        invalidateOrderSideEffectDisplayCache();
      }
      const nextSignatures = buildRelationalSnapshotSignatures(snapshot, lastRelationalSnapshotSignatures);
      if (onlyCollection) {
        lastRelationalSnapshotSignatures ??= buildRelationalSnapshotSignatures({});
        if (onlyCollection === 'orders' && targetOrderIds) {
          const merged = new Map(lastRelationalSnapshotSignatures.get(onlyCollection) || []);
          for (const id of targetOrderIds) {
            const fingerprint = nextSignatures.get('orders')?.get(id);
            if (fingerprint) merged.set(id, fingerprint);
            else merged.delete(id);
          }
          lastRelationalSnapshotSignatures.set(onlyCollection, merged);
        } else {
          lastRelationalSnapshotSignatures.set(onlyCollection, nextSignatures.get(onlyCollection) || new Map());
        }
        if (includeOrderSideEffects) {
          const orderIds = new Set<string>();
          const enquiryIds = new Set<string>();
          const changedOrders = getChangedRelationalRecords(snapshot, 'orders', previousSignatures)
            .filter((order: any) => !targetOrderIds || targetOrderIds.has(String(order?.id || '').trim()))
            .map((order: any) => order);
          for (const order of changedOrders) {
            for (const value of [order?.id, order?.masterOrderId, order?.orderId]) {
              const id = String(value || '').trim();
              if (id) orderIds.add(id);
            }
            for (const value of [order?.sourceInquiryId, order?.sourceEnquiryId, order?.inquiryId, order?.enquiryId]) {
              const id = String(value || '').trim();
              if (id) enquiryIds.add(id);
            }
            for (const event of Array.isArray(order?.orderAuditTrail) ? order.orderAuditTrail : []) {
              const id = String(event?.metadata?.inquiryId || event?.metadata?.enquiryId || '').trim();
              if (id) enquiryIds.add(id);
            }
          }
          const isLinked = (record: any) =>
            orderIds.has(String(record?.masterOrderId || '').trim()) ||
            orderIds.has(String(record?.orderId || '').trim());
          for (const collection of ['stockGeneral', 'materialRequests', 'notifications', 'orderRequests', 'approvalRequests', 'stockJvRecords'] as const) {
            const prior = lastRelationalSnapshotSignatures.get(collection) || new Map<string, string>();
            const next = new Map(prior);
            for (const record of getChangedRelationalRecords(snapshot, collection, previousSignatures).filter(isLinked)) {
              if (record?.id) next.set(String(record.id).trim(), relationalRecordFingerprint(record));
            }
            lastRelationalSnapshotSignatures.set(collection, next);
          }
          const priorEnquiries = lastRelationalSnapshotSignatures.get('enquiries') || new Map<string, string>();
          const nextEnquiries = new Map(priorEnquiries);
          const changedEnquiries = getChangedRelationalRecords(snapshot, 'enquiries', previousSignatures)
            .filter((record: any) => enquiryIds.has(String(record?.id || '').trim()) || orderIds.has(String(record?.wonOrderId || '').trim()));
          for (const record of changedEnquiries) {
            if (record?.id) nextEnquiries.set(String(record.id).trim(), relationalRecordFingerprint(record));
          }
          lastRelationalSnapshotSignatures.set('enquiries', nextEnquiries);

          const orderAuditSignatures = new Map(lastRelationalSnapshotSignatures.get('auditLogs') || []);
          const changedOrderAudit = getChangedRelationalRecords(snapshot, 'auditLogs', previousSignatures)
            .filter((record: any) => /order/i.test([record?.action, record?.details, record?.description, record?.masterOrderId, record?.orderId]
              .map(value => String(value || '')).join(' ')) &&
              (!orderIds || orderIds.has(String(record?.orderId || record?.masterOrderId || '').trim())));
          for (const record of changedOrderAudit) {
            if (record?.id) orderAuditSignatures.set(String(record.id).trim(), relationalRecordFingerprint(record));
          }
          lastRelationalSnapshotSignatures.set('auditLogs', orderAuditSignatures);
        }
      } else {
        lastRelationalSnapshotSignatures = nextSignatures;
      }
    }
    return synced;
  });
  relationalSyncChain = pending.then(() => undefined, () => undefined);
  return pending;
}
export async function persistOrdersWithinTransaction(
  snapshot: any,
  connection: mysql.PoolConnection,
  orderIds?: ReadonlySet<string>
): Promise<void> {
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable for Orders persistence.');
  const persisted = await syncRelationalTables(
    snapshot,
    currentPool,
    lastRelationalSnapshotSignatures,
    'orders',
    true,
    { connection, orderIds }
  );
  if (!persisted) throw new Error('Orders SQL write failed inside the caller-owned transaction.');
  orderSummaryTransactions.add(connection);
}

/** Records successfully committed conversion rows in the in-memory sync signatures. */
export function markRelationalSnapshotCommitted(snapshot: any, orderIds?: ReadonlySet<string>): void {
  const nextSignatures = buildRelationalSnapshotSignatures(snapshot);
  if (!lastRelationalSnapshotSignatures) lastRelationalSnapshotSignatures = new Map();
  const collections = orderIds ? ['orders'] : ['orders', 'enquiries', 'auditLogs', 'notifications'];
  for (const collection of collections) {
    const next = nextSignatures.get(collection);
    if (!next?.size) continue;
    const merged = new Map(lastRelationalSnapshotSignatures.get(collection) || []);
    for (const [id, fingerprint] of next) {
      if (orderIds && !orderIds.has(id)) continue;
      merged.set(id, fingerprint);
    }
    lastRelationalSnapshotSignatures.set(collection, merged);
  }
}

const SNAPSHOT_DOMAIN_BACKFILL_KEY = 'snapshot_domain_backfill_v1';
let snapshotDomainBackfillReady = false;
let snapshotDomainBackfillRunning = false;

const SNAPSHOT_DOMAIN_PARITY_TABLES = [
  ['products', 'products'],
  ['categories', 'categories'],
  ['orders', 'orders'],
  ['enquiries', 'enquiries'],
  ['members', 'members'],
  ['customers', 'customers'],
  ['crmCalls', 'crm_calls'],
  ['crmVisits', 'crm_visits'],
  ['notifications', 'notifications'],
  ['crmContacts', 'crm_contacts'],
  ['crmProspects', 'crm_prospects'],
  ['crmOpportunities', 'crm_opportunities'],
  ['crmFollowUps', 'crm_followups'],
  ['crmTargets', 'crm_targets'],
  ...AUXILIARY_DOMAIN_TABLES
] as const;

async function hasSnapshotDomainParity(snapshot: any, currentPool: mysql.Pool, onlyCollection?: string): Promise<boolean> {
  for (const [collection, table] of SNAPSHOT_DOMAIN_PARITY_TABLES) {
    if (onlyCollection && onlyCollection !== collection) continue;
    if (collection === 'orders' && !shouldCheckOrdersSnapshotParity(onlyCollection, isOrdersSqlCutoverRequested())) continue;
    const allSourceRows = Array.isArray(snapshot?.[collection]) ? snapshot[collection] : [];
    // Notification sync deliberately omits expired rows and preserves SQL read
    // acknowledgements. Compare the same retained records and read state here.
    const sourceRows = collection === 'notifications'
      ? allSourceRows.filter((row: any) => !isExpiredRetentionRecord(row)) : allSourceRows;
    const sourceIds = new Set(sourceRows
      .map((row: any) => String(row?.id || '').trim()).filter(Boolean));
    if (sourceIds.size !== sourceRows.length) return false;
    const [rows]: any = await currentPool.query(`SELECT id, data_json FROM ${table}`);
    const retainedRows = (Array.isArray(rows) ? rows : []).filter((row: any) => {
      if (collection !== 'notifications') return true;
      try { return !isExpiredRetentionRecord(JSON.parse(String(row.data_json || 'null'))); }
      catch { return true; }
    });
    const targetRows = new Map(retainedRows.map((row: any) => [String(row.id || '').trim(), row]));
    if (sourceIds.size !== targetRows.size || Array.from(sourceIds).some(id => !targetRows.has(id))) return false;
    for (const source of sourceRows) {
      let target: any;
      try { target = JSON.parse(String(targetRows.get(String(source.id).trim())?.data_json || 'null')); }
      catch { return false; }
      let expected = collection === 'notifications' ? mergeNotificationReadState(source, target) : source;
      if (collection === 'orders') {
        const { items: _items, ...header } = source;
        expected = header;
      } else if (collection === 'enquiries') {
        const { inquiryItems: _inquiryItems, convertedOrderItems: _convertedOrderItems, ...header } = source;
        expected = header;
      }
      if (!target || relationalRecordFingerprint(target) !== relationalRecordFingerprint(expected)) return false;
    }
  }

  if (shouldCheckOrdersSnapshotParity(onlyCollection, isOrdersSqlCutoverRequested())) {
    const sourceOrderItemIds = new Set<string>();
    let sourceOrderItemCount = 0;
    for (const order of Array.isArray(snapshot?.orders) ? snapshot.orders : []) {
      if (!order?.id || !Array.isArray(order.items)) continue;
      order.items.forEach((item: any, index: number) => {
        sourceOrderItemCount += 1;
        sourceOrderItemIds.add(getStableOrderItemId(String(order.id), item, index));
      });
    }
    if (sourceOrderItemCount !== sourceOrderItemIds.size) return false;
    const [orderItemRows]: any = await currentPool.query('SELECT id, data_json FROM order_items');
    const targetOrderItems = new Map((Array.isArray(orderItemRows) ? orderItemRows : []).map((row: any) => [String(row.id || '').trim(), row]));
    if (sourceOrderItemIds.size !== targetOrderItems.size || Array.from(sourceOrderItemIds).some(id => !targetOrderItems.has(id))) return false;
    let orderItemsMatch = true;
    for (const order of Array.isArray(snapshot?.orders) ? snapshot.orders : []) {
      if (!order?.id || !Array.isArray(order.items)) continue;
      order.items.forEach((item: any, index: number) => {
        const id = getStableOrderItemId(String(order.id), item, index);
        let target: any;
        try { target = JSON.parse(String(targetOrderItems.get(id)?.data_json || 'null')); } catch { target = null; }
        if (!target || relationalRecordFingerprint(target) !== relationalRecordFingerprint(item)) orderItemsMatch = false;
      });
    }
    if (!orderItemsMatch) return false;
  }

  if (!onlyCollection || onlyCollection === 'enquiries') {
    const sourceEntryKeys = new Set<string>();
    for (const enquiry of Array.isArray(snapshot?.enquiries) ? snapshot.enquiries : []) {
      const id = String(enquiry?.id || '').trim();
      if (!id) continue;
      for (const [entryType, entries] of [
        ['INQUIRY', enquiry.inquiryItems],
        ['CONVERTED_ORDER', enquiry.convertedOrderItems]
      ] as const) {
        if (!Array.isArray(entries)) continue;
        entries.forEach((_entry: any, position: number) => sourceEntryKeys.add(`${id}\u0000${entryType}\u0000${position}`));
      }
    }
    const [entryRows]: any = await currentPool.query('SELECT enquiry_id, entry_type, entry_position, data_json FROM enquiry_entries');
    const targetEntries = new Map((Array.isArray(entryRows) ? entryRows : []).map((row: any) => [`${String(row.enquiry_id)}\u0000${String(row.entry_type)}\u0000${Number(row.entry_position)}`, row]));
    if (sourceEntryKeys.size !== targetEntries.size || Array.from(sourceEntryKeys).some(key => !targetEntries.has(key))) return false;
    let enquiryEntriesMatch = true;
    for (const enquiry of Array.isArray(snapshot?.enquiries) ? snapshot.enquiries : []) {
      const enquiryId = String(enquiry?.id || '').trim();
      if (!enquiryId) continue;
      for (const [entryType, entries] of [['INQUIRY', enquiry.inquiryItems], ['CONVERTED_ORDER', enquiry.convertedOrderItems]] as const) {
        if (!Array.isArray(entries)) continue;
        entries.forEach((entry: any, position: number) => {
          const key = `${enquiryId}\u0000${entryType}\u0000${position}`;
          let target: any;
          try { target = JSON.parse(String(targetEntries.get(key)?.data_json || 'null')); } catch { target = null; }
          if (!target || relationalRecordFingerprint(target) !== relationalRecordFingerprint(entry)) enquiryEntriesMatch = false;
        });
      }
    }
    if (!enquiryEntriesMatch) return false;
  }

  if (!onlyCollection || onlyCollection === 'settings') {
    const sourceSettings = snapshot?.settings && typeof snapshot.settings === 'object' ? snapshot.settings : {};
    const [settingRows]: any = await currentPool.query('SELECT setting_key, setting_value FROM settings');
    const targetSettings = new Map((Array.isArray(settingRows) ? settingRows : []).map((row: any) => [String(row.setting_key || ''), String(row.setting_value ?? '')]));
    const sourceKeys = Object.keys(sourceSettings);
    if (sourceKeys.length !== targetSettings.size) return false;
    for (const key of sourceKeys) {
      const expected = typeof sourceSettings[key] === 'string' ? sourceSettings[key] : JSON.stringify(sourceSettings[key]);
      if (!targetSettings.has(key) || targetSettings.get(key) !== expected) return false;
    }
  }
  return true;
}

/**
 * Keep Orders backfill incremental against the Orders rows loaded from SQL.
 * A forced full sync would re-upsert each SQL-derived row and can trip the
 * optimistic version guard when orders.version differs from data_json.version.
 */
export function getSnapshotDomainBackfillForceFull(domain: string, hasRelationalBaseline: boolean): boolean {
  if (domain === 'orders' && !hasRelationalBaseline) {
    throw new Error('Orders snapshot backfill requires a relational baseline.');
  }
  return domain !== 'orders';
}

/**
 * Idempotently backfill every mapped top-level domain table from the canonical
 * snapshot. Checkpoints complete only after ID and JSON-content parity passes;
 * retries safely replay upserts if the process stops mid-run.
 */
async function startSnapshotDomainBackfill(snapshot: any, currentPool: mysql.Pool): Promise<void> {
  if (snapshotDomainBackfillReady || snapshotDomainBackfillRunning) return;
  snapshotDomainBackfillRunning = true;
  void (async () => {
    let backfillConnection: mysql.PoolConnection | null = null;
    let backfillLockAcquired = false;
    try {
      // Hostinger may start more than one Node worker for the same deployment.
      // Serialize the cross-domain backfill across workers, then re-check parity
      // because another worker may have completed it while this one was waiting.
      backfillConnection = await currentPool.getConnection();
      const [lockRows]: any = await backfillConnection.execute(
        'SELECT GET_LOCK(?, ?) AS acquired',
        ['hoc_snapshot_domain_backfill_v1', 60]
      );
      backfillLockAcquired = Number(lockRows?.[0]?.acquired) === 1;
      if (!backfillLockAcquired) {
        console.warn('[Hostinger MySQL] Snapshot-to-domain backfill lock was not acquired; canonical snapshot retained for a later startup.');
        return;
      }
      if (await hasSnapshotDomainParity(snapshot, currentPool)) {
        snapshotDomainBackfillReady = true;
        return;
      }
      await currentPool.execute(
        `INSERT INTO hoc_migration_checkpoints (migration_key, checkpoint_value, status, processed_count)
         VALUES (?, 'start', 'running', 0)
         ON DUPLICATE KEY UPDATE checkpoint_value = 'start', status = 'running', processed_count = 0`,
        [SNAPSHOT_DOMAIN_BACKFILL_KEY]
      );
      const tombstones = await Promise.all([
        getDeletedRecordIds('product'), getDeletedRecordIds('enquiry'), getDeletedRecordIds('customer'),
        getDeletedRecordIds('member'), getDeletedRecordIds('sales_rep'), getDeletedRecordIds('order')
      ]);
      const cleanupSets = [
        ['products', 'id', tombstones[0]],
        ['enquiries', 'id', tombstones[1]],
        ['customers', 'id', tombstones[2]],
        ['members', 'id', tombstones[3]],
        ['sales_reps', 'id', tombstones[4]],
        ['orders', 'id', tombstones[5]]
      ] as const;
      for (const [table, column, deletedIds] of cleanupSets) {
        const ids = Array.from(deletedIds);
        for (let offset = 0; offset < ids.length; offset += 200) {
          const batch = ids.slice(offset, offset + 200);
          await currentPool.execute(`DELETE FROM ${table} WHERE ${column} IN (${batch.map(() => '?').join(', ')})`, batch);
          if (table === 'orders') await currentPool.execute(`DELETE FROM order_items WHERE order_id IN (${batch.map(() => '?').join(', ')})`, batch);
          if (table === 'enquiries') await currentPool.execute(`DELETE FROM enquiry_entries WHERE enquiry_id IN (${batch.map(() => '?').join(', ')})`, batch);
        }
      }
      const domains = [...getSnapshotDomainBackfillCollections(isOrdersSqlCutoverRequested()), 'settings'];
      for (const domain of domains) {
        const domainKey = `${SNAPSHOT_DOMAIN_BACKFILL_KEY}_${domain}`;
        const [domainRows]: any = await currentPool.execute(
          'SELECT status FROM hoc_migration_checkpoints WHERE migration_key = ? LIMIT 1',
          [domainKey]
        );
        const domainComplete = String(domainRows?.[0]?.status || '') === 'complete';
        if (domainComplete && await hasSnapshotDomainParity(snapshot, currentPool, domain)) {
          continue;
        }
        await currentPool.execute(
          `INSERT INTO hoc_migration_checkpoints (migration_key, checkpoint_value, status, processed_count)
           VALUES (?, 'start', 'running', 0)
           ON DUPLICATE KEY UPDATE checkpoint_value = 'start', status = 'running', processed_count = 0`,
          [domainKey]
        );
        const forceFull = getSnapshotDomainBackfillForceFull(domain, lastRelationalSnapshotSignatures?.has(domain) === true);
        const synced = await runRelationalSync(snapshot, currentPool, forceFull, domain);
        if (!synced || !(await hasSnapshotDomainParity(snapshot, currentPool, domain))) {
          throw new Error(`Snapshot-to-domain ID parity failed for ${domain}.`);
        }
        const processed = domain === 'settings'
          ? Object.keys(snapshot?.settings && typeof snapshot.settings === 'object' ? snapshot.settings : {}).length
          : (Array.isArray(snapshot?.[domain]) ? snapshot[domain].length : 0);
        await currentPool.execute(
          `INSERT INTO hoc_migration_checkpoints (migration_key, checkpoint_value, status, processed_count)
           VALUES (?, 'complete', 'complete', ?)
           ON DUPLICATE KEY UPDATE checkpoint_value = 'complete', status = 'complete', processed_count = VALUES(processed_count)`,
          [domainKey, processed]
        );
        if (domain === 'orders') ordersSnapshotBackfillReady = (await runOrdersReconciliationPreflight(snapshot, currentPool)).status === 'IN_SYNC';
      }
      if (!(await hasSnapshotDomainParity(snapshot, currentPool))) {
        throw new Error('Snapshot-to-domain ID parity did not pass. Snapshot cutover remains disabled.');
      }
      await currentPool.execute(
        `INSERT INTO hoc_migration_checkpoints (migration_key, checkpoint_value, status, processed_count)
         VALUES (?, 'complete', 'complete', ?)
         ON DUPLICATE KEY UPDATE checkpoint_value = 'complete', status = 'complete', processed_count = VALUES(processed_count)`,
        [SNAPSHOT_DOMAIN_BACKFILL_KEY, SNAPSHOT_DOMAIN_PARITY_TABLES.reduce((sum, [key]) => sum + (snapshot?.[key]?.length || 0), 0)]
      );
      snapshotDomainBackfillReady = true;
      ordersSnapshotBackfillReady = (await runOrdersReconciliationPreflight(snapshot, currentPool)).status === 'IN_SYNC';
      lastRelationalSnapshotSignatures = buildRelationalSnapshotSignatures(snapshot);
      console.info('[Hostinger MySQL] Snapshot-to-domain backfill completed with exact ID parity.');
    } catch (error) {
      console.error('[Hostinger MySQL] Snapshot-to-domain backfill paused; canonical snapshot retained:', error);
      try {
        await currentPool.execute(
          `INSERT INTO hoc_migration_checkpoints (migration_key, checkpoint_value, status, processed_count)
           VALUES (?, 'start', 'pending', 0)
           ON DUPLICATE KEY UPDATE checkpoint_value = 'start', status = 'pending'`,
          [SNAPSHOT_DOMAIN_BACKFILL_KEY]
        );
      } catch (checkpointError) {
        console.error('[Hostinger MySQL] Could not persist the snapshot-domain retry checkpoint:', checkpointError);
      }
    } finally {
      if (backfillConnection) {
        try {
          if (backfillLockAcquired) {
            await backfillConnection.execute('SELECT RELEASE_LOCK(?)', ['hoc_snapshot_domain_backfill_v1']);
          }
        } catch (releaseError: any) {
          console.warn('[Hostinger MySQL] Could not release snapshot-to-domain backfill lock:', releaseError?.message || releaseError);
        } finally {
          backfillConnection.release();
        }
      }
      snapshotDomainBackfillRunning = false;
    }
  })();
}

export function isSnapshotDomainCutoverEnabled(): boolean {
  // Cutover defaults on only after exact ID parity succeeds. Set to 0 to keep
  // the legacy full snapshot as a rollback mode without changing the schema.
  return process.env.HOC_DOMAIN_SNAPSHOT_CUTOVER !== '0' && snapshotDomainBackfillReady;
}

/** Orders has its own fail-closed cutover gate; other domains never consult it. */
export function isOrdersSqlCutoverRequested(): boolean {
  const value = process.env.HOC_SQL_CUTOVER_ORDERS;
  return value === '1' || value === 'true';
}

export function resolveOrdersSqlOperationalGate(input: {
  requested: boolean;
  schemaReady: boolean;
  snapshotParityReady: boolean;
  writePathCoverageReady: boolean;
}): boolean {
  // Snapshot parity is diagnostic/reconciliation state. Each order read is
  // served from SQL and every write uses the row-level version guard, so a
  // missing historical row must not take the entire Orders domain offline.
  return input.requested && input.schemaReady && input.writePathCoverageReady;
}

export function isOrdersSqlCutoverEnabled(): boolean {
  return resolveOrdersSqlOperationalGate({
    requested: isOrdersSqlCutoverRequested(),
    schemaReady: ordersSqlSchemaReady,
    snapshotParityReady: ordersSnapshotBackfillReady,
    writePathCoverageReady: ORDERS_SQL_WRITE_PATHS_READY
  });
}

export function shouldCheckOrdersSnapshotParity(onlyCollection: string | undefined, cutoverRequested: boolean): boolean {
  return onlyCollection === 'orders' || !cutoverRequested;
}

export function getSnapshotDomainBackfillCollections(cutoverRequested: boolean): string[] {
  return SNAPSHOT_DOMAIN_PARITY_TABLES
    .map(([collection]) => collection)
    .filter(collection => collection !== 'orders' || !cutoverRequested);
}

export type ConversionGateState = 'legacy' | 'sql_atomic' | 'fail_closed_503';

/** CRM uses an independent, default-off cutover switch. */
export function isCrmSqlCutoverEnabled(): boolean {
  return process.env.HOC_SQL_CUTOVER_CRM === 'true';
}

/** Resolves conversion persistence from the effective, fail-closed domain gates. */
export function evaluateConversionGateState(): ConversionGateState {
  const crmEnabled = isCrmSqlCutoverEnabled();
  const ordersEnabled = isOrdersSqlCutoverRequested();
  if (!crmEnabled && !ordersEnabled) return 'legacy';
  if (crmEnabled && ordersEnabled) return 'sql_atomic';
  return 'fail_closed_503';
}


/** Catalog SQL cutover switches are independent and disabled unless explicitly set to "true". */
export function isProductsSqlCutoverEnabled(): boolean {
  return process.env.HOC_SQL_CUTOVER_PRODUCTS === 'true';
}

export function isCategoriesSqlCutoverEnabled(): boolean {
  return process.env.HOC_SQL_CUTOVER_CATEGORIES === 'true';
}

export class CatalogWriteConflictError extends Error {
  readonly code = 'CATALOG_WRITE_CONFLICT';
  constructor(message: string) {
    super(message);
    this.name = 'CatalogWriteConflictError';
  }
}

async function withCatalogTransaction<T>(
  operation: (connection: mysql.PoolConnection) => Promise<T>
): Promise<T> {
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable for catalog persistence.');
  const connection = await currentPool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await operation(connection);
    await connection.commit();
    invalidateCatalogReadCaches();
    return result;
  } catch (error) {
    try { await connection.rollback(); } catch {}
    throw error;
  } finally {
    connection.release();
  }
}

function parseCatalogRow(row: any): any {
  if (!row) return null;
  const parsed = typeof row.data_json === 'string' ? JSON.parse(row.data_json) : row.data_json;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Catalog SQL row contains invalid data_json.');
  }
  return parsed;
}

function productSqlValues(product: any): any[] {
  return [
    String(product.id),
    product.modelNumber || '',
    product.name || '',
    product.categoryId || '',
    product.categoryName || '',
    product.wattage || '',
    Number(product.price || product.mrpPrice || 0),
    product.status || 'active',
    product.mainImage || '',
    JSON.stringify(product)
  ];
}

async function writeCatalogProduct(connection: mysql.PoolConnection, product: any, expectedUpdatedAt?: string): Promise<void> {
  const [rows]: any = await connection.execute(
    'SELECT data_json FROM products WHERE id = ? FOR UPDATE',
    [String(product.id)]
  );
  const existing = rows.length ? parseCatalogRow(rows[0]) : null;
  if (rows.length && !expectedUpdatedAt) throw new CatalogWriteConflictError('Product update requires its loaded updatedAt version.');
  if (expectedUpdatedAt && (!existing || String(existing.updatedAt || '') !== String(expectedUpdatedAt))) {
    throw new CatalogWriteConflictError('Product changed since it was loaded. Refresh and retry.');
  }
  const [tombstones]: any = await connection.execute('SELECT entity_type FROM deleted_records WHERE id = ? FOR UPDATE', [String(product.id)]);
  if (tombstones.length && String(tombstones[0].entity_type) !== 'product') throw new Error('Catalog tombstone ID conflicts with another entity.');
  await connection.execute(
    'INSERT INTO products (id, model_number, name, category_id, category_name, wattage, price, status, main_image, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE model_number=VALUES(model_number), name=VALUES(name), category_id=VALUES(category_id), category_name=VALUES(category_name), wattage=VALUES(wattage), price=VALUES(price), status=VALUES(status), main_image=VALUES(main_image), data_json=VALUES(data_json)',
    productSqlValues(product)
  );
  await connection.execute(
    "DELETE FROM deleted_records WHERE id = ? AND entity_type = 'product'",
    [String(product.id)]
  );
}

export async function loadProductsFromMySQL(): Promise<any[]> {
  const started = performance.now();
  const { value, cacheHit, shared } = await productsCatalogReadCache.getOrLoad('all', async () => {
    const currentPool = await initMySQLPool();
    if (!currentPool) throw new Error('MySQL is unavailable for catalog reads.');
    const [rows]: any = await currentPool.execute('SELECT id, data_json FROM products ORDER BY id ASC');
    return rows.map(parseCatalogRow);
  });
  if (cacheHit || shared) {
    console.info('[Catalog Perf] Products SQL read cache reuse', JSON.stringify({
      cacheHit, shared, rows: value.length, cacheMs: Math.round(performance.now() - started)
    }));
  }
  return value;
}

export async function saveProductToMySQL(product: any, expectedUpdatedAt?: string): Promise<void> {
  await withCatalogTransaction(connection => writeCatalogProduct(connection, product, expectedUpdatedAt));
}

export async function saveProductsToMySQL(products: any[], expectedUpdatedAts: Record<string, string> = {}): Promise<void> {
  await withCatalogTransaction(async connection => {
    for (const product of products) {
      await writeCatalogProduct(connection, product, expectedUpdatedAts[String(product.id)]);
    }
  });
}

export async function duplicateCatalogProductToMySQL(sourceId: string, expectedSourceUpdatedAt: string, duplicated: any): Promise<void> {
  await withCatalogTransaction(async connection => {
    const [rows]: any = await connection.execute('SELECT data_json FROM products WHERE id = ? FOR UPDATE', [String(sourceId)]);
    if (!rows.length || String(parseCatalogRow(rows[0]).updatedAt || '') !== String(expectedSourceUpdatedAt || '')) {
      throw new CatalogWriteConflictError('Source product changed since it was loaded. Refresh and retry.');
    }
    await writeCatalogProduct(connection, duplicated);
  });
}

export async function deleteCatalogProductFromMySQL(id: string, expectedUpdatedAt?: string): Promise<void> {
  await withCatalogTransaction(async connection => {
    const cleanId = String(id).trim();
    const [existing]: any = await connection.execute('SELECT data_json FROM products WHERE id = ? FOR UPDATE', [cleanId]);
    if (!existing.length) throw new Error('Product not found.');
    const currentProduct = parseCatalogRow(existing[0]);
    if (!expectedUpdatedAt || String(currentProduct.updatedAt || '') !== String(expectedUpdatedAt)) throw new CatalogWriteConflictError('Product changed since it was loaded. Refresh and retry.');
    const [tombstones]: any = await connection.execute('SELECT entity_type FROM deleted_records WHERE id = ? FOR UPDATE', [cleanId]);
    if (tombstones.length && String(tombstones[0].entity_type) !== 'product') {
      throw new Error('Catalog tombstone ID conflicts with another entity.');
    }
    await connection.execute('DELETE FROM products WHERE id = ?', [cleanId]);
    await connection.execute(
      "INSERT INTO deleted_records (id, entity_type, deleted_by) VALUES (?, 'product', 'admin') ON DUPLICATE KEY UPDATE entity_type='product', deleted_at=CURRENT_TIMESTAMP",
      [cleanId]
    );
  });
}

function categorySqlValues(category: any): any[] {
  const { sqlUpdatedAt, ...payload } = category || {};
  return [
    String(payload.id),
    payload.name || '',
    payload.slug || '',
    payload.description || '',
    JSON.stringify(payload)
  ];
}

export async function loadCategoriesFromMySQL(): Promise<any[]> {
  const started = performance.now();
  const { value, cacheHit, shared } = await categoriesCatalogReadCache.getOrLoad('all', async () => {
    const currentPool = await initMySQLPool();
    if (!currentPool) throw new Error('MySQL is unavailable for catalog reads.');
    const [rows]: any = await currentPool.execute('SELECT id, data_json, updated_at FROM categories ORDER BY id ASC');
    return rows.map((row: any) => ({ ...parseCatalogRow(row), sqlUpdatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at || '') }));
  });
  if (cacheHit || shared) {
    console.info('[Catalog Perf] Categories SQL read cache reuse', JSON.stringify({
      cacheHit, shared, rows: value.length, cacheMs: Math.round(performance.now() - started)
    }));
  }
  return value;
}

export async function saveCategoryToMySQL(category: any, expectedSqlUpdatedAt?: string, createOnly = false): Promise<any> {
  return withCatalogTransaction(async connection => {
    const [rows]: any = await connection.execute('SELECT data_json, updated_at FROM categories WHERE id = ? FOR UPDATE', [String(category.id)]);
    if (createOnly && rows.length) throw new CatalogWriteConflictError('Category ID already exists.');
    if (rows.length && !expectedSqlUpdatedAt) throw new CatalogWriteConflictError('Category update requires its loaded SQL version.');
    if (expectedSqlUpdatedAt && (!rows.length || new Date(rows[0].updated_at).toISOString() !== new Date(expectedSqlUpdatedAt).toISOString())) {
      throw new CatalogWriteConflictError('Category changed since it was loaded. Refresh and retry.');
    }
    const [tombstones]: any = await connection.execute('SELECT entity_type FROM deleted_records WHERE id = ? FOR UPDATE', [String(category.id)]);
    if (tombstones.length && String(tombstones[0].entity_type) !== 'category') throw new Error('Catalog tombstone ID conflicts with another entity.');
    await connection.execute(
      'INSERT INTO categories (id, name, slug, description, data_json) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE name=VALUES(name), slug=VALUES(slug), description=VALUES(description), data_json=VALUES(data_json)',
      categorySqlValues(category)
    );
    await connection.execute("DELETE FROM deleted_records WHERE id = ? AND entity_type = 'category'", [String(category.id)]);
    const [updated]: any = await connection.execute('SELECT updated_at FROM categories WHERE id = ?', [String(category.id)]);
    return updated[0]?.updated_at instanceof Date ? updated[0].updated_at.toISOString() : String(updated[0]?.updated_at || '');
  });
}

export async function deleteCatalogCategoryFromMySQL(id: string, expectedSqlUpdatedAt?: string): Promise<void> {
  await withCatalogTransaction(async connection => {
    const cleanId = String(id).trim();
    const [rows]: any = await connection.execute('SELECT updated_at FROM categories WHERE id = ? FOR UPDATE', [cleanId]);
    if (!rows.length) throw new Error('Category not found.');
    if (!expectedSqlUpdatedAt || new Date(rows[0].updated_at).toISOString() !== new Date(expectedSqlUpdatedAt).toISOString()) {
      throw new CatalogWriteConflictError('Category changed since it was loaded. Refresh and retry.');
    }
    const [tombstones]: any = await connection.execute('SELECT entity_type FROM deleted_records WHERE id = ? FOR UPDATE', [cleanId]);
    if (tombstones.length && String(tombstones[0].entity_type) !== 'category') {
      throw new Error('Catalog tombstone ID conflicts with another entity.');
    }
    await connection.execute('DELETE FROM categories WHERE id = ?', [cleanId]);
    await connection.execute(
      "INSERT INTO deleted_records (id, entity_type, deleted_by) VALUES (?, 'category', 'admin') ON DUPLICATE KEY UPDATE entity_type='category', deleted_at=CURRENT_TIMESTAMP",
      [cleanId]
    );
  });
}

/** Runs a short CRM transaction using the shared MySQL pool. */
export async function withCrmTransaction<T>(
  operation: (connection: mysql.PoolConnection) => Promise<T>
): Promise<T> {
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable for CRM persistence.');
  const connection = await currentPool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await operation(connection);
    await connection.commit();
    if (orderSummaryTransactions.delete(connection)) invalidateMonthlyOrderSummaryCache();
    return result;
  } catch (error) {
    orderSummaryTransactions.delete(connection);
    try { await connection.rollback(); } catch {}
    throw error;
  } finally {
    connection.release();
  }
}

export async function refreshOrdersSqlCutoverReadiness(
  snapshot: any,
  connectionOverride?: OrdersSqlSchemaConnection
): Promise<{ runtimeReadiness: ReturnType<typeof getOrdersSqlCutoverReadiness>; preflight: OrdersReconciliationPreflight }> {
  const currentPool = connectionOverride || pool;
  ordersSqlSchemaReady = false;
  ordersSnapshotBackfillReady = false;
  if (!currentPool) {
    const preflight = await runOrdersReconciliationPreflight(snapshot, undefined);
    return { runtimeReadiness: getOrdersSqlCutoverReadiness(), preflight };
  }

  const preflight = await runOrdersReconciliationPreflight(snapshot, currentPool);
  const [idempotencyRows]: any = await currentPool.execute(
    "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_write_idempotency' LIMIT 1"
  );
  ordersSqlSchemaReady = preflight.schema.versionColumnPresent &&
    preflight.schema.orderItemTombstonesPresent &&
    Array.isArray(idempotencyRows) && idempotencyRows.length > 0;
  ordersSnapshotBackfillReady = preflight.status === 'IN_SYNC';
  return { runtimeReadiness: getOrdersSqlCutoverReadiness(), preflight };
}

export function getOrdersSqlCutoverReadiness() {
  return {
    requested: isOrdersSqlCutoverRequested(),
    enabled: isOrdersSqlCutoverEnabled(),
    schemaReady: ordersSqlSchemaReady,
    snapshotParityReady: ordersSnapshotBackfillReady,
    writePathCoverageReady: ORDERS_SQL_WRITE_PATHS_READY
  };
}

export type OrderWriteIdempotencyClaim =
  | { kind: 'claimed' }
  | { kind: 'replay'; status: number; response: any }
  | { kind: 'in_flight' }
  | { kind: 'key_conflict' };

/** Returns null while the startup-gated SQL idempotency table is unavailable. */
export async function claimOrderWriteIdempotency(
  requestKey: string,
  operationScope: string,
  requestHash: string,
  transactionOptions: { connection?: mysql.PoolConnection } = {}
): Promise<OrderWriteIdempotencyClaim | null> {
  if (!pool || !ordersSqlSchemaReady) return null;

  const ownsConnection = !transactionOptions.connection;
  const connection = transactionOptions.connection || await pool.getConnection();
  let transactionOpen = false;
  try {
    if (ownsConnection) {
      await connection.beginTransaction();
      transactionOpen = true;
    }
    if (Date.now() - lastOrderIdempotencyCleanupAt >= 60 * 60 * 1000) {
      await connection.execute(
        "DELETE FROM order_write_idempotency WHERE created_at < DATE_SUB(NOW(), INTERVAL 24 HOUR) LIMIT 5000"
      );
      lastOrderIdempotencyCleanupAt = Date.now();
    }
    await connection.execute(
      "DELETE FROM order_write_idempotency WHERE request_key = ? AND operation_scope = ? AND created_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)",
      [requestKey, operationScope]
    );
    const [insertResult]: any = await connection.execute(
      'INSERT IGNORE INTO order_write_idempotency (request_key, operation_scope, request_hash, response_status, response_json, created_at, updated_at) VALUES (?, ?, ?, NULL, NULL, NOW(), NOW())',
      [requestKey, operationScope, requestHash]
    );
    const [rows]: any = await connection.execute(
      'SELECT request_hash, response_status, response_json, updated_at FROM order_write_idempotency WHERE request_key = ? AND operation_scope = ? FOR UPDATE',
      [requestKey, operationScope]
    );
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) throw new Error('Order idempotency claim was not readable after insert.');
    let result: OrderWriteIdempotencyClaim;
    if (String(row.request_hash) !== requestHash) {
      result = { kind: 'key_conflict' };
    } else if (Number(insertResult?.affectedRows) === 1) {
      result = { kind: 'claimed' };
    } else if (row.response_json !== null && row.response_json !== undefined) {
      let response: any;
      try { response = JSON.parse(String(row.response_json)); } catch { response = null; }
      result = response === null
        ? { kind: 'in_flight' }
        : { kind: 'replay', status: Number(row.response_status) || 200, response };
    } else {
      // A NULL response is a PROCESSING lease. The row lock above serializes
      // contenders; only the first request observing an expired lease may
      // renew it and take ownership. A live request remains in_flight.
      const [leaseResult]: any = await connection.execute(
        'UPDATE order_write_idempotency SET updated_at = NOW() WHERE request_key = ? AND operation_scope = ? AND request_hash = ? AND response_json IS NULL AND updated_at < DATE_SUB(NOW(), INTERVAL 120 SECOND)',
        [requestKey, operationScope, requestHash]
      );
      result = Number(leaseResult?.affectedRows) === 1
        ? { kind: 'claimed' }
        : { kind: 'in_flight' };
    }
    if (ownsConnection) {
      await connection.commit();
      transactionOpen = false;
    }
    return result;
  } catch (error) {
    if (ownsConnection && transactionOpen) {
      try { await connection.rollback(); } catch {}
    }
    throw error;
  } finally {
    if (ownsConnection) connection.release();
  }
}

export async function failOrderWriteIdempotency(
  requestKey: string,
  operationScope: string,
  requestHash: string
): Promise<void> {
  if (!pool || !ordersSqlSchemaReady) throw new Error('Order SQL idempotency storage is not ready.');
  // A failed route response is not replayed as a permanent completed error.
  // Make its NULL response immediately reclaimable; the route handler checks
  // the durable order state before any retry can repeat side effects.
  const [result]: any = await pool.execute(
    'UPDATE order_write_idempotency SET response_status = NULL, response_json = NULL, updated_at = DATE_SUB(NOW(), INTERVAL 121 SECOND) WHERE request_key = ? AND operation_scope = ? AND request_hash = ?',
    [requestKey, operationScope, requestHash]
  );
  if (!Number(result?.affectedRows)) throw new Error('Failed order idempotency claim could not be reset for retry.');
}

export async function completeOrderWriteIdempotency(
  requestKey: string,
  operationScope: string,
  requestHash: string,
  responseStatus: number,
  response: any,
  transactionOptions: { connection?: mysql.PoolConnection } = {}
): Promise<void> {
  if (!pool || !ordersSqlSchemaReady) throw new Error('Order SQL idempotency storage is not ready.');
  const serialized = JSON.stringify(response);
  if (serialized === undefined) throw new Error('Order idempotency response could not be serialized.');
  const executor = transactionOptions.connection || pool;
  const [result]: any = await executor.execute(
    'UPDATE order_write_idempotency SET response_status = ?, response_json = ?, updated_at = NOW() WHERE request_key = ? AND operation_scope = ? AND request_hash = ?',
    [responseStatus, serialized, requestKey, operationScope, requestHash]
  );
  if (!Number(result?.affectedRows)) {
    const [rows]: any = await executor.execute(
      'SELECT response_json FROM order_write_idempotency WHERE request_key = ? AND operation_scope = ? AND request_hash = ? LIMIT 1',
      [requestKey, operationScope, requestHash]
    );
    if (!Array.isArray(rows) || !rows.length || rows[0].response_json === null) {
      throw new Error('Order idempotency response could not be durably recorded.');
    }
  }
}


export function isSnapshotDomainBackfillReady(): boolean {
  return snapshotDomainBackfillReady;
}

export function isSnapshotDomainCutoverActive(): boolean {
  return isSnapshotDomainCutoverEnabled();
}

export async function loadCrmActivitiesForUser(
  collection: 'crmCalls' | 'crmVisits',
  userId: string
): Promise<any[] | null> {
  return loadScopedCrmRecords(collection, [userId]);
}

export async function loadScopedCrmRecords(
  collection: 'crmCalls' | 'crmVisits' | 'crmContacts' | 'crmProspects' | 'crmOpportunities' | 'crmFollowUps' | 'crmTargets',
  ownerIds: string[]
): Promise<any[] | null> {
  const normalizedIds = Array.from(new Set(ownerIds.map(id => String(id || '').trim()).filter(Boolean)));
  if (!isSnapshotDomainCutoverEnabled() || normalizedIds.length === 0) return null;
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;
  const tableByCollection = {
    crmCalls: 'crm_calls', crmVisits: 'crm_visits', crmContacts: 'crm_contacts', crmProspects: 'crm_prospects',
    crmOpportunities: 'crm_opportunities', crmFollowUps: 'crm_followups', crmTargets: 'crm_targets'
  } as const;
  const table = tableByCollection[collection];
  try {
    const [rows]: any = await currentPool.execute(
      `SELECT data_json FROM ${table} WHERE user_id IN (${normalizedIds.map(() => '?').join(', ')}) ORDER BY created_at DESC, id DESC`,
      normalizedIds
    );
    return (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
      try {
        const record = JSON.parse(String(row.data_json || 'null'));
        return record && typeof record === 'object' ? [record] : [];
      } catch {
        return [];
      }
    });
  } catch (error) {
    console.error(`[Hostinger MySQL] Scoped ${collection} read failed; using the in-memory fallback:`, error);
    return null;
  }
}

export async function loadNotificationsForUser(userId: string, role: string): Promise<any[] | null> {
  const normalizedUserId = String(userId || '').trim();
  const normalizedRole = String(role || '').trim().toUpperCase();
  if (!isSnapshotDomainCutoverEnabled() || !normalizedUserId || !normalizedRole) return null;
  try {
    const currentPool = await initMySQLPool();
    if (!currentPool) return null;
    const [rows]: any = await currentPool.execute(
      `SELECT data_json FROM notifications
        WHERE (recipient_id = '' OR recipient_id = ?)
          AND (recipient_role = 'ALL' OR recipient_role = ?)
          AND ${retentionCreatedAtSql} >= UTC_TIMESTAMP() - INTERVAL 72 HOUR
        ORDER BY created_at DESC, id DESC`,
      [normalizedUserId, normalizedRole]
    );
    return (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
      try {
        const record = JSON.parse(String(row.data_json || 'null'));
        return record && typeof record === 'object' ? [record] : [];
      } catch {
        return [];
      }
    });
  } catch (error) {
    console.error('[Hostinger MySQL] Scoped notification read failed; using the in-memory fallback:', error);
    return null;
  }
}

export interface NotificationPageCursor {
  createdAt: string | null;
  id: string;
}

const RETENTION_WINDOW_MS = 72 * 60 * 60 * 1000;

function retentionRecordTime(record: any): number | null {
  const raw = record?.createdAt ?? record?.created_at ?? record?.timestamp ?? record?.date;
  if (raw == null || raw === '') return null;
  const parsed = typeof raw === 'number' ? raw : Date.parse(String(raw));
  return Number.isFinite(parsed) ? parsed : null;
}

function isExpiredRetentionRecord(record: any): boolean {
  const createdAt = retentionRecordTime(record);
  return createdAt != null && createdAt < Date.now() - RETENTION_WINDOW_MS;
}

function notificationCursorDate(value: unknown): string | null {
  if (value == null || value === '') return null;
  const date = value instanceof Date ? value : new Date(String(value).replace(' ', 'T') + (String(value).includes('Z') ? '' : 'Z'));
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 19).replace('T', ' ') : null;
}

const retentionCreatedAtSql = `COALESCE(created_at, CASE WHEN JSON_VALID(data_json) THEN STR_TO_DATE(REPLACE(LEFT(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.createdAt')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.timestamp')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.date'))), 19), 'T', ' '), '%Y-%m-%d %H:%i:%s') ELSE NULL END)`;

export async function loadNotificationPageForUser(
  userId: string,
  role: string,
  limit = 100,
  cursor?: NotificationPageCursor | null,
  offset = 0,
  excludedIds: string[] = []
): Promise<{ records: any[]; unreadCount: number; hasMore: boolean; nextCursor: NotificationPageCursor | null } | null> {
  const normalizedUserId = String(userId || '').trim();
  const normalizedRole = String(role || '').trim().toUpperCase();
  if (!isSnapshotDomainCutoverEnabled() || !normalizedUserId || !normalizedRole) return null;
  try {
    const currentPool = await initMySQLPool();
    if (!currentPool) return null;
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(limit) || 100)));
    const excluded = Array.from(new Set((excludedIds || []).map(id => String(id || '').trim()).filter(Boolean)));
    const excludedSql = excluded.length ? ` AND id NOT IN (${excluded.map(() => '?').join(', ')})` : '';
    const [countRows]: any = await currentPool.execute(
      `SELECT COALESCE(SUM(CASE
          WHEN JSON_TYPE(JSON_EXTRACT(data_json, '$.readBy')) = 'ARRAY'
            THEN CASE WHEN JSON_CONTAINS(data_json, JSON_QUOTE(?), '$.readBy') = 1 THEN 0 ELSE 1 END
          WHEN LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.read')), 'false')) IN ('true', '1') THEN 0
          ELSE 1
        END), 0) AS unread_count
       FROM notifications
       WHERE (recipient_id = '' OR recipient_id = ?)
         AND (recipient_role = 'ALL' OR recipient_role = ?)
         AND ${retentionCreatedAtSql} >= UTC_TIMESTAMP() - INTERVAL 72 HOUR${excludedSql}`, 
      [normalizedUserId, normalizedUserId, normalizedRole, ...excluded]
    );
    let cursorSql = '';
    const values: any[] = [normalizedUserId, normalizedRole, ...excluded];
    if (cursor) {
      const createdAt = notificationCursorDate(cursor.createdAt);
      if (!createdAt) {
        cursorSql = ` AND ${retentionCreatedAtSql} IS NULL AND id < ?`;
        values.push(String(cursor.id));
      } else {
        cursorSql = ` AND (${retentionCreatedAtSql} < ? OR (${retentionCreatedAtSql} = ? AND id < ?))`;
        values.push(createdAt, createdAt, String(cursor.id));
      }
    }
    let pageSql = `SELECT id, created_at, data_json FROM notifications
       WHERE (recipient_id = '' OR recipient_id = ?)
         AND (recipient_role = 'ALL' OR recipient_role = ?)
         AND ${retentionCreatedAtSql} >= UTC_TIMESTAMP() - INTERVAL 72 HOUR${excludedSql}${cursorSql}
       ORDER BY ${retentionCreatedAtSql} DESC, id DESC LIMIT ?`;
    values.push(pageSize + 1);
    if (!cursor && offset > 0) {
      pageSql += ' OFFSET ?';
      values.push(Math.max(0, Math.floor(offset)));
    }
    const [rows]: any = await currentPool.execute(pageSql, values);
    const candidates = Array.isArray(rows) ? rows : [];
    const hasMore = candidates.length > pageSize;
    const pageRows = candidates.slice(0, pageSize);
    const records = pageRows.flatMap((row: any) => {
      try {
        const record = JSON.parse(String(row.data_json || 'null'));
        if (!record || typeof record !== 'object') return [];
        if (!record.createdAt && row.created_at) {
          record.createdAt = row.created_at instanceof Date ? row.created_at.toISOString() : new Date(String(row.created_at).replace(' ', 'T') + (String(row.created_at).includes('Z') ? '' : 'Z')).toISOString();
        }
        return [record];
      } catch { return []; }
    });
    const last = pageRows[pageRows.length - 1];
    return {
      records,
      unreadCount: Number(countRows?.[0]?.unread_count || 0),
      hasMore,
      nextCursor: hasMore && last ? { createdAt: notificationCursorDate(last.created_at || (() => { try { const value = JSON.parse(String(last.data_json || 'null')); return value?.createdAt || value?.timestamp; } catch { return null; } })()), id: String(last.id) } : null
    };
  } catch (error) {
    console.error('[Hostinger MySQL] Paginated notification read failed; using the in-memory fallback:', error);
    return null;
  }
}

export async function loadNotificationForUserInSql(
  id: string,
  userId: string,
  role: string
): Promise<{ ready: true; record: any | null } | null> {
  const cleanId = String(id || '').trim();
  const normalizedUserId = String(userId || '').trim();
  const normalizedRole = String(role || '').trim().toUpperCase();
  if (!isSnapshotDomainCutoverEnabled() || !cleanId || !normalizedUserId || !normalizedRole) return null;
  try {
    const currentPool = await initMySQLPool();
    if (!currentPool) return null;
    const [rows]: any = await currentPool.execute(
      `SELECT data_json FROM notifications
       WHERE id = ?
         AND (recipient_id = '' OR recipient_id = ?)
         AND (recipient_role = 'ALL' OR recipient_role = ?)
         AND ${retentionCreatedAtSql} >= UTC_TIMESTAMP() - INTERVAL 72 HOUR
       LIMIT 1`,
      [cleanId, normalizedUserId, normalizedRole]
    );
    if (!Array.isArray(rows) || !rows.length) return { ready: true, record: null };
    try {
      const record = JSON.parse(String(rows[0].data_json || 'null'));
      if (!record || typeof record !== 'object') return { ready: true, record: null };
      const recordRecipient = String(record.recipientId || '');
      const recordRole = String(record.recipientRole || 'ALL').toUpperCase();
      if ((recordRecipient && recordRecipient !== normalizedUserId) || (recordRole !== 'ALL' && recordRole !== normalizedRole)) {
        return { ready: true, record: null };
      }
      return { ready: true, record };
    } catch {
      return { ready: true, record: null };
    }
  } catch (error) {
    console.error('[Hostinger MySQL] Targeted notification lookup failed:', error);
    return null;
  }
}

export async function updateNotificationsReadStateInSql(
  ids: string[],
  userId: string,
  role: string,
  acknowledge = false
): Promise<number | null> {
  const normalizedUserId = String(userId || '').trim();
  const normalizedRole = String(role || '').trim().toUpperCase();
  const cleanIds = Array.from(new Set((ids || []).map(id => String(id || '').trim()).filter(Boolean)));
  if (!isSnapshotDomainCutoverEnabled() || !normalizedUserId || !normalizedRole) return null;
  if (!cleanIds.length) return 0;
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;
  const connection = await currentPool.getConnection();
  let changed = 0;
  try {
    await connection.beginTransaction();
    for (let offset = 0; offset < cleanIds.length; offset += 200) {
      const batch = cleanIds.slice(offset, offset + 200);
      const [rows]: any = await connection.execute(
        `SELECT id, recipient_id, recipient_role, data_json FROM notifications
         WHERE id IN (${batch.map(() => '?').join(', ')})
           AND (recipient_id = '' OR recipient_id = ?)
           AND (recipient_role = 'ALL' OR recipient_role = ?)
           AND (created_at >= UTC_TIMESTAMP() - INTERVAL 72 HOUR OR (created_at IS NULL AND JSON_VALID(data_json) AND STR_TO_DATE(REPLACE(LEFT(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.createdAt')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.timestamp')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.date'))), 19), 'T', ' '), '%Y-%m-%d %H:%i:%s') >= UTC_TIMESTAMP() - INTERVAL 72 HOUR))
         FOR UPDATE`,
        [...batch, normalizedUserId, normalizedRole]
      );
      for (const row of Array.isArray(rows) ? rows : []) {
        let record: any;
        try { record = JSON.parse(String(row.data_json || 'null')); } catch { continue; }
        if (!record || typeof record !== 'object') continue;
        const recordRecipient = String(record.recipientId || '');
        const recordRole = String(record.recipientRole || 'ALL').toUpperCase();
        if ((recordRecipient && recordRecipient !== normalizedUserId) || (recordRole !== 'ALL' && recordRole !== normalizedRole)) continue;
        const readBy = Array.isArray(record.readBy) ? record.readBy.map((value: any) => String(value)) : [];
        const acknowledgedBy = Array.isArray(record.acknowledgedBy) ? record.acknowledgedBy.map((value: any) => String(value)) : [];
        let changedRecord = false;
        if (!readBy.includes(normalizedUserId)) { readBy.push(normalizedUserId); changedRecord = true; }
        if (acknowledge && !acknowledgedBy.includes(normalizedUserId)) { acknowledgedBy.push(normalizedUserId); changedRecord = true; }
        if (!changedRecord) continue;
        record.readBy = readBy;
        record.read = true;
        if (acknowledge) record.acknowledgedBy = acknowledgedBy;
        const [result]: any = await connection.execute(
          `UPDATE notifications SET data_json = ?
           WHERE id = ? AND (recipient_id = '' OR recipient_id = ?)
             AND (recipient_role = 'ALL' OR recipient_role = ?)
             AND (created_at >= UTC_TIMESTAMP() - INTERVAL 72 HOUR OR (created_at IS NULL AND JSON_VALID(data_json) AND STR_TO_DATE(REPLACE(LEFT(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.createdAt')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.timestamp')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.date'))), 19), 'T', ' '), '%Y-%m-%d %H:%i:%s') >= UTC_TIMESTAMP() - INTERVAL 72 HOUR))`,
          [JSON.stringify(record), String(row.id), normalizedUserId, normalizedRole]
        );
        changed += Number(result?.affectedRows || 0);
      }
    }
    await connection.commit();
    return changed;
  } catch (error) {
    await connection.rollback();
    console.error('[Hostinger MySQL] Targeted notification read-state update failed:', error);
    return null;
  } finally {
    connection.release();
  }
}

export async function loadCancellationNotificationCandidates(userId: string, role: string): Promise<any[] | null> {
  const normalizedUserId = String(userId || '').trim();
  const normalizedRole = String(role || '').trim().toUpperCase();
  if (!isSnapshotDomainCutoverEnabled() || !normalizedUserId || !normalizedRole) return null;
  try {
    const currentPool = await initMySQLPool();
    if (!currentPool) return null;
    const [rows]: any = await currentPool.execute(
      `SELECT id, data_json FROM notifications
       WHERE (recipient_id = '' OR recipient_id = ?)
         AND (recipient_role = 'ALL' OR recipient_role = ?)
         AND ${retentionCreatedAtSql} >= UTC_TIMESTAMP() - INTERVAL 72 HOUR
         AND JSON_VALID(data_json)
         AND JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.type')) = 'cancellation'
         AND (JSON_EXTRACT(data_json, '$.requestId') IS NULL OR JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.requestId')) = '')
       ORDER BY ${retentionCreatedAtSql} DESC, id DESC`,
      [normalizedUserId, normalizedRole]
    );
    return (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
      try {
        const record = JSON.parse(String(row.data_json || 'null'));
        return record && typeof record === 'object' ? [{ ...record, id: String(row.id) }] : [];
      } catch { return []; }
    });
  } catch (error) {
    console.error('[Hostinger MySQL] Cancellation visibility read failed; using KV visibility candidates:', error);
    return null;
  }
}

export async function loadRecentAuditLogPage(options: { limit: number; offset: number; actionType?: string }): Promise<{ records: any[]; totalMatches: number } | null> {
  if (!isSnapshotDomainCutoverEnabled()) return null;
  try {
    const currentPool = await initMySQLPool();
    if (!currentPool) return null;
    const limit = Math.max(1, Math.min(50, Math.floor(Number(options.limit) || 50)));
    const offset = Math.max(0, Math.floor(Number(options.offset) || 0));
    const actionType = String(options.actionType || 'ALL').toUpperCase();
    const actionJson = "CASE WHEN JSON_VALID(data_json) THEN UPPER(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.action'))) ELSE '' END";
    const timestampSql = "COALESCE(created_at, CASE WHEN JSON_VALID(data_json) THEN STR_TO_DATE(REPLACE(LEFT(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.createdAt')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.timestamp')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.date'))), 19), 'T', ' '), '%Y-%m-%d %H:%i:%s') ELSE NULL END)";
    const filters = [`JSON_VALID(data_json) = 1`, `${timestampSql} >= UTC_TIMESTAMP() - INTERVAL 72 HOUR`];
    const params: any[] = [];
    if (actionType === 'NEW_ORDER') filters.push(`${actionJson} REGEXP 'NEW|CREATE|SUBMIT'`);
    else if (actionType === 'EDIT_ORDER') filters.push(`${actionJson} REGEXP 'EDIT|UPDATE'`);
    else if (actionType !== 'ALL') {
      filters.push(`${actionJson} = ?`);
      params.push(actionType);
    }
    const whereSql = filters.join(' AND ');
    const [countRows]: any = await currentPool.execute(`SELECT COUNT(*) AS totalMatches FROM audit_logs WHERE ${whereSql}`, params);
    const [rows]: any = await currentPool.execute(
      `SELECT id, created_at, data_json FROM audit_logs WHERE ${whereSql} ORDER BY ${timestampSql} DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const records = (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
      try {
        const record = JSON.parse(String(row.data_json || 'null'));
        if (!record || typeof record !== 'object') return [];
        if (!record.createdAt && row.created_at) record.createdAt = new Date(row.created_at).toISOString();
        return [record];
      } catch { return []; }
    });
    return { records, totalMatches: Number(countRows?.[0]?.totalMatches || 0) };
  } catch (error) {
    console.error('[Hostinger MySQL] Audit-log page read failed; using the compatibility fallback:', error);
    return null;
  }
}

export async function loadRecentAuditLogsForRetention(): Promise<any[] | null> {
  if (!isSnapshotDomainCutoverEnabled()) return null;
  try {
    const currentPool = await initMySQLPool();
    if (!currentPool) return null;
    const [rows]: any = await currentPool.execute(
      `SELECT id, created_at, data_json FROM audit_logs
       WHERE COALESCE(created_at, CASE WHEN JSON_VALID(data_json) THEN STR_TO_DATE(REPLACE(LEFT(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.createdAt')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.timestamp')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.date'))), 19), 'T', ' '), '%Y-%m-%d %H:%i:%s') ELSE NULL END) >= UTC_TIMESTAMP() - INTERVAL 72 HOUR
       ORDER BY COALESCE(created_at, CASE WHEN JSON_VALID(data_json) THEN STR_TO_DATE(REPLACE(LEFT(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.createdAt')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.timestamp')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.date'))), 19), 'T', ' '), '%Y-%m-%d %H:%i:%s') ELSE NULL END) DESC, id DESC`
    );
    const cutoff = Date.now() - RETENTION_WINDOW_MS;
    return (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
      try {
        const record = JSON.parse(String(row.data_json || 'null'));
        if (!record || typeof record !== 'object') return [];
        const createdAt = retentionRecordTime(record) ?? (row.created_at ? new Date(row.created_at).getTime() : null);
        if (createdAt == null || createdAt < cutoff) return [];
        if (!record.createdAt && row.created_at) record.createdAt = new Date(row.created_at).toISOString();
        return [record];
      } catch { return []; }
    });
  } catch (error) {
    console.error('[Hostinger MySQL] Recent audit-log read failed; using the in-memory fallback:', error);
    return null;
  }
}

let retentionCleanupPromise: Promise<{ notifications: number; auditLogs: number; enabled: boolean }> | null = null;

export function is72HourRetentionPurgeEnabled(): boolean {
  return process.env.HOC_ENABLE_72H_RETENTION_PURGE === 'true'
    && process.env.HOC_RETENTION_PURGE_ENV === 'live'
    && process.env.HOC_RETENTION_PURGE_CONFIRM_DATABASE === getMySQLConfig().database
    && Boolean(process.env.HOC_RETENTION_PURGE_CONFIRM_DATABASE);
}

/** Persist order deletion tombstones from audit rows without modifying business tables. */
export async function persistOrderDeletionTombstonesFromAuditLogs(auditLogs: any[]): Promise<number> {
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL unavailable; cannot safely purge audit logs before tombstones are durable.');
  const ids = Array.from(collectDeletedOrderIdsFromAuditLogs(auditLogs));
  let persisted = 0;
  for (let offset = 0; offset < ids.length; offset += 250) {
    const batch = ids.slice(offset, offset + 250);
    const [result]: any = await currentPool.execute(
      `INSERT INTO deleted_records (id, entity_type) VALUES ${batch.map(() => '(?, ?)').join(', ')}
       ON DUPLICATE KEY UPDATE entity_type = VALUES(entity_type)`,
      batch.flatMap(id => [id, 'order'])
    );
    persisted += Number(result?.affectedRows || 0);
  }
  return persisted;
}

let notificationRetentionCleanupPromise: Promise<{ notifications: number; enabled: boolean }> | null = null;

/**
 * Physically remove expired notification rows. Unlike audit-log retention, this
 * is a user-requested fixed 72-hour policy and does not depend on the audit purge
 * confirmation gate. Each delete batch is bounded and protected by a MySQL lock.
 */
export async function run72HourNotificationRetentionCleanupSweep(): Promise<{ notifications: number; enabled: boolean }> {
  if (notificationRetentionCleanupPromise) return notificationRetentionCleanupPromise;
  notificationRetentionCleanupPromise = (async () => {
    const currentPool = await initMySQLPool();
    if (!currentPool) return { notifications: 0, enabled: false };
    const connection = await currentPool.getConnection();
    let locked = false;
    let notifications = 0;
    try {
      const [lockRows]: any = await connection.query("SELECT GET_LOCK('hoc_72h_notification_retention', 0) AS acquired");
      locked = Number(lockRows?.[0]?.acquired) === 1;
      if (!locked) return { notifications: 0, enabled: true };
      let zeroDeleteRetries = 0;
      while (true) {
        const [rows]: any = await connection.query(
          `SELECT id FROM notifications
           WHERE ${retentionCreatedAtSql} < UTC_TIMESTAMP() - INTERVAL 72 HOUR
           ORDER BY created_at ASC, id ASC LIMIT 250`
        );
        const ids = (Array.isArray(rows) ? rows : []).map((row: any) => String(row.id || '').trim()).filter(Boolean);
        if (!ids.length) break;
        const [result]: any = await connection.execute(
          `DELETE FROM notifications WHERE id IN (${ids.map(() => '?').join(', ')})
           AND ${retentionCreatedAtSql} < UTC_TIMESTAMP() - INTERVAL 72 HOUR LIMIT 250`,
          ids
        );
        const deleted = Number(result?.affectedRows || 0);
        notifications += deleted;
        if (deleted === 0) {
          zeroDeleteRetries += 1;
          if (zeroDeleteRetries >= 3) break;
        } else {
          zeroDeleteRetries = 0;
        }
      }
      return { notifications, enabled: true };
    } finally {
      if (locked) {
        try { await connection.query("SELECT RELEASE_LOCK('hoc_72h_notification_retention')"); } catch {}
      }
      connection.release();
    }
  })().finally(() => { notificationRetentionCleanupPromise = null; });
  return notificationRetentionCleanupPromise;
}

/**
 * Sweep only notifications and audit_logs. Audit-log deletion remains opt-in and
 * every operation is bounded to 250 rows under a cross-process MySQL lock.
 */
export async function run72HourRetentionCleanupSweep(): Promise<{ notifications: number; auditLogs: number; enabled: boolean }> {
  if (!is72HourRetentionPurgeEnabled()) return { notifications: 0, auditLogs: 0, enabled: false };
  if (retentionCleanupPromise) return retentionCleanupPromise;
  retentionCleanupPromise = (async () => {
    const currentPool = await initMySQLPool();
    if (!currentPool) return { notifications: 0, auditLogs: 0, enabled: true };
    const connection = await currentPool.getConnection();
    let locked = false;
    const totals = { notifications: 0, auditLogs: 0, enabled: true };
    try {
      const [lockRows]: any = await connection.query("SELECT GET_LOCK('hoc_72h_notification_audit_retention', 0) AS acquired");
      locked = Number(lockRows?.[0]?.acquired) === 1;
      if (!locked) return totals;
      for (const [table, totalKey] of [['notifications', 'notifications'], ['audit_logs', 'auditLogs']] as const) {
        let zeroDeleteRetries = 0;
        while (true) {
          const [rows]: any = await connection.query(
            `SELECT id, created_at, data_json FROM ${table}
             WHERE COALESCE(created_at, CASE WHEN JSON_VALID(data_json) THEN STR_TO_DATE(REPLACE(LEFT(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.createdAt')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.timestamp')), JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.date'))), 19), 'T', ' '), '%Y-%m-%d %H:%i:%s') ELSE NULL END) < UTC_TIMESTAMP() - INTERVAL 72 HOUR
             ORDER BY created_at ASC, id ASC LIMIT 250`
          );
          const candidates = Array.isArray(rows) ? rows : [];
          if (!candidates.length) break;
          // SQL has already applied the UTC cutoff. NULL created_at rows only qualify
          // when their valid JSON createdAt/timestamp could be parsed as an older date.
          const expired = candidates;
          if (table === 'audit_logs') {
            const tombstones: any[] = [];
            for (const row of expired) {
              try {
                const record = JSON.parse(String(row.data_json || 'null'));
                const details = String(record?.details || row.details || '');
                const match = details.match(/Deleted Order #([^\s(]+)/i);
                if (match?.[1]) tombstones.push({ details, id: match[1].trim() });
              } catch {}
            }
            const ids = Array.from(new Set(tombstones.map((entry: any) => entry.id).filter(Boolean)));
            for (let offset = 0; offset < ids.length; offset += 250) {
              const batch = ids.slice(offset, offset + 250);
              await connection.execute(
                `INSERT INTO deleted_records (id, entity_type) VALUES ${batch.map(() => '(?, ?)').join(', ')}
                 ON DUPLICATE KEY UPDATE entity_type = VALUES(entity_type)`,
                batch.flatMap(id => [id, 'order'])
              );
            }
          }
          const ids = expired.map((row: any) => String(row.id || '').trim()).filter(Boolean);
          if (!ids.length) break;
          const [result]: any = await connection.execute(
            `DELETE FROM ${table} WHERE id IN (${ids.map(() => '?').join(', ')})
               AND ${retentionCreatedAtSql} < UTC_TIMESTAMP() - INTERVAL 72 HOUR LIMIT 250`,
            ids
          );
          const deleted = Number(result?.affectedRows || 0);
          totals[totalKey] += deleted;
          if (deleted === 0) {
            zeroDeleteRetries += 1;
            if (zeroDeleteRetries >= 3) break;
          } else {
            zeroDeleteRetries = 0;
          }
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }
      return totals;
    } finally {
      if (locked) {
        try { await connection.query("SELECT RELEASE_LOCK('hoc_72h_notification_audit_retention')"); } catch {}
      }
      connection.release();
    }
  })().finally(() => { retentionCleanupPromise = null; });
  return retentionCleanupPromise;
}

function scheduleRelationalSnapshotSync(snapshot: any, pool: mysql.Pool): void {
  // After the parity-gated cutover, each snapshot save synchronously persists
  // changed domain rows before compacting KV. Do not enqueue stale snapshots.
  if (isSnapshotDomainCutoverEnabled()) return;
  // saveToMySQL captures an immutable request-time snapshot before queueing,
  // so retain that reference instead of serializing the full database again.
  queuedRelationalSnapshot = snapshot;
  if (relationalSnapshotSyncRunning) return;
  relationalSnapshotSyncRunning = true;

  const run = async () => {
    const nextSnapshot = queuedRelationalSnapshot;
    queuedRelationalSnapshot = null;
    if (!nextSnapshot) {
      relationalSnapshotSyncRunning = false;
      return;
    }
    try {
      const startedAt = Date.now();
      const synced = await runRelationalSync(nextSnapshot, pool);
      if (!synced) throw new Error('Relational database synchronization failed');
      relationalSnapshotRetryCount = 0;
      console.info('[Hostinger MySQL] Background relational synchronization completed', JSON.stringify({
        elapsedMs: Date.now() - startedAt,
        orders: Array.isArray(nextSnapshot.orders) ? nextSnapshot.orders.length : 0,
        enquiries: Array.isArray(nextSnapshot.enquiries) ? nextSnapshot.enquiries.length : 0
      }));
    } catch (error) {
      console.error('[Hostinger MySQL] Background relational synchronization failed:', error);
      queuedRelationalSnapshot ??= nextSnapshot;
      relationalSnapshotRetryCount = Math.min(relationalSnapshotRetryCount + 1, 6);
      relationalSnapshotSyncRunning = false;
      setTimeout(() => {
        if (queuedRelationalSnapshot) scheduleRelationalSnapshotSync(queuedRelationalSnapshot, pool);
      }, Math.min(30000, 500 * (2 ** relationalSnapshotRetryCount)));
      return;
    }
    if (queuedRelationalSnapshot) setTimeout(run, 0);
    else relationalSnapshotSyncRunning = false;
  };

  setTimeout(run, 0);
}

async function saveToMySQLNow(key: string, value: any, isRetry = false, ordersSnapshot?: any[], relationalOnly = false, orderIds?: string[]): Promise<boolean> {
  const currentPool = await initMySQLPool(isRetry);
  if (!currentPool) return false;
  const persistenceStartedAt = Date.now();

  try {
    let payloadToStore = value;

    // The Orders-only path exits before generic tombstone merges or any other
    // domain synchronization. Orders, order_items, order-linked audit rows,
    // and order tombstones commit together inside the Orders transaction.
    if (relationalOnly) {
      const ordersCutover = isOrdersSqlCutoverEnabled() && Array.isArray(ordersSnapshot);
      if ((key !== 'hoc_app_db' && key !== 'database') || !ordersCutover || !payloadToStore || typeof payloadToStore !== 'object') {
        throw new Error('Orders relational-only persistence is not enabled or has no order snapshot.');
      }
      if (!lastRelationalSnapshotSignatures) {
        throw new Error('Orders relational cutover requires initialized row signatures; refusing a broad first-sync/backfill.');
      }
      const targetOrderIds = orderIds?.length ? new Set(orderIds) : undefined;
      try {
        const synced = await runRelationalSync(payloadToStore, currentPool, false, 'orders', true, targetOrderIds);
        if (!synced) throw new Error('Atomic Orders relational transaction failed; no snapshot was written.');
        return true;
      } catch (error) {
        if (!isRetryableMySqlConnectionError(error)) throw error;

        // A pooled socket can be closed between pool acquisition and the
        // Orders transaction. The failed transaction is rolled back; reconnect
        // once and retry the same immutable request snapshot.
        resetMySQLPool();
        const retryPool = await initMySQLPool(true);
        if (!retryPool) throw error;
        const retried = await runRelationalSync(payloadToStore, retryPool, false, 'orders', true, targetOrderIds);
        if (!retried) throw new Error('Atomic Orders relational retry failed; no snapshot was written.');
        console.warn('[Hostinger MySQL] Recovered an Orders write after a transient connection failure.');
        return true;
      }
    }

    // Safety guard: prevent JSON/KV from overwriting or dropping newer relational records
    if ((key === 'hoc_app_db' || key === 'database') && value && typeof value === 'object' && Array.isArray(value.products) && hasRelationalCollectionChanged(value, 'products', lastRelationalSnapshotSignatures)) {
      try {
        const deletedIds = await getDeletedRecordIds('product');
        if (Array.isArray(value.deletedRecordIds)) {
          value.deletedRecordIds.forEach((dId: string) => deletedIds.add(String(dId).trim()));
        }

        const [relProdRows]: any = await currentPool.execute(
          `SELECT id, model_number, name, category_id, category_name, wattage, price, status, main_image, data_json, updated_at FROM products`
        );
        if (Array.isArray(relProdRows) && relProdRows.length > 0) {
          const prodMap = new Map<string, any>();
          value.products.forEach((p: any) => {
            if (p && p.id && !deletedIds.has(String(p.id).trim())) prodMap.set(String(p.id).trim(), p);
          });

          let addedMissing = false;
          for (const row of relProdRows) {
            const rId = String(row.id).trim();
            const modelNum = String(row.model_number || '').trim();

            // Do not resurrect intentionally deleted products; clean them from table if present
            if (deletedIds.has(rId) || (modelNum && deletedIds.has(modelNum))) {
              await currentPool.execute(`DELETE FROM products WHERE id = ?`, [rId]).catch(() => {});
              continue;
            }

            if (!prodMap.has(rId)) {
              let pObj: any = null;
              if (row.data_json) {
                try { pObj = JSON.parse(row.data_json); } catch (e) {}
              }
              if (!pObj) {
                pObj = {
                  id: rId,
                  modelNumber: row.model_number || rId,
                  name: row.name || '',
                  categoryId: row.category_id || '',
                  categoryName: row.category_name || '',
                  wattage: row.wattage || '',
                  price: Number(row.price || 0),
                  status: row.status || 'active',
                  mainImage: row.main_image || '',
                  images: row.main_image ? [row.main_image] : [],
                  updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString()
                };
              } else {
                pObj.id = rId;
                if (row.status) pObj.status = row.status;
              }
              prodMap.set(rId, pObj);
              addedMissing = true;
            }
          }
          if (addedMissing) {
            payloadToStore = {
              ...value,
              products: Array.from(prodMap.values())
            };
          }
        }
      } catch (safeErr) {
        // Continue with original payload if relational query fails
      }
    }

    // Merge SQL tombstones before writing the snapshot or relational tables.
    // Read them once, then batch stale-row cleanup and tombstone upserts instead
    // of issuing several sequential MySQL round trips for every deleted record.
    if ((key === 'hoc_app_db' || key === 'database') && payloadToStore && typeof payloadToStore === 'object') {
      const db = payloadToStore as any;
      const sqlDeletedIdsByType: Record<'customer' | 'member' | 'sales_rep' | 'order', Set<string>> = {
        customer: new Set<string>(),
        member: new Set<string>(),
        sales_rep: new Set<string>(),
        order: new Set<string>()
      };
      const [deletedRows]: any = await currentPool.execute(
        "SELECT id, entity_type FROM deleted_records WHERE entity_type IN ('customer', 'member', 'sales_rep', 'order')"
      );
      if (Array.isArray(deletedRows)) {
        for (const row of deletedRows) {
          const entityType = String(row?.entity_type || '') as keyof typeof sqlDeletedIdsByType;
          const id = String(row?.id || '').trim();
          if (id && sqlDeletedIdsByType[entityType]) sqlDeletedIdsByType[entityType].add(id);
        }
      }

      const deletedCustomerIds = new Set<string>([
        ...sqlDeletedIdsByType.customer,
        ...(Array.isArray(db.deletedCustomerIds) ? db.deletedCustomerIds.map((id: unknown) => String(id).trim()).filter(Boolean) : [])
      ]);
      const deletedMemberIds = new Set<string>([
        ...sqlDeletedIdsByType.member,
        ...(Array.isArray(db.deletedMemberIds) ? db.deletedMemberIds.map((id: unknown) => String(id).trim()).filter(Boolean) : [])
      ]);
      const deletedSalesRepIds = new Set<string>([
        ...sqlDeletedIdsByType.sales_rep,
        ...(Array.isArray(db.deletedSalesRepIds) ? db.deletedSalesRepIds.map((id: unknown) => String(id).trim()).filter(Boolean) : [])
      ]);
      const deletedOrderIds = new Set<string>([
        ...sqlDeletedIdsByType.order,
        ...(Array.isArray(db.deletedOrderIds) ? db.deletedOrderIds.map((id: unknown) => String(id).trim()).filter(Boolean) : []),
        ...collectDeletedOrderIdsFromAuditLogs(db.auditLogs)
      ]);

      payloadToStore = {
        ...db,
        // A compact snapshot omits Orders. Keep that omission so an unrelated
        // write cannot be interpreted as a replacement for the Orders collection.
        orders: Array.isArray(db.orders)
          ? db.orders.filter((order: any) => !deletedOrderIds.has(String(order?.id || '').trim()))
          : undefined,
        customers: filterDeletedCustomerRecords(Array.isArray(db.customers) ? db.customers : [], deletedCustomerIds),
        members: filterDeletedRecords(Array.isArray(db.members) ? db.members : [], deletedMemberIds),
        salesReps: filterDeletedRecords(Array.isArray(db.salesReps) ? db.salesReps : [], deletedSalesRepIds),
      deletedCustomerIds: Array.from(deletedCustomerIds),
        deletedMemberIds: Array.from(deletedMemberIds),
        deletedSalesRepIds: Array.from(deletedSalesRepIds),
        deletedOrderIds: Array.from(deletedOrderIds)
      };

      const tombstoneStartedAt = Date.now();
      await Promise.all([
        persistDeletionTombstones(currentPool, deletedCustomerIds, 'customer', sqlDeletedIdsByType.customer),
        persistDeletionTombstones(currentPool, deletedMemberIds, 'member', sqlDeletedIdsByType.member),
        persistDeletionTombstones(currentPool, deletedSalesRepIds, 'sales_rep', sqlDeletedIdsByType.sales_rep),
        persistDeletionTombstones(currentPool, deletedOrderIds, 'order', sqlDeletedIdsByType.order)
      ]);
      const tombstoneSyncMs = Date.now() - tombstoneStartedAt;
      if (tombstoneSyncMs >= 1000) {
        console.warn('[Hostinger MySQL Perf] Tombstone synchronization', JSON.stringify({
          tombstoneSyncMs,
          customers: deletedCustomerIds.size,
          members: deletedMemberIds.size,
          salesReps: deletedSalesRepIds.size,
          orders: deletedOrderIds.size
        }));
      }
    }

    const isSnapshotKey = key === 'hoc_app_db' || key === 'database';
    const snapshotCutover = isSnapshotDomainCutoverEnabled();
    const ordersCutover = isOrdersSqlCutoverEnabled() && Array.isArray(ordersSnapshot);
    let cutoverSnapshot = false;
    if (isSnapshotKey && ordersCutover && !snapshotCutover && Array.isArray(ordersSnapshot)) {
      const orderSyncSnapshot = { orders: ordersSnapshot };
      if (!(await runRelationalSync(orderSyncSnapshot, currentPool, false, 'orders'))) {
        throw new Error('Orders SQL write failed; retained the canonical snapshot.');
      }
    }
    if (isSnapshotKey && payloadToStore && typeof payloadToStore === 'object' && (snapshotCutover || ordersCutover)) {
      // Persist relational data before removing only the domains whose own
      // fail-closed cutover gates are active. An Orders flag never changes any
      // other domain's gate or compaction behavior.
      const synced = snapshotCutover
        ? await runRelationalSync(payloadToStore, currentPool)
        : await runRelationalSync(payloadToStore, currentPool, false, 'orders');
      if (!synced) throw new Error('Relational write failed; retained the canonical snapshot.');
      const compactSnapshot = { ...(payloadToStore as any) };
      const compactDomains = snapshotCutover
        ? ['products', 'categories', 'enquiries', 'members', 'customers', 'crmCalls', 'crmVisits', 'notifications', 'crmContacts', 'crmProspects', 'crmOpportunities', 'crmFollowUps', 'crmTargets', ...AUXILIARY_DOMAIN_TABLES.map(([domain]) => domain), 'settings']
        : [];
      if (ordersCutover) compactDomains.push('orders');
      for (const collection of compactDomains) delete compactSnapshot[collection];
      payloadToStore = compactSnapshot;
      cutoverSnapshot = compactDomains.length > 0;
    }

    const jsonStr = JSON.stringify(payloadToStore);
    await currentPool.execute(
      `INSERT INTO hoc_kv_store (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)`,
      [key, jsonStr]
    );
    invalidateOrderSideEffectDisplayCache();

    // The hoc_app_db snapshot write above is the durable commit confirmed to
    // the requester. Relational tables are secondary indexes; refresh them in
    // a coalescing background queue so large index rebuilds do not hold the
    // order/inquiry response open.
    if (
      (!cutoverSnapshot || (ordersCutover && !snapshotCutover)) &&
      (key === 'hoc_app_db' || key === 'database') &&
      payloadToStore && typeof payloadToStore === 'object'
    ) {
      scheduleRelationalSnapshotSync(payloadToStore, currentPool);
    }

    const persistenceMs = Date.now() - persistenceStartedAt;
    if (persistenceMs >= 1000) {
      const savedDb = payloadToStore && typeof payloadToStore === 'object' ? payloadToStore as any : {};
      console.warn('[Hostinger MySQL Perf] Slow canonical snapshot persistence', JSON.stringify({
        key,
        persistenceMs,
        snapshotBytes: Buffer.byteLength(jsonStr),
        orders: Array.isArray(savedDb.orders) ? savedDb.orders.length : 0,
        products: Array.isArray(savedDb.products) ? savedDb.products.length : 0
      }));
    }
    return true;
  } catch (error: any) {
    console.error(`[Hostinger MySQL] Error saving key "${key}":`, error);
    if (error?.code === 'ORDER_VERSION_CONFLICT') throw error;
    const msg = String(error?.message || error || '');
    const code = String(error?.code || '');
    const isConnError = 
      msg.includes('Pool is closed') || 
      msg.includes('closed') ||
      code === 'PROTOCOL_CONNECTION_LOST' || 
      code === 'ECONNRESET' ||
      code === 'ETIMEDOUT' ||
      code === 'EPIPE';

    if (isConnError) {
      resetMySQLPool();
      if (!isRetry) {
        console.log(`[Hostinger MySQL] Pool closed or connection lost. Retrying save to "${key}" with fresh connection pool...`);
        return saveToMySQLNow(key, value, true, ordersSnapshot, relationalOnly, orderIds);
      }
    }
    return false;
  }
}

export async function syncSingleProductToMySQL(p: any): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !p || !p.id) return false;
  try {
    await unmarkRecordAsDeleted(String(p.id));
    await currentPool.execute(
      `INSERT INTO products (id, model_number, name, category_id, category_name, wattage, price, status, main_image, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         model_number = VALUES(model_number),
         name = VALUES(name),
         category_id = VALUES(category_id),
         category_name = VALUES(category_name),
         wattage = VALUES(wattage),
         price = VALUES(price),
         status = VALUES(status),
         main_image = VALUES(main_image),
         data_json = VALUES(data_json)`,
      [
        String(p.id),
        p.modelNumber || '',
        p.name || '',
        p.categoryId || '',
        p.categoryName || '',
        p.wattage || '',
        Number(p.price || p.mrpPrice || 0),
        p.status || 'active',
        p.mainImage || '',
        JSON.stringify(p)
      ]
    );
    console.log(`[Hostinger MySQL Real-Time] Synced product ${p.id} (${p.name || p.modelNumber})`);
    return true;
  } catch (e: any) {
    console.error(`[Hostinger MySQL Real-Time] Failed syncing product ${p.id}:`, e.message);
    return false;
  }
}

export async function markRecordAsDeleted(id: string, entityType: 'product' | 'enquiry' | 'order'): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !id) return false;
  try {
    const cleanId = String(id).trim();
    if (entityType === 'product') {
      await currentPool.execute(`DELETE FROM products WHERE id = ?`, [cleanId]);
    } else if (entityType === 'enquiry') {
      await currentPool.execute(`DELETE FROM enquiries WHERE id = ?`, [cleanId]);
    } else if (entityType === 'order') {
      await currentPool.execute(`DELETE FROM order_items WHERE order_id = ?`, [cleanId]);
      await currentPool.execute(`DELETE FROM orders WHERE id = ?`, [cleanId]);
      invalidateMonthlyOrderSummaryCache();
    }
    await currentPool.execute(
      `INSERT INTO deleted_records (id, entity_type) VALUES (?, ?) ON DUPLICATE KEY UPDATE deleted_at = CURRENT_TIMESTAMP`,
      [cleanId, entityType]
    );
    console.log(`[Hostinger MySQL Deletion Log] Recorded deletion tombstone for ${entityType} ${cleanId}`);
    return true;
  } catch (err: any) {
    console.error(`[Hostinger MySQL Deletion Log] Failed marking ${entityType} ${id} as deleted:`, err.message);
    return false;
  }
}

export async function unmarkRecordAsDeleted(id: string): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !id) return false;
  try {
    await currentPool.execute(`DELETE FROM deleted_records WHERE id = ?`, [String(id).trim()]);
    return true;
  } catch (err: any) {
    return false;
  }
}

export async function getDeletedRecordIds(entityType?: 'product' | 'enquiry' | 'customer' | 'member' | 'sales_rep' | 'order'): Promise<Set<string>> {
  const deletedSet = new Set<string>();
  const currentPool = await initMySQLPool();
  if (!currentPool) return deletedSet;
  try {
    const [rows]: any = entityType
      ? await currentPool.execute(`SELECT id FROM deleted_records WHERE entity_type = ?`, [entityType])
      : await currentPool.execute(`SELECT id FROM deleted_records`);
    if (Array.isArray(rows)) {
      for (const row of rows) {
        if (row && row.id) deletedSet.add(String(row.id).trim());
      }
    }
  } catch (err) {
    // If table not queried or connection standby, return empty set safely
  }
  return deletedSet;
}

export async function deleteProductFromMySQL(id: string): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !id) return false;
  try {
    await currentPool.execute(`DELETE FROM products WHERE id = ?`, [String(id)]);
    await markRecordAsDeleted(String(id), 'product');
    console.log(`[Hostinger MySQL Real-Time] Deleted product ${id} (Tombstone tracked)`);
    return true;
  } catch (e: any) {
    console.error(`[Hostinger MySQL Real-Time] Failed deleting product ${id}:`, e.message);
    return false;
  }
}

export async function deleteOrderFromMySQL(id: string): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !id) return false;
  try {
    await currentPool.execute(`DELETE FROM order_items WHERE order_id = ?`, [String(id)]);
    await currentPool.execute(`DELETE FROM orders WHERE id = ?`, [String(id)]);
    invalidateMonthlyOrderSummaryCache();
    await markRecordAsDeleted(String(id), 'order');
    console.log(`[Hostinger MySQL Real-Time] Deleted order ${id} from MySQL and added tombstone`);
    return true;
  } catch (e: any) {
    console.error(`[Hostinger MySQL Real-Time] Failed deleting order ${id}:`, e.message);
    return false;
  }
}

export async function syncSingleOrderToMySQL(o: any): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !o || !o.id) return false;
  try {
    await currentPool.execute(
      `INSERT INTO orders (id, customer_id, sales_rep_id, reference_mobile, shop_name, mobile, status, order_status, total_amount, total_items, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         customer_id = VALUES(customer_id),
         sales_rep_id = VALUES(sales_rep_id),
         reference_mobile = VALUES(reference_mobile),
         shop_name = VALUES(shop_name),
         mobile = VALUES(mobile),
         status = VALUES(status),
         order_status = VALUES(order_status),
         total_amount = VALUES(total_amount),
         total_items = VALUES(total_items),
         data_json = VALUES(data_json)`,
      [
        String(o.id),
        o.customerId || '',
        String(o.salesRepId || ''),
        normalizeOrderReferenceMobile(o.referenceId),
        o.shopName || '',
        o.mobile || '',
        o.status || 'PENDING',
        normalizeOrderStatusForSql(o),
        Number(o.totalAmount || 0),
        Number(o.totalItems || (o.items ? o.items.length : 0)),
        JSON.stringify(o)
      ]
    );
    invalidateMonthlyOrderSummaryCache();
    console.log(`[Hostinger MySQL Real-Time] Synced order ${o.id} (${o.status})`);
    return true;
  } catch (e: any) {
    console.error(`[Hostinger MySQL Real-Time] Failed syncing order ${o.id}:`, e.message);
    return false;
  }
}

export async function syncSingleEnquiryToMySQL(e: any): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !e || !e.id) return false;
  try {
    await unmarkRecordAsDeleted(String(e.id));
    await currentPool.execute(
      `INSERT INTO enquiries (id, customer_name, mobile, email, shop_name, status, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         customer_name = VALUES(customer_name),
         mobile = VALUES(mobile),
         email = VALUES(email),
         shop_name = VALUES(shop_name),
         status = VALUES(status),
         data_json = VALUES(data_json)`,
      [
        String(e.id),
        e.customerName || e.name || '',
        e.mobile || '',
        e.email || '',
        e.shopName || '',
        e.status || 'new',
        JSON.stringify(e)
      ]
    );
    console.log(`[Hostinger MySQL Real-Time] Synced enquiry ${e.id} (${e.customerName})`);
    return true;
  } catch (err: any) {
    console.error(`[Hostinger MySQL Real-Time] Failed syncing enquiry ${e.id}:`, err.message);
    return false;
  }
}

export async function syncSingleMemberToMySQL(m: any): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !m || !m.id) return false;
  try {
    await currentPool.execute(
      `INSERT INTO members (id, member_id, name, role, mobile, email, status, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         member_id = VALUES(member_id),
         name = VALUES(name),
         role = VALUES(role),
         mobile = VALUES(mobile),
         email = VALUES(email),
         status = VALUES(status),
         data_json = VALUES(data_json)`,
      [
        String(m.id),
        m.memberId || '',
        m.name || '',
        m.role || '',
        m.mobile || '',
        m.email || '',
        m.status || 'ACTIVE',
        JSON.stringify(m)
      ]
    );
    console.log(`[Hostinger MySQL Real-Time] Synced member ${m.id} (${m.name} - ${m.role})`);
    return true;
  } catch (err: any) {
    console.error(`[Hostinger MySQL Real-Time] Failed syncing member ${m.id}:`, err.message);
    return false;
  }
}

export async function loadFromMySQL<T>(key: string): Promise<T | null> {
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;

  try {
    const [rows]: any = await currentPool.execute(
      `SELECT v FROM hoc_kv_store WHERE k = ? LIMIT 1`,
      [key]
    );
    if (rows && rows.length > 0) {
      const loaded = JSON.parse(rows[0].v) as T;
      if ((key === 'hoc_app_db' || key === 'database') && loaded && typeof loaded === 'object') {
        lastRelationalSnapshotSignatures = buildRelationalSnapshotSignatures(loaded);
      }
      return loaded;
    }
    if (key === 'hoc_app_db' || key === 'database') lastRelationalSnapshotSignatures = null;
    return null;
  } catch (error) {
    console.error(`[Hostinger MySQL] Error loading key "${key}":`, error);
    return null;
  }
}

export async function deleteEnquiryFromMySQL(id: string): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !id) return false;
  try {
    await currentPool.execute(`DELETE FROM enquiries WHERE id = ?`, [String(id)]);
    await markRecordAsDeleted(String(id), 'enquiry');
    console.log(`[Hostinger MySQL Real-Time] Deleted enquiry ${id} (Tombstone tracked)`);
    return true;
  } catch (err: any) {
    console.error(`[Hostinger MySQL Real-Time] Failed deleting enquiry ${id}:`, err.message);
    return false;
  }
}

export async function loadRelationalProducts(providedPool?: any): Promise<any[]> {
  const currentPool = providedPool || await initMySQLPool();
  if (!currentPool) return [];

  try {
    const [rows]: any = await currentPool.execute(
      `SELECT id, model_number, name, category_id, category_name, wattage, price, status, main_image, data_json, updated_at 
       FROM products 
       ORDER BY id ASC`
    );
    if (!Array.isArray(rows)) return [];

    return rows.map((row: any) => {
      let prod: any = null;
      if (row.data_json) {
        try {
          prod = JSON.parse(row.data_json);
        } catch (e) {}
      }
      if (!prod || typeof prod !== 'object') {
        prod = {
          id: String(row.id),
          modelNumber: row.model_number || String(row.id),
          name: row.name || '',
          categoryId: row.category_id || '',
          categoryName: row.category_name || '',
          wattage: row.wattage || '',
          price: Number(row.price || 0),
          status: row.status || 'active',
          mainImage: row.main_image || '',
          images: row.main_image ? [row.main_image] : [],
          updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString()
        };
      } else {
        // Enforce relational table primary columns
        prod.id = String(row.id);
        if (row.model_number) prod.modelNumber = row.model_number;
        if (row.name) prod.name = row.name;
        if (row.category_id) prod.categoryId = row.category_id;
        if (row.category_name) prod.categoryName = row.category_name;
        if (row.wattage) prod.wattage = row.wattage;
        if (row.price !== undefined && row.price !== null) prod.price = Number(row.price);
        if (row.status) prod.status = row.status;
        if (row.main_image) prod.mainImage = row.main_image;
        if (row.updated_at) prod.updatedAt = new Date(row.updated_at).toISOString();
      }
      return prod;
    });
  } catch (err) {
    console.error('[Hostinger MySQL] Error loading relational products:', err);
    return [];
  }
}

export async function loadRelationalEnquiries(providedPool?: any): Promise<any[]> {
  const currentPool = providedPool || await initMySQLPool();
  if (!currentPool) return [];

  try {
    const [rows]: any = await currentPool.execute(
      `SELECT id, customer_name, mobile, email, shop_name, status, data_json, created_at 
       FROM enquiries 
       ORDER BY created_at DESC`
    );
    if (!Array.isArray(rows)) return [];

    return rows.map((row: any) => {
      let enq: any = null;
      if (row.data_json) {
        try {
          enq = JSON.parse(row.data_json);
        } catch (e) {}
      }
      if (!enq || typeof enq !== 'object') {
        const createdAt = row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString();
        const d = row.created_at ? new Date(row.created_at) : new Date();
        enq = {
          id: String(row.id),
          customerName: row.customer_name || '',
          mobile: row.mobile || '',
          email: row.email || '',
          shopName: row.shop_name || '',
          status: row.status || 'new',
          createdAt,
          date: d.toLocaleDateString('en-GB'),
          time: d.toLocaleTimeString('en-GB')
        };
      } else {
        enq.id = String(row.id);
        if (row.customer_name) enq.customerName = row.customer_name;
        if (row.mobile) enq.mobile = row.mobile;
        if (row.email) enq.email = row.email;
        if (row.shop_name) enq.shopName = row.shop_name;
        if (row.status) enq.status = row.status;
        if (row.created_at && !enq.createdAt) enq.createdAt = new Date(row.created_at).toISOString();
      }
      return enq;
    });
  } catch (err) {
    console.error('[Hostinger MySQL] Error loading relational enquiries:', err);
    return [];
  }
}

export async function loadFullRelationalDatabase(fallbackLocalDb?: any): Promise<{
  db: any;
  relationalProductsCount: number;
  relationalEnquiriesCount: number;
  isRelational: boolean;
  hasRemoteSnapshot: boolean;
  hasRelationalData: boolean;
}> {
  const pool = await initMySQLPool();
  if (!pool) {
    return {
      db: fallbackLocalDb || null,
      relationalProductsCount: 0,
      relationalEnquiriesCount: 0,
      isRelational: false,
      hasRemoteSnapshot: false,
      hasRelationalData: false
    };
  }

  try {
    // 0. Load deletion tombstones to prevent resurrecting deleted records
    const deletedIds = new Set<string>([
      ...await getDeletedRecordIds('product'),
      ...await getDeletedRecordIds('enquiry')
    ]);

    // 1. Load base state from hoc_kv_store (contains settings, admin, reviews, etc.)
    const kvDb = await loadFromMySQL<any>('hoc_app_db');
    const baseDb = kvDb || fallbackLocalDb || {};
    const deletedCustomerIds = new Set<string>([
      ...(Array.isArray(baseDb.deletedCustomerIds) ? baseDb.deletedCustomerIds.map((id: unknown) => String(id).trim()) : []),
      ...await getDeletedRecordIds('customer')
    ]);
    const deletedMemberIds = new Set<string>([
      ...(Array.isArray(baseDb.deletedMemberIds) ? baseDb.deletedMemberIds.map((id: unknown) => String(id).trim()) : []),
      ...await getDeletedRecordIds('member')
    ]);
    const deletedSalesRepIds = new Set<string>([
      ...(Array.isArray(baseDb.deletedSalesRepIds) ? baseDb.deletedSalesRepIds.map((id: unknown) => String(id).trim()) : []),
      ...await getDeletedRecordIds('sales_rep')
    ]);
    const deletedOrderIds = new Set<string>([
      ...(Array.isArray(baseDb.deletedOrderIds) ? baseDb.deletedOrderIds.map((id: unknown) => String(id).trim()).filter(Boolean) : []),
      ...collectDeletedOrderIdsFromAuditLogs(baseDb.auditLogs),
      ...await getDeletedRecordIds('order')
    ]);

    // 2. Load relational tables. Each row's data_json is written by the CRUD
    // persistence path and is the latest per-record state. This matters when a
    // legacy update wrote the relational row but left hoc_app_db stale: the
    // same-ID SQL row must win at redeploy just as a SQL-only new ID does.
    const relationalProducts = await loadRelationalProducts(pool);
    const relationalEnquiries = await loadRelationalEnquiries(pool);

    const readJsonRows = async (table: 'categories' | 'orders' | 'members' | 'customers') => {
      const [rows]: any = await pool.execute(`SELECT * FROM ${table} ORDER BY id ASC`);
      return (Array.isArray(rows) ? rows : []).map((row: any) => {
        let record: any = null;
        if (row.data_json) {
          try { record = JSON.parse(row.data_json); } catch {}
        }
        if (!record || typeof record !== 'object') {
          if (table === 'orders') {
            record = {
              id: String(row.id), customerId: row.customer_id || '', shopName: row.shop_name || '',
              mobile: row.mobile || '', status: row.status || 'PENDING',
              totalAmount: Number(row.total_amount || 0), totalItems: Number(row.total_items || 0)
            };
          } else if (table === 'customers') {
            record = {
              id: String(row.id), shopName: row.shop_name || '', ownerName: row.owner_name || '',
              mobile: row.mobile || '', email: row.email || '', status: row.status || 'pending'
            };
          } else if (table === 'members') {
            record = {
              id: String(row.id), memberId: row.member_id || '', name: row.name || '',
              role: row.role || '', mobile: row.mobile || '', email: row.email || '', status: row.status || 'ACTIVE'
            };
          } else {
            record = { id: String(row.id), name: row.name || '', slug: row.slug || '', description: row.description || '' };
          }
        }
        record.id = String(row.id);
        if (table === 'orders') record = applySqlOrderVersion(record, row);
        if (row.updated_at && !record.updatedAt) record.updatedAt = new Date(row.updated_at).toISOString();
        return record;
      });
    };

    const readActivityRows = async (table: string) => {
      const [rows]: any = await pool.query(`SELECT id, data_json FROM ${table} ORDER BY created_at DESC, id DESC`);
      return (Array.isArray(rows) ? rows : []).flatMap((row: any) => {
        try {
          const record = JSON.parse(String(row.data_json || 'null'));
          return record && typeof record === 'object' ? [{ ...record, id: String(row.id) }] : [];
        } catch {
          return [];
        }
      });
    };

    const [relationalCategories, relationalOrders, relationalMembers, relationalCustomers, relationalCalls, relationalVisits, relationalNotifications, relationalContacts, relationalProspects, relationalOpportunities, relationalFollowUps, relationalTargets, relationalAuxiliaryRows, settingsResult, orderItemResult, enquiryEntryResult, tableCounts] = await Promise.all([
      readJsonRows('categories'), readJsonRows('orders'), readJsonRows('members'), readJsonRows('customers'),
      readActivityRows('crm_calls'), readActivityRows('crm_visits'), readActivityRows('notifications'),
      readActivityRows('crm_contacts'), readActivityRows('crm_prospects'), readActivityRows('crm_opportunities'),
      readActivityRows('crm_followups'), readActivityRows('crm_targets'),
      Promise.all(AUXILIARY_DOMAIN_TABLES.map(([, table]) => readActivityRows(table))),
      pool.execute(`SELECT setting_key, setting_value FROM settings`),
      pool.execute(`SELECT id, order_id, product_id, model_number, item_name, quantity, unit_price, wattage, data_json FROM order_items ORDER BY order_id, id`),
      pool.execute(`SELECT enquiry_id, entry_type, entry_position, data_json FROM enquiry_entries ORDER BY enquiry_id, entry_type, entry_position`),
      pool.execute(`SELECT
        (SELECT COUNT(*) FROM products) AS products_count,
        (SELECT COUNT(*) FROM categories) AS categories_count,
        (SELECT COUNT(*) FROM orders) AS orders_count,
        (SELECT COUNT(*) FROM order_items) AS order_items_count,
        (SELECT COUNT(*) FROM enquiries) AS enquiries_count,
        (SELECT COUNT(*) FROM members) AS members_count,
        (SELECT COUNT(*) FROM customers) AS customers_count,
        (SELECT COUNT(*) FROM crm_calls) AS crm_calls_count,
        (SELECT COUNT(*) FROM crm_visits) AS crm_visits_count,
        (SELECT COUNT(*) FROM notifications) AS notifications_count,
        (SELECT COUNT(*) FROM crm_contacts) AS crm_contacts_count,
        (SELECT COUNT(*) FROM crm_prospects) AS crm_prospects_count,
        (SELECT COUNT(*) FROM crm_opportunities) AS crm_opportunities_count,
        (SELECT COUNT(*) FROM crm_followups) AS crm_followups_count,
        (SELECT COUNT(*) FROM crm_targets) AS crm_targets_count,
        ${AUXILIARY_DOMAIN_TABLES.map(([, table], index) => `(SELECT COUNT(*) FROM ${table}) AS auxiliary_${index}`).join(',\n        ')},
        (SELECT COUNT(*) FROM settings) AS settings_count`)
    ]);
    const [settingRows]: any = settingsResult;
    const [orderItemRows]: any = orderItemResult;
    const [enquiryEntryRows]: any = enquiryEntryResult;
    const [countRows]: any = tableCounts;
    const count = countRows?.[0] || {};
    const hasRelationalData = Object.values(count).some((value: any) => Number(value) > 0);
    const relationalAuxiliary = Object.fromEntries(AUXILIARY_DOMAIN_TABLES.map(([collection], index) => [collection, relationalAuxiliaryRows[index]]));

    const relationalSettings: Record<string, any> = {};
    for (const row of (Array.isArray(settingRows) ? settingRows : [])) {
      const key = String(row.setting_key || '');
      if (!key) continue;
      const raw = row.setting_value;
      if (typeof raw === 'string') {
        try { relationalSettings[key] = JSON.parse(raw); }
        catch { relationalSettings[key] = raw; }
      } else {
        relationalSettings[key] = raw;
      }
    }

    const relationalOrderItems = new Map<string, any[]>();
    for (const row of (Array.isArray(orderItemRows) ? orderItemRows : [])) {
      let item: any = null;
      if (row.data_json) {
        try { item = JSON.parse(row.data_json); } catch {}
      }
      if (!item || typeof item !== 'object') item = {
        id: String(row.id), productId: row.product_id || '', modelNumber: row.model_number || '',
        name: row.item_name || '', quantity: Number(row.quantity || 1),
        unitPrice: Number(row.unit_price || 0), wattage: row.wattage || ''
      };
      item.id = String(row.id);
      const orderId = String(row.order_id || '');
      const items = relationalOrderItems.get(orderId) || [];
      items.push(item);
      relationalOrderItems.set(orderId, items);
    }
    for (const order of relationalOrders) {
      if ((!Array.isArray(order.items) || order.items.length === 0) && relationalOrderItems.has(String(order.id))) {
        order.items = relationalOrderItems.get(String(order.id));
      }
    }

    const enquiryEntriesById = new Map<string, { inquiryItems: any[]; convertedOrderItems: any[] }>();
    for (const row of Array.isArray(enquiryEntryRows) ? enquiryEntryRows : []) {
      const enquiryId = String(row.enquiry_id || '');
      if (!enquiryId) continue;
      let entry: any = null;
      try { entry = JSON.parse(String(row.data_json || 'null')); } catch {}
      if (!entry || typeof entry !== 'object') continue;
      const data = enquiryEntriesById.get(enquiryId) || { inquiryItems: [], convertedOrderItems: [] };
      if (String(row.entry_type) === 'CONVERTED_ORDER') data.convertedOrderItems[Number(row.entry_position) || 0] = entry;
      else data.inquiryItems[Number(row.entry_position) || 0] = entry;
      enquiryEntriesById.set(enquiryId, data);
    }
    for (const enquiry of relationalEnquiries) {
      const entries = enquiryEntriesById.get(String(enquiry.id));
      if (entries) {
        enquiry.inquiryItems = entries.inquiryItems;
        enquiry.convertedOrderItems = entries.convertedOrderItems;
      }
    }

    const snapshotMissing = !kvDb;
    if (is72HourRetentionPurgeEnabled()) {
      // Before retention can remove old audit rows, make legacy Deleted Order
      // audit references durable in deleted_records.
      await persistOrderDeletionTombstonesFromAuditLogs(baseDb.auditLogs);
    }

    // Merge products by ID. Full per-product relational JSON wins on conflicts;
    // snapshot-only properties remain intact through the shallow merge helper.
    const mergedProductsMap = new Map<string, any>();
    
    // Seed with baseDb products (skip any record that was deleted)
    if (Array.isArray(baseDb.products)) {
      for (const p of baseDb.products) {
        if (p && p.id) {
          const pId = String(p.id).trim();
          if (deletedIds.has(pId)) {
            continue; // Tombstone active: do not resurrect
          }
          mergedProductsMap.set(pId, p);
        }
      }
    }

    // Overlay relational products (PRIMARY for fields present in data_json).
    for (const rp of relationalProducts) {
      const rpId = String(rp.id).trim();
      if (deletedIds.has(rpId)) {
        continue; // Tombstone active: do not resurrect
      }

      const existing = mergedProductsMap.get(rpId);
      if (existing) {
        if (snapshotMissing) {
          mergedProductsMap.set(rpId, mergeRecordWithSnapshot(existing, rp, true));
        } else {
          mergedProductsMap.set(rpId, mergeRecordWithSnapshot(existing, rp, false));
        }
      } else {
        mergedProductsMap.set(rpId, rp);
      }
    }

    const mergedProducts = Array.from(mergedProductsMap.values());

    // Merge enquiries: relational data_json wins for an existing ID; snapshot
    // fields not carried by older relational rows are retained.
    const mergedEnquiriesMap = new Map<string, any>();
    if (Array.isArray(baseDb.enquiries)) {
      for (const e of baseDb.enquiries) {
        if (e && e.id) {
          const eId = String(e.id).trim();
          if (deletedIds.has(eId)) {
            continue; // Tombstone active: do not resurrect
          }
          mergedEnquiriesMap.set(eId, e);
        }
      }
    }
    for (const re of relationalEnquiries) {
      const reId = String(re.id).trim();
      if (deletedIds.has(reId)) {
        continue; // Tombstone active: do not resurrect
      }
      const existing = mergedEnquiriesMap.get(reId);
      if (existing) {
        mergedEnquiriesMap.set(reId, mergeRecordWithSnapshot(existing, re, snapshotMissing));
      } else {
        mergedEnquiriesMap.set(reId, re);
      }
    }
    const mergedEnquiries = Array.from(mergedEnquiriesMap.values());

    const mergedOrders = filterDeletedRecords(
      mergeRelationalRecords(baseDb.orders, relationalOrders, snapshotMissing),
      deletedOrderIds
    );
    for (const order of mergedOrders) {
      if ((!Array.isArray(order.items) || order.items.length === 0) && relationalOrderItems.has(String(order.id))) {
        order.items = relationalOrderItems.get(String(order.id));
      }
    }

    const consolidatedDb = {
      ...baseDb,
      products: mergedProducts.length > 0 ? mergedProducts : (baseDb.products || []),
      categories: mergeRelationalRecords(baseDb.categories, relationalCategories, snapshotMissing),
      enquiries: mergedEnquiries,
      orders: mergedOrders,
      members: mergeRelationalRecords(
        filterDeletedRecords(Array.isArray(baseDb.members) ? baseDb.members : [], deletedMemberIds),
        filterDeletedRecords(relationalMembers, deletedMemberIds),
        snapshotMissing
      ),
      salesReps: filterDeletedRecords(Array.isArray(baseDb.salesReps) ? baseDb.salesReps : [], deletedSalesRepIds),
      customers: mergeRelationalRecords(
        filterDeletedCustomerRecords(baseDb.customers || [], deletedCustomerIds),
        filterDeletedCustomerRecords(relationalCustomers, deletedCustomerIds),
        snapshotMissing
      ),
      crmCalls: mergeRelationalRecords(baseDb.crmCalls, relationalCalls, snapshotMissing),
      crmVisits: mergeRelationalRecords(baseDb.crmVisits, relationalVisits, snapshotMissing),
      notifications: mergeRelationalRecords(baseDb.notifications, relationalNotifications, snapshotMissing).filter((record: any) => !isExpiredRetentionRecord(record)),
      crmContacts: mergeRelationalRecords(baseDb.crmContacts, relationalContacts, snapshotMissing),
      crmProspects: mergeRelationalRecords(baseDb.crmProspects, relationalProspects, snapshotMissing),
      crmOpportunities: mergeRelationalRecords(baseDb.crmOpportunities, relationalOpportunities, snapshotMissing),
      crmFollowUps: mergeRelationalRecords(baseDb.crmFollowUps, relationalFollowUps, snapshotMissing),
      crmTargets: mergeRelationalRecords(baseDb.crmTargets, relationalTargets, snapshotMissing),
      ...Object.fromEntries(AUXILIARY_DOMAIN_TABLES.map(([collection]) => [
        collection,
        collection === 'salesReps'
          ? filterDeletedRecords(
              mergeRelationalRecords(baseDb[collection], relationalAuxiliary[collection], snapshotMissing),
              deletedSalesRepIds
            )
          : mergeRelationalRecords(baseDb[collection], relationalAuxiliary[collection], snapshotMissing)
      ])),
      auditLogs: mergeRelationalRecords(baseDb.auditLogs, relationalAuxiliary.auditLogs, snapshotMissing)
        .filter((record: any) => !isExpiredRetentionRecord(record)),
      deletedCustomerIds: Array.from(deletedCustomerIds),
      deletedMemberIds: Array.from(deletedMemberIds),
      deletedSalesRepIds: Array.from(deletedSalesRepIds),
      deletedOrderIds: Array.from(deletedOrderIds),
      // Newer existing setting values are stored in this table on every save.
      settings: mergeRelationalSettings(baseDb.settings, relationalSettings, snapshotMissing),
      reviews: baseDb.reviews || [],
      admin: baseDb.admin
    };

    // Keep incremental relational writes aligned with the actual rows read from
    // MySQL after startup reconciliation. The KV snapshot may contain merged
    // fields, so using its signatures here would make the first order save
    // rewrite every relational row after each server restart.
    lastRelationalSnapshotSignatures = buildRelationalSnapshotSignatures({
      ...consolidatedDb,
      products: relationalProducts,
      categories: relationalCategories,
      orders: relationalOrders,
      enquiries: relationalEnquiries,
      members: relationalMembers,
      customers: relationalCustomers,
      crmCalls: relationalCalls,
      crmVisits: relationalVisits,
      notifications: relationalNotifications,
      crmContacts: relationalContacts,
      crmProspects: relationalProspects,
      crmOpportunities: relationalOpportunities,
      crmFollowUps: relationalFollowUps,
      crmTargets: relationalTargets,
      ...relationalAuxiliary,
      settings: relationalSettings
    });

    // Refresh the Orders cutover gate from live schema and parity evidence before
    // the server serves requests. This is read-only and does not require schema
    // migration to be enabled when the required objects already exist.
    if (isOrdersSqlCutoverRequested()) {
      try {
        await refreshOrdersSqlCutoverReadiness(consolidatedDb, pool);
      } catch (error) {
        ordersSqlSchemaReady = false;
        ordersSnapshotBackfillReady = false;
        console.warn('[Hostinger MySQL] Orders cutover readiness check failed; keeping SQL cutover disabled:', error);
      }
    }

    // Start the idempotent domain backfill from the reconciled DB. KV remains
    // canonical until exact source/target ID parity is recorded.
    if (kvDb) void startSnapshotDomainBackfill(consolidatedDb, pool);

    // Rollback mode must actively rehydrate a compact KV snapshot. Merely
    // disabling future cutovers would otherwise leave the stored key compact
    // until some unrelated save happened to write the full in-memory object.
    const compactDomainCollections = RELATIONAL_COLLECTIONS.some(collection => !Array.isArray(kvDb?.[collection])) ||
      !kvDb?.settings || typeof kvDb.settings !== 'object';
    if (kvDb && process.env.HOC_DOMAIN_SNAPSHOT_CUTOVER === '0' && compactDomainCollections) {
      setTimeout(() => {
        void saveToMySQLNow('hoc_app_db', consolidatedDb).then((saved) => {
          if (saved) console.info('[Hostinger MySQL] Full KV snapshot restored by HOC_DOMAIN_SNAPSHOT_CUTOVER=0.');
        }).catch(error => console.error('[Hostinger MySQL] Full KV snapshot restore failed:', error));
      }, 0);
    }

    return {
      db: consolidatedDb,
      relationalProductsCount: relationalProducts.length,
      relationalEnquiriesCount: relationalEnquiries.length,
      isRelational: true,
      hasRemoteSnapshot: !!kvDb,
      hasRelationalData
    };
  } catch (err) {
    console.error('[Hostinger MySQL] Error loading full relational database:', err);
    return {
      db: fallbackLocalDb || null,
      relationalProductsCount: 0,
      relationalEnquiriesCount: 0,
      isRelational: false,
      hasRemoteSnapshot: false,
      hasRelationalData: false
    };
  }
}

export async function recoverMissingMySQLRecords(
  currentDb: any,
  options?: {
    recoverProducts?: boolean;
    recoverEnquiries?: boolean;
    specificProductIds?: string[];
    specificEnquiryIds?: string[];
  }
): Promise<{
  success: boolean;
  message: string;
  recoveredProducts: any[];
  recoveredEnquiries: any[];
  newTotalProducts: number;
  newTotalEnquiries: number;
}> {
  const pool = await initMySQLPool();
  if (!pool) {
    return {
      success: false,
      message: 'Cannot recover records: Hostinger MySQL is not connected.',
      recoveredProducts: [],
      recoveredEnquiries: [],
      newTotalProducts: currentDb?.products?.length || 0,
      newTotalEnquiries: currentDb?.enquiries?.length || 0
    };
  }

  const deletedIds = new Set<string>([
    ...await getDeletedRecordIds('product'),
    ...await getDeletedRecordIds('enquiry')
  ]);

  const shouldRecoverProducts = options?.recoverProducts !== false;
  const shouldRecoverEnquiries = options?.recoverEnquiries !== false;

  const currentProducts = Array.isArray(currentDb.products) ? [...currentDb.products] : [];
  const currentEnquiries = Array.isArray(currentDb.enquiries) ? [...currentDb.enquiries] : [];

  const productMap = new Map<string, any>();
  currentProducts.forEach((p: any) => {
    if (p && p.id) productMap.set(String(p.id).trim(), p);
    if (p && p.modelNumber) productMap.set(`MODEL:${String(p.modelNumber).trim().toUpperCase()}`, p);
  });

  const enquiryMap = new Map<string, any>();
  currentEnquiries.forEach((e: any) => {
    if (e && e.id) enquiryMap.set(String(e.id).trim(), e);
  });

  const recoveredProducts: any[] = [];
  const recoveredEnquiries: any[] = [];

  // 1. Recover missing products from relational table
  if (shouldRecoverProducts) {
    const relationalProds = await loadRelationalProducts(pool);
    for (const rp of relationalProds) {
      const rpId = String(rp.id).trim();
      const modelKey = `MODEL:${String(rp.modelNumber || '').trim().toUpperCase()}`;

      const isTargeted = !options?.specificProductIds || options.specificProductIds.includes(rpId);
      if (!isTargeted) continue;

      // Check tombstones: do not recover deleted records unless explicitly targeted by ID
      if (deletedIds.has(rpId)) {
        if (!options?.specificProductIds || !options.specificProductIds.includes(rpId)) {
          continue; // Skip intentionally deleted records
        }
        await unmarkRecordAsDeleted(rpId);
      }

      if (!productMap.has(rpId) && (!rp.modelNumber || !productMap.has(modelKey))) {
        currentProducts.push(rp);
        productMap.set(rpId, rp);
        if (rp.modelNumber) productMap.set(modelKey, rp);
        recoveredProducts.push({
          id: rp.id,
          modelNumber: rp.modelNumber,
          name: rp.name,
          price: rp.price,
          status: rp.status
        });
      }
    }
  }

  // 2. Recover missing enquiries from relational table
  if (shouldRecoverEnquiries) {
    const relationalEnqs = await loadRelationalEnquiries(pool);
    for (const re of relationalEnqs) {
      const reId = String(re.id).trim();
      const isTargeted = !options?.specificEnquiryIds || options.specificEnquiryIds.includes(reId);
      if (!isTargeted) continue;

      // Check tombstones: do not recover deleted enquiries unless explicitly targeted by ID
      if (deletedIds.has(reId)) {
        if (!options?.specificEnquiryIds || !options.specificEnquiryIds.includes(reId)) {
          continue;
        }
        await unmarkRecordAsDeleted(reId);
      }

      if (!enquiryMap.has(reId)) {
        currentEnquiries.unshift(re);
        enquiryMap.set(reId, re);
        recoveredEnquiries.push({
          id: re.id,
          customerName: re.customerName,
          mobile: re.mobile,
          shopName: re.shopName,
          status: re.status,
          createdAt: re.createdAt
        });
      }
    }
  }

  currentDb.products = currentProducts;
  currentDb.enquiries = currentEnquiries;

  return {
    success: true,
    message: `Recovered ${recoveredProducts.length} product(s) and ${recoveredEnquiries.length} enquiry(ies) from MySQL relational tables into live catalog.`,
    recoveredProducts,
    recoveredEnquiries,
    newTotalProducts: currentProducts.length,
    newTotalEnquiries: currentEnquiries.length
  };
}

export interface OrdersReconciliationPreflight {
  timestamp: string;
  isReadOnly: true;
  mutationsPerformed: 0;
  status: 'IN_SYNC' | 'DIVERGENT' | 'INCOMPLETE' | 'UNAVAILABLE';
  schema: { versionColumnPresent: boolean; orderItemTombstonesPresent: boolean };
  counts: {
    snapshotOrders: number;
    sqlOrders: number;
    snapshotOrderItems: number;
    sqlOrderItems: number;
    snapshotOrderTombstones: number;
    sqlOrderTombstones: number;
    snapshotOrderItemTombstones: number;
    sqlOrderItemTombstones: number;
  };
  mismatches: {
    missingSqlOrderIds: string[];
    missingSnapshotOrderIds: string[];
    missingSqlOrderItemIds: string[];
    missingSnapshotOrderItemIds: string[];
    childParentMismatches: Array<{ id: string; snapshotOrderId: string; sqlOrderId: string }>;
    fieldMismatches: Array<{ id: string; entity: 'order' | 'order_item'; field: string }>;
    missingSqlOrderTombstoneIds: string[];
    missingSnapshotOrderTombstoneIds: string[];
    missingSqlOrderItemTombstoneIds: string[];
    missingSnapshotOrderItemTombstoneIds: string[];
    activeTombstoneOrderIds: string[];
  };
}

/**
 * Read-only parity preflight for Orders and Order Items. It never initializes
 * MySQL, writes checkpoints, or saves/repairs the KV snapshot.
 */
export async function runOrdersReconciliationPreflight(snapshot: any, connectionOverride?: OrdersSqlSchemaConnection): Promise<OrdersReconciliationPreflight> {
  const report: OrdersReconciliationPreflight = {
    timestamp: new Date().toISOString(),
    isReadOnly: true,
    mutationsPerformed: 0,
    status: 'UNAVAILABLE',
    schema: { versionColumnPresent: false, orderItemTombstonesPresent: false },
    counts: {
      snapshotOrders: 0, sqlOrders: 0, snapshotOrderItems: 0, sqlOrderItems: 0,
      snapshotOrderTombstones: 0, sqlOrderTombstones: 0,
      snapshotOrderItemTombstones: 0, sqlOrderItemTombstones: 0
    },
    mismatches: {
      missingSqlOrderIds: [], missingSnapshotOrderIds: [],
      missingSqlOrderItemIds: [], missingSnapshotOrderItemIds: [],
      childParentMismatches: [], fieldMismatches: [],
      missingSqlOrderTombstoneIds: [], missingSnapshotOrderTombstoneIds: [],
      missingSqlOrderItemTombstoneIds: [], missingSnapshotOrderItemTombstoneIds: [],
      activeTombstoneOrderIds: []
    }
  };
  const currentPool = connectionOverride || pool;
  if (!currentPool) return report;

  const cap = <T,>(values: T[]) => values.slice(0, 500);
  const cleanIds = (values: any[]): Set<string> => new Set<string>(values.map(value => String(value || '').trim()).filter(Boolean));
  const same = (left: any, right: any) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
  try {
    const snapshotOrders = Array.isArray(snapshot?.orders) ? snapshot.orders.filter((row: any) => row?.id) : [];
    const snapshotOrderById = new Map<string, any>(snapshotOrders.map((row: any) => [String(row.id).trim(), row] as [string, any]));
    const snapshotItems = new Map<string, { orderId: string; item: any }>();
    for (const order of snapshotOrders) {
      if (!Array.isArray(order.items)) continue;
      order.items.forEach((item: any, index: number) => {
        const id = getStableOrderItemId(String(order.id), item, index);
        if (!snapshotItems.has(id)) snapshotItems.set(id, { orderId: String(order.id), item });
      });
    }

    const [columnRows]: any = await currentPool.execute(
      "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'version' LIMIT 1"
    );
    report.schema.versionColumnPresent = Array.isArray(columnRows) && columnRows.length > 0;
    const [itemTombstoneTableRows]: any = await currentPool.execute(
      "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_item_tombstones' AND COLUMN_NAME = 'item_id' LIMIT 1"
    );
    report.schema.orderItemTombstonesPresent = Array.isArray(itemTombstoneTableRows) && itemTombstoneTableRows.length > 0;

    const [orderRows]: any = await currentPool.query(
      'SELECT id, order_status, total_amount, total_items, data_json, created_at, updated_at FROM orders'
    );
    const [itemRows]: any = await currentPool.query(
      'SELECT id, order_id, quantity, unit_price, data_json FROM order_items'
    );
    const [tombstoneRows]: any = await currentPool.execute(
      "SELECT id, entity_type FROM deleted_records WHERE entity_type IN ('order', 'order_item')"
    );
    const [itemTombstoneRows]: any = report.schema.orderItemTombstonesPresent
      ? await currentPool.execute('SELECT item_id FROM order_item_tombstones')
      : [[]];
    const sqlOrderById = new Map<string, any>((Array.isArray(orderRows) ? orderRows : []).map((row: any) => [String(row.id).trim(), row] as [string, any]));
    const sqlItems = new Map<string, any>((Array.isArray(itemRows) ? itemRows : []).map((row: any) => [String(row.id).trim(), row] as [string, any]));
    const sqlOrderTombstones = cleanIds((Array.isArray(tombstoneRows) ? tombstoneRows : []).filter((row: any) => row.entity_type === 'order').map((row: any) => row.id));
    const sqlItemTombstones = cleanIds([
      ...(Array.isArray(tombstoneRows) ? tombstoneRows : []).filter((row: any) => row.entity_type === 'order_item').map((row: any) => row.id),
      ...(Array.isArray(itemTombstoneRows) ? itemTombstoneRows : []).map((row: any) => row.item_id)
    ]);
    const snapshotOrderTombstones = cleanIds([
      ...(Array.isArray(snapshot?.deletedOrderIds) ? snapshot.deletedOrderIds : []),
      ...collectDeletedOrderIdsFromAuditLogs(Array.isArray(snapshot?.auditLogs) ? snapshot.auditLogs : [])
    ]);
    const snapshotItemTombstones = cleanIds(Array.isArray(snapshot?.deletedOrderItemIds) ? snapshot.deletedOrderItemIds : []);

    report.counts = {
      snapshotOrders: snapshotOrderById.size, sqlOrders: sqlOrderById.size,
      snapshotOrderItems: snapshotItems.size, sqlOrderItems: sqlItems.size,
      snapshotOrderTombstones: snapshotOrderTombstones.size, sqlOrderTombstones: sqlOrderTombstones.size,
      snapshotOrderItemTombstones: snapshotItemTombstones.size, sqlOrderItemTombstones: sqlItemTombstones.size
    };

    report.mismatches.missingSqlOrderIds = cap([...snapshotOrderById.keys()].filter(id => !sqlOrderById.has(id)));
    report.mismatches.missingSnapshotOrderIds = cap([...sqlOrderById.keys()].filter(id => !snapshotOrderById.has(id)));
    report.mismatches.missingSqlOrderItemIds = cap([...snapshotItems.keys()].filter(id => !sqlItems.has(id)));
    report.mismatches.missingSnapshotOrderItemIds = cap([...sqlItems.keys()].filter(id => !snapshotItems.has(id)));

    const fields = ['orderStatus', 'factoryStage', 'totalAmount', 'totalItems', 'createdAt', 'updatedAt'];
    for (const [id, order] of snapshotOrderById) {
      const sql = sqlOrderById.get(id);
      if (!sql) continue;
      let sqlData: any = null;
      try { sqlData = JSON.parse(String(sql.data_json || 'null')); } catch {}
      if (!sqlData || typeof sqlData !== 'object') {
        report.mismatches.fieldMismatches.push({ id, entity: 'order', field: 'data_json' });
        continue;
      }
      for (const field of fields) {
        if (!same(order[field], sqlData[field])) report.mismatches.fieldMismatches.push({ id, entity: 'order', field });
      }
      const expectedStatus = normalizeOrderStatusForSql(order);
      if (String(sql.order_status || '').trim().toUpperCase() !== expectedStatus) report.mismatches.fieldMismatches.push({ id, entity: 'order', field: 'order_status' });
      if (Number(sql.total_amount || 0) !== Number(order.totalAmount || 0)) report.mismatches.fieldMismatches.push({ id, entity: 'order', field: 'total_amount' });
    }
    for (const [id, source] of snapshotItems) {
      const sql = sqlItems.get(id);
      if (!sql) continue;
      const orderId = String(sql.order_id || '');
      if (orderId !== source.orderId) report.mismatches.childParentMismatches.push({ id, snapshotOrderId: source.orderId, sqlOrderId: orderId });
      let sqlData: any = null;
      try { sqlData = JSON.parse(String(sql.data_json || 'null')); } catch {}
      if (!sqlData || typeof sqlData !== 'object') {
        report.mismatches.fieldMismatches.push({ id, entity: 'order_item', field: 'data_json' });
        continue;
      }
      for (const field of ['quantity', 'unitPrice', 'price', 'quotedPrice', 'taxPercentage', 'taxRate', 'taxAmount', 'gstAmount', 'totalAmount', 'totalPrice', 'amount']) {
        if (!same(source.item?.[field], sqlData[field])) report.mismatches.fieldMismatches.push({ id, entity: 'order_item', field });
      }
      if (Number(sql.quantity || 0) !== Number(source.item?.quantity || 0)) report.mismatches.fieldMismatches.push({ id, entity: 'order_item', field: 'quantity_column' });
      if (Number(sql.unit_price || 0) !== Number(source.item?.unitPrice || source.item?.price || 0)) report.mismatches.fieldMismatches.push({ id, entity: 'order_item', field: 'unit_price_column' });
    }

    report.mismatches.missingSqlOrderTombstoneIds = cap([...snapshotOrderTombstones].filter(id => !sqlOrderTombstones.has(id)));
    report.mismatches.missingSnapshotOrderTombstoneIds = cap([...sqlOrderTombstones].filter(id => !snapshotOrderTombstones.has(id)));
    report.mismatches.missingSqlOrderItemTombstoneIds = cap([...snapshotItemTombstones].filter(id => !sqlItemTombstones.has(id)));
    report.mismatches.missingSnapshotOrderItemTombstoneIds = cap([...sqlItemTombstones].filter(id => !snapshotItemTombstones.has(id)));
    report.mismatches.activeTombstoneOrderIds = cap([...sqlOrderTombstones].filter(id => sqlOrderById.has(id)));
    const mismatchCount = Object.values(report.mismatches).reduce((sum, list) => sum + list.length, 0);
    report.status = mismatchCount ? 'DIVERGENT'
      : (!report.schema.versionColumnPresent || !report.schema.orderItemTombstonesPresent ? 'INCOMPLETE' : 'IN_SYNC');
    return report;
  } catch (error) {
    console.error('[Orders Reconciliation] Read-only preflight failed:', error);
    report.status = 'UNAVAILABLE';
    return report;
  }
}

// -------------------------------------------------------------
// SAFE, READ-ONLY MYSQL RECONCILIATION DIAGNOSTIC
// -------------------------------------------------------------

export interface ProductReconciliationDiff {
  id: string;
  modelNumber?: string;
  name?: string;
  status?: string;
  price?: number;
  source: 'relational_only' | 'snapshot_only' | 'both';
  updatedAt?: string;
}

export interface EnquiryReconciliationDiff {
  id: string;
  maskedCustomerName: string;
  maskedMobile: string;
  maskedEmail: string;
  shopName?: string;
  status?: string;
  source: 'relational_only' | 'snapshot_only' | 'both';
  createdAt?: string;
}

export interface FieldMismatch {
  id: string;
  entity: 'product' | 'enquiry';
  field: string;
  relationalValue: any;
  snapshotValue: any;
}

export interface ReconciliationDiagnosticReport {
  timestamp: string;
  isReadOnly: true;
  mutationsPerformed: 0;
  status: 'IN_SYNC' | 'DIVERGENT' | 'UNAVAILABLE';
  connection: {
    host: string;
    database: string;
    user: string;
    connected: boolean;
    error?: string | null;
  };
  counts: {
    products: {
      relationalTable: number;
      kvSnapshot: number;
      localDisk: number;
      inRelationalOnly: number;
      inSnapshotOnly: number;
      mismatchedFields: number;
    };
    enquiries: {
      relationalTable: number;
      kvSnapshot: number;
      localDisk: number;
      inRelationalOnly: number;
      inSnapshotOnly: number;
      mismatchedFields: number;
    };
  };
  productsDiagnostic: {
    inRelationalOnly: ProductReconciliationDiff[];
    inSnapshotOnly: ProductReconciliationDiff[];
    fieldMismatches: FieldMismatch[];
  };
  enquiriesDiagnostic: {
    inRelationalOnly: EnquiryReconciliationDiff[];
    inSnapshotOnly: EnquiryReconciliationDiff[];
    fieldMismatches: FieldMismatch[];
  };
  specialVerifications: {
    missingEnquiry: {
      foundInRelational: boolean;
      foundInSnapshot: boolean;
      recordsInRelationalOnlyCount: number;
      records: EnquiryReconciliationDiff[];
      summary: string;
    };
  };
  rootCauses: string[];
  safeRecommendations: string[];
}

// PII Sanitizers to prevent leaking customer contacts in logs/diagnostics
function maskName(name?: string): string {
  if (!name || !name.trim()) return '(unspecified)';
  const parts = name.trim().split(/\s+/);
  return parts.map(part => {
    if (part.length <= 2) return part[0] + '*';
    return part[0] + '*'.repeat(Math.min(4, part.length - 2)) + part[part.length - 1];
  }).join(' ');
}

function maskMobile(mobile?: string): string {
  if (!mobile || !mobile.trim()) return '(unspecified)';
  const cleaned = mobile.replace(/[^0-9+]/g, '');
  if (cleaned.length <= 4) return '****';
  return '*'.repeat(Math.max(4, cleaned.length - 4)) + cleaned.slice(-4);
}

function maskEmail(email?: string): string {
  if (!email || !email.includes('@')) return '(unspecified)';
  const [user, domain] = email.split('@');
  const maskedUser = user.length <= 2 ? user[0] + '*' : user[0] + '***' + user[user.length - 1];
  const parts = domain.split('.');
  const domainName = parts[0] || 'mail';
  const tld = parts.slice(1).join('.') || 'com';
  const maskedDomain = domainName.length <= 2 ? domainName[0] + '*' : domainName[0] + '***' + domainName[domainName.length - 1];
  return `${maskedUser}@${maskedDomain}.${tld}`;
}

export async function runMySQLReconciliationDiagnostic(localDb?: any): Promise<ReconciliationDiagnosticReport> {
  const statusInfo = getMySQLStatusInfo();
  const timestamp = new Date().toISOString();

  const emptyReport: ReconciliationDiagnosticReport = {
    timestamp,
    isReadOnly: true,
    mutationsPerformed: 0,
    status: 'UNAVAILABLE',
    connection: {
      host: statusInfo.host,
      database: statusInfo.database,
      user: statusInfo.user,
      connected: false,
      error: statusInfo.lastError || 'MySQL pool connection unavailable'
    },
    counts: {
      products: { relationalTable: 0, kvSnapshot: 0, localDisk: localDb?.products?.length || 0, inRelationalOnly: 0, inSnapshotOnly: 0, mismatchedFields: 0 },
      enquiries: { relationalTable: 0, kvSnapshot: 0, localDisk: localDb?.enquiries?.length || 0, inRelationalOnly: 0, inSnapshotOnly: 0, mismatchedFields: 0 }
    },
    productsDiagnostic: { inRelationalOnly: [], inSnapshotOnly: [], fieldMismatches: [] },
    enquiriesDiagnostic: { inRelationalOnly: [], inSnapshotOnly: [], fieldMismatches: [] },
    specialVerifications: {
      missingEnquiry: {
        foundInRelational: false,
        foundInSnapshot: false,
        recordsInRelationalOnlyCount: 0,
        records: [],
        summary: 'Cannot verify: MySQL database pool is not connected.'
      }
    },
    rootCauses: ['Hostinger MySQL connection could not be established.'],
    safeRecommendations: ['Ensure MySQL credentials and Hostinger Remote IP whitelist are properly configured before running diagnostics.']
  };

  const pool = await initMySQLPool();
  if (!pool) {
    return emptyReport;
  }

  try {
    // 1. STRICT READ-ONLY QUERY: Read KV snapshot (hoc_app_db)
    const [kvRows]: any = await pool.execute(
      `SELECT v, updated_at FROM hoc_kv_store WHERE k = ? LIMIT 1`,
      ['hoc_app_db']
    );

    let snapshotDb: any = null;
    let kvUpdatedAt = '';
    if (Array.isArray(kvRows) && kvRows[0] && kvRows[0].v) {
      try {
        snapshotDb = JSON.parse(kvRows[0].v);
        kvUpdatedAt = kvRows[0].updated_at || '';
      } catch (e) {
        console.warn('[Reconciliation Diagnostic] Warning parsing hoc_app_db JSON:', e);
      }
    }

    // 2. STRICT READ-ONLY QUERY: Read relational products table
    const [prodRows]: any = await pool.execute(
      `SELECT id, model_number, name, category_id, category_name, wattage, price, status, main_image, updated_at FROM products ORDER BY id ASC`
    );

    // 3. STRICT READ-ONLY QUERY: Read relational enquiries table
    const [enqRows]: any = await pool.execute(
      `SELECT id, customer_name, mobile, email, shop_name, status, created_at FROM enquiries ORDER BY created_at DESC`
    );

    const relationalProducts = Array.isArray(prodRows) ? prodRows : [];
    const relationalEnquiries = Array.isArray(enqRows) ? enqRows : [];
    const snapshotProducts = (snapshotDb && Array.isArray(snapshotDb.products)) ? snapshotDb.products : [];
    const snapshotEnquiries = (snapshotDb && Array.isArray(snapshotDb.enquiries)) ? snapshotDb.enquiries : [];
    const localProducts = (localDb && Array.isArray(localDb.products)) ? localDb.products : [];
    const localEnquiries = (localDb && Array.isArray(localDb.enquiries)) ? localDb.enquiries : [];

    // --- PRODUCT RECONCILIATION (MATCH BY STABLE UNIQUE ID) ---
    const snapshotProductMap = new Map<string, any>();
    snapshotProducts.forEach((p: any) => {
      if (p && p.id) snapshotProductMap.set(String(p.id).trim(), p);
    });

    const relationalProductMap = new Map<string, any>();
    relationalProducts.forEach((p: any) => {
      if (p && p.id) relationalProductMap.set(String(p.id).trim(), p);
    });

    const productsInRelationalOnly: ProductReconciliationDiff[] = [];
    const productsInSnapshotOnly: ProductReconciliationDiff[] = [];
    const productFieldMismatches: FieldMismatch[] = [];

    // Check records in relational table
    relationalProducts.forEach((rp: any) => {
      const rpId = String(rp.id).trim();
      const sp = snapshotProductMap.get(rpId);
      if (!sp) {
        productsInRelationalOnly.push({
          id: rpId,
          modelNumber: rp.model_number || rp.modelNumber || '',
          name: rp.name || '',
          status: rp.status || 'active',
          price: Number(rp.price || 0),
          source: 'relational_only',
          updatedAt: rp.updated_at ? String(rp.updated_at) : undefined
        });
      } else {
        // Compare key attributes
        if ((rp.model_number || '') !== (sp.modelNumber || '')) {
          productFieldMismatches.push({ id: rpId, entity: 'product', field: 'modelNumber', relationalValue: rp.model_number, snapshotValue: sp.modelNumber });
        }
        if ((rp.status || '') !== (sp.status || '')) {
          productFieldMismatches.push({ id: rpId, entity: 'product', field: 'status', relationalValue: rp.status, snapshotValue: sp.status });
        }
        const relPrice = Number(rp.price || 0);
        const snapPrice = Number(sp.price || sp.mrpPrice || 0);
        if (Math.abs(relPrice - snapPrice) > 0.01) {
          productFieldMismatches.push({ id: rpId, entity: 'product', field: 'price', relationalValue: relPrice, snapshotValue: snapPrice });
        }
      }
    });

    // Check records in snapshot only
    snapshotProducts.forEach((sp: any) => {
      const spId = String(sp.id).trim();
      if (!relationalProductMap.has(spId)) {
        productsInSnapshotOnly.push({
          id: spId,
          modelNumber: sp.modelNumber || sp.model_number || '',
          name: sp.name || '',
          status: sp.status || 'active',
          price: Number(sp.price || sp.mrpPrice || 0),
          source: 'snapshot_only'
        });
      }
    });

    // --- ENQUIRY RECONCILIATION (MATCH BY STABLE UNIQUE ID & MASKED PII) ---
    const snapshotEnquiryMap = new Map<string, any>();
    snapshotEnquiries.forEach((e: any) => {
      if (e && e.id) snapshotEnquiryMap.set(String(e.id).trim(), e);
    });

    const relationalEnquiryMap = new Map<string, any>();
    relationalEnquiries.forEach((e: any) => {
      if (e && e.id) relationalEnquiryMap.set(String(e.id).trim(), e);
    });

    const enquiriesInRelationalOnly: EnquiryReconciliationDiff[] = [];
    const enquiriesInSnapshotOnly: EnquiryReconciliationDiff[] = [];
    const enquiryFieldMismatches: FieldMismatch[] = [];

    relationalEnquiries.forEach((re: any) => {
      const reId = String(re.id).trim();
      const se = snapshotEnquiryMap.get(reId);
      if (!se) {
        enquiriesInRelationalOnly.push({
          id: reId,
          maskedCustomerName: maskName(re.customer_name || re.customerName || re.name),
          maskedMobile: maskMobile(re.mobile),
          maskedEmail: maskEmail(re.email),
          shopName: re.shop_name || re.shopName || '',
          status: re.status || 'new',
          source: 'relational_only',
          createdAt: re.created_at ? String(re.created_at) : undefined
        });
      } else {
        if ((re.status || 'new') !== (se.status || 'new')) {
          enquiryFieldMismatches.push({ id: reId, entity: 'enquiry', field: 'status', relationalValue: re.status, snapshotValue: se.status });
        }
      }
    });

    snapshotEnquiries.forEach((se: any) => {
      const seId = String(se.id).trim();
      if (!relationalEnquiryMap.has(seId)) {
        enquiriesInSnapshotOnly.push({
          id: seId,
          maskedCustomerName: maskName(se.customerName || se.name),
          maskedMobile: maskMobile(se.mobile),
          maskedEmail: maskEmail(se.email),
          shopName: se.shopName || '',
          status: se.status || 'new',
          source: 'snapshot_only',
          createdAt: se.createdAt || se.date || undefined
        });
      }
    });

    // --- SPECIAL VERIFICATION 2: Missing Enquiry ---
    let enquirySummary = '';
    if (enquiriesInRelationalOnly.length > 0) {
      enquirySummary = `CONFIRMED ISSUE: ${enquiriesInRelationalOnly.length} enquiry record(s) exist in MySQL 'enquiries' relational table that are MISSING from hoc_kv_store ('hoc_app_db') JSON snapshot.`;
    } else if (relationalEnquiries.length === 0 && snapshotEnquiries.length === 0) {
      enquirySummary = 'Both MySQL enquiries table and JSON snapshot currently contain 0 enquiries.';
    } else if (relationalEnquiries.length === snapshotEnquiries.length && enquiriesInRelationalOnly.length === 0) {
      enquirySummary = `In sync: Both MySQL enquiries table and JSON snapshot contain ${relationalEnquiries.length} enquiry record(s).`;
    } else {
      enquirySummary = `Divergence: Relational table has ${relationalEnquiries.length} enquiry record(s), while JSON snapshot has ${snapshotEnquiries.length}.`;
    }

    const isDivergent = (
      productsInRelationalOnly.length > 0 ||
      productsInSnapshotOnly.length > 0 ||
      enquiriesInRelationalOnly.length > 0 ||
      enquiriesInSnapshotOnly.length > 0 ||
      productFieldMismatches.length > 0
    );

    const rootCauses: string[] = [];
    if (productsInRelationalOnly.length > 0) {
      rootCauses.push(
        `Products (${productsInRelationalOnly.map(p => p.modelNumber || p.id).join(', ')}) were inserted directly into the MySQL 'products' relational table via single-item sync or SQL, but the full database JSON snapshot in 'hoc_kv_store' ('hoc_app_db') was not updated simultaneously.`
      );
    }
    if (enquiriesInRelationalOnly.length > 0) {
      rootCauses.push(
        `Enquiries were written to the relational 'enquiries' table via syncSingleEnquiryToMySQL, but 'saveToMySQL("hoc_app_db")' was either bypassed, failed, or the local JSON file was re-initialized on deployment before syncing.`
      );
    }
    if (productFieldMismatches.length > 0) {
      rootCauses.push(
        `Attribute values (e.g. status, price, model number) were modified in one data store without triggering a dual-store update.`
      );
    }
    if (rootCauses.length === 0) {
      rootCauses.push('No data divergence detected. MySQL relational tables and JSON snapshot are in sync.');
    }

    const safeRecommendations: string[] = [
      'Export a full JSON backup of the current state via Admin Dashboard before making any adjustments.',
      'To safely reconcile the missing enquiry: Read the row from MySQL "enquiries" table and non-destructively insert it into the JSON enquiries array.',
      'Future protection: Ensure startup hydration reads from both hoc_kv_store AND relational tables, automatically merging any relational records not yet present in the snapshot.'
    ];

    return {
      timestamp,
      isReadOnly: true,
      mutationsPerformed: 0,
      status: isDivergent ? 'DIVERGENT' : 'IN_SYNC',
      connection: {
        host: statusInfo.host,
        database: statusInfo.database,
        user: statusInfo.user,
        connected: true,
        error: null
      },
      counts: {
        products: {
          relationalTable: relationalProducts.length,
          kvSnapshot: snapshotProducts.length,
          localDisk: localProducts.length,
          inRelationalOnly: productsInRelationalOnly.length,
          inSnapshotOnly: productsInSnapshotOnly.length,
          mismatchedFields: productFieldMismatches.length
        },
        enquiries: {
          relationalTable: relationalEnquiries.length,
          kvSnapshot: snapshotEnquiries.length,
          localDisk: localEnquiries.length,
          inRelationalOnly: enquiriesInRelationalOnly.length,
          inSnapshotOnly: enquiriesInSnapshotOnly.length,
          mismatchedFields: enquiryFieldMismatches.length
        }
      },
      productsDiagnostic: {
        inRelationalOnly: productsInRelationalOnly,
        inSnapshotOnly: productsInSnapshotOnly,
        fieldMismatches: productFieldMismatches
      },
      enquiriesDiagnostic: {
        inRelationalOnly: enquiriesInRelationalOnly,
        inSnapshotOnly: enquiriesInSnapshotOnly,
        fieldMismatches: enquiryFieldMismatches
      },
      specialVerifications: {
        missingEnquiry: {
          foundInRelational: relationalEnquiries.length > 0,
          foundInSnapshot: snapshotEnquiries.length > 0,
          recordsInRelationalOnlyCount: enquiriesInRelationalOnly.length,
          records: enquiriesInRelationalOnly,
          summary: enquirySummary
        }
      },
      rootCauses,
      safeRecommendations
    };
  } catch (err: any) {
    console.error('[Reconciliation Diagnostic] Error executing read-only diagnostic queries:', err);
    return {
      ...emptyReport,
      status: 'UNAVAILABLE',
      connection: {
        ...emptyReport.connection,
        connected: false,
        error: err.message || String(err)
      },
      rootCauses: [`Database query error during reconciliation: ${err.message}`]
    };
  }
}



