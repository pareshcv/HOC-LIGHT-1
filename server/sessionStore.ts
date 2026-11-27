import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { initMySQLPool, isMySQLConfigured } from './mysqlAdapter';

export interface AuthSession {
  token: string;
  userId: string;
  role: string;
  name: string;
  identifier?: string;
  createdAt: number;
  lastSeenAt?: number;
  expiresAt?: number | null;
  ipAddress?: string;
  userAgent?: string;
  deviceId?: string;
}

export interface SessionRepository {
  initialize(legacy: AuthSession[]): Promise<void>;
  find(token: string): Promise<AuthSession | null>;
  list(): Promise<AuthSession[]>;
  insert(session: AuthSession): Promise<void>;
  touch(token: string, now: number): Promise<void>;
  revoke(token: string): Promise<void>;
  revokeMatching(predicate: (session: AuthSession) => boolean): Promise<string[]>;
}

export class SessionStoreUnavailable extends Error {
  constructor() { super('Persistent session storage is temporarily unavailable.'); }
}

export const activeSessions = new Map<string, AuthSession>();
const MAX_ACTIVE_SESSION_ENTRIES = 5000;
const digest = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
export const sessionTokenHash = (token: string) => digest(token);
const sessionRevocationListeners = new Set<(tokenHash: string) => void>();
const accountPermissionListeners = new Set<(identities: string[]) => void>();

export function onSessionRevoked(listener: (tokenHash: string) => void): () => void {
  sessionRevocationListeners.add(listener);
  return () => sessionRevocationListeners.delete(listener);
}

export function onAccountPermissionsChanged(listener: (identities: string[]) => void): () => void {
  accountPermissionListeners.add(listener);
  return () => accountPermissionListeners.delete(listener);
}

export function notifyAccountPermissionsChanged(identities: Array<string | undefined | null>): void {
  const normalized = [...new Set(identities.map(value => String(value || '').trim().toLowerCase()).filter(Boolean))];
  if (!normalized.length) return;
  for (const listener of accountPermissionListeners) {
    try { listener(normalized); } catch {}
  }
}

function notifySessionRevoked(tokenHash: string): void {
  for (const listener of sessionRevocationListeners) {
    try { listener(tokenHash); } catch {}
  }
}

export function cacheActiveSession(token: string, session: AuthSession): void {
  activeSessions.delete(token);
  activeSessions.set(token, session);
  while (activeSessions.size > MAX_ACTIVE_SESSION_ENTRIES) {
    const oldestToken = activeSessions.keys().next().value;
    if (!oldestToken) break;
    activeSessions.delete(oldestToken);
  }
}
export function validLegacySession(s: any, now = Date.now()): s is AuthSession {
  return s && typeof s.token === 'string' && s.token.length >= 20 &&
    !['admin_master_session', 'hoc-admin-auth-token-valid'].includes(s.token) &&
    typeof s.userId === 'string' && Boolean(s.userId) && typeof s.role === 'string' && Boolean(s.role) &&
    Number.isFinite(s.createdAt) && s.createdAt <= now && now - s.createdAt < 30 * 86400000;
}

/** Separate from hoc_app_db: business snapshot saves/restores cannot resurrect tokens. */
export class MySQLSessionRepository implements SessionRepository {
  constructor(private getPool = initMySQLPool) {}
  private async pool() {
    const pool = await this.getPool();
    if (!pool) throw new SessionStoreUnavailable();
    return pool;
  }
  async initialize(legacy: AuthSession[]) {
    const pool = await this.pool();
    await pool.query(`CREATE TABLE IF NOT EXISTS hoc_auth_sessions (
      token_hash CHAR(64) PRIMARY KEY,
      session_json LONGTEXT NOT NULL,
      revoked TINYINT NOT NULL DEFAULT 0,
      last_seen_at BIGINT NOT NULL
    ) ENGINE=InnoDB`);
    await pool.query(`CREATE TABLE IF NOT EXISTS hoc_auth_session_migrations (
      id TINYINT PRIMARY KEY, completed TINYINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB`);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query('INSERT IGNORE INTO hoc_auth_session_migrations (id, completed) VALUES (1, 0)');
      const [rows]: any = await connection.query('SELECT completed FROM hoc_auth_session_migrations WHERE id = 1 FOR UPDATE');
      if (!Number(rows[0]?.completed)) {
        for (const s of legacy.filter(s => validLegacySession(s))) {
          const migrated = { ...s, expiresAt: null, lastSeenAt: s.lastSeenAt || s.createdAt };
          const { token: _secret, ...safeSession } = migrated;
          await connection.execute('INSERT IGNORE INTO hoc_auth_sessions (token_hash, session_json, last_seen_at) VALUES (?, ?, ?)',
            [digest(s.token), JSON.stringify(safeSession), migrated.lastSeenAt]);
        }
        await connection.query('UPDATE hoc_auth_session_migrations SET completed = 1 WHERE id = 1');
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally { connection.release(); }
  }
  private decode(row: any, token?: string): AuthSession {
    return { ...JSON.parse(row.session_json), ...(token ? { token } : {}), lastSeenAt: Number(row.last_seen_at) };
  }
  async find(token: string) {
    const [rows]: any = await (await this.pool()).execute(
      'SELECT session_json, last_seen_at FROM hoc_auth_sessions WHERE token_hash = ? AND revoked = 0', [digest(token)]);
    return rows.length ? this.decode(rows[0], token) : null;
  }
  async list() {
    const [rows]: any = await (await this.pool()).query('SELECT session_json, last_seen_at FROM hoc_auth_sessions WHERE revoked = 0');
    return rows.map((r: any) => this.decode(r));
  }
  async insert(session: AuthSession) {
    // Never upsert: an old concurrent writer must not revive a revoked token.
    // The bearer token is only represented by its SHA-256 lookup key in MySQL.
    const { token: _secret, ...safeSession } = session;
    await (await this.pool()).execute('INSERT INTO hoc_auth_sessions (token_hash, session_json, last_seen_at) VALUES (?, ?, ?)',
      [digest(session.token), JSON.stringify(safeSession), session.lastSeenAt || session.createdAt]);
  }
  async touch(token: string, now: number) {
    await (await this.pool()).execute('UPDATE hoc_auth_sessions SET last_seen_at = GREATEST(last_seen_at, ?) WHERE token_hash = ? AND revoked = 0', [now, digest(token)]);
  }
  async revoke(token: string) {
    // Retain the row as a tombstone, including when logout races with an old import.
    await (await this.pool()).execute('UPDATE hoc_auth_sessions SET revoked = 1 WHERE token_hash = ?', [digest(token)]);
  }
  async revokeMatching(predicate: (session: AuthSession) => boolean) {
    const pool = await this.pool();
    const [rows]: any = await pool.query('SELECT token_hash, session_json, last_seen_at FROM hoc_auth_sessions WHERE revoked = 0');
    const revokedTokenHashes: string[] = [];
    for (const row of rows) {
      const session = this.decode(row);
      if (predicate(session)) {
        await pool.execute('UPDATE hoc_auth_sessions SET revoked = 1 WHERE token_hash = ?', [row.token_hash]);
        revokedTokenHashes.push(String(row.token_hash));
      }
    }
    return revokedTokenHashes;
  }
}

/** Explicit local development mode only. Never used as a MySQL outage fallback. */
export class FileSessionRepository implements SessionRepository {
  private file: string;
  constructor(directory: string) {
    if (!path.isAbsolute(directory)) throw Error('HOC_SESSION_DIR must be an absolute persistent directory.');
    this.file = path.join(directory, 'auth-sessions-v2.json');
  }
  private read(): { version: number; sessions: AuthSession[] } {
    const state = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    if (state?.version !== 2 || !Array.isArray(state.sessions)) throw Error('Invalid persistent session store');
    return state;
  }
  private write(sessions: AuthSession[]) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const temporary = this.file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify({ version: 2, sessions }), { mode: 0o600 });
    fs.renameSync(temporary, this.file);
  }
  async initialize(legacy: AuthSession[]) {
    if (!fs.existsSync(this.file)) this.write(legacy.filter(s => validLegacySession(s)).map(s => ({ ...s, expiresAt: null })));
    this.read(); // Corrupt storage is unavailable, never an empty/expired login.
  }
  async find(token: string) { return this.read().sessions.find(s => s.token === token) || null; }
  async list() { return this.read().sessions; }
  async insert(session: AuthSession) {
    const sessions = this.read().sessions;
    if (sessions.some(s => s.token === session.token)) throw Error('Duplicate session');
    this.write([...sessions, session]);
  }
  async touch(token: string, now: number) {
    this.write(this.read().sessions.map(s => s.token === token ? { ...s, lastSeenAt: now } : s));
  }
  async revoke(token: string) { this.write(this.read().sessions.filter(s => s.token !== token)); }
  async revokeMatching(predicate: (session: AuthSession) => boolean) {
    const sessions = this.read().sessions;
    const revoked = sessions.filter(predicate);
    this.write(sessions.filter(s => !predicate(s)));
    return revoked.map(session => digest(session.token));
  }
}

class TestSessionRepository implements SessionRepository {
  async initialize() {}
  async find(token: string) { return activeSessions.get(token) || null; }
  async list() { return [...activeSessions.values()]; }
  async insert(s: AuthSession) { cacheActiveSession(s.token, s); }
  async touch(token: string, now: number) { const s = activeSessions.get(token); if (s) s.lastSeenAt = now; }
  async revoke(token: string) { activeSessions.delete(token); }
  async revokeMatching(predicate: (session: AuthSession) => boolean) {
    const revoked = [...activeSessions.values()].filter(predicate);
    for (const session of revoked) activeSessions.delete(session.token);
    return revoked.map(session => digest(session.token));
  }
}

let repository: SessionRepository | undefined;
let initialization: Promise<void> | undefined;
let legacyProvider: () => AuthSession[] = () => [];
export function configureLegacySessions(provider: () => AuthSession[]) { legacyProvider = provider; }
export function configureSessionRepository(store: SessionRepository) {
  repository = store;
  initialization = undefined;
  activeSessions.clear();
}
export async function sessionRepository(): Promise<SessionRepository> {
  try {
    if (!repository) {
      repository = process.env.NODE_ENV === 'test' ? new TestSessionRepository() :
        process.env.HOC_SESSION_STORAGE === 'file' ? new FileSessionRepository(process.env.HOC_SESSION_DIR || '') :
        process.env.NODE_ENV !== 'production' && !isMySQLConfigured()
          ? new FileSessionRepository(process.env.HOC_SESSION_DIR || path.resolve(process.cwd(), 'data', 'sessions'))
          : new MySQLSessionRepository();
    }
    if (!initialization) {
      initialization = repository.initialize(legacyProvider()).catch(error => { initialization = undefined; throw error; });
    }
    await initialization;
    return repository;
  } catch { throw new SessionStoreUnavailable(); }
}

export async function findSession(token: string): Promise<AuthSession | null> {
  try {
    const store = await sessionRepository();
    const session = await store.find(token);
    if (!session) { activeSessions.delete(token); return null; }
    if (!Number.isFinite(session.createdAt) || (session.expiresAt != null && session.expiresAt <= Date.now())) {
      await store.revoke(token);
      activeSessions.delete(token);
      return null;
    }
    const now = Date.now();
    if (now - (session.lastSeenAt || session.createdAt) >= 5 * 60000) {
      await store.touch(token, now);
      session.lastSeenAt = now;
    }
    cacheActiveSession(token, session);
    return session;
  } catch { throw new SessionStoreUnavailable(); }
}

export async function persistSession(session: AuthSession) {
  try {
    await (await sessionRepository()).insert(session);
    cacheActiveSession(session.token, session);
    return session;
  } catch { throw new SessionStoreUnavailable(); }
}
export async function revokeSession(token: string) {
  try {
    await (await sessionRepository()).revoke(token);
    activeSessions.delete(token);
    notifySessionRevoked(digest(token));
  } catch { throw new SessionStoreUnavailable(); }
}
export async function listSessions() {
  try { return await (await sessionRepository()).list(); }
  catch { throw new SessionStoreUnavailable(); }
}
export async function revokeMatchingSessions(predicate: (s: AuthSession) => boolean) {
  let revokedTokenHashes: string[];
  try { revokedTokenHashes = await (await sessionRepository()).revokeMatching(predicate); }
  catch { throw new SessionStoreUnavailable(); }
  for (const session of [...activeSessions.values()]) {
    if (!predicate(session)) continue;
    activeSessions.delete(session.token);
    revokedTokenHashes.push(digest(session.token));
  }
  for (const tokenHash of new Set(revokedTokenHashes)) notifySessionRevoked(tokenHash);
}
