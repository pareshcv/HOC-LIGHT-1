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
const CANONICAL_MYSQL_ENV_KEYS = ['MYSQL_HOST', 'MYSQL_PORT', 'MYSQL_USER', 'MYSQL_PASSWORD', 'MYSQL_DATABASE'] as const;
const LEGACY_MYSQL_ENV_KEYS = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'MYSQL_PASS'] as const;
const MYSQL_ENV_KEYS = [...CANONICAL_MYSQL_ENV_KEYS, ...LEGACY_MYSQL_ENV_KEYS] as const;

const emptyConfig = (): PersistentMySQLConfig => ({
  host: '',
  user: '',
  password: '',
  database: '',
  port: 0
});

function hasMySQLEnvironmentConfig(): boolean {
  return MYSQL_ENV_KEYS.some(key => process.env[key] !== undefined);
}

function loadEnvironmentConfig(): PersistentMySQLConfig | null {
  if (!hasMySQLEnvironmentConfig()) return null;

  const useCanonical = CANONICAL_MYSQL_ENV_KEYS.some(key => process.env[key] !== undefined);
  const rawPort = String(useCanonical ? process.env.MYSQL_PORT || '' : process.env.DB_PORT || '').trim() || '3306';
  const port = Number(rawPort);
  const config: PersistentMySQLConfig = {
    host: String(useCanonical ? process.env.MYSQL_HOST || '' : process.env.DB_HOST || '').trim(),
    user: String(useCanonical ? process.env.MYSQL_USER || '' : process.env.DB_USER || '').trim(),
    password: String(useCanonical
      ? process.env.MYSQL_PASSWORD ?? process.env.MYSQL_PASS ?? ''
      : process.env.DB_PASSWORD ?? process.env.MYSQL_PASS ?? ''),
    database: String(useCanonical ? process.env.MYSQL_DATABASE || '' : process.env.DB_NAME || '').trim(),
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 0
  };

  if (!config.host || !config.user || !config.password || !config.database || !config.port) {
    console.warn('[MySQL ConfigStore] Deployment MySQL environment configuration is incomplete; saved configuration will not override it.');
    return emptyConfig();
  }

  return config;
}

function isCompleteConfig(config: PersistentMySQLConfig): boolean {
  return Boolean(
    config.host && config.user && config.password && config.database &&
    Number.isInteger(config.port) && config.port > 0 && config.port <= 65535
  );
}

export function loadPersistentMySQLConfig(): PersistentMySQLConfig {
  // Deployment environment values always take precedence over saved config so a
  // stale preview/test config cannot redirect the live deployment.
  const environmentConfig = loadEnvironmentConfig();
  if (environmentConfig) return environmentConfig;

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
          updatedAt: parsed.updatedAt ? String(parsed.updatedAt) : undefined
        };
        if (isCompleteConfig(saved)) return saved;
      }
    }
  } catch (err) {
    console.warn('[MySQL ConfigStore] Saved MySQL configuration could not be read.', err);
  }

  return emptyConfig();
}

export function savePersistentMySQLConfig(config: Partial<PersistentMySQLConfig>): PersistentMySQLConfig {
  try {
    if (hasMySQLEnvironmentConfig()) {
      throw new Error('MySQL connection is managed by the deployment environment variables.');
    }

    if (!fs.existsSync(CONFIG_DIR)) {
      fs.mkdirSync(CONFIG_DIR, { recursive: true });
    }

    const current = loadPersistentMySQLConfig();
    const updated: PersistentMySQLConfig = {
      host: (config.host !== undefined ? config.host : current.host).trim(),
      user: (config.user !== undefined ? config.user : current.user).trim(),
      password: config.password !== undefined ? config.password : current.password,
      database: (config.database !== undefined ? config.database : current.database).trim(),
      port: Number(config.port) || current.port,
      updatedAt: new Date().toISOString()
    };

    if (!isCompleteConfig(updated)) {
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
