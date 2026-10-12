import mysql from 'mysql2/promise';

export interface MySQLConfig {
  host?: string;
  user?: string;
  password?: string;
  database?: string;
  port?: number;
}

let pool: mysql.Pool | null = null;

export function getMySQLConfig(): MySQLConfig | null {
  let rawHost = (process.env.MYSQL_HOST || process.env.DB_HOST || '').trim();
  let rawUser = (process.env.MYSQL_USER || process.env.DB_USER || '').trim();
  let rawPassword = (process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || process.env.MYSQL_PASS || '').trim();
  let rawDatabase = (process.env.MYSQL_DATABASE || process.env.DB_NAME || '').trim();
  const port = process.env.MYSQL_PORT ? parseInt(process.env.MYSQL_PORT, 10) : 3306;

  // Auto-correct: If host is set to a Hostinger database or username (e.g. u615518074_HOCLIGHT)
  if (rawHost && rawHost.startsWith('u') && rawHost.includes('_') && !rawHost.includes('.')) {
    console.warn(`[Hostinger MySQL] Config notice: MYSQL_HOST "${rawHost}" appears to be a database/username, not a hostname. Auto-redirecting host to "localhost" and using "${rawHost}" as database name.`);
    if (!rawDatabase) rawDatabase = rawHost;
    rawHost = 'localhost';
  }

  if (!rawHost && (rawUser || rawDatabase)) {
    rawHost = 'localhost';
  }

  if (rawHost && (rawUser || rawDatabase)) {
    return {
      host: rawHost || 'localhost',
      user: rawUser || rawDatabase,
      password: rawPassword,
      database: rawDatabase || rawUser,
      port
    };
  }
  return null;
}

export function isMySQLConfigured(): boolean {
  return getMySQLConfig() !== null;
}

export async function initMySQLPool(): Promise<mysql.Pool | null> {
  if (pool) return pool;

  const config = getMySQLConfig();
  if (!config) {
    console.log('[Hostinger MySQL] MySQL configuration environment variables not set. Falling back to local/JSON mode.');
    return null;
  }

  const hostsToTry = Array.from(new Set([config.host || 'localhost', 'localhost', '127.0.0.1']));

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
        connectTimeout: 5000,
      });

      // Verify connection and setup comprehensive MySQL schema
      const connection = await tempPool.getConnection();
      console.log(`[Hostinger MySQL] Successfully connected to Hostinger MySQL Database "${config.database}" at ${targetHost}`);
      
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
      return pool;
    } catch (error: any) {
      console.warn(`[Hostinger MySQL] Connection attempt failed for host "${targetHost}": ${error?.message || error}`);
    }
  }

  console.error('[Hostinger MySQL] Could not establish connection to MySQL server on configured hosts. Operating in high-availability local database mode.');
  pool = null;
  return null;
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
      syncRelationalTables(value, currentPool).catch(e => {
        console.error('[Hostinger MySQL] Background relational table sync error:', e);
      });
    }

    return true;
  } catch (error) {
    console.error(`[Hostinger MySQL] Error saving key "${key}":`, error);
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

