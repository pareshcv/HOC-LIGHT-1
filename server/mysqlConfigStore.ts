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

// PR #456 is a Testing-only preview. Never fall back to the production
// database when this preview has no explicit Testing configuration.
export const DEFAULT_HOSTINGER_CONFIG: PersistentMySQLConfig = {
  host: '',
  user: '',
  password: '',
  database: '',
  port: 3306
};

export const REQUIRED_TESTING_DATABASE = 'u615518074_Testing';

function testingOnly(config: PersistentMySQLConfig): PersistentMySQLConfig {
  if (config.database !== REQUIRED_TESTING_DATABASE) {
    console.warn('[MySQL ConfigStore] MySQL disabled: PR preview is restricted to the Testing database.');
    return { ...DEFAULT_HOSTINGER_CONFIG };
  }
  return config;
}

export function loadPersistentMySQLConfig(): PersistentMySQLConfig {
  // Preview runtime variables take precedence over saved files. If any DB
  // variable is present, do not fill missing pieces from another environment.
  const hasEnvironmentConfig = Boolean(
    process.env.MYSQL_HOST || process.env.DB_HOST ||
    process.env.MYSQL_USER || process.env.DB_USER ||
    process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || process.env.MYSQL_PASS ||
    process.env.MYSQL_DATABASE || process.env.DB_NAME ||
    process.env.MYSQL_PORT || process.env.DB_PORT
  );

  if (hasEnvironmentConfig) {
    let rawHost = (process.env.MYSQL_HOST || process.env.DB_HOST || '').trim();
    const rawUser = (process.env.MYSQL_USER || process.env.DB_USER || '').trim();
    const rawPass = (process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || process.env.MYSQL_PASS || '').trim();
    let rawDb = (process.env.MYSQL_DATABASE || process.env.DB_NAME || '').trim();
    const rawPortStr = (process.env.MYSQL_PORT || process.env.DB_PORT || '3306').trim();

    let resolvedHost = rawHost;
    let resolvedPort = 3306;

    // Preserve support for installations that historically supplied the DB
    // host through MYSQL_PORT.
    if (/^[0-9]{1,3}(\.[0-9]{1,3}){3}$/.test(rawPortStr) || (rawPortStr.includes('.') && isNaN(Number(rawPortStr)))) {
      resolvedHost = rawPortStr;
    } else {
      const parsed = parseInt(rawPortStr, 10);
      if (!isNaN(parsed) && parsed > 0 && parsed <= 65535) resolvedPort = parsed;
    }

    // Preserve compatibility with a database name accidentally supplied as
    // the host, while keeping the configured host explicit.
    if (resolvedHost && resolvedHost.startsWith('u') && resolvedHost.includes('_') && !resolvedHost.includes('.')) {
      if (!rawDb) rawDb = resolvedHost;
      resolvedHost = '';
    }

    return testingOnly({
      host: resolvedHost,
      user: rawUser,
      password: rawPass,
      database: rawDb,
      port: resolvedPort
    });
  }

  // Saved credentials are accepted only when they explicitly target Testing.
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        return testingOnly({
          host: String(parsed.host || '').trim(),
          user: String(parsed.user || '').trim(),
          password: parsed.password !== undefined ? String(parsed.password) : '',
          database: String(parsed.database || '').trim(),
          port: Number(parsed.port) || 3306,
          updatedAt: parsed.updatedAt
        });
      }
    }
  } catch (err) {
    console.warn('[MySQL ConfigStore] Failed to read saved configuration; refusing any non-Testing fallback:', err);
  }

  return testingOnly({ ...DEFAULT_HOSTINGER_CONFIG });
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

    if (updated.database !== REQUIRED_TESTING_DATABASE) {
      throw new Error('This PR preview accepts only the isolated Testing database.');
    }

    fs.writeFileSync(CONFIG_FILE, JSON.stringify(updated, null, 2), 'utf-8');
    console.log('[MySQL ConfigStore] Successfully saved Testing MySQL credentials to config/db_credentials.json');
    return updated;
  } catch (err) {
    console.error('[MySQL ConfigStore] Error saving MySQL credentials:', err);
    throw err;
  }
}
