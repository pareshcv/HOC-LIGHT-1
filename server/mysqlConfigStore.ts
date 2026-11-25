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
  port: 0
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
  // A complete, explicitly saved Testing configuration is the Admin form's
  // authoritative connection. Environment values are used only when no saved
  // Testing configuration exists; never combine partial sources.
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        const saved = testingOnly({
          host: String(parsed.host || '').trim(),
          user: String(parsed.user || '').trim(),
          password: parsed.password !== undefined ? String(parsed.password) : '',
          database: String(parsed.database || '').trim(),
          port: Number(parsed.port) || 0,
          updatedAt: parsed.updatedAt
        });
        if (saved.database === REQUIRED_TESTING_DATABASE && saved.host && saved.user && saved.password && saved.port) return saved;
      }
    }
  } catch (err) {
    console.warn('[MySQL ConfigStore] Saved Testing configuration could not be read; checking explicit environment values.', err);
  }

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
    const rawPortStr = (process.env.MYSQL_PORT || process.env.DB_PORT || '').trim();

    let resolvedHost = rawHost;
    let resolvedPort = 0;

    const parsedPort = Number(rawPortStr);
    if (Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535) resolvedPort = parsedPort;

    return testingOnly({
      host: resolvedHost,
      user: rawUser,
      password: rawPass,
      database: rawDb,
      port: resolvedPort
    });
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
      port: Number(config.port) || 0,
      updatedAt: new Date().toISOString()
    };

    if (!updated.host || !updated.user || !updated.password || !updated.port) {
      throw new Error('Host, port, username, password, and Testing database are required.');
    }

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
