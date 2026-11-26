import mysql from 'mysql2/promise';
import { createHash } from 'node:crypto';
import { ORDER_ITEM_SUGGESTION_SEED } from './orderItemSuggestionSeed';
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
import {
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
  PersistentMySQLConfig,
  REQUIRED_TESTING_DATABASE
} from './mysqlConfigStore';
import { hashPassword, encryptPasswordForReveal } from './credentialService';

export interface MySQLConfig {
  host?: string;
  user?: string;
  password?: string;
  database?: string;
  port?: number;
}

let pool: mysql.Pool | null = null;
let lastFailedAttempt = 0;
let lastErrorMsg: string | null = null;
let lastAccessDeniedIp: string | null = null;
const RETRY_COOLDOWN_MS = 15000;

type RelationalSnapshotSignatures = Map<string, Map<string, string>>;
const RELATIONAL_COLLECTIONS = ['products', 'categories', 'orders', 'enquiries', 'members', 'customers'] as const;
let lastRelationalSnapshotSignatures: RelationalSnapshotSignatures | null = null;

/** Measure named SQL operations without logging SQL text or bound values. */
async function measureTestingQuery<T>(queryName: string, run: () => Promise<T>): Promise<T> {
  const startedAt = performance.now();
  let success = false;
  let rowsReturned: number | null = null;
  try {
    const result: any = await run();
    success = true;
    const rows = Array.isArray(result) ? result[0] : null;
    rowsReturned = Array.isArray(rows) ? rows.length : null;
    return result;
  } finally {
    if (getMySQLConfig().database === REQUIRED_TESTING_DATABASE) {
      console.info('[Testing SQL Perf]', JSON.stringify({
        query: queryName,
        durationMs: Math.round(performance.now() - startedAt),
        rowsReturned,
        success,
      }));
    }
  }
}

function relationalRecordFingerprint(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value) || 'null').digest('hex');
}

function buildRelationalSnapshotSignatures(db: any): RelationalSnapshotSignatures {
  const signatures: RelationalSnapshotSignatures = new Map();
  for (const collection of RELATIONAL_COLLECTIONS) {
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

export function isMySQLConfigured(): boolean {
  const config = getMySQLConfig();
  return Boolean(
    config.host &&
    config.user &&
    config.password &&
    config.database === REQUIRED_TESTING_DATABASE &&
    Number.isInteger(config.port) &&
    config.port! > 0 &&
    config.port! <= 65535
  );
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

  if (!cfg.host || !cfg.user || !cfg.password || !Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535) {
    return {
      success: false,
      message: 'Enter the host, port, username, password, and Testing database explicitly.',
      error: 'MYSQL_CONFIG_INCOMPLETE',
      database: cfg.database || undefined,
      hostTested: cfg.host || undefined,
      port: cfg.port || undefined
    };
  }

  // Never let an admin connection test send the PR preview to any database
  // other than the isolated Testing database.
  if (cfg.database !== REQUIRED_TESTING_DATABASE) {
    return {
      success: false,
      message: 'This PR preview only allows the isolated Testing database.',
      error: 'MYSQL_DATABASE_NOT_ALLOWED',
      database: cfg.database || undefined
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
    } catch (e) {}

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
      message: `Connection failed for the configured Testing host: ${msg}`,
      error: msg,
      accessDeniedIp: null,
      database: cfg.database,
      hostTested: cfg.host,
      port: cfg.port
    };
  }
}

export async function initMySQLPool(force = false): Promise<mysql.Pool | null> {
  if (pool) {
    if ((pool as any)._closed) {
      pool = null;
    } else {
      return pool;
    }
  }

  if (!force && Date.now() - lastFailedAttempt < RETRY_COOLDOWN_MS) {
    return null;
  }

  const config = getMySQLConfig();
  if (!isMySQLConfigured()) {
    lastErrorMsg = 'MySQL configuration is incomplete; enter explicit Testing database connection values.';
    console.log('[Hostinger MySQL] Explicit Testing database configuration is incomplete.');
    return null;
  }

  const targetHost = String(config.host).trim();
  {

    try {
      const tempPool = mysql.createPool({
        host: targetHost,
        user: config.user,
        password: config.password,
        database: config.database,
        port: config.port,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        connectTimeout: 4000,
        enableKeepAlive: true,
        keepAliveInitialDelay: 10000,
      });

      // Verify connection and setup comprehensive MySQL schema
      const connection = await tempPool.getConnection();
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
        INDEX idx_orders_archived (archived_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Upgrade existing installations without assuming the orders table is new.
    for (const [column, definition] of [
      ['order_status', "VARCHAR(100) NOT NULL DEFAULT 'PENDING'"],
      ['terminal_at', 'DATETIME NULL'],
      ['archived_at', 'DATETIME NULL']
    ] as const) {
      const [columnRows]: any = await connection.query('SHOW COLUMNS FROM orders LIKE ?', [column]);
      if (!Array.isArray(columnRows) || columnRows.length === 0) {
        await connection.query(`ALTER TABLE orders ADD COLUMN ${column} ${definition}`);
      }
    }
    for (const [indexName, indexSql] of [
      ['idx_orders_status_created', 'CREATE INDEX idx_orders_status_created ON orders (order_status, created_at, id)'],
      ['idx_orders_terminal_at', 'CREATE INDEX idx_orders_terminal_at ON orders (terminal_at, id)'],
      ['idx_orders_archived', 'CREATE INDEX idx_orders_archived ON orders (archived_at)']
    ] as const) {
      const [indexRows]: any = await connection.query('SHOW INDEX FROM orders WHERE Key_name = ?', [indexName]);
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
    
    // One-time idempotent migration for the 7-division catalogue split
    // (Housing, Finish, Strip, SMPS, Chip & PCB, Driver, Extra Item).
    // Once recorded in hoc_order_item_suggestion_imports, MySQL stays the live source of truth.
    const migrationKey = 'order-suggestions-7divisions-v2';
    const [existingMigration]: any = await connection.execute(
      'SELECT import_key FROM hoc_order_item_suggestion_imports WHERE import_key = ? LIMIT 1',
      [migrationKey]
    );
    if (!existingMigration.length) {
      await connection.beginTransaction();
      try {
        const placeholders = ORDER_SUGGESTION_CATEGORIES.map(() => '?').join(', ');
        await connection.execute(
          `DELETE FROM hoc_order_item_suggestions WHERE supply_type IN (${placeholders})`,
          [...ORDER_SUGGESTION_CATEGORIES]
        );
        let totalImported = 0;
        const batchSize = 200;
        for (const supplyType of ORDER_SUGGESTION_CATEGORIES) {
          const suggestions = ORDER_ITEM_SUGGESTION_SEED[supplyType];
          for (let offset = 0; offset < suggestions.length; offset += batchSize) {
            const batch = suggestions.slice(offset, offset + batchSize);
            const tuples = batch.map(() => '(?, ?, ?, ?, \'catalogue-import\', NULL)').join(', ');
            const values = batch.flatMap(value => [
              supplyType,
              value.slice(0, 255),
              normalizeOrderSuggestionValue(value).slice(0, 255),
              getDefaultItemTaxPercentage(value)
            ]);
            await connection.execute(
              `INSERT IGNORE INTO hoc_order_item_suggestions (supply_type, suggestion_value, normalized_value, tax_percentage, source, created_by) VALUES ${tuples}`,
              values
            );
          }
          totalImported += suggestions.length;
        }
        await connection.execute(
          'INSERT IGNORE INTO hoc_order_item_suggestion_imports (import_key, imported_count) VALUES (?, ?)',
          [migrationKey, totalImported]
        );
        await connection.commit();
        suggestionListCache.clear();
        console.log(`[Hostinger MySQL] Imported ${totalImported} order-item suggestions across ${ORDER_SUGGESTION_CATEGORIES.length} divisions.`);
      } catch (migrationError) {
        await connection.rollback();
        throw migrationError;
      }
    }

    // One-time user-requested cleanup of the oversized legacy suggestion catalogue.
    // The original seed-import marker remains intact, so empty lists stay empty until a fresh CSV is uploaded.
    const legacySuggestionResetKey = 'order-suggestions-reset-before-csv-v1';
    const [existingReset]: any = await connection.execute(
      'SELECT import_key FROM hoc_order_item_suggestion_imports WHERE import_key = ? LIMIT 1',
      [legacySuggestionResetKey]
    );
    if (!existingReset.length) {
      await connection.query('TRUNCATE TABLE hoc_order_item_suggestions');
      await connection.execute(
        'INSERT IGNORE INTO hoc_order_item_suggestion_imports (import_key, imported_count) VALUES (?, 0)',
        [legacySuggestionResetKey]
      );
      for (const supplyType of ORDER_SUGGESTION_CATEGORIES) inMemorySuggestions[supplyType].clear();
      inMemorySuggestions.SKD.clear();
      suggestionListCache.clear();
      console.log('[Hostinger MySQL] Cleared legacy order-item suggestions and restarted suggestion IDs.');
    }

      connection.release();
      pool = tempPool;
      lastErrorMsg = null;
      lastAccessDeniedIp = null;
      return pool;
    } catch (error: any) {
      const code = error?.code || '';
      const msg = error?.message || String(error);
      lastErrorMsg = msg;
      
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

const inMemorySuggestions: Record<OrderSuggestionType, Set<string>> = {
  Housing: new Set(),
  Finish: new Set(),
  Strip: new Set(),
  SMPS: new Set(),
  'Chip & PCB': new Set(),
  Driver: new Set(),
  'Extra Item': new Set(),
  SKD: new Set()
};

const SUGGESTION_CACHE_TTL_MS = 30_000;
type CachedSuggestion = { value: string; taxPercentage: ItemTaxPercentage };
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
    `SELECT suggestion_value, tax_percentage
       FROM hoc_order_item_suggestions
      WHERE supply_type IN (${typeAliases.map(() => '?').join(', ')})
      ORDER BY id ASC`,
    typeAliases
  );
  const values: CachedSuggestion[] = rows.map((row: any) => ({
    value: String(row.suggestion_value || ''),
    taxPercentage: parseItemTaxPercentage(row.tax_percentage) ?? getDefaultItemTaxPercentage(row.suggestion_value)
  })).filter((row: CachedSuggestion) => Boolean(row.value));
  suggestionListCache.set(effectiveType, { loadedAt: Date.now(), values });
  return values;
}

export async function searchOrderItemSuggestions(supplyTypeValue: unknown, queryValue: unknown): Promise<CachedSuggestion[]> {
  const supplyType = await resolveOrderItemSuggestionType(supplyTypeValue);
  const query = normalizeOrderSuggestionValue(queryValue);
  if (!supplyType || query.length < 2) return [];
  const currentPool = await initMySQLPool();
  const rows: CachedSuggestion[] = currentPool
    ? await loadSuggestionValuesForSearch(currentPool, supplyType)
    : Array.from(inMemorySuggestions[supplyType] || []).map(value => ({ value, taxPercentage: getDefaultItemTaxPercentage(value) }));
  const ratesByValue = new Map(rows.map(row => [normalizeOrderSuggestionValue(row.value), row.taxPercentage]));
  return searchSuggestionCandidates(rows.map(row => row.value), queryValue).map(value => ({
    value, taxPercentage: ratesByValue.get(normalizeOrderSuggestionValue(value)) ?? getDefaultItemTaxPercentage(value)
  }));
}

export async function listOrderItemSuggestions(supplyTypeValue: unknown): Promise<Array<{ id: string; supplyType: OrderSuggestionType; value: string; taxPercentage: ItemTaxPercentage; parentHousingId?: string; customFields: Record<string, string> }>> {
  const supplyType = await resolveOrderItemSuggestionType(supplyTypeValue);
  if (!supplyType) throw new Error('Invalid suggestion supply type.');
  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const typeAliases = suggestionSupplyTypeAliases(supplyType);
  const [rows]: any = await currentPool.execute(
    `SELECT id, supply_type, suggestion_value, tax_percentage, parent_housing_id, custom_fields_json
       FROM hoc_order_item_suggestions
      WHERE supply_type IN (${typeAliases.map(() => '?').join(', ')})
      ORDER BY id ASC`,
    typeAliases
  );
  return rows.map((row: any) => {
    let customFields: Record<string, string> = {};
    try { customFields = row.custom_fields_json ? JSON.parse(String(row.custom_fields_json)) : {}; } catch {}
    return {
      id: String(row.id), supplyType, value: String(row.suggestion_value || ''),
      taxPercentage: parseItemTaxPercentage(row.tax_percentage) ?? 18,
      ...(row.parent_housing_id ? { parentHousingId: String(row.parent_housing_id) } : {}),
      customFields
    };
  });
}

export async function replaceOrderItemSuggestions(
  supplyTypeValue: unknown,
  entries: Array<{ id?: unknown; value: unknown; taxPercentage?: unknown; parentHousingId?: unknown; customFields?: unknown }>,
  createdBy = ''
): Promise<{ total: number; created: number; updated: number; removed: number }> {
  const supplyType = await resolveOrderItemSuggestionType(supplyTypeValue);
  if (!supplyType || supplyType === 'SKD') {
    throw new Error(`Choose a valid suggestion division (${ORDER_SUGGESTION_CATEGORIES.join(', ')}).`);
  }
  if (!Array.isArray(entries) || entries.length > 10000) throw new Error('Import must contain at most 10,000 rows.');

  const normalizedEntries = new Map<string, { id?: string; value: string; normalized: string; taxPercentage: ItemTaxPercentage; parentHousingId?: string; customFields: Record<string, string> }>();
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
    normalizedEntries.set(normalized, { ...(rawId ? { id: rawId } : {}), value, normalized, taxPercentage, ...(parentHousingId ? { parentHousingId } : {}), customFields });
  }

  const currentPool = await initMySQLPool();
  if (!currentPool) throw new Error('MySQL is unavailable.');
  const connection = await currentPool.getConnection();
  try {
    await connection.beginTransaction();
    const typeAliases = suggestionSupplyTypeAliases(supplyType);
    const [currentRows]: any = await connection.execute(
      `SELECT id, suggestion_value, normalized_value, tax_percentage
         FROM hoc_order_item_suggestions
        WHERE supply_type IN (${typeAliases.map(() => '?').join(', ')})
        FOR UPDATE`,
      typeAliases
    );
    const currentById = new Map<string, { value: string; normalized: string; taxPercentage: ItemTaxPercentage }>(
      currentRows.map((row: any) => [String(row.id), {
        value: String(row.suggestion_value || ''),
        normalized: String(row.normalized_value || ''),
        taxPercentage: parseItemTaxPercentage(row.tax_percentage) ?? getDefaultItemTaxPercentage(row.suggestion_value)
      }])
    );

    for (const entry of normalizedEntries.values()) {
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
        if (old.value !== entry.value || old.normalized !== entry.normalized || old.taxPercentage !== entry.taxPercentage) updated++;
        await connection.execute(
          `INSERT INTO hoc_order_item_suggestions
             (id, supply_type, suggestion_value, normalized_value, tax_percentage, parent_housing_id, custom_fields_json, source, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', ?)`,
          [entry.id, supplyType, entry.value, entry.normalized, entry.taxPercentage, entry.parentHousingId || null, JSON.stringify(entry.customFields), createdBy.slice(0, 255) || null]
        );
      } else {
        created++;
        await connection.execute(
          `INSERT INTO hoc_order_item_suggestions
             (supply_type, suggestion_value, normalized_value, tax_percentage, parent_housing_id, custom_fields_json, source, created_by)
           VALUES (?, ?, ?, ?, ?, ?, 'manual', ?)`,
          [supplyType, entry.value, entry.normalized, entry.taxPercentage, entry.parentHousingId || null, JSON.stringify(entry.customFields), createdBy.slice(0, 255) || null]
        );
      }
    }
    await connection.commit();
    inMemorySuggestions[supplyType] = new Set(Array.from(normalizedEntries.values(), item => item.value));
    suggestionListCache.delete(supplyType);
    return { total: normalizedEntries.size, created, updated, removed };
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

  for (const supplyType of ORDER_SUGGESTION_CATEGORIES) {
    inMemorySuggestions[supplyType].clear();
  }
  inMemorySuggestions.SKD.clear();
  suggestionListCache.clear();
  return { removed };
}

export async function saveOrderItemSuggestions(
  entries: Array<{ supplyType: unknown; value: unknown; taxPercentage?: unknown }>,
  source: 'manual' | 'order' = 'manual',
  createdBy = ''
): Promise<{ created: number; accepted: number }> {
  const uniqueEntries = new Map<string, { supplyType: OrderSuggestionType; value: string; normalized: string; taxPercentage: ItemTaxPercentage }>();
  for (const entry of entries) {
    const supplyType = await resolveOrderItemSuggestionType(entry?.supplyType);
    const value = String(entry?.value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').slice(0, 255);
    const normalized = normalizeOrderSuggestionValue(value).slice(0, 255);
    if (!supplyType || value.length < 2 || !normalized) continue;
    const taxPercentage = parseItemTaxPercentage(entry?.taxPercentage) ?? getDefaultItemTaxPercentage(value);
    uniqueEntries.set(`${supplyType}:${normalized}`, { supplyType, value, normalized, taxPercentage });
  }
  if (!uniqueEntries.size) return { created: 0, accepted: 0 };

  const currentPool = await initMySQLPool();
  if (!currentPool) {
    let created = 0;
    for (const row of uniqueEntries.values()) {
      if (!inMemorySuggestions[row.supplyType].has(row.value)) {
        inMemorySuggestions[row.supplyType].add(row.value);
        created++;
      }
    }
    return { created, accepted: uniqueEntries.size };
  }

  const rows = Array.from(uniqueEntries.values());
  const tuples = rows.map(() => '(?, ?, ?, ?, ?, ?)').join(', ');
  const values = rows.flatMap(row => [row.supplyType, row.value, row.normalized, row.taxPercentage, source, createdBy.slice(0, 255) || null]);
  const [result]: any = await currentPool.execute(
    `INSERT IGNORE INTO hoc_order_item_suggestions (supply_type, suggestion_value, normalized_value, tax_percentage, source, created_by) VALUES ${tuples}`,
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
  currentPool: mysql.Pool,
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

function getOrderTerminalStatus(order: any): 'COMPLETED' | 'CANCELLED' | 'REJECTED' | null {
  const status = String(order?.orderStatus || order?.status || '').trim().toUpperCase();
  const stage = String(order?.factoryStage || '').trim().toUpperCase();
  if (status === 'CANCELLED' || stage === 'CANCELLED' || String(order?.cancellationStatus || '').toUpperCase() === 'APPROVED') return 'CANCELLED';
  if (status === 'REJECTED' || stage === 'REJECTED' || String(order?.factoryAcceptanceStatus || '').toUpperCase() === 'REJECTED') return 'REJECTED';
  if (status === 'COMPLETED' || stage === 'COMPLETED') return 'COMPLETED';
  return null;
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

async function syncRelationalTables(
  db: any,
  currentPool: mysql.Pool,
  previousSignatures: RelationalSnapshotSignatures | null
): Promise<boolean> {
  try {
    if (Array.isArray(db.products)) {
      const rows = getChangedRelationalRecords(db, 'products', previousSignatures).filter((p: any) => p?.id).map((p: any) => [
        String(p.id), p.modelNumber || '', p.name || '', p.categoryId || '', p.categoryName || '',
        p.wattage || '', Number(p.price || p.mrpPrice || 0), p.status || 'active', p.mainImage || '', JSON.stringify(p)
      ]);
      await executeBulkUpsert(currentPool, 'products',
        ['id', 'model_number', 'name', 'category_id', 'category_name', 'wattage', 'price', 'status', 'main_image', 'data_json'],
        rows, ['model_number', 'name', 'category_id', 'category_name', 'wattage', 'price', 'status', 'main_image', 'data_json']);
    }

    if (Array.isArray(db.categories)) {
      const rows = getChangedRelationalRecords(db, 'categories', previousSignatures).filter((c: any) => c?.id).map((c: any) => [
        String(c.id), c.name || '', c.slug || '', c.description || '', JSON.stringify(c)
      ]);
      await executeBulkUpsert(currentPool, 'categories',
        ['id', 'name', 'slug', 'description', 'data_json'],
        rows, ['name', 'slug', 'description', 'data_json']);
    }

    if (Array.isArray(db.orders)) {
      const orderRows: any[][] = [];
      const orderItemRows: any[][] = [];
      const changedOrders = getChangedRelationalRecords(db, 'orders', previousSignatures);
      for (const order of changedOrders) {
        if (!order?.id) continue;
        const terminalStatus = getOrderTerminalStatus(order);
        const terminalAt = getOrderTerminalAt(order, terminalStatus);
        const orderStatus = terminalStatus || String(order.orderStatus || order.status || order.factoryStage || 'PENDING').toUpperCase();
        orderRows.push([
          String(order.id), order.customerId || '', order.shopName || '', order.mobile || '',
          orderStatus, orderStatus, terminalAt, order.archivedAt ? new Date(order.archivedAt) : null,
          Number(order.totalAmount || 0),
          Number(order.totalItems || (order.items ? order.items.length : 0)), JSON.stringify(order)
        ]);
        if (Array.isArray(order.items)) {
          order.items.forEach((item: any, itemIndex: number) => {
            orderItemRows.push([
              getStableOrderItemId(String(order.id), item, itemIndex),
              String(order.id), item.productId || '', item.modelNumber || '',
              item.name || item.itemName || '', Number(item.quantity || 1),
              Number(item.unitPrice || item.price || 0), item.wattage || '', JSON.stringify(item)
            ]);
          });
        }
      }
      await executeBulkUpsert(currentPool, 'orders',
        ['id', 'customer_id', 'shop_name', 'mobile', 'status', 'order_status', 'terminal_at', 'archived_at', 'total_amount', 'total_items', 'data_json'],
        orderRows, ['customer_id', 'shop_name', 'mobile', 'status', 'order_status', 'terminal_at', 'archived_at', 'total_amount', 'total_items', 'data_json']);
      await executeBulkUpsert(currentPool, 'order_items',
        ['id', 'order_id', 'product_id', 'model_number', 'item_name', 'quantity', 'unit_price', 'wattage', 'data_json'],
        orderItemRows, ['order_id', 'product_id', 'model_number', 'item_name', 'quantity', 'unit_price', 'wattage', 'data_json']);
    }

    if (Array.isArray(db.enquiries)) {
      const rows = getChangedRelationalRecords(db, 'enquiries', previousSignatures).filter((e: any) => e?.id).map((e: any) => [
        String(e.id), e.customerName || e.name || '', e.mobile || '', e.email || '',
        e.shopName || '', e.status || 'new', JSON.stringify(e)
      ]);
      await executeBulkUpsert(currentPool, 'enquiries',
        ['id', 'customer_name', 'mobile', 'email', 'shop_name', 'status', 'data_json'],
        rows, ['customer_name', 'mobile', 'email', 'shop_name', 'status', 'data_json']);
    }

    if (Array.isArray(db.members)) {
      const rows = getChangedRelationalRecords(db, 'members', previousSignatures).filter((member: any) => member?.id).map((member: any) => [
        String(member.id), member.memberId || '', member.name || '', member.role || '',
        member.mobile || '', member.email || '', member.status || 'ACTIVE', JSON.stringify(member)
      ]);
      await executeBulkUpsert(currentPool, 'members',
        ['id', 'member_id', 'name', 'role', 'mobile', 'email', 'status', 'data_json'],
        rows, ['member_id', 'name', 'role', 'mobile', 'email', 'status', 'data_json']);
    }

    if (Array.isArray(db.customers)) {
      const rows = getChangedRelationalRecords(db, 'customers', previousSignatures).filter((customer: any) => customer?.id).map((customer: any) => [
        String(customer.id), customer.shopName || '', customer.ownerName || customer.name || '',
        customer.mobile || '', customer.email || '', customer.status || 'approved', JSON.stringify(customer)
      ]);
      await executeBulkUpsert(currentPool, 'customers',
        ['id', 'shop_name', 'owner_name', 'mobile', 'email', 'status', 'data_json'],
        rows, ['shop_name', 'owner_name', 'mobile', 'email', 'status', 'data_json']);
    }

    if (db.settings && typeof db.settings === 'object') {
      const previousSettings = previousSignatures?.get('settings');
      const rows = Object.entries(db.settings)
        .filter(([key, value]) => !previousSettings || previousSettings.get(String(key)) !== relationalRecordFingerprint(value))
        .map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]);
      await executeBulkUpsert(currentPool, 'settings',
        ['setting_key', 'setting_value'], rows, ['setting_value']);
    }
    return true;
  } catch (err) {
    console.error('[Hostinger MySQL] Error synchronizing relational tables:', err);
    return false;
  }
}

let orderWindowBackfillPromise: Promise<void> | null = null;

/** One-time indexed-column backfill for existing JSON snapshot orders. */
export async function backfillOrderListColumns(orders: any[]): Promise<void> {
  if (orderWindowBackfillPromise) return orderWindowBackfillPromise;
  orderWindowBackfillPromise = (async () => {
    const currentPool = await initMySQLPool();
    if (!currentPool) { orderWindowBackfillPromise = null; return; }
    const validOrders = (Array.isArray(orders) ? orders : []).filter((order: any) => order?.id);
    for (let start = 0; start < validOrders.length; start += 40) {
      const batch = validOrders.slice(start, start + 40);
      await Promise.all(batch.map(async (order: any) => {
        const terminalStatus = getOrderTerminalStatus(order);
        const terminalAt = getOrderTerminalAt(order, terminalStatus);
        const orderStatus = terminalStatus || String(order.orderStatus || order.status || order.factoryStage || 'PENDING').toUpperCase();
        await currentPool.execute(
          'UPDATE orders SET order_status = ?, terminal_at = ?, archived_at = ? WHERE id = ?',
          [orderStatus, terminalAt, order.archivedAt ? new Date(order.archivedAt) : null, String(order.id)]
        );
      }));
    }
  })().catch(error => {
    orderWindowBackfillPromise = null;
    console.error('[Hostinger MySQL] Failed backfilling order list indexes:', error);
  });
  return orderWindowBackfillPromise;
}

export interface OrderListWindowResult {
  orders: any[];
  totalMatches: number;
  statusCounts: Record<string, number>;
  factoryOrderCounts: { total: number; running: number; completed: number; cancelled: number; rejected: number };
  hasMore: boolean;
  nextCursor: string | null;
}

/** Load a small terminal-history window directly from the indexed relational table. */
export async function loadOrderListWindow(options: {
  window: 'initial' | 'older';
  limit?: number;
  cursor?: string | null;
  now?: Date;
}): Promise<OrderListWindowResult | null> {
  const currentPool = await initMySQLPool();
  if (!currentPool) return null;
  const limit = Math.max(1, Math.min(50, Math.floor(options.limit || 50)));

  try {
    const [summaryRows]: any = await measureTestingQuery(
      'orders.summary_by_status',
      () => currentPool.execute(
        'SELECT order_status, COUNT(*) AS row_count FROM orders WHERE archived_at IS NULL GROUP BY order_status'
      )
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
    const [resultRows]: any = cursorAt
      ? await measureTestingQuery(
          'orders.page_cursor',
          () => currentPool.execute(
            'SELECT id, data_json, created_at FROM orders WHERE archived_at IS NULL AND (created_at < ? OR (created_at = ? AND id < ?)) ORDER BY created_at DESC, id DESC LIMIT ?',
            [cursorAt, cursorAt, cursorId, limit + 1]
          )
        )
      : await measureTestingQuery(
          'orders.page_initial',
          () => currentPool.execute(
            'SELECT id, data_json, created_at FROM orders WHERE archived_at IS NULL ORDER BY created_at DESC, id DESC LIMIT ?',
            [limit + 1]
          )
        );
    const rows = Array.isArray(resultRows) ? resultRows : [];
    const hasMore = rows.length > limit;
    const pageRows = rows.slice(0, limit);
    const last = pageRows[pageRows.length - 1];
    const nextCursor = hasMore && last?.created_at
      ? encodeURIComponent(JSON.stringify({ at: new Date(last.created_at).toISOString(), id: last.id }))
      : null;
    return {
      orders: pageRows.map((row: any) => JSON.parse(row.data_json || '{}')),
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

export function saveToMySQL(key: string, value: any, serializedSnapshot?: string): Promise<boolean> {
  let stableValue: any;
  const requestStartedAt = performance.now();
  try {
    // Capture the exact request-time snapshot before it enters the async queue.
    stableValue = serializedSnapshot === undefined ? cloneSnapshotForPersistence(value) : JSON.parse(serializedSnapshot);
  } catch (error) {
    console.error(`[Hostinger MySQL] Refusing to queue unserializable snapshot for key "${key}".`, error);
    return Promise.resolve(false);
  }
  const cloneMs = performance.now() - requestStartedAt;
  const snapshotBytes = typeof serializedSnapshot === 'string' ? Buffer.byteLength(serializedSnapshot) : null;
  const queuedAt = performance.now();
  return enqueueMySQLWrite(async () => {
    const queueWaitMs = performance.now() - queuedAt;
    const persistenceStartedAt = performance.now();
    const saved = await saveToMySQLNow(key, stableValue);
    const mysqlPersistenceMs = performance.now() - persistenceStartedAt;
    const elapsedMs = performance.now() - requestStartedAt;
    const testingDatabase = getMySQLConfig().database === REQUIRED_TESTING_DATABASE;

    if (testingDatabase) {
      console.info('[Testing MySQL Perf] Snapshot write stages', JSON.stringify({
        storageKey: key === 'hoc_app_db' || key === 'database' ? 'application_snapshot' : 'other',
        snapshotBytes,
        cloneMs: Math.round(cloneMs),
        queueWaitMs: Math.round(queueWaitMs),
        mysqlPersistenceMs: Math.round(mysqlPersistenceMs),
        elapsedMs: Math.round(elapsedMs),
        success: saved,
      }));
    } else if (queueWaitMs >= 1000) {
      console.warn('[Hostinger MySQL Perf] Snapshot write queue wait', JSON.stringify({
        storageKey: key === 'hoc_app_db' || key === 'database' ? 'application_snapshot' : 'other',
        queueWaitMs: Math.round(queueWaitMs),
      }));
    }
    return saved;
  });
}

const TOMBSTONE_BATCH_SIZE = 250;

async function persistDeletionTombstones(
  currentPool: mysql.Pool,
  ids: Iterable<string>,
  entityType: 'customer' | 'member' | 'sales_rep' | 'order',
  existingIds: ReadonlySet<string>
): Promise<void> {
  const cleanIds = Array.from(new Set(Array.from(ids, id => String(id || '').trim()).filter(Boolean)));
  for (let offset = 0; offset < cleanIds.length; offset += TOMBSTONE_BATCH_SIZE) {
    const batch = cleanIds.slice(offset, offset + TOMBSTONE_BATCH_SIZE);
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

    const newIds = batch.filter(id => !existingIds.has(id));
    if (!newIds.length) continue;
    const values = newIds.map(() => '(?, ?)').join(', ');
    const parameters = newIds.flatMap(id => [id, entityType]);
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

function scheduleRelationalSnapshotSync(snapshot: any, pool: mysql.Pool): void {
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
      const synced = await syncRelationalTables(nextSnapshot, pool, lastRelationalSnapshotSignatures);
      if (!synced) throw new Error('Relational database synchronization failed');
      lastRelationalSnapshotSignatures = buildRelationalSnapshotSignatures(nextSnapshot);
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

async function saveToMySQLNow(key: string, value: any, isRetry = false): Promise<boolean> {
  const currentPool = await initMySQLPool(isRetry);
  if (!currentPool) return false;
  const persistenceStartedAt = Date.now();

  try {
    let payloadToStore = value;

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
              const isHocTest002 = rId === 'prod-1792097201517' || modelNum === 'HOC-LIVE-TEST-002';
              if (!pObj) {
                pObj = {
                  id: rId,
                  modelNumber: row.model_number || rId,
                  name: row.name || '',
                  categoryId: row.category_id || '',
                  categoryName: row.category_name || '',
                  wattage: row.wattage || '',
                  price: Number(row.price || 0),
                  status: isHocTest002 ? 'hidden' : (row.status || 'active'),
                  mainImage: row.main_image || '',
                  images: row.main_image ? [row.main_image] : [],
                  updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString()
                };
              } else {
                pObj.id = rId;
                if (isHocTest002) {
                  pObj.status = 'hidden';
                } else if (row.status) {
                  pObj.status = row.status;
                }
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
        orders: (Array.isArray(db.orders) ? db.orders : []).filter((order: any) => !deletedOrderIds.has(String(order?.id || '').trim())),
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

    const jsonStr = JSON.stringify(payloadToStore);
    await currentPool.execute(
      `INSERT INTO hoc_kv_store (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)`,
      [key, jsonStr]
    );

    // The hoc_app_db snapshot write above is the durable commit confirmed to
    // the requester. Relational tables are secondary indexes; refresh them in
    // a coalescing background queue so large index rebuilds do not hold the
    // order/inquiry response open.
    if ((key === 'hoc_app_db' || key === 'database') && payloadToStore && typeof payloadToStore === 'object') {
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
        return saveToMySQLNow(key, value, true);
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
      `INSERT INTO orders (id, customer_id, shop_name, mobile, status, total_amount, total_items, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         customer_id = VALUES(customer_id),
         shop_name = VALUES(shop_name),
         mobile = VALUES(mobile),
         status = VALUES(status),
         total_amount = VALUES(total_amount),
         total_items = VALUES(total_items),
         data_json = VALUES(data_json)`,
      [
        String(o.id),
        o.customerId || '',
        o.shopName || '',
        o.mobile || '',
        o.status || 'PENDING',
        Number(o.totalAmount || 0),
        Number(o.totalItems || (o.items ? o.items.length : 0)),
        JSON.stringify(o)
      ]
    );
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
          status: (String(row.id).toUpperCase() === 'HOC-LIVE-TEST-002' || String(row.model_number || '').toUpperCase() === 'HOC-LIVE-TEST-002')
            ? (row.status === 'active' ? 'active' : 'hidden')
            : (row.status || 'active'),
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
        if (String(row.id).toUpperCase() === 'HOC-LIVE-TEST-002' || String(row.model_number || '').toUpperCase() === 'HOC-LIVE-TEST-002') {
          prod.status = row.status === 'active' ? 'active' : 'hidden';
        } else if (row.status) {
          prod.status = row.status;
        }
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
        if (row.updated_at && !record.updatedAt) record.updatedAt = new Date(row.updated_at).toISOString();
        return record;
      });
    };

    const [relationalCategories, relationalOrders, relationalMembers, relationalCustomers, settingsResult, orderItemResult, tableCounts] = await Promise.all([
      readJsonRows('categories'), readJsonRows('orders'), readJsonRows('members'), readJsonRows('customers'),
      pool.execute(`SELECT setting_key, setting_value FROM settings`),
      pool.execute(`SELECT id, order_id, product_id, model_number, item_name, quantity, unit_price, wattage, data_json FROM order_items ORDER BY order_id, id`),
      pool.execute(`SELECT
        (SELECT COUNT(*) FROM products) AS products_count,
        (SELECT COUNT(*) FROM categories) AS categories_count,
        (SELECT COUNT(*) FROM orders) AS orders_count,
        (SELECT COUNT(*) FROM order_items) AS order_items_count,
        (SELECT COUNT(*) FROM enquiries) AS enquiries_count,
        (SELECT COUNT(*) FROM members) AS members_count,
        (SELECT COUNT(*) FROM customers) AS customers_count,
        (SELECT COUNT(*) FROM settings) AS settings_count`)
    ]);
    const [settingRows]: any = settingsResult;
    const [orderItemRows]: any = orderItemResult;
    const [countRows]: any = tableCounts;
    const count = countRows?.[0] || {};
    const hasRelationalData = Object.values(count).some((value: any) => Number(value) > 0);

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

    const snapshotMissing = !kvDb;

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
          // Ensure HOC-LIVE-TEST-002 remains hidden unless explicitly active
          if (pId.toUpperCase() === 'HOC-LIVE-TEST-002' || String(p.modelNumber || '').toUpperCase() === 'HOC-LIVE-TEST-002') {
            p.status = p.status === 'active' ? 'active' : 'hidden';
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

      // Preserve original visibility for test products
      if (rpId.toUpperCase() === 'HOC-LIVE-TEST-002' || String(rp.modelNumber || '').toUpperCase() === 'HOC-LIVE-TEST-002') {
        rp.status = rp.status === 'active' ? 'active' : 'hidden';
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
      deletedCustomerIds: Array.from(deletedCustomerIds),
      deletedMemberIds: Array.from(deletedMemberIds),
      deletedSalesRepIds: Array.from(deletedSalesRepIds),
      deletedOrderIds: Array.from(deletedOrderIds),
      // Newer existing setting values are stored in this table on every save.
      settings: mergeRelationalSettings(baseDb.settings, relationalSettings, snapshotMissing),
      reviews: baseDb.reviews || [],
      admin: baseDb.admin || { 
        email: 'lactoenterprise2016@gmail.com', 
        mobile: '6356771469', 
        passwordHash: hashPassword('admin123'),
        encryptedPassword: encryptPasswordForReveal('admin123'),
        passwordVersion: 1
      }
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
      settings: relationalSettings
    });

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

      // Preserve original visibility: HOC-LIVE-TEST-002 must remain hidden unless explicitly changed by Admin
      if (rpId.toUpperCase() === 'HOC-LIVE-TEST-002' || String(rp.modelNumber || '').toUpperCase() === 'HOC-LIVE-TEST-002') {
        rp.status = rp.status === 'active' ? 'active' : 'hidden';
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

export interface SpecialVerificationItem {
  target: string;
  foundInRelational: boolean;
  foundInSnapshot: boolean;
  foundInLocalDisk: boolean;
  relationalRecord?: any;
  snapshotRecord?: any;
  localDiskRecord?: any;
  status: 'IN_SYNC' | 'MISSING_FROM_SNAPSHOT' | 'MISSING_FROM_RELATIONAL' | 'NOT_FOUND_ANYWHERE';
  summary: string;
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
    productTest002: SpecialVerificationItem;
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
      productTest002: {
        target: 'HOC-LIVE-TEST-002',
        foundInRelational: false,
        foundInSnapshot: false,
        foundInLocalDisk: !!localDb?.products?.some((p: any) => p.id === 'HOC-LIVE-TEST-002' || p.modelNumber === 'HOC-LIVE-TEST-002'),
        status: 'NOT_FOUND_ANYWHERE',
        summary: 'Cannot verify: MySQL database pool is not connected.'
      },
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

    // --- SPECIAL VERIFICATION 1: Product HOC-LIVE-TEST-002 ---
    const isTarget002 = (item: any) => {
      if (!item) return false;
      const id = String(item.id || '').toUpperCase();
      const model = String(item.model_number || item.modelNumber || '').toUpperCase();
      const name = String(item.name || '').toUpperCase();
      return id === 'HOC-LIVE-TEST-002' || model === 'HOC-LIVE-TEST-002' || name.includes('HOC-LIVE-TEST-002');
    };

    const target002Relational = relationalProducts.find(isTarget002);
    const target002Snapshot = snapshotProducts.find(isTarget002);
    const target002Local = localProducts.find(isTarget002);

    let target002Status: SpecialVerificationItem['status'] = 'NOT_FOUND_ANYWHERE';
    let target002Summary = '';

    if (target002Relational && target002Snapshot) {
      target002Status = 'IN_SYNC';
      target002Summary = 'Product HOC-LIVE-TEST-002 is present in both MySQL relational table and JSON snapshot.';
    } else if (target002Relational && !target002Snapshot) {
      target002Status = 'MISSING_FROM_SNAPSHOT';
      target002Summary = `CONFIRMED ISSUE: Product HOC-LIVE-TEST-002 exists in the MySQL 'products' relational table (ID: ${target002Relational.id}, Model: ${target002Relational.model_number}), but is MISSING from hoc_kv_store ('hoc_app_db') JSON snapshot and local disk.`;
    } else if (!target002Relational && target002Snapshot) {
      target002Status = 'MISSING_FROM_RELATIONAL';
      target002Summary = 'Product HOC-LIVE-TEST-002 exists in JSON snapshot but is missing from MySQL relational table.';
    } else {
      target002Status = 'NOT_FOUND_ANYWHERE';
      target002Summary = 'Product HOC-LIVE-TEST-002 was not found in MySQL relational table, JSON snapshot, or local database.';
    }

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
      'DO NOT click "Sync to MySQL Now" yet: Doing so pushes the smaller JSON snapshot (36 products) to MySQL, which could overwrite hoc_kv_store.',
      'Export a full JSON backup of the current state via Admin Dashboard before making any adjustments.',
      'To safely reconcile HOC-LIVE-TEST-002: Read the row from MySQL "products" table (SELECT * FROM products WHERE id="HOC-LIVE-TEST-002") and non-destructively append it to the JSON catalogue.',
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
        productTest002: {
          target: 'HOC-LIVE-TEST-002',
          foundInRelational: !!target002Relational,
          foundInSnapshot: !!target002Snapshot,
          foundInLocalDisk: !!target002Local,
          relationalRecord: target002Relational ? {
            id: target002Relational.id,
            modelNumber: target002Relational.model_number,
            name: target002Relational.name,
            status: target002Relational.status,
            price: Number(target002Relational.price || 0),
            updatedAt: target002Relational.updated_at
          } : undefined,
          snapshotRecord: target002Snapshot ? {
            id: target002Snapshot.id,
            modelNumber: target002Snapshot.modelNumber,
            name: target002Snapshot.name,
            status: target002Snapshot.status,
            price: Number(target002Snapshot.price || target002Snapshot.mrpPrice || 0)
          } : undefined,
          localDiskRecord: target002Local ? {
            id: target002Local.id,
            modelNumber: target002Local.modelNumber,
            name: target002Local.name
          } : undefined,
          status: target002Status,
          summary: target002Summary
        },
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



