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

export function loadPersistentMySQLConfig(): PersistentMySQLConfig {
  // A complete, explicitly saved MySQL configuration is authoritative.
  // Environment values are used only when no saved configuration exists; never combine partial sources.
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        const saved: PersistentMySQLConfig = {
          host: String(parsed.host || '').trim(),
          user: String(parsed.user || '').trim(),
          password: parsed.password !== undefined ? String(parsed.password) : '',
          database: String(parsed.database || '').trim(),
          port: Number(parsed.port) || 0,
          updatedAt: parsed.updatedAt
        };
        if (saved.database && saved.host && saved.user && saved.password && saved.port) return saved;
      }
    }
  } catch (err) {
    console.warn('[MySQL ConfigStore] Saved MySQL configuration could not be read; checking environment values.', err);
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

    return {
      host: resolvedHost,
      user: rawUser,
      password: rawPass,
      database: rawDb,
      port: resolvedPort
    });
  }


  return { host: '', user: '', password: '', database: '', port: 0 };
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
      throw new Error('Host, port, username, password, and database are required.');
    }

    fs.writeFileSync(CONFIG_FILE, JSON.stringify(updated, null, 2), 'utf-8');
    console.log('[MySQL ConfigStore] Successfully saved MySQL credentials to config/db_credentials.json');
    return updated;
  } catch (err) {
    console.error('[MySQL ConfigStore] Error saving MySQL credentials:', err);
    throw err;
  }
}
