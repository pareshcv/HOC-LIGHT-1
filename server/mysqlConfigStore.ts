import fs from 'fs';
import path from 'path';

export interface PersistentMySQLConfig {
  host: string;
  user: string;
  password?: string;
  database: string;
  port: number;
  updatedAt?: string;
}

const getConfigDir = () => {
  if (process.env.HOC_DATA_DIR) return path.join(path.resolve(process.env.HOC_DATA_DIR), 'config');
  if (process.env.DATA_DIR) return path.join(path.resolve(process.env.DATA_DIR), 'config');
  return path.join(process.cwd(), 'config');
};

const CONFIG_DIR = getConfigDir();
const CONFIG_FILE = path.join(CONFIG_DIR, 'db_credentials.json');

// No built-in database identity: a stale default must never point at the wrong database.
export const DEFAULT_HOSTINGER_CONFIG: PersistentMySQLConfig = {
  host: 'localhost', user: '', password: '', database: '', port: 3306
};

export function loadPersistentMySQLConfig(): PersistentMySQLConfig {
  let saved: Partial<PersistentMySQLConfig> = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') saved = parsed;
    }
  } catch (err) {
    console.warn('[MySQL ConfigStore] Saved config invalid; checking environment.');
  }

  // Hostinger environment variables win over any deploy-local legacy credentials.
  const env = (names: string[]) => names.map(n => process.env[n]).find(v => v !== undefined && v !== '');
  const host = env(['MYSQL_HOST', 'DB_HOST']) || saved.host || 'localhost';
  const user = env(['MYSQL_USER', 'DB_USER']) || saved.user || '';
  const password = env(['MYSQL_PASSWORD', 'DB_PASSWORD', 'MYSQL_PASS']) ?? saved.password ?? '';
  const database = env(['MYSQL_DATABASE', 'DB_NAME']) || saved.database || '';
  const port = Number(env(['MYSQL_PORT', 'DB_PORT']) || saved.port || 3306);
  return {
    host: String(host).trim(),
    user: String(user).trim(),
    password: String(password),
    database: String(database).trim(),
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 3306,
    updatedAt: saved.updatedAt
  };
}

export function savePersistentMySQLConfig(config: Partial<PersistentMySQLConfig>): PersistentMySQLConfig {
  try {
    if (!fs.existsSync(CONFIG_DIR)) {
      fs.mkdirSync(CONFIG_DIR, { recursive: true });
    }

    const current = loadPersistentMySQLConfig();
    const updated: PersistentMySQLConfig = {
      host: (config.host !== undefined ? config.host : current.host).trim(),
      user: (config.user !== undefined ? config.user : current.user).trim(),
      password: config.password !== undefined ? config.password : current.password,
      database: (config.database !== undefined ? config.database : current.database).trim(),
      port: Number(config.port) || current.port || 3306,
      updatedAt: new Date().toISOString()
    };

    fs.writeFileSync(CONFIG_FILE, JSON.stringify(updated, null, 2), 'utf-8');
    console.log('[MySQL ConfigStore] Successfully saved MySQL credentials to config/db_credentials.json');
    return updated;
  } catch (err) {
    console.error('[MySQL ConfigStore] Error saving persistent config:', err);
    throw err;
  }
}
