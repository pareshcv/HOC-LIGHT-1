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

// Default production parameters for Hostinger MySQL
export const DEFAULT_HOSTINGER_CONFIG: PersistentMySQLConfig = {
  host: 'localhost',
  user: 'u615518074_lacto',
  password: '',
  database: 'u615518074_HOCLIGHT',
  port: 3306
};

export function loadPersistentMySQLConfig(): PersistentMySQLConfig {
  // 1. Try reading saved persistent file
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const content = fs.readFileSync(CONFIG_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === 'object') {
        return {
          host: (parsed.host || DEFAULT_HOSTINGER_CONFIG.host).trim(),
          user: (parsed.user || DEFAULT_HOSTINGER_CONFIG.user).trim(),
          password: parsed.password !== undefined ? parsed.password : DEFAULT_HOSTINGER_CONFIG.password,
          database: (parsed.database || DEFAULT_HOSTINGER_CONFIG.database).trim(),
          port: Number(parsed.port) || 3306,
          updatedAt: parsed.updatedAt
        };
      }
    }
  } catch (err) {
    console.warn('[MySQL ConfigStore] Failed to read persistent config file, checking environment/defaults:', err);
  }

  // 2. Read from process.env if available
  let rawHost = (process.env.MYSQL_HOST || process.env.DB_HOST || '').trim();
  let rawUser = (process.env.MYSQL_USER || process.env.DB_USER || '').trim();
  let rawPass = (process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || process.env.MYSQL_PASS || '').trim();
  let rawDb = (process.env.MYSQL_DATABASE || process.env.DB_NAME || '').trim();
  const rawPortStr = (process.env.MYSQL_PORT || process.env.DB_PORT || '3306').trim();

  let resolvedHost = rawHost;
  let resolvedPort = 3306;

  // Case A: Detect if rawPortStr has an IP address (e.g. "193.203.184.73")
  if (/^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$/.test(rawPortStr) || (rawPortStr.includes('.') && isNaN(Number(rawPortStr)))) {
    resolvedHost = rawPortStr;
    resolvedPort = 3306;
  } else {
    const parsed = parseInt(rawPortStr, 10);
    if (!isNaN(parsed) && parsed > 0 && parsed <= 65535) {
      resolvedPort = parsed;
    }
  }

  // Case B: If host is a database name like "u615518074_HOCLIGHT" without dots or IPs
  if (resolvedHost && resolvedHost.startsWith('u') && resolvedHost.includes('_') && !resolvedHost.includes('.')) {
    if (!rawDb) rawDb = resolvedHost;
    // Use default Hostinger IP if port was an IP, or use DEFAULT_HOSTINGER_CONFIG.host
    resolvedHost = DEFAULT_HOSTINGER_CONFIG.host;
  }

  if (rawUser || rawDb || resolvedHost) {
    return {
      host: resolvedHost || DEFAULT_HOSTINGER_CONFIG.host,
      user: rawUser || DEFAULT_HOSTINGER_CONFIG.user,
      password: rawPass || DEFAULT_HOSTINGER_CONFIG.password,
      database: rawDb || DEFAULT_HOSTINGER_CONFIG.database,
      port: resolvedPort
    };
  }

  // 3. Fallback to default Hostinger parameters
  return { ...DEFAULT_HOSTINGER_CONFIG };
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
