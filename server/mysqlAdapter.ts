import mysql from 'mysql2/promise';
import { 
  loadPersistentMySQLConfig, 
  savePersistentMySQLConfig, 
  PersistentMySQLConfig,
  DEFAULT_HOSTINGER_CONFIG 
} from './mysqlConfigStore';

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
  const persistent = loadPersistentMySQLConfig();
  
  let resolvedHost = (persistent.host || '').trim();
  let resolvedPort = Number(persistent.port) || 3306;
  let rawDatabase = (persistent.database || '').trim();
  let rawUser = (persistent.user || '').trim();
  let rawPassword = persistent.password || '';

  // Case A: Detect if host or port string is swapped
  if (/^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$/.test(String(resolvedPort))) {
    resolvedHost = String(resolvedPort);
    resolvedPort = 3306;
  }

  // Case B: If host has ":port" (e.g. "193.203.184.73:3306")
  if (resolvedHost.includes(':') && !resolvedHost.includes('::')) {
    const parts = resolvedHost.split(':');
    resolvedHost = parts[0].trim();
    const parsed = parseInt(parts[1].trim(), 10);
    if (!isNaN(parsed) && parsed > 0 && parsed <= 65535) {
      resolvedPort = parsed;
    }
  }

  // Case C: If host is a database identifier like "u615518074_HOCLIGHT" without dots
  if (resolvedHost && resolvedHost.startsWith('u') && resolvedHost.includes('_') && !resolvedHost.includes('.')) {
    if (!rawDatabase) rawDatabase = resolvedHost;
    resolvedHost = DEFAULT_HOSTINGER_CONFIG.host;
  }

  return {
    host: resolvedHost || DEFAULT_HOSTINGER_CONFIG.host,
    user: rawUser || DEFAULT_HOSTINGER_CONFIG.user,
    password: rawPassword !== undefined ? rawPassword : DEFAULT_HOSTINGER_CONFIG.password,
    database: rawDatabase || DEFAULT_HOSTINGER_CONFIG.database,
    port: resolvedPort
  };
}

export function isMySQLConfigured(): boolean {
  const config = getMySQLConfig();
  return !!(config.database && config.user);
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
  const base = getMySQLConfig();
  const cfg = {
    host: (customConfig?.host || base.host || DEFAULT_HOSTINGER_CONFIG.host).trim(),
    user: (customConfig?.user || base.user || DEFAULT_HOSTINGER_CONFIG.user).trim(),
    password: customConfig?.password !== undefined ? customConfig.password : (base.password || DEFAULT_HOSTINGER_CONFIG.password),
    database: (customConfig?.database || base.database || DEFAULT_HOSTINGER_CONFIG.database).trim(),
    port: Number(customConfig?.port) || base.port || 3306
  };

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
    let deniedIp: string | null = null;
    const match = /@'([^']+)'/.exec(msg);
    if (match && match[1]) {
      deniedIp = match[1];
    }

    return {
      success: false,
      message: deniedIp
        ? `Hostinger Whitelist Required: Add Remote IP '${deniedIp}' (or '%') in Hostinger hPanel > Databases > Remote MySQL for user '${cfg.user}'.`
        : `Connection Failed: ${msg}`,
      error: msg,
      accessDeniedIp: deniedIp,
      database: cfg.database,
      hostTested: cfg.host,
      port: cfg.port
    };
  }
}

export async function initMySQLPool(force = false): Promise<mysql.Pool | null> {
  if (pool) return pool;

  if (!force && Date.now() - lastFailedAttempt < RETRY_COOLDOWN_MS) {
    return null;
  }

  const config = getMySQLConfig();
  if (!config.user || !config.database) {
    console.warn('[Hostinger MySQL] Missing MySQL user/database; refusing connection.');
    return null;
  }

  const primaryHost = (config.host || 'localhost').trim();
  const hostsToTry = Array.from(new Set([primaryHost, 'localhost', '127.0.0.1']));

  for (const targetHost of hostsToTry) {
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
        total_amount DECIMAL(12,2) DEFAULT 0,
        total_items INT DEFAULT 0,
        data_json LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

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

      connection.release();
      pool = tempPool;
      lastErrorMsg = null;
      lastAccessDeniedIp = null;
      return pool;
    } catch (error: any) {
      const code = error?.code || '';
      const msg = error?.message || String(error);
      lastErrorMsg = msg;
      
      const match = /@'([^']+)'/.exec(msg);
      if (match && match[1]) {
        lastAccessDeniedIp = match[1];
      }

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
    configured: !!config,
    connected: !!pool,
    database: config?.database || 'u615518074_HOCLIGHT',
    host: config?.host || '193.203.184.73',
    port: config?.port || 3306,
    user: config?.user || 'u615518074_admin',
    lastError: lastErrorMsg,
    accessDeniedIp: lastAccessDeniedIp
  };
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
async function syncRelationalTables(db: any, currentPool: mysql.Pool) {
  try {
    // 1. Sync Products
    if (Array.isArray(db.products)) {
      for (const p of db.products) {
        if (!p.id) continue;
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
      }
    }

    // 2. Sync Categories
    if (Array.isArray(db.categories)) {
      for (const c of db.categories) {
        if (!c.id) continue;
        await currentPool.execute(
          `INSERT INTO categories (id, name, slug, description, data_json)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             name = VALUES(name),
             slug = VALUES(slug),
             description = VALUES(description),
             data_json = VALUES(data_json)`,
          [
            String(c.id),
            c.name || '',
            c.slug || '',
            c.description || '',
            JSON.stringify(c)
          ]
        );
      }
    }

    // 3. Sync Orders
    if (Array.isArray(db.orders)) {
      for (const o of db.orders) {
        if (!o.id) continue;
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

        if (Array.isArray(o.items)) {
          for (const item of o.items) {
            const itemId = item.id || `${o.id}_${item.productId || Math.random().toString(36).substring(2, 7)}`;
            await currentPool.execute(
              `INSERT INTO order_items (id, order_id, product_id, model_number, item_name, quantity, unit_price, wattage, data_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 product_id = VALUES(product_id),
                 model_number = VALUES(model_number),
                 item_name = VALUES(item_name),
                 quantity = VALUES(quantity),
                 unit_price = VALUES(unit_price),
                 wattage = VALUES(wattage),
                 data_json = VALUES(data_json)`,
              [
                String(itemId),
                String(o.id),
                item.productId || '',
                item.modelNumber || '',
                item.name || item.itemName || '',
                Number(item.quantity || 1),
                Number(item.unitPrice || item.price || 0),
                item.wattage || '',
                JSON.stringify(item)
              ]
            );
          }
        }
      }
    }

    // 4. Sync Enquiries
    if (Array.isArray(db.enquiries)) {
      for (const e of db.enquiries) {
        if (!e.id) continue;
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
      }
    }

    // 5. Sync Members
    if (Array.isArray(db.members)) {
      for (const m of db.members) {
        if (!m.id) continue;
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
      }
    }

    // 6. Sync Customers
    if (Array.isArray(db.customers)) {
      for (const cust of db.customers) {
        if (!cust.id) continue;
        await currentPool.execute(
          `INSERT INTO customers (id, shop_name, owner_name, mobile, email, status, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             shop_name = VALUES(shop_name),
             owner_name = VALUES(owner_name),
             mobile = VALUES(mobile),
             email = VALUES(email),
             status = VALUES(status),
             data_json = VALUES(data_json)`,
          [
            String(cust.id),
            cust.shopName || '',
            cust.ownerName || cust.name || '',
            cust.mobile || '',
            cust.email || '',
            cust.status || 'approved',
            JSON.stringify(cust)
          ]
        );
      }
    }

    // 7. Sync Settings
    if (db.settings && typeof db.settings === 'object') {
      for (const [sKey, sVal] of Object.entries(db.settings)) {
        const valStr = typeof sVal === 'string' ? sVal : JSON.stringify(sVal);
        await currentPool.execute(
          `INSERT INTO settings (setting_key, setting_value)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [sKey, valStr]
        );
      }
    }
  } catch (err) {
    console.error('[Hostinger MySQL] Error synchronizing relational tables:', err);
  }
}

export async function saveToMySQL(key: string, value: any): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool) return false;

  try {
    const jsonStr = JSON.stringify(value);
    await currentPool.execute(
      `INSERT INTO hoc_kv_store (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)`,
      [key, jsonStr]
    );

    // If saving the main app database, sync relational tables automatically
    if ((key === 'hoc_app_db' || key === 'database') && value && typeof value === 'object') {
      await syncRelationalTables(value, currentPool);
    }

    return true;
  } catch (error) {
    console.error(`[Hostinger MySQL] Error saving key "${key}":`, error);
    return false;
  }
}

export async function syncSingleProductToMySQL(p: any): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !p || !p.id) return false;
  try {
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

export async function deleteProductFromMySQL(id: string): Promise<boolean> {
  const currentPool = await initMySQLPool();
  if (!currentPool || !id) return false;
  try {
    await currentPool.execute(`DELETE FROM products WHERE id = ?`, [String(id)]);
    console.log(`[Hostinger MySQL Real-Time] Deleted product ${id}`);
    return true;
  } catch (e: any) {
    console.error(`[Hostinger MySQL Real-Time] Failed deleting product ${id}:`, e.message);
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
      return JSON.parse(rows[0].v) as T;
    }
    return null;
  } catch (error) {
    console.error(`[Hostinger MySQL] Error loading key "${key}":`, error);
    return null;
  }
}


/** Unlike loadFromMySQL(), this does not mistake a query failure for a missing key. */
export async function loadFromMySQLStrict<T>(key: string): Promise<T | null> {
  const currentPool = await initMySQLPool(true);
  if (!currentPool) throw new Error('MySQL connection unavailable');
  const [rows]: any = await currentPool.execute('SELECT v FROM hoc_kv_store WHERE k = ? LIMIT 1', [key]);
  if (!rows || rows.length === 0) return null;
  return JSON.parse(rows[0].v) as T;
}
