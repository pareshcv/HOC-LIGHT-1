import type { Express, Request, RequestHandler, Response } from 'express';
import { randomUUID } from 'crypto';
import { initMySQLPool } from './mysqlAdapter';

type ScopeType = 'page' | 'theme' | 'category';
type DesignPatch = {
  selector: string;
  styles: Record<string, string>;
  text?: string;
  hidden?: boolean;
};
type DesignDocument = { version: 1; patches: DesignPatch[] };

const allowedStyleKeys = new Set([
  'color', 'background-color', 'font-size', 'font-family', 'font-weight',
  'border-radius', 'width', 'height', 'padding', 'margin', 'text-align'
]);
const safeValue = /^[#a-zA-Z0-9(),.%\s-]{1,100}$/;
let schemaPromise: Promise<void> | null = null;

function normalizeScope(scopeTypeValue: unknown, scopeKeyValue: unknown) {
  const scopeType = String(scopeTypeValue || '') as ScopeType;
  const scopeKey = String(scopeKeyValue || '').trim();
  if (!['page', 'theme', 'category'].includes(scopeType) || !scopeKey || scopeKey.length > 240) return null;
  if (scopeType === 'page' && !/^[a-z0-9-]{1,100}$/.test(scopeKey)) return null;
  if (scopeType !== 'page') {
    const parts = scopeKey.split('::');
    if (parts.length !== 2 || !/^[a-z0-9-]{1,100}$/.test(parts[0]) || !/^[a-z0-9-]{1,120}$/.test(parts[1])) return null;
  }
  return { scopeType, scopeKey };
}

function validateDesign(input: unknown): DesignDocument | null {
  if (!input || typeof input !== 'object') return null;
  const doc = input as any;
  if (doc.version !== 1 || !Array.isArray(doc.patches) || doc.patches.length > 500) return null;
  const patches: DesignPatch[] = [];
  const selectors = new Set<string>();
  for (const raw of doc.patches) {
    if (!raw || typeof raw !== 'object' || typeof raw.selector !== 'string' || raw.selector.length > 1200) return null;
    const selector = raw.selector;
    if (!/^#root > [a-z][a-z0-9-]*:nth-of-type\(\d+\)(?: > [a-z][a-z0-9-]*:nth-of-type\(\d+\))*$/.test(selector)) return null;
    if (selectors.has(selector)) return null;
    selectors.add(selector);
    if (!raw.styles || typeof raw.styles !== 'object' || Array.isArray(raw.styles)) return null;
    const styles: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw.styles)) {
      if (!allowedStyleKeys.has(key) || typeof value !== 'string') return null;
      const clean = value.trim();
      if (clean && (!safeValue.test(clean) || /url|expression|javascript|important/i.test(clean))) return null;
      if (clean) styles[key] = clean;
    }
    if (raw.text !== undefined && (typeof raw.text !== 'string' || raw.text.length > 300)) return null;
    if (raw.hidden !== undefined && typeof raw.hidden !== 'boolean') return null;
    patches.push({
      selector,
      styles,
      ...(typeof raw.text === 'string' ? { text: raw.text } : {}),
      ...(typeof raw.hidden === 'boolean' ? { hidden: raw.hidden } : {})
    });
  }
  return { version: 1, patches };
}

async function ensureSchema() {
  if (!schemaPromise) schemaPromise = (async () => {
    const pool = await initMySQLPool();
    if (!pool) throw new Error('MySQL is unavailable.');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS hoc_page_designs (
        scope_type VARCHAR(20) NOT NULL,
        scope_key VARCHAR(240) NOT NULL,
        draft_json LONGTEXT NULL,
        published_json LONGTEXT NULL,
        current_revision INT UNSIGNED NOT NULL DEFAULT 0,
        updated_by VARCHAR(190) NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (scope_type, scope_key)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS hoc_page_design_revisions (
        id VARCHAR(36) NOT NULL PRIMARY KEY,
        scope_type VARCHAR(20) NOT NULL,
        scope_key VARCHAR(240) NOT NULL,
        revision INT UNSIGNED NOT NULL,
        action VARCHAR(20) NOT NULL,
        version_name VARCHAR(120) NULL,
        snapshot_json LONGTEXT NOT NULL,
        changed_by VARCHAR(190) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_page_design_history (scope_type, scope_key, revision)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    const [versionNameColumn]: any = await pool.query(`SHOW COLUMNS FROM hoc_page_design_revisions LIKE 'version_name'`);
    if (!Array.isArray(versionNameColumn) || versionNameColumn.length === 0) {
      await pool.query('ALTER TABLE hoc_page_design_revisions ADD COLUMN version_name VARCHAR(120) NULL AFTER action');
    }
  })().catch(error => {
    schemaPromise = null;
    throw error;
  });
  return schemaPromise;
}

function changedBy(req: Request) {
  const user = (req as any).adminSession || (req as any).user || {};
  return String(user.email || user.username || user.name || user.id || 'main-admin').slice(0, 190);
}

function parseJson(value: unknown): DesignDocument | null {
  if (typeof value !== 'string') return null;
  try { return validateDesign(JSON.parse(value)); } catch { return null; }
}

async function getPoolOrFail(res: Response) {
  try {
    await ensureSchema();
    const pool = await initMySQLPool();
    if (!pool) {
      res.status(503).json({ success: false, error: 'MYSQL_UNAVAILABLE', message: 'Persistent storage is unavailable.' });
      return null;
    }
    return pool;
  } catch (error: any) {
    res.status(503).json({ success: false, error: 'DESIGN_STORAGE_UNAVAILABLE', message: error?.message || 'Design storage is unavailable.' });
    return null;
  }
}

export function registerPageDesignRoutes(app: Express, requireMainAdminAuth: RequestHandler) {
  app.get('/api/page-designs', async (req: Request, res: Response) => {
    const page = String(req.query.page || '');
    const theme = String(req.query.theme || '');
    const category = String(req.query.category || '');
    if (!/^[a-z0-9-]{1,100}$/.test(page) || !/^[a-z0-9-]{1,120}$/.test(theme) || !/^[a-z0-9-]{1,100}$/.test(category)) {
      return res.status(400).json({ success: false, error: 'INVALID_SCOPE', message: 'Invalid page design scope.' });
    }
    const pool = await getPoolOrFail(res);
    if (!pool) return;
    try {
      const [rows]: any = await pool.execute(
        'SELECT scope_type, scope_key, published_json FROM hoc_page_designs WHERE (scope_type = ? AND scope_key = ?) OR (scope_type = ? AND scope_key = ?) OR (scope_type = ? AND scope_key = ?)',
        ['category', page + '::' + category, 'theme', page + '::' + theme, 'page', page]
      );
      const priority: Record<string, number> = { category: 0, theme: 1, page: 2 };
      const designs = (Array.isArray(rows) ? rows : [])
        .filter((row: any) => row.published_json)
        .sort((a: any, b: any) => priority[a.scope_type] - priority[b.scope_type])
        .map((row: any) => ({ scopeType: row.scope_type, scopeKey: row.scope_key, design: parseJson(row.published_json) }))
        .filter((item: any) => item.design);
      return res.json({ success: true, designs });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: 'DESIGN_READ_FAILED', message: 'Published page design could not be loaded.' });
    }
  });

  app.get('/api/admin/page-designs', requireMainAdminAuth, async (req: Request, res: Response) => {
    const scope = normalizeScope(req.query.scopeType, req.query.scopeKey);
    if (!scope) return res.status(400).json({ success: false, error: 'INVALID_SCOPE', message: 'Invalid design scope.' });
    const pool = await getPoolOrFail(res);
    if (!pool) return;
    try {
      const [rows]: any = await pool.execute(
        'SELECT draft_json, published_json, current_revision FROM hoc_page_designs WHERE scope_type = ? AND scope_key = ? LIMIT 1',
        [scope.scopeType, scope.scopeKey]
      );
      const [history]: any = await pool.execute(
        'SELECT id, revision, action, version_name, changed_by, created_at FROM hoc_page_design_revisions WHERE scope_type = ? AND scope_key = ? ORDER BY revision DESC LIMIT 50',
        [scope.scopeType, scope.scopeKey]
      );
      const row = rows?.[0];
      return res.json({
        success: true,
        draft: row?.draft_json ? parseJson(row.draft_json) : null,
        published: row?.published_json ? parseJson(row.published_json) : null,
        revision: Number(row?.current_revision || 0),
        revisions: (Array.isArray(history) ? history : []).map((item: any) => ({
          id: item.id, revision: Number(item.revision), action: item.action, name: item.version_name || '', changedBy: item.changed_by || '',
          createdAt: item.created_at instanceof Date ? item.created_at.toISOString() : String(item.created_at)
        }))
      });
    } catch {
      return res.status(500).json({ success: false, error: 'DESIGN_READ_FAILED', message: 'Design history could not be loaded.' });
    }
  });

  app.put('/api/admin/page-designs', requireMainAdminAuth, async (req: Request, res: Response) => {
    const scope = normalizeScope(req.query.scopeType, req.query.scopeKey);
    const design = validateDesign(req.body?.design);
    const versionName = typeof req.body?.versionName === 'string' ? req.body.versionName.trim() : '';
    if ((req.body?.versionName !== undefined && (!versionName || versionName.length > 120 || /[<>\u0000-\u001f]/.test(versionName))) ||
        !scope || !design || Buffer.byteLength(JSON.stringify(design), 'utf8') > 250_000) {
      return res.status(400).json({ success: false, error: 'INVALID_DESIGN', message: 'The design or scope is invalid or too large.' });
    }
    const pool = await getPoolOrFail(res);
    if (!pool) return;
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [rows]: any = await connection.execute('SELECT current_revision FROM hoc_page_designs WHERE scope_type = ? AND scope_key = ? FOR UPDATE', [scope.scopeType, scope.scopeKey]);
      const revision = Number(rows?.[0]?.current_revision || 0) + 1;
      const json = JSON.stringify(design);
      await connection.execute(
        'INSERT INTO hoc_page_designs (scope_type, scope_key, draft_json, current_revision, updated_by) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE draft_json = VALUES(draft_json), current_revision = VALUES(current_revision), updated_by = VALUES(updated_by)',
        [scope.scopeType, scope.scopeKey, json, revision, changedBy(req)]
      );
      await connection.execute(
        'INSERT INTO hoc_page_design_revisions (id, scope_type, scope_key, revision, action, version_name, snapshot_json, changed_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [randomUUID(), scope.scopeType, scope.scopeKey, revision, versionName ? 'save_as' : 'draft', versionName || null, json, changedBy(req)]
      );
      await connection.commit();
      return res.json({ success: true, revision });
    } catch (error: any) {
      await connection.rollback();
      return res.status(500).json({ success: false, error: 'DESIGN_SAVE_FAILED', message: 'Draft could not be saved.' });
    } finally {
      connection.release();
    }
  });

  app.post('/api/admin/page-designs/publish', requireMainAdminAuth, async (req: Request, res: Response) => {
    const scope = normalizeScope(req.query.scopeType, req.query.scopeKey);
    if (!scope) return res.status(400).json({ success: false, error: 'INVALID_SCOPE', message: 'Invalid design scope.' });
    const pool = await getPoolOrFail(res);
    if (!pool) return;
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [rows]: any = await connection.execute('SELECT draft_json, published_json, current_revision FROM hoc_page_designs WHERE scope_type = ? AND scope_key = ? FOR UPDATE', [scope.scopeType, scope.scopeKey]);
      const row = rows?.[0];
      const design = parseJson(row?.draft_json) || parseJson(row?.published_json) || { version: 1, patches: [] };
      const revision = Number(row?.current_revision || 0) + 1;
      const json = JSON.stringify(design);
      await connection.execute(
        'INSERT INTO hoc_page_designs (scope_type, scope_key, draft_json, published_json, current_revision, updated_by) VALUES (?, ?, NULL, ?, ?, ?) ON DUPLICATE KEY UPDATE draft_json = NULL, published_json = VALUES(published_json), current_revision = VALUES(current_revision), updated_by = VALUES(updated_by)',
        [scope.scopeType, scope.scopeKey, json, revision, changedBy(req)]
      );
      await connection.execute(
        'INSERT INTO hoc_page_design_revisions (id, scope_type, scope_key, revision, action, snapshot_json, changed_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [randomUUID(), scope.scopeType, scope.scopeKey, revision, 'publish', json, changedBy(req)]
      );
      await connection.commit();
      return res.json({ success: true, design, revision });
    } catch {
      await connection.rollback();
      return res.status(500).json({ success: false, error: 'DESIGN_PUBLISH_FAILED', message: 'Design could not be published.' });
    } finally {
      connection.release();
    }
  });

  app.post('/api/admin/page-designs/restore', requireMainAdminAuth, async (req: Request, res: Response) => {
    const scope = normalizeScope(req.query.scopeType, req.query.scopeKey);
    const revisionId = String(req.body?.revisionId || '');
    if (!scope || !/^[0-9a-f-]{36}$/i.test(revisionId)) return res.status(400).json({ success: false, error: 'INVALID_VERSION', message: 'Choose a valid saved version.' });
    const pool = await getPoolOrFail(res);
    if (!pool) return;
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [history]: any = await connection.execute(
        'SELECT snapshot_json FROM hoc_page_design_revisions WHERE id = ? AND scope_type = ? AND scope_key = ? FOR UPDATE',
        [revisionId, scope.scopeType, scope.scopeKey]
      );
      const design = parseJson(history?.[0]?.snapshot_json);
      if (!design) {
        await connection.rollback();
        return res.status(404).json({ success: false, error: 'VERSION_NOT_FOUND', message: 'That saved version could not be found.' });
      }
      const [rows]: any = await connection.execute('SELECT current_revision FROM hoc_page_designs WHERE scope_type = ? AND scope_key = ? FOR UPDATE', [scope.scopeType, scope.scopeKey]);
      const revision = Number(rows?.[0]?.current_revision || 0) + 1;
      const json = JSON.stringify(design);
      await connection.execute(
        'INSERT INTO hoc_page_designs (scope_type, scope_key, draft_json, current_revision, updated_by) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE draft_json = VALUES(draft_json), current_revision = VALUES(current_revision), updated_by = VALUES(updated_by)',
        [scope.scopeType, scope.scopeKey, json, revision, changedBy(req)]
      );
      await connection.execute(
        'INSERT INTO hoc_page_design_revisions (id, scope_type, scope_key, revision, action, snapshot_json, changed_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [randomUUID(), scope.scopeType, scope.scopeKey, revision, 'restore', json, changedBy(req)]
      );
      await connection.commit();
      const [historyRows]: any = await pool.execute(
        'SELECT id, revision, action, version_name, changed_by, created_at FROM hoc_page_design_revisions WHERE scope_type = ? AND scope_key = ? ORDER BY revision DESC LIMIT 50',
        [scope.scopeType, scope.scopeKey]
      );
      return res.json({
        success: true, draft: design, revisions: historyRows.map((item: any) => ({
          id: item.id, revision: Number(item.revision), action: item.action, name: item.version_name || '', changedBy: item.changed_by || '',
          createdAt: item.created_at instanceof Date ? item.created_at.toISOString() : String(item.created_at)
        }))
      });
    } catch {
      await connection.rollback();
      return res.status(500).json({ success: false, error: 'VERSION_RESTORE_FAILED', message: 'Version could not be restored.' });
    } finally {
      connection.release();
    }
  });
}
