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
  const host = process.env.MYSQL_HOST || process.env.DB_HOST;
  const user = process.env.MYSQL_USER || process.env.DB_USER;
  const password = process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || process.env.MYSQL_PASS;
  const database = process.env.MYSQL_DATABASE || process.env.DB_NAME;
  const port = process.env.MYSQL_PORT ? parseInt(process.env.MYSQL_PORT, 10) : 3306;

  if (host && user && database) {
    return { host, user, password, database, port };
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

  try {
    pool = mysql.createPool({
      host: config.host,
      user: config.user,
      password: config.password,
      database: config.database,
      port: config.port,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 10000,
    });

    // Verify connection and setup schema
    const connection = await pool.getConnection();
    console.log(`[Hostinger MySQL] Successfully connected to Hostinger MySQL Database "${config.database}" at ${config.host}`);
    
    // Auto-create database tables for Hostinger deployment
    await connection.query(`
      CREATE TABLE IF NOT EXISTS hoc_kv_store (
        k VARCHAR(255) PRIMARY KEY,
        v LONGTEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    connection.release();
    return pool;
  } catch (error) {
    console.error('[Hostinger MySQL] Connection failed:', error);
    pool = null;
    return null;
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
