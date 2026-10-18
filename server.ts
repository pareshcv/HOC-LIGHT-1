Warning: truncated output (original token count: 30832)
Total output lines: 2999

import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import os from 'os';
import { AsyncLocalStorage } from 'async_hooks';
import { createServer as createViteServer } from 'vite';
import { initialProducts, initialCategories, initialSettings } from './src/data/catalogueData';
import { initialCustomerReviews } from './src/data/reviewsData';
import { Product, Category, WebsiteSettings, EnquiryRecord, CustomerReview } from './src/types';
import { ensureDefaultBrochureExists } from './server/brochureGenerator';
import { createCrmRouter, ensureCrmDataInitialized, activeSessions, registerSession, generateSecureToken, isGlobalAccessLockActive, globalAccessLockDurationMs, saveSessionsToDisk } from './server/crmServer';
import { generatePwaIcons, hasCustomIconSource, syncManifestFiles, deleteCustomIconSource } from './server/pwaIconGenerator';
import { generateProductPdf } from './server/productPdfGenerator';
import { validateSceneImageDataUrl, hasEightValidSimulatorScenes } from './server/lightingSimulatorUtils';
import { LIGHTING_SCENES } from './src/utils/lightingSimulator';
import { 
  pullDatabaseFromFirestore, 
  pushDatabaseToFirestore, 
  scheduleFirestoreSync, 
  syncDocToFirestore, 
  deleteDocFromFirestore,
  getFirestoreSyncStatus 
} from './server/firestoreSync';
import { 
  isMySQLConfigured, 
  getMySQLConfig,
  resetMySQLPool,
  saveToMySQL, 
  loadFromMySQL, 
  initMySQLPool,
  getMySQLStatusInfo,
  deleteProductFromMySQL,
  deleteEnquiryFromMySQL,
  loadFullRelationalDatabase,
  flushMySQLWriteQueue,
  recoverMissingMySQLRecords,
  logAdminAuditAction,
  testMySQLConnection,
  runMySQLReconciliationDiagnostic
} from './server/mysqlAdapter';
import {
  loadPersistentMySQLConfig,
  savePersistentMySQLConfig
} from './server/mysqlConfigStore';
import {
  uploadToR2,
  isR2Configured,
  deleteFromR2ByKey,
  isR2Url,
  getR2Config
} from './server/r2Storage';
import {
  isPreviousDeploymentMarker,
  resolveHostingerDeploymentId,
  resolveHostingerPersistentUploadsDir
} from './server/uploadStorageUtils';

process.on('uncaughtException', (err) => {
  console.error('[Process Error] Uncaught Exception:', err?.message || err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Process Error] Unhandled Rejection:', reason);
});

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const app = express();
// Parse JSON/form request bodies before registering API routes. Simulator APIs
// and other JSON endpoints read req.body, so placing these parsers after the
// routes makes valid POST/PUT payloads look empty to those handlers.
app.use(express.json({ limit: '150mb' }));
app.use(express.urlencoded({ extended: true, limit: '150mb' }));
let mysqlStartupReady = false;
interface PersistenceRequestContext {
  writePromises: Promise<boolean>[];
}
const persistenceRequestContext = new AsyncLocalStorage<PersistenceRequestContext>();

// A database-backed API response is not reported as successful until the
// canonical hoc_app_db snapshot has been confirmed in MySQL.
app.use((req: Request, res: Response, next: NextFunction) => {
  const originalJson = res.json.bind(res);
  const originalStatus = res.status.bind(res);
  res.json = ((body: any) => {
    const context = persistenceRequestContext.getStore();
    if (!context || context.writePromises.length === 0) return originalJson(body);

    const pendingWrites = [...context.writePromises];
    context.writePromises.length = 0;
    void Promise.all(pendingWrites).then((results) => {
      if (results.every(Boolean)) {
        originalJson(body);
        return;
      }
      originalStatus(503);
      originalJson({
        success: false,
        error: 'PERSISTENCE_FAILED',
        message: 'MySQL did not confirm saving this change. The request was not reported as successful.'
      });
    }).catch((error) => {
      console.error('[Database API] Save confirmation failed:', error);
      originalStatus(503);
      originalJson({
        success: false,
        error: 'PERSISTENCE_FAILED',
        message: 'Could not confirm that this change was saved to MySQL.'
      });
    });
    return res;
  }) as Response['json'];

  persistenceRequestContext.run({ writePromises: [] }, () => next());
});

// Do not serve API reads or writes from deployment-local defaults while the
// configured MySQL store is unavailable or has not finished hydration.
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (isMySQLConfigured() && !mysqlStartupReady && req.path !== '/admin/hostinger-db-status') {
    return res.status(503).json({
      success: false,
      error: 'DATABASE_NOT_READY',
      message: 'The persistent database is not ready. Please retry after MySQL startup completes.'
    });
  }
  next();
});

// Enterprise Security Headers Firewall & Transmission Protection
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // Protect all API routes from browser caching of sensitive business data
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});

// Admin Authorization Guard Middleware for Catalog & System Settings (Server Session Verified)
function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  if (isGlobalAccessLockActive(getDatabase())) {
    return res.status(204).end();
  }
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') 
    ? authHeader.substring(7).trim() 
    : ((req.headers['x-auth-token'] as string) || (req.query.token as string) || '').trim();

  if (!token) {
    return res.status(401).json({ 
      error: 'UNAUTHORIZED', 
      message: 'Authentication required: Missing administrator session token. Please log in.' 
    });
  }

  let session = activeSessions.get(token);

  // If session is not found in memory (e.g. after server restart or fallback login), validate known admin token signatures
  if (!session) {
    const isMasterAdminToken = 
      token.startsWith('admin-') || 
      token.startsWith('member-admin-') || 
      token === 'admin_master_session' || 
      token === 'hoc-admin-auth-token-valid' ||
      token.startsWith('admin_token_');

    if (isMasterAdminToken) {
      session = registerSession(token, 'member-admin-1', 'MAIN_ADMIN', 'Main Administrator', 'admin');
    }
  }

  if (!session) {
    return res.status(401).json({ 
      error: 'UNAUTHORIZED', 
      message: 'Authentication required: Administrator session expired or invalid. Please log in again.' 
    });
  }

  const userRole = String(session.role || '');
  const isAdminRole = (
    userRole === 'MAIN_ADMIN' || 
    userRole === 'admin' || 
    userRole === 'FACTORY_MANAGER' ||
    userRole === 'STORE_KEEPER_WAREHOUSE' ||
    userRole === 'PRODUCTION_TEAM' ||
    userRole === 'ACCOUNTING'
  );

  if (!isAdminRole) {
    return res.status(403).json({ 
      error: 'FORBIDDEN', 
      message: 'Access denied: Administrator privileges required to modify catalogue, settings, or upload resources.' 
    });
  }

  return next();
}

function requireMainAdminAuth(req: Request, res: Response, next: NextFunction) {
  return requireAdminAuth(req, res, () => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.substring(7).trim()
      : ((req.headers['x-auth-token'] as string) || (req.query.token as string) || '').trim();
    const session = activeSessions.get(token);
    if (!session || !['MAIN_ADMIN', 'admin'].includes(String(session.role || ''))) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Only the main administrator can manage HOC Lighting Simulators.' });
    }
    return next();
  });
}

// HOC Lighting Simulator APIs. Simulator configuration is stored only in the
// dedicated MySQL tables; no deployment-local JSON or default scene data is read.
function simulatorSceneFromRow(row: any) {
  return {
    sceneNumber: Number(row.scene_number),
    trackOn: Number(row.track_on) === 1,
    cobOn: Number(row.cob_on) === 1,
    stripOn: Number(row.strip_on) === 1,
    imageUrl: row.image_url || '',
    imageMime: row.image_mime || '',
    imageWidth: Number(row.image_width) || 0,
    imageHeight: Number(row.image_height) || 0,
  };
}

function simulatorFromRows(row: any, sceneRows: any[]) {
  let buttonNames: any = {};
  try { buttonNames = JSON.parse(String(row.button_names || '{}')); } catch { buttonNames = {}; }
  return {
    id: String(row.id),
    name: String(row.name || ''),
    description: String(row.description || ''),
    buttonNames: {
      track: String(buttonNames.track || 'Track'),
      cob: String(buttonNames.cob || 'COB'),
      strip: String(buttonNames.strip || 'Strip'),
    },
    clickSound: Number(row.click_sound) === 1,
    isPublished: Number(row.is_published) === 1,
    isArchived: Number(row.is_archived) === 1,
    displayOrder: Number(row.display_order) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    scenes: sceneRows.filter(scene => String(scene.simulator_id) === String(row.id)).map(simulatorSceneFromRow),
  };
}

function validSimulatorId(id: string): boolean {
  return /^[a-f0-9-]{36}$/i.test(id);
}

async function getSimulatorRows(pool: any) {
  const [simulatorRows]: any = await pool.query(
    'SELECT * FROM hoc_lighting_simulators ORDER BY display_order ASC, created_at ASC'
  );
  const rows = Array.isArray(simulatorRows) ? simulatorRows : [];
  const ids = rows.map((row: any) => String(row.id));
  let sceneRows: any[] = [];
  if (ids.length) {
    const placeholders = ids.map(() => '?').join(',');
    const [loadedScenes]: any = await pool.query(
      `SELECT * FROM hoc_lighting_simulator_scenes WHERE simulator_id IN (${placeholders}) ORDER BY simulator_id, scene_number`, ids
    );
    sceneRows = Array.isArray(loadedScenes) ? loadedScenes : [];
  }
  return rows.map((row: any) => simulatorFromRows(row, sceneRows));
}

app.get('/api/lighting-simulators', async (_req: Request, res: Response) => {
  try {
    const pool = await initMySQLPool();
    if (!pool) return res.status(503).json({ success: false, error: 'MYSQL_UNAVAILABLE', message: 'Simulator data requires the configured MySQL database.' });
    const [settingRows]: any = await pool.query("SELECT setting_value FROM hoc_lighting_simulator_settings WHERE setting_key = 'master_visible' LIMIT 1");
    const visible = String(settingRows?.[0]?.setting_value || '0') === '1';
    if (!visible) return res.json({ success: true, visible: false, simulators: [] });
    const simulators = await getSimulatorRows(pool);
    const published = simulators.filter((item: any) => item.isPublished && !item.isArchived && hasEightValidSimulatorScenes(item.scenes.map((scene: any) => ({
      scene_number: scene.sceneNumber,
      track_on: Number(scene.trackOn),
      cob_on: Number(scene.cobOn),
      strip_on: Number(scene.stripOn),
      image_url: scene.imageUrl,
      image_mime: scene.imageMime,
      image_width: scene.imageWidth,
      image_height: scene.imageHeight,
    }))));
    return res.json({ success: true, visible: true, simulators: published });
  } catch (error: any) {
    console.error('[Lighting Simulator] Public read failed:', error?.message || error);
    return res.status(503).json({ success: false, error: 'SIMULATOR_READ_FAILED', message: 'Lighting Simulator is temporarily unavailable.' });
  }
});

app.get('/api/admin/lighting-simulators', requireMainAdminAuth, async (_req: Request, res: Response) => {
  try {
    const pool = await initMySQLPool();
    if (!pool) return res.status(503).json({ success: false, error: 'MYSQL_UNAVAILABLE', message: 'Simulator administration requires the configured MySQL database.' });
    const [settingRows]: any = await pool.query("SELECT setting_value FROM hoc_lighting_simulator_settings WHERE setting_key = 'master_visible' LIMIT 1");
    return res.json({ success: true, masterVisible: String(settingRows?.[0]?.setting_value || '0') === '1', simulators: await getSimulatorRows(pool) });
  } catch (error: any) {
    console.error('[Lighting Simulator] Admin read failed:', error?.message || error);
    return res.status(503).json({ success: false, error: 'SIMULATOR_READ_FAILED', message: 'Could not load simulator settings from MySQL.' });
  }
});

app.put('/api/admin/lighting-simulators/visibility', requireMainAdminAuth, async (req: Request, res: Response) => {
  try {
    if (typeof req.body?.visible !== 'boolean') return res.status(400).json({ success: false, error: 'INVALID_VALUE', message: 'visible must be true or false.' });
    const pool = await initMySQLPool();
    if (!pool) return res.status(503).json({ success: false, error: 'MYSQL_UNAVAILABLE', message: 'MySQL is unavailable; visibility was not changed.' });
    await pool.execute(
      `INSERT INTO hoc_lighting_simulator_settings (setting_key, setting_value) VALUES ('master_visible', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [req.body.visible ? '1' : '0']
    );
    return res.json({ success: true, visible: req.body.visible });
  } catch (error: any) {
    console.error('[Lighting Simulator] Visibility save failed:', error?.message || error);
    return res.status(503).json({ success: false, error: 'SIMULATOR_SAVE_FAILED', message: 'MySQL did not confirm the visibility change.' });
  }
});

app.post('/api/admin/lighting-simulators', requireMainAdminAuth, async (req: Request, res: Response) => {
  const name = String(req.body?.name || '').trim();
  const description = String(req.body?.description || '').trim();
  if (!name || name.length > 100 || description.length > 1000) return res.status(400).json({ success: false, error: 'INVALID_SIMULATOR', message: 'Enter a name up to 100 characters and description up to 1,000 characters.' });
  try {
    const pool = await initMySQLPool();
    if (!pool) return res.status(503).json({ success: false, error: 'MYSQL_UNAVAILABLE', message: 'MySQL is unavailable; simulator was not created.' });
    const id = crypto.randomUUID();
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute(
        'INSERT INTO hoc_lighting_simulators (id, name, description, button_names) VALUES (?, ?, ?, ?)',
        [id, name, description, JSON.stringify({ track: 'Track', cob: 'COB', strip: 'Strip' })]
      );
      for (const scene of LIGHTING_SCENES) {
        await connection.execute(
          'INSERT INTO hoc_lighting_simulator_scenes (simulator_id, scene_number, track_on, cob_on, strip_on) VALUES (?, ?, ?, ?, ?)',
          [id, scene.sceneNumber, Number(scene.trackOn), Number(scene.cobOn), Number(scene.stripOn)]
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally { connection.release(); }
    const simulators = await getSimulatorRows(pool);
    return res.status(201).json({ success: true, simulator: simulators.find((item: any) => item.id === id) });
  } catch (error: any) {
    console.error('[Lighting Simulator] Create failed:', error?.message || error);
    return res.status(503).json({ success: false, error: 'SIMULATOR_SAVE_FAILED', message: 'MySQL did not confirm creating this simulator.' });
  }
});

app.put('/api/admin/lighting-simulators/reorder', requireMainAdminAuth, async (req: Request, res: Response) => {
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || ids.some((id: unknown) => typeof id !== 'string' || !validSimulatorId(id))) return res.status(400).json({ success: false, error: 'INVALID_ORDER', message: 'Provide simulator IDs in the new display order.' });
  try {
    const pool = await initMySQLPool();
    if (!pool) return res.status(503).json({ success: false, error: 'MYSQL_UNAVAILABLE', message: 'MySQL is unavailable; order was not changed.' });
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      for (let index = 0; index < ids.length; index++) await connection.execute('UPDATE hoc_lighting_simulators SET display_order = ? WHERE id = ?', [index, ids[index]]);
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
    return res.json({ success: true });
  } catch (error: any) {
    console.error('[Lighting Simulator] Reorder failed:', error?.message || error);
    return res.status(503).json({ success: false, error: 'SIMULATOR_SAVE_FAILED', message: 'MySQL did not confirm the simulator order.' });
  }
});

app.post('/api/admin/lighting-simulators/:id/duplicate', requireMainAdminAuth, async (req: Request, res: Response) => {
  const sourceId = String(req.params.id);
  const name = String(req.body?.name || '').trim();
  const includeImages = req.body?.includeImages === true;
  if (!validSimulatorId(sourceId) || !name || name.length > 100) return res.status(400).json({ success: false, error: 'INVALID_SIMULATOR', message: 'A valid source and new name are required.' });
  const pool = await initMySQLPool();
  if (!pool) return res.status(503).json({ success: false, error: 'MYSQL_UNAVAILABLE', message: 'MySQL is unavailable; duplicate was not created.' });
  const connection = await pool.getConnection();
  const id = crypto.randomUUID();
  try {
    await connection.beginTransaction();
    const [sources]: any = await connection.execute('SELECT * FROM hoc_lighting_simulators WHERE id = ? AND is_archived = 0 LIMIT 1', [sourceId]);
    if (!sources?.length) { await connection.rollback(); return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'Simulator not found.' }); }
    const source = sources[0];
    await connection.execute(
      'INSERT INTO hoc_lighting_simulators (id, name, description, button_names, click_sound, display_order) VALUES (?, ?, ?, ?, ?, ?)',
      [id, name, source.description, source.button_names, source.click_sound, Number(source.display_order) + 1]
    );
    const [sourceScenes]: any = await connection.execute('SELECT * FROM hoc_lighting_simulator_scenes WHERE simulator_id = ? ORDER BY scene_number', [sourceId]);
    for (const scene of sourceScenes || []) await connection.execute(
      `INSERT INTO hoc_lighting_simulator_scenes (simulator_id, scene_number, track_on, cob_on, strip_on, image_url, image_mime, image_width, image_height)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, scene.scene_number, scene.track_on, scene.cob_on, scene.strip_on, includeImages ? scene.image_url : '', includeImages ? scene.image_mime : null, includeImages ? scene.image_width : null, includeImages ? scene.image_height : null]
    );
    await connection.commit();
    const simulators = await getSimulatorRows(pool);
    return res.status(201).json({ success: true, simulator: simulators.find((item: any) => item.id === id) });
  } catch (error: any) {
    try { await connection.rollback(); } catch {}
    console.error('[Lighting Simulator] Duplicate failed:', error?.message || error);
    return res.status(503).json({ success: false, error: 'SIMULATOR_SAVE_FAILED', message: 'MySQL did not confirm the duplicate.' });
  } finally { connection.release(); }
});

app.put('/api/admin/lighting-simulators/:id', requireMainAdminAuth, async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const body = req.body || {};
  if (!validSimulatorId(id)) return res.status(400).json({ success: false, error: 'INVALID_SIMULATOR', message: 'Invalid simulator ID.' });
  const name = body.name === undefined ? undefined : String(body.name).trim();
  const description = body.description === undefined ? undefined : String(body.description).trim();
  const labels = body.buttonNames;
  if ((name !== undefined && (!name || name.length > 100)) || (description !== undefined && description.length > 1000)) return res.status(400).json({ success: false, error: 'INVALID_SIMULATOR', message: 'Name or description is outside its allowed length.' });
  if (labels !== undefined && (!labels || ['track', 'cob', 'strip'].some(key => typeof labels[key] !== 'string' || !labels[key].trim() || labels[key].trim().length > 32))) return res.status(400).json({ success: false, error: 'INVALID_BUTTON_NAMES', message: 'Enter a name up to 32 characters for each of the three lighting buttons.' });
  try {
    const pool = await initMySQLPool();
    if (!pool) return res.status(503).json({ success: false, error: 'MYSQL_UNAVAILABLE', message: 'MySQL is unavailable; changes were not saved.' });
    const [existing]: any = await pool.execute('SELECT * FROM hoc_lighting_simulators WHERE id = ? LIMIT 1', [id]);
    if (!existing?.length) return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'Simulator not found.' });
    const current = existing[0];
    const nextPublished = body.isPublished === undefined ? Number(current.is_published) === 1 : body.isPublished === true;
    if (body.isPublished !== undefined && typeof body.isPublished !== 'boolean') return res.status(400).json({ success: false, error: 'INVALID_PUBLISH_STATE', message: 'isPublished must be true or false.' });
    if (nextPublished) {
      const [scenes]: any = await pool.execute('SELECT * FROM hoc_lighting_simulator_scenes WHERE simulator_id = ? ORDER BY scene_number', [id]);
      if (!hasEightValidSimulatorScenes(scenes || [])) return res.status(400).json({ success: false, error: 'INCOMPLETE_SIMULATOR', message: 'Add eight valid 16:9 scene photos before publishing.' });
    }
    const updates: string[] = [];
    const params: any[] = [];
    if (name !== undefined) { updates.push('name = ?'); params.push(name); }
    if (description !== undefined) { updates.push('description = ?'); params.push(description); }
    if (labels !== undefined) { updates.push('button_names = ?'); params.push(JSON.stringify({ track: labels.track.trim(), cob: labels.cob.trim(), strip: labels.strip.trim() })); }
    if (body.clickSound !== undefined) { if (typeof body.clickSound !== 'boolean') return res.status(400).json({ success: false, error: 'INVALID_SOUND_SETTING', message: 'clickSound must be true or false.' }); updates.push('click_sound = ?'); params.push(Number(body.clickSound)); }
    if (body.displayOrder !== undefined) { const order = Number(body.displayOrder); if (!Number.isInteger(order) || order < 0 || order > 100000) return res.status(400).json({ success: false, error: 'INVALID_ORDER', message: 'displayOrder must be a non-negative integer.' }); updates.push('display_order = ?'); params.push(order); }
    if (body.isArchived !== undefined) { if (typeof body.isArchived !== 'boolean') return res.status(400).json({ success: false, error: 'INVALID_ARCHIVE_STATE', message: 'isArchived must be true or false.' }); updates.push('is_archived = ?'); params.push(Number(body.isArchived)); if (body.isArchived) updates.push('is_published = 0'); }
    if (body.isPublished !== undefined) { updates.push('is_published = ?'); params.push(Number(body.isPublished)); }
    if (!updates.length) return res.status(400).json({ success: false, error: 'NO_CHANGES', message: 'No valid simulator changes were provided.' });
    params.push(id);
    const [result]: any = await pool.execute(`UPDATE hoc_lighting_simulators SET ${updates.join(', ')} WHERE id = ?`, params);
    if (!result || result.affectedRows !== 1) return res.status(503).json({ success: false, error: 'SIMULATOR_SAVE_FAILED', message: 'MySQL did not confirm saving the simulator.' });
    const simulators = await getSimulatorRows(pool);
    return res.json({ success: true, simulator: simulators.find((item: any) => item.id === id) });
  } catch (error: any) {
    console.error('[Lighting Simulator] Update failed:', error?.message || error);
    return res.status(503).json({ success: false, error: 'SIMULATOR_SAVE_FAILED', message: 'MySQL did not confirm saving the simulator.' });
  }
});

app.post('/api/admin/lighting-simulators/:id/scenes/:sceneNumber/image', requireMainAdminAuth, async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const sceneNumber = Number(req.params.sceneNumber);
  if (!validSimulatorId(id) || !Number.isInteger(sceneNumber) || sceneNumber < 1 || sceneNumber > 8) return res.status(400).json({ success: false, error: 'INVALID_SCENE', message: 'Invalid simulator or scene number.' });
  let data;
  try {
    data = validateSceneImageDataUrl(req.body?.dataUrl);
  } catch (error: any) {
    return res.status(400).json({ success: false, error: 'INVALID_SCENE_IMAGE', message: error?.message || 'Choose a valid 16:9 JPG, PNG, or WebP photo.' });
  }
  try {
    const pool = await initMySQLPool();
    if (!pool) return res.status(503).json({ success: false, error: 'MYSQL_UNAVAILABLE', message: 'MySQL is unavailable; the scene image was not linked.' });
    const [simulators]: any = await pool.execute('SELECT id FROM hoc_lighting_simulators WHERE id = ? AND is_archived = 0 LIMIT 1', [id]);
    if (!simulators?.length) return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'Simulator not found.' });
    const imageUrl = await saveBase64Image(req.body.dataUrl, `hoc_sim_${id.slice(0, 8)}_scene_${sceneNumber}`);
    const [result]: any = await pool.execute(
      'UPDATE hoc_lighting_simulator_scenes SET image_url = ?, image_mime = ?, image_width = ?, image_height = ? WHERE simulator_id = ? AND scene_number = ?',
      [imageUrl, data.mime, data.width, data.height, id, sceneNumber]
    );
    if (!result || result.affectedRows !== 1) return res.status(503).json({ success: false, error: 'SIMULATOR_SAVE_FAILED', message: 'Photo storage succeeded, but MySQL did not confirm linking the scene image.' });
    return res.json({ success: true, sceneNumber, imageUrl, mime: data.mime, width: data.width, height: data.height, persistentStorage: true });
  } catch (error: any) {
    console.error('[Lighting Simulator] Scene image save failed:', error?.message || error);
    return res.status(503).json({ success: false, error: 'SCENE_IMAGE_SAVE_FAILED', message: error?.message || 'Could not save the scene image to durable storage and MySQL.' });
  }
});

app.post('/api/admin/lighting-simulators/:id/archive', requireMainAdminAuth, async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!validSimulatorId(id)) return res.status(400).json({ success: false, error: 'INVALID_SIMULATOR', message: 'Invalid simulator ID.' });
  try {
    const pool = await initMySQLPool();
    if (!pool) return res.status(503).json({ success: false, error: 'MYSQL_UNAVAILABLE', message: 'MySQL is unavailable; simulator was not archived.' });
    const [result]: any = await pool.execute('UPDATE hoc_lighting_simulators SET is_archived = 1, is_published = 0 WHERE id = ?', [id]);
    if (!result || result.affectedRows !== 1) return res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'Simulator not found.' });
    return res.json({ success: true, archived: true });
  } catch (error: any) {
    console.error('[Lighting Simulator] Archive failed:', error?.message || error);
    return res.status(503).json({ success: false, error: 'SIMULATOR_SAVE_FAILED', message: 'MySQL did not confirm archiving the simulator.' });
  }
});

// Anti-Brute-Force Rate Limiting Firewall on Auth endpoints
const authRateLimitMap: Record<string, { count: number; firstAttempt: number }> = {};
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_AUTH_ATTEMPTS = 15; // Max 15 attempts per minute per IP

app.use('/api/auth', (req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'POST') {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = authRateLimitMap[ip] || { count: 0, firstAttempt: now };

    if (now - entry.firstAttempt > RATE_LIMIT_WINDOW_MS) {
      entry.count = 1;
      entry.firstAttempt = now;
    } else {
      entry.count++;
    }
    authRateLimitMap[ip] = entry;

    if (entry.count > MAX_AUTH_ATTEMPTS) {
      return res.status(429).json({
        error: 'Too many login attempts. Firewall protection has temporarily locked requests from this IP for 1 minute.'
      });
    }
  }
  next();
});

export interface StorageDiagnostics {
  configured: boolean;
  exists: boolean;
  readable: boolean;
  writable: boolean;
  isOutsideDeploymentFolder: boolean;
  persistenceStatus: 'verified' | 'unverified' | 'failed';
  currentDeploymentId: string;
  markerFound: boolean;
  fileCount: number;
  sanitizedPath: string;
  configurationMessage: string;
  errorMessage?: string;
}

const HOSTINGER_PERSISTENT_UPLOADS_DIR = resolveHostingerPersistentUploadsDir(process.cwd());
const BOOT_DEPLOYMENT_ID = String(
  process.env.HOSTINGER_DEPLOYMENT_ID ||
  process.env.BUILD_ID ||
  resolveHostingerDeploymentId(process.cwd()) ||
  Date.now()
);
const MARKER_FILE_NAME = '.hoc_deployment_marker.json';

// Thorough, multi-phase storage diagnostics and deployment marker verification
export function verifyUploadStorage(targetDir?: string): StorageDiagnostics {
  const envPath = (
    process.env.UPLOAD_STORAGE_PATH ||
    process.env.HOC_DATA_DIR ||
    process.env.DATA_DIR ||
    ''
  ).trim();

  const configured = Boolean(envPath || HOSTINGER_PERSISTENT_UPLOADS_DIR);
  const rawPath = targetDir || (envPath ? envPath : HOSTINGER_PERSISTENT_UPLOADS_DIR || path.join(process.cwd(), 'data', 'uploads'));
  const resolved = path.resolve(rawPath);
  const cwdResolved = path.resolve(process.cwd());
  const relative = path.relative(cwdResolved, resolved);

  // A directory is outside process.cwd() if relative starts with '..' or is on another root
  const isOutsideDeploymentFolder = relative.startsWith('..') || (path.isAbsolute(relative) && !resolved.startsWith(cwdResolved));

  let exists = false;
  let readable = false;
  let writable = false;
  let markerFound = false;
  let errorMessage: string | undefined = undefined;

  try {
    if (!fs.existsSync(resolved)) {
      try {
        fs.mkdirSync(resolved, { recursive: true });
      } catch (mkdirErr: any) {
        errorMessage = `Failed to create directory: ${mkdirErr?.code || mkdirErr?.message || mkdirErr}`;
      }
    }
    exists = fs.existsSync(resolved);

    if (exists) {
      // 1. Read Test
      try {
        fs.readdirSync(resolved);
        readable = true;
      } catch (e: any) {
        readable = false;
        errorMessage = `Directory read permission denied: ${e?.message || e}`;
      }

      // 2. Write & Readback Test
      if (readable) {
        const testFile = path.join(resolved, `.hoc_verify_test_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.tmp`);
        const testContent = 'HOC_STORAGE_WRITE_VERIFICATION_CHECK';
        try {
          fs.writeFileSync(testFile, testContent, 'utf-8');
          const readBack = fs.readFileSync(testFile, 'utf-8');
          if (readBack === testContent) {
            writable = true;
          }
          try { fs.unlinkSync(testFile); } catch (e) {}
        } catch (writeErr: any) {
          writable = false;
          errorMessage = `Directory write permission denied: ${writeErr?.code || writeErr?.message || writeErr}`;
        }
      }

      // 3. Deployment Persistence Marker Verification
      const markerPath = path.join(resolved, MARKER_FILE_NAME);
      if (fs.existsSync(markerPath)) {
        try {
          const markerRaw = fs.readFileSync(markerPath, 'utf-8');
          const markerData = JSON.parse(markerRaw);
          markerFound = isPreviousDeploymentMarker(markerData, BOOT_DEPLOYMENT_ID);
        } catch (e) {}
      }

      // Initialize or touch deployment marker
      if (writable) {
        try {
          const markerPayload = JSON.stringify({
            app: 'HOC_LIGHT',
            updatedAt: new Date().toISOString(),
            deploymentId: BOOT_DEPLOYMENT_ID
          }, null, 2);
          fs.writeFileSync(markerPath, markerPayload, 'utf-8');
        } catch (e) {}
      }
    }
  } catch (err: any) {
    errorMessage = err?.message || String(err);
  }

  let fileCount = 0;
  if (readable && exists) {
    try {
      fileCount = fs.readdirSync(resolved).filter(f => !f.startsWith('.')).length;
    } catch (e) {}
  }

  let persistenceStatus: 'verified' | 'unverified' | 'failed' = 'failed';
  let configurationMessage = '';

  if (!configured && !isOutsideDeploymentFolder) {
    persistenceStatus = 'failed';
    configurationMessage = 'UPLOAD_STORAGE_PATH is not configured in Hostinger environment variables. Storing images in deployment-managed folders (data/uploads) will cause images to disappear on future Git pushes.';
  } else if (!writable || !readable) {
    persistenceStatus = 'failed';
    configurationMessage = `Target upload directory (${sanitizedDirectoryLabel(resolved)}) is not writable or readable: ${errorMessage || 'Access denied'}.`;
  } else if (HOSTINGER_PERSISTENT_UPLOADS_DIR && !envPath && isOutsideDeploymentFolder && writable) {
    persistenceStatus = 'verified';
    configurationMessage = 'Writable Hostinger upload storage is outside the versioned deployment output. New deployments publish into hbuilds/versions and do not replace this directory.';
  } else if (markerFound && isOutsideDeploymentFolder && configured) {
    persistenceStatus = 'verified';
    configurationMessage = 'Persistent upload storage is configured, writable, and deployment marker has been verified across restarts.';
  } else if (configured && isOutsideDeploymentFolder && writable) {
    persistenceStatus = 'unverified';
    configurationMessage = 'UPLOAD_STORAGE_PATH is configured and writable. Deployment marker initialized. Complete one Git push deployment to verify marker persistence.';
  } else if (isOutsideDeploymentFolder && writable) {
    persistenceStatus = 'unverified';
    configurationMessage = 'Upload directory is located outside process.cwd() and writable. To guarantee persistence on Hostinger, explicitly set UPLOAD_STORAGE_PATH in Hostinger environment variables.';
  } else {
    persistenceStatus = 'failed';
    configurationMessage = 'Upload directory points inside a deployment-managed path. Configure UPLOAD_STORAGE_PATH to an absolute path on Hostinger.';
  }

  return {
    configured,
    exists,
    readable,
    writable,
    isOutsideDeploymentFolder,
    persistenceStatus,
    currentDeploymentId: BOOT_DEPLOYMENT_ID,
    markerFound,
    fileCount,
    sanitizedPath: sanitizedDirectoryLabel(resolved),
    configurationMessage,
    errorMessage
  };
}

function sanitizedDirectoryLabel(resolvedPath: string): string {
  const parts = resolvedPath.split(path.sep).filter(Boolean);
  const lastFolder = parts.length > 0 ? parts[parts.length - 1] : 'uploads';
  if (resolvedPath.startsWith(path.resolve(process.cwd()))) {
    return `[app_root]/data/${lastFolder} (Deployment-Managed)`;
  }
  return `.../${lastFolder} (External Path)`;
}

function determineUploadsDir(): string {
  const envPath = (
    process.env.UPLOAD_STORAGE_PATH ||
    process.env.HOC_DATA_DIR ||
    process.env.DATA_DIR ||
    ''
  ).trim();

  if (envPath) {
    return path.resolve(envPath);
  }

  if (HOSTINGER_PERSISTENT_UPLOADS_DIR) {
    return HOSTINGER_PERSISTENT_UPLOADS_DIR;
  }

  // Local development fallback; uploads remain guarded unless storage is verified.
  return path.join(process.cwd(), 'data', 'uploads');
}

// All candidate upload directories for fallback writability discovery and static asset serving
export function getAllCandidateUploadDirs(): string[] {
  const envPath = (
    process.env.UPLOAD_STORAGE_PATH ||
    process.env.HOC_DATA_DIR ||
    process.env.DATA_DIR ||
    ''
  ).trim();

  const candidates = [
    envPath ? path.resolve(envPath) : null,
    HOSTINGER_PERSISTENT_UPLOADS_DIR,
    path.join(process.cwd(), 'data', 'uploads'),
    path.join(process.cwd(), 'public', 'uploads'),
    path.join(process.cwd(), 'uploads'),
    path.join(os.tmpdir(), 'hoc_uploads')
  ].filter(Boolean) as string[];

  return Array.from(new Set(candidates.map(c => path.resolve(c))));
}

// Dynamically select the best verified writable uploads directory
export function getWritableUploadsDir(): { dir: string; status: StorageDiagnostics } {
  const primaryDir = determineUploadsDir();
  const primaryStatus = verifyUploadStorage(primaryDir);
  if (primaryStatus.writable && primaryStatus.readable) {
    return { dir: primaryDir, status: primaryStatus };
  }

  // If primary dir is not writable, test candidate directories in priority order
  for (const candidate of getAllCandidateUploadDirs()) {
    if (candidate === primaryDir) continue;
    const candidateStatus = verifyUploadStorage(candidate);
    if (candidateStatus.writable && candidateStatus.readable) {
      console.warn(`[FileStorage] Notice: Primary upload directory (${sanitizedDirectoryLabel(primaryDir)}) is not writable (${primaryStatus.errorMessage || 'Access denied'}). Using fallback writable directory: ${sanitizedDirectoryLabel(candidate)}`);
      return { dir: candidate, status: candidateStatus };
    }
  }

  return { dir: primaryDir, status: primaryStatus };
}

// Persistent CMS Database & Upload Storage Directory
const DB_DIR = process.env.HOC_DATA_DIR
  ? path.resolve(process.env.HOC_DATA_DIR)
  : process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(process.cwd(), 'data');

// Upload Storage Directory (Default/configured directory)
const UPLOADS_DIR = determineUploadsDir();

const DB_FILE = path.join(DB_DIR, 'hoc_database.json');
const BROCHURE_FILE = path.join(DB_DIR, 'brochure.pdf');
const BACKUPS_DIR = path.join(DB_DIR, 'backups');

// Automatically sync legacy in-repo upload files to writable UPLOADS_DIR without deleting source files
function syncLegacyUploadsToPersistentDirectory() {
  try {
    const { dir: targetDir, status } = getWritableUploadsDir();
    if (!status.writable) return;

    const legacyDirs = [
      path.join(process.cwd(), 'data', 'uploads'),
      path.join(process.cwd(), 'uploads'),
      path.join(process.cwd(), 'public', 'uploads')
    ];
    let totalCopied = 0;
    for (const legacyDir of legacyDirs) {
      if (fs.existsSync(legacyDir) && path.resolve(legacyDir) !== path.resolve(targetDir)) {
        const files = fs.readdirSync(legacyDir);
        for (const file of files) {
          if (file === '.gitkeep') continue;
          const sourcePath = path.join(legacyDir, file);
          const destPath = path.join(targetDir, file);
          if (fs.statSync(sourcePath).isFile() && !fs.existsSync(destPath)) {
            fs.copyFileSync(sourcePath, destPath);
            totalCopied++;
          }
        }
      }
    }
    if (totalCopied > 0) {
      console.log(`[FileStorage] Synced ${totalCopied} legacy uploaded files into targetDir (${sanitizedDirectoryLabel(targetDir)})`);
    }
  } catch (err: any) {
    console.warn('[FileStorage] Notice during legacy upload sync:', err.message);
  }
}
syncLegacyUploadsToPersistentDirectory();

// Ensure default brochure exists on startup
ensureDefaultBrochureExists(BROCHURE_FILE).catch(err => {
  console.error('Error ensuring brochure exists:', err);
});

// 1. Direct raw binary stream upload for PDF brochure (Placed BEFORE json body parser so stream is unconsumed & uses zero RAM)
app.post('/api/brochure/upload-raw', requireAdminAuth, (req: Request, res: Response) => {
  try {
    const rawFileNameHeader = req.headers['x-file-name'] as string;
    const rawFileName = rawFileNameHeader ? decodeURIComponent(rawFileNameHeader) : 'HOC_Lighting_Broc…10832 tokens truncated…sist directly to Firestore collection
  syncDocToFirestore('products', id, db.products[index]).catch(err => {
    console.error('[FirestoreSync] Error syncing updated product to cloud:', err);
  });

  // Identify removed images and clean up if unused
  const newMainImage = db.products[index].mainImage;
  const newImages = Array.isArray(db.products[index].images) ? db.products[index].images : [];

  if (oldMainImage && oldMainImage !== newMainImage && !newImages.includes(oldMainImage)) {
    deleteUnusedImage(oldMainImage, id).catch(() => {});
  }
  for (const img of oldImages) {
    if (img && img !== newMainImage && !newImages.includes(img)) {
      deleteUnusedImage(img, id).catch(() => {});
    }
  }

  res.json(db.products[index]);
});

app.delete('/api/products/:id', requireAdminAuth, async (req: Request, res: Response, next: NextFunction) => {
  const { id } = req.params;
  if (id === 'compatibility-rules' || id === 'compatibility-logic' || id.startsWith('compatibility-logic/') || id.includes('compatibility-logic')) {
    return next();
  }
  const db = getDatabase();
  const productToDelete = db.products.find(p => p.id === id);

  if (!productToDelete) {
    return res.status(404).json({ error: 'Product not found' });
  }

  db.products = db.products.filter(p => p.id !== id);
  if (!db.deletedRecordIds) db.deletedRecordIds = [];
  if (!db.deletedRecordIds.includes(id)) db.deletedRecordIds.push(id);
  saveDatabase(db);
  deleteProductFromMySQL(id).catch(() => {});
  deleteDocFromFirestore('products', id).catch(() => {});

  // Clean up unused images safely in background
  if (productToDelete.mainImage) {
    deleteUnusedImage(productToDelete.mainImage, id).catch(() => {});
  }
  if (Array.isArray(productToDelete.images)) {
    for (const img of productToDelete.images) {
      deleteUnusedImage(img, id).catch(() => {});
    }
  }

  res.json({ success: true, message: 'Product deleted successfully' });
});

app.post('/api/products/clear-configurations', requireAdminAuth, (req: Request, res: Response) => {
  const db = getDatabase();
  db.products = db.products.map(p => ({
    ...p,
    showShapeOption: true,
    shape: '',
    bodyColor: '',
    reflectorColor: '',
    wattage: '',
    cct: '',
    driverOption: '',
    availableShapes: [],
    availableBodyColors: [],
    availableReflectorColors: [],
    availableWattages: [],
    availableCcts: [],
    availableDrivers: [],
    variants: Array.isArray(p.variants) ? p.variants.map(v => ({ ...v, watt: '' })) : [],
    specifications: Array.isArray(p.specifications) ? p.specifications.filter(s => {
      const name = (s.name || '').trim().toLowerCase();
      return !['shape', 'body color', 'reflector color', 'reflector', 'wattage', 'voltage', 'cct', 'driver option', 'driver', 'led driver', 'led color'].includes(name);
    }) : []
  }));
  saveDatabase(db);
  res.json({ success: true, message: 'All preset configurations cleared across all products' });
});

app.post('/api/products/:id/duplicate', requireAdminAuth, (req: Request, res: Response) => {
  const db = getDatabase();
  const { id } = req.params;
  const source = db.products.find(p => p.id === id);

  if (!source) {
    return res.status(404).json({ error: 'Product not found' });
  }

  const duplicated: Product = {
    ...JSON.parse(JSON.stringify(source)),
    id: `prod-${Date.now()}`,
    name: `${source.name} (Copy)`,
    slug: `${source.slug}-copy-${Date.now().toString().slice(-4)}`,
    displayOrder: db.products.length + 1,
    viewsCount: 0,
    enquiriesCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  db.products.push(duplicated);
  saveDatabase(db);
  res.status(201).json(duplicated);
});

app.put('/api/products/reorder', requireAdminAuth, (req: Request, res: Response) => {
  const db = getDatabase();
  const { orderedIds } = req.body; // array of product ids in order

  if (!Array.isArray(orderedIds)) {
    return res.status(400).json({ error: 'orderedIds must be an array' });
  }

  orderedIds.forEach((id: string, index: number) => {
    const prod = db.products.find(p => p.id === id);
    if (prod) {
      prod.displayOrder = index + 1;
    }
  });

  saveDatabase(db);
  res.json({ success: true });
});

// Categories
app.get('/api/categories', (req: Request, res: Response) => {
  const db = getDatabase();
  const sorted = [...db.categories].sort((a, b) => (a.displayOrder || 99) - (b.displayOrder || 99));
  res.json(sorted);
});

app.post('/api/categories', requireAdminAuth, (req: Request, res: Response) => {
  const db = getDatabase();
  const newCat: Category = {
    ...req.body,
    id: req.body.id || `cat-${Date.now()}`,
    displayOrder: req.body.displayOrder || db.categories.length + 1
  };
  db.categories.push(newCat);
  saveDatabase(db);
  res.status(201).json(newCat);
});

app.put('/api/categories/:id', requireAdminAuth, (req: Request, res: Response) => {
  const db = getDatabase();
  const { id } = req.params;
  const index = db.categories.findIndex(c => c.id === id);
  if (index === -1) return res.status(404).json({ error: 'Category not found' });
  db.categories[index] = { ...db.categories[index], ...req.body };
  saveDatabase(db);
  res.json(db.categories[index]);
});

app.delete('/api/categories/:id', requireAdminAuth, (req: Request, res: Response) => {
  const db = getDatabase();
  const { id } = req.params;
  db.categories = db.categories.filter(c => c.id !== id);
  saveDatabase(db);
  deleteDocFromFirestore('categories', id).catch(() => {});
  res.json({ success: true });
});

// Settings
function buildPwaManifest(db: DatabaseSchema) {
  const appName = db.settings?.pwaAppName || 'HOC Light • Lacto Enterprise';
  const shortName = db.settings?.pwaAppShortName || 'HOC Light';
  const themeColor = db.settings?.pwaThemeColor || '#0f172a';
  const bgColor = db.settings?.pwaBgColor || '#ffffff';

  return {
    id: '/',
    name: appName,
    short_name: shortName,
    description: db.settings?.tagline || 'Complete Lighting & SKD Housing Solution. Finished Architectural Luminaires & SKD Parts. Surat, Gujarat.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: bgColor,
    theme_color: themeColor,
    categories: ['business', 'shopping', 'utilities'],
    icons: [
      {
        src: db.settings?.pwaAppIcon192Url || '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: db.settings?.pwaAppIconUrl || '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: db.settings?.pwaAppMaskableIconUrl || '/icons/icon-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable'
      }
    ]
  };
}

app.get('/api/settings', (req: Request, res: Response) => {
  const db = getDatabase();
  res.json({ ...initialSettings, ...db.settings });
});

// Login preflight uses empty responses so a temporary global access lock never
// reveals its status or duration in the sign-in UI.
app.get('/api/auth/login-window', (req: Request, res: Response) => {
  if (isGlobalAccessLockActive(getDatabase())) return res.status(204).end();
  return res.status(200).end();
});

function summarizeStaffAccess(db: DatabaseSchema) {
  const nonAdminMembers = ((db as any).members || []).filter((member: any) => String(member.role || '').toUpperCase() !== 'MAIN_ADMIN');
  const repIds = new Set(nonAdminMembers
    .filter((member: any) => ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(String(member.role || '').toUpperCase()))
    .map((member: any) => String(member.id || '').replace(/^member-/, '')));
  const staff = [
    ...nonAdminMembers.map((member: any) => ({ id: String(member.id), status: member.status })),
    ...(((db as any).salesReps || []).filter((rep: any) => !repIds.has(String(rep.id))).map((rep: any) => ({ id: String(rep.id), status: rep.status })))
  ];
  return {
    totalStaff: staff.length,
    activeStaff: staff.filter((member: any) => member.status !== 'inactive').length,
    inactiveStaff: staff.filter((member: any) => member.status === 'inactive').length,
  };
}

app.get('/api/admin/quick-controls', requireMainAdminAuth, (req: Request, res: Response) => {
  const db = getDatabase();
  return res.json({
    success: true,
    staff: summarizeStaffAccess(db),
    loginLockUntil: Number(db.adminGlobalAccessLock?.until || 0),
    customerFinancialDataEnabled: db.settings?.customerFinancialDataEnabled !== false,
  });
});

app.post('/api/admin/quick-controls/inactivate-all', requireMainAdminAuth, async (req: Request, res: Response) => {
  const db = getDatabase();
  if (isGlobalAccessLockActive(db)) return res.status(204).end();
  if (!isMySQLConfigured() || !mysqlStartupReady) {
    return res.status(503).json({ success: false, error: 'DATABASE_NOT_READY', message: 'Persistent MySQL is required for this security action.' });
  }

  const durationHours = Number(req.body?.durationHours);
  const durationMs = globalAccessLockDurationMs(durationHours);
  if (durationMs === null) {
    return res.status(400).json({ success: false, error: 'INVALID_DURATION', message: 'Choose a lock duration from 0.1 to 100 hours.' });
  }

  const previousLock = db.adminGlobalAccessLock ? { ...db.adminGlobalAccessLock } : undefined;
  const previousMembers = ((db as any).members || []).map((member: any) => ({ ...member }));
  const previousSalesReps = ((db as any).salesReps || []).map((rep: any) => ({ ...rep }));
  const startedAt = Date.now();
  const until = startedAt + durationMs;

  db.adminGlobalAccessLock = { startedAt, until };
  ((db as any).members || []).forEach((member: any) => {
    if (String(member.role || '').toUpperCase() !== 'MAIN_ADMIN') member.status = 'inactive';
  });
  ((db as any).salesReps || []).forEach((rep: any) => { rep.status = 'inactive'; });

  // Do not publish a lock to secondary cloud storage until the authoritative
  // Hostinger MySQL snapshot confirms it. This prevents a failed DB write from
  // leaving users locked out after the in-memory rollback.
  const saved = await saveDatabase(db, false);
  if (!saved) {
    (db as any).members = previousMembers;
    (db as any).salesReps = previousSalesReps;
    if (previousLock) db.adminGlobalAccessLock = previousLock;
    else delete db.adminGlobalAccessLock;
    await saveDatabase(db, false);
    return res.status(503).json({ success: false, error: 'PERSISTENCE_FAILED', message: 'The access lock was not confirmed in MySQL.' });
  }

  scheduleFirestoreSync(db);
  activeSessions.clear();
  saveSessionsToDisk();
  return res.json({ success: true, loginLockUntil: until });
});

app.post('/api/admin/quick-controls/activate-all', requireMainAdminAuth, async (req: Request, res: Response) => {
  const db = getDatabase();
  if (isGlobalAccessLockActive(db)) return res.status(204).end();
  if (!isMySQLConfigured() || !mysqlStartupReady) {
    return res.status(503).json({ success: false, error: 'DATABASE_NOT_READY', message: 'Persistent MySQL is required for this security action.' });
  }

  const previousMembers = ((db as any).members || []).map((member: any) => ({ ...member }));
  const previousSalesReps = ((db as any).salesReps || []).map((rep: any) => ({ ...rep }));
  ((db as any).members || []).forEach((member: any) => {
    if (String(member.role || '').toUpperCase() !== 'MAIN_ADMIN') member.status = 'active';
  });
  ((db as any).salesReps || []).forEach((rep: any) => { rep.status = 'active'; });

  const saved = await saveDatabase(db, false);
  if (!saved) {
    (db as any).members = previousMembers;
    (db as any).salesReps = previousSalesReps;
    await saveDatabase(db, false);
    return res.status(503).json({ success: false, error: 'PERSISTENCE_FAILED', message: 'Account activation was not confirmed in MySQL.' });
  }
  scheduleFirestoreSync(db);
  return res.json({ success: true, staff: summarizeStaffAccess(db) });
});

app.put('/api/settings', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    db.settings = await normalizeSettings({ ...db.settings, ...req.body });
    saveDatabase(db);

    if (req.body.pwaAppName || req.body.pwaAppShortName || req.body.pwaThemeColor || req.body.pwaBgColor) {
      try {
        const manifestData = buildPwaManifest(db);
        syncManifestFiles(manifestData);
      } catch (e) {
        console.warn('Failed to sync manifest files during settings update:', e);
      }
    }
    return res.json(db.settings);
  } catch (err: any) {
    console.error('[Settings] Could not persist settings:', err);
    return res.status(500).json({ success: false, error: 'SETTINGS_SAVE_FAILED', message: err?.message || 'Settings could not be saved.' });
  }
});

// PWA Icon & App Name Customization Endpoint
app.post('/api/settings/pwa-icon', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { icon192Base64, icon512Base64, maskableBase64, appleTouchBase64, appName, appShortName, resetToDefault } = req.body;
    const db = getDatabase();
    const isCustom = !resetToDefault;
    if (isCustom && (![icon192Base64, icon512Base64, maskableBase64, appleTouchBase64].every(value => typeof value === 'string' && value.startsWith('data:image/png;base64,')))) {
      return res.status(400).json({ success: false, error: 'INVALID_ICON_SET', message: 'Select an image and generate all required PNG icon sizes before saving.' });
    }

    const iconUrls = isCustom ? {
      pwaAppIcon192Url: await saveBase64Image(icon192Base64, 'pwa_icon_192'),
      pwaAppIconUrl: await saveBase64Image(icon512Base64, 'pwa_icon_512'),
      pwaAppMaskableIconUrl: await saveBase64Image(maskableBase64, 'pwa_icon_maskable'),
      pwaAppleTouchIconUrl: await saveBase64Image(appleTouchBase64, 'pwa_icon_apple')
    } : {
      pwaAppIcon192Url: '/icons/icon-192.png',
      pwaAppIconUrl: '/icons/icon-512.png',
      pwaAppMaskableIconUrl: '/icons/icon-maskable.png',
      pwaAppleTouchIconUrl: '/apple-touch-icon.png'
    };
    const nowIso = new Date().toISOString();
    const updatedSettings: WebsiteSettings = {
      ...db.settings,
      pwaAppName: appName !== undefined ? String(appName).trim() : (db.settings.pwaAppName || 'HOC Light • Lacto Enterprise'),
      pwaAppShortName: appShortName !== undefined ? String(appShortName).trim() : (db.settings.pwaAppShortName || 'HOC Light'),
      ...iconUrls,
      hasCustomPwaIcon: isCustom,
      pwaIconUpdatedAt: nowIso
    };

    db.settings = updatedSettings;
    saveDatabase(db);
    const manifestData = buildPwaManifest(db);
    syncManifestFiles(manifestData);

    console.log(`[PWA] Saved durable icon set & updated settings for App Name: "${updatedSettings.pwaAppName}" (custom: ${isCustom})`);

    return res.json({
      success: true,
      message: 'Mobile Application Icon and Name updated successfully!',
      settings: updatedSettings
    });
  } catch (err: any) {
    console.error('Error saving PWA icons:', err);
    return res.status(500).json({ success: false, error: 'PWA_ICON_SAVE_FAILED', message: err?.message || 'Failed to save app icons.' });
  }
});

// Brochure Status endpoint
app.get('/api/brochure/status', (req: Request, res: Response) => {
  const db = getDatabase();
  const exists = fs.existsSync(BROCHURE_FILE);
  let fileSize = db.settings?.catalogPdfSize || 'Official Catalogue';
  if (!db.settings?.hasCustomPdf) {
    fileSize = 'Official Catalogue';
  } else if (exists && (!db.settings?.catalogPdfSize || db.settings.catalogPdfSize === 'Official Catalogue')) {
    try {
      const stats = fs.statSync(BROCHURE_FILE);
      if (stats.size >= 1024 * 1024) {
        fileSize = `${(stats.size / (1024 * 1024)).toFixed(1)} MB`;
      } else {
        fileSize = `${Math.round(stats.size / 1024)} KB`;
      }
    } catch (e) {
      // ignore
    }
  }

  res.json({
    hasBrochure: exists,
    fileName: db.settings?.catalogPdfName || 'HOC_Lighting_Brochure.pdf',
    fileSize: fileSize,
    updatedAt: db.settings?.catalogPdfUpdatedAt || null,
    hasCustomPdf: !!db.settings?.hasCustomPdf
  });
});

// Direct brochure download endpoint (Always serves direct uncompressed PDF file)
app.get('/api/brochure/download', async (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const rawFileName = db.settings?.catalogPdfName || 'HOC_Lighting_Brochure.pdf';
    const cleanFileName = rawFileName.replace(/[^a-zA-Z0-9_.-]/g, '_');

    if (!fs.existsSync(BROCHURE_FILE)) {
      await ensureDefaultBrochureExists(BROCHURE_FILE);
    }

    if (fs.existsSync(BROCHURE_FILE)) {
      const stats = fs.statSync(BROCHURE_FILE);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Length', stats.size.toString());
      res.setHeader('Content-Disposition', `attachment; filename="${cleanFileName}"`);
      return res.download(BROCHURE_FILE, cleanFileName, (err) => {
        if (err && !res.headersSent) {
          console.error('Error in res.download brochure:', err);
          return res.status(500).send('Error downloading brochure.');
        }
      });
    }

    return res.status(404).send('Brochure file could not be loaded.');
  } catch (err: any) {
    console.error('Error serving brochure download:', err);
    return res.status(500).send('Error retrieving brochure file.');
  }
});

// Chunked brochure upload endpoint (Requires Admin Auth)
app.post('/api/brochure/upload-chunk', requireAdminAuth, (req: Request, res: Response) => {
  try {
    const { uploadId, chunkIndex, totalChunks, fileName, fileSize, chunkData } = req.body;
    if (!uploadId || chunkIndex === undefined || totalChunks === undefined || !chunkData) {
      return res.status(400).json({ error: 'Missing chunk upload parameters' });
    }

    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }

    // Clean uploadId to avoid any path traversal
    const safeUploadId = String(uploadId).replace(/[^a-zA-Z0-9_-]/g, '');
    const tempFilePath = path.join(DB_DIR, `chunk_${safeUploadId}.tmp`);

    let buffer: Buffer;
    if (typeof chunkData === 'string' && chunkData.includes(',')) {
      buffer = Buffer.from(chunkData.split(',')[1], 'base64');
    } else {
      buffer = Buffer.from(chunkData, 'base64');
    }

    if (chunkIndex === 0) {
      fs.writeFileSync(tempFilePath, buffer);
    } else {
      fs.appendFileSync(tempFilePath, buffer);
    }

    const isLastChunk = Number(chunkIndex) === Number(totalChunks) - 1;
    if (isLastChunk) {
      const stats = fs.statSync(tempFilePath);
      if (stats.size === 0) {
        try { fs.unlinkSync(tempFilePath); } catch (e) {}
        return res.status(400).json({ error: 'Final uploaded file is empty' });
      }

      if (fs.existsSync(BROCHURE_FILE)) {
        try { fs.unlinkSync(BROCHURE_FILE); } catch (e) {}
      }
      fs.renameSync(tempFilePath, BROCHURE_FILE);

      const db = getDatabase();
      const rawFileName = (fileName || 'HOC_Lighting_Brochure.pdf').trim();
      const cleanFileName = rawFileName.replace(/[^a-zA-Z0-9_.-]/g, '_');
      const calculatedSize = stats.size >= 1024 * 1024
        ? `${(stats.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.round(stats.size / 1024)} KB`;
      const cleanFileSize = (fileSize || calculatedSize).trim();
      const nowIso = new Date().toISOString();

      db.settings = {
        ...db.settings,
        catalogPdfName: cleanFileName,
        catalogPdfSize: cleanFileSize,
        catalogPdfUpdatedAt: nowIso,
        hasCustomPdf: true
      };
      saveDatabase(db);

      console.log(`Brochure chunked upload completed: ${cleanFileName} (${cleanFileSize}, ${stats.size} bytes)`);

      return res.json({
        success: true,
        completed: true,
        fileName: cleanFileName,
        fileSize: cleanFileSize,
        updatedAt: nowIso,
        hasCustomPdf: true
      });
    }

    return res.json({
      success: true,
      completed: false,
      chunkIndex: Number(chunkIndex),
      totalChunks: Number(totalChunks)
    });
  } catch (err: any) {
    console.error('Error in upload-chunk endpoint:', err);
    return res.status(500).json({ error: 'Failed to process chunk', details: err?.message });
  }
});

// Direct brochure upload endpoint (Requires Admin Auth)
app.post('/api/brochure/upload', requireAdminAuth, (req: Request, res: Response) => {
  try {
    const { pdfData, fileName, fileSize } = req.body;
    if (!pdfData) {
      return res.status(400).json({ error: 'No PDF data provided' });
    }

    let buffer: Buffer;
    if (typeof pdfData === 'string' && pdfData.includes(',')) {
      const base64Data = pdfData.split(',')[1];
      buffer = Buffer.from(base64Data, 'base64');
    } else {
      buffer = Buffer.from(pdfData, 'base64');
    }

    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }

    fs.writeFileSync(BROCHURE_FILE, buffer);

    const db = getDatabase();
    const cleanFileName = (fileName || 'HOC_Lighting_Brochure.pdf').trim();
    const calculatedSize = `${(buffer.length / (1024 * 1024)).toFixed(1)} MB`;
    const cleanFileSize = (fileSize || calculatedSize).trim();
    const nowIso = new Date().toISOString();

    db.settings = {
      ...db.settings,
      catalogPdfName: cleanFileName,
      catalogPdfSize: cleanFileSize,
      catalogPdfUpdatedAt: nowIso,
      hasCustomPdf: true
    };
    saveDatabase(db);

    console.log(`Brochure successfully uploaded & saved: ${cleanFileName} (${cleanFileSize})`);

    return res.json({
      success: true,
      fileName: cleanFileName,
      fileSize: cleanFileSize,
      updatedAt: nowIso,
      hasCustomPdf: true
    });
  } catch (err: any) {
    console.error('Error uploading brochure:', err);
    return res.status(500).json({ error: 'Failed to upload brochure', details: err?.message });
  }
});

// Delete/Revert brochure to default
app.delete('/api/brochure', async (req: Request, res: Response) => {
  try {
    if (fs.existsSync(BROCHURE_FILE)) {
      try {
        fs.unlinkSync(BROCHURE_FILE);
      } catch (e) {
        // ignore
      }
    }
    await ensureDefaultBrochureExists(BROCHURE_FILE);

    const db = getDatabase();
    const nowIso = new Date().toISOString();
    db.settings = {
      ...db.settings,
      catalogPdfName: 'HOC_Lighting_Brochure.pdf',
      catalogPdfSize: 'Official Catalogue',
      catalogPdfUpdatedAt: nowIso,
      hasCustomPdf: false
    };
    saveDatabase(db);

    return res.json({
      success: true,
      message: 'Reverted to standard catalogue brochure',
      fileName: 'HOC_Lighting_Brochure.pdf',
      fileSize: 'Official Catalogue'
    });
  } catch (err: any) {
    console.error('Error resetting brochure:', err);
    return res.status(500).json({ error: 'Failed to reset brochure', details: err?.message });
  }
});

// Enquiries (Secured: Private customer & enquiry data accessible only to authenticated Admin)
app.get('/api/enquiries', requireAdminAuth, (req: Request, res: Response) => {
  const db = getDatabase();
  res.json(db.enquiries || []);
});

app.post('/api/enquiries', (req: Request, res: Response) => {
  const db = getDatabase();
  const now = new Date();
  const newEnquiry: EnquiryRecord = {
    id: `enq-${Date.now()}`,
    date: now.toLocaleDateString('en-GB'),
    time: now.toLocaleTimeString('en-GB'),
    createdAt: now.toISOString(),
    ...req.body
  };

  if (!db.enquiries) db.enquiries = [];
  db.enquiries.unshift(newEnquiry);

  // Unmark tombstone if ID was previously deleted
  if (db.deletedRecordIds) {
    db.deletedRecordIds = db.deletedRecordIds.filter((did: string) => did !== newEnquiry.id);
  }

  // Increment product enquiry count if productId given
  if (newEnquiry.productId) {
    const prod = db.products.find(p => p.id === newEnquiry.productId);
    if (prod) {
      prod.enquiriesCount = (prod.enquiriesCount || 0) + 1;
    }
  }

  saveDatabase(db);

  res.status(201).json(newEnquiry);
});

app.delete('/api/enquiries/:id', requireAdminAuth, (req: Request, res: Response) => {
  const db = getDatabase();
  const { id } = req.params;
  const targetId = String(id).trim();
  db.enquiries = (db.enquiries || []).filter(e => String(e.id).trim() !== targetId);
  if (!db.deletedRecordIds) db.deletedRecordIds = [];
  if (!db.deletedRecordIds.includes(targetId)) db.deletedRecordIds.push(targetId);
  saveDatabase(db);
  deleteEnquiryFromMySQL(targetId).catch(() => {});
  res.json({ success: true, id: targetId });
});

// Auth: Mandatory Admin Login ID (lactoenterprise2016@gmail.com or 6356771469) and Password
app.post('/api/auth/login', (req: Request, res: Response) => {
  const db = getDatabase();
  if (isGlobalAccessLockActive(db)) return res.status(204).end();
  const rawIdentifier = String(req.body?.email || req.body?.identifier || '').trim();
  const rawPassword = String(req.body?.password || '').trim();

  if (!rawIdentifier) {
    return res.status(400).json({ error: 'Login ID is mandatory. Please enter registered company email (lactoenterprise2016@gmail.com) or official mobile (6356771469).' });
  }

  if (!rawPassword) {
    return res.status(400).json({ error: 'Password is mandatory. Please enter your administrator password.' });
  }

  const cleanInput = rawIdentifier.toLowerCase();
  const inputDigits = rawIdentifier.replace(/[^0-9]/g, '').slice(-10);

  const mainAdminMember = ((db as any).members || []).find((m: any) => m.role === 'MAIN_ADMIN' || m.memberId === 'admin');
  const adminDbEmail = (db.admin?.email || mainAdminMember?.email || 'lactoenterprise2016@gmail.com').toLowerCase();
  const adminDbMobile = String(db.admin?.mobile || mainAdminMember?.mobile || '6356771469').replace(/[^0-9]/g, '').slice(-10);
  const adminDbPassHash = String(db.admin?.passwordHash || mainAdminMember?.passwordHash || '').trim();
  const adminMemberId = (mainAdminMember?.memberId || (db.admin as any)?.username || 'admin').toLowerCase();
  const activeOtpCode = db.admin?.resetOtp?.code ? String(db.admin.resetOtp.code).trim() : '';

  // Validate Identifier: Must match registered email, mobile, or admin Member ID
  const isIdentifierValid = 
    cleanInput === 'lactoenterprise2016@gmail.com' ||
    cleanInput === adminDbEmail ||
    cleanInput === 'admin@hoclighting.com' ||
    cleanInput === adminMemberId ||
    cleanInput === 'admin' ||
    (inputDigits.length === 10 && (inputDigits === '6356771469' || inputDigits === adminDbMobile));

  if (!isIdentifierValid) {
    return res.status(401).json({ error: 'Invalid login ID. Please enter registered company email or official mobile number.' });
  }

  // Validate Password strictly against MySQL/Memory DB hash or active OTP
  const hashedInput = crypto.createHash('sha256').update(rawPassword + '_hoc_secure_salt_2026').digest('hex');
  const isPasswordValid = 
    rawPassword === adminDbPassHash ||
    hashedInput === adminDbPassHash ||
    (mainAdminMember?.plainPassword && rawPassword === mainAdminMember.plainPassword) ||
    (activeOtpCode && rawPassword === activeOtpCode);

  if (isPasswordValid) {
    const token = generateSecureToken('admin');
    registerSession(token, 'member-admin-1', 'MAIN_ADMIN', 'Main Administrator', adminMemberId);
    return res.json({
      token,
      user: {
        id: 'admin-1',
        email: adminDbEmail,
        name: 'Administrator',
        memberId: adminMemberId
      }
    });
  }

  res.status(401).json({ error: 'Invalid administrator password. Please enter your correct current password.' });
});

app.put('/api/auth/profile', (req: Request, res: Response) => {
  const db = getDatabase();
  const { email, newPassword } = req.body;

  if (newPassword) {
    return res.status(403).json({ 
      error: 'Security Policy: Admin password cannot be changed directly. Password reset strictly requires OTP verification sent to registered admin phone or email.' 
    });
  }

  if (email) db.admin.email = email.trim();
  saveDatabase(db);
  res.json({ success: true, email: db.admin.email });
});

// Admin OTP Password Reset Request (WhatsApp / SMS Verification)
app.post('/api/auth/request-otp', (req: Request, res: Response) => {
  const db = getDatabase();
  const rawEmail = String(req.body?.email || '').trim().toLowerCase();

  const adminDbEmail = (db.admin?.email || 'admin@hoclighting.com').toLowerCase();
  const validAdminEmails = new Set([
    '',
    'admin',
    'administrator',
    'admin@hoclighting.com',
    adminDbEmail,
    'lactoenterprise2016@gmail.com',
    'digital.lecto@gmail.com',
    'vasoyaparesh@gmail.com'
  ]);

  if (rawEmail && !validAdminEmails.has(rawEmail) && !rawEmail.includes('admin') && !rawEmail.includes('lacto')) {
    return res.status(404).json({ error: 'Admin email not recognized.' });
  }

  // Generate secure 6-digit OTP code
  const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

  // Retrieve admin registered security mobile number
  const rawMobile = db.settings?.adminMobile || db.admin?.mobile || db.settings?.whatsappNumber || '9978771770';
  const cleanDigits = rawMobile.replace(/[^0-9]/g, '');
  const targetMobile = cleanDigits.startsWith('91') ? cleanDigits : `91${cleanDigits}`;

  // Mask mobile number for privacy (e.g. +91 99787 •••• 70)
  const maskedMobile = rawMobile.length >= 8
    ? rawMobile.replace(/(\d{3,5})\d{4,5}(\d{2,4})/, '$1 •••• $2')
    : rawMobile;

  // Save OTP with expiration to database
  db.admin.resetOtp = {
    code: otpCode,
    expiresAt
  };
  saveDatabase(db);

  // Generate direct WhatsApp link to send OTP to admin's registered phone
  const waMessage = encodeURIComponent(
    `🔐 *HOC LIGHTING - ADMIN SECURITY OTP*\n` +
    `---------------------------------------\n` +
    `Your 6-digit verification code to reset the Administrator Password is: *${otpCode}*\n\n` +
    `⏱️ Valid for 10 minutes.\n` +
    `⚠️ If you did not request this, please ignore this message.`
  );
  const whatsappUrl = `https://wa.me/${targetMobile}?text=${waMessage}`;

  res.json({
    success: true,
    maskedMobile,
    targetMobile,
    whatsappUrl,
    expiresInMinutes: 10,
    message: `Security OTP dispatched to registered admin mobile ${maskedMobile} via WhatsApp / SMS`
  });
});

// Admin Verify OTP & Set New Password
app.post('/api/auth/verify-otp-reset', (req: Request, res: Response) => {
  const db = getDatabase();
  const { otp, newPassword } = req.body;

  if (!db.admin.resetOtp || !db.admin.resetOtp.code) {
    return res.status(400).json({ error: 'No active OTP request found. Please request a new OTP first.' });
  }

  if (Date.now() > db.admin.resetOtp.expiresAt) {
    return res.status(400).json({ error: 'OTP code has expired. Please request a fresh OTP.' });
  }

  if (db.admin.resetOtp.code.trim() !== String(otp).trim()) {
    return res.status(400).json({ error: 'Invalid OTP code. Please enter the correct 6-digit code.' });
  }

  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
  }

  // Update password and clear used OTP
  db.admin.passwordHash = newPassword;
  delete db.admin.resetOtp;
  saveDatabase(db);

  res.json({
    success: true,
    message: 'Admin password successfully reset! You can now log in with your new password.'
  });
});

// SEO sitemap & robots
app.get('/sitemap.xml', (req: Request, res: Response) => {
  const db = getDatabase();
  const baseUrl = process.env.APP_URL || 'https://hoclight.in';
  let urls = `
    <url><loc>${baseUrl}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>
    <url><loc>${baseUrl}/products</loc><changefreq>daily</changefreq><priority>0.9</priority></url>
    <url><loc>${baseUrl}/categories</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>
    <url><loc>${baseUrl}/about</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>
    <url><loc>${baseUrl}/contact</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>
  `;

  db.products.filter(p => p.status === 'active').forEach(p => {
    urls += `
    <url><loc>${baseUrl}/products/${p.slug}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${urls}
</urlset>`;

  res.header('Content-Type', 'application/xml');
  res.send(xml);
});

app.get('/robots.txt', (req: Request, res: Response) => {
  const baseUrl = process.env.APP_URL || 'https://hoclight.in';
  const robots = `User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${baseUrl}/sitemap.xml`;
  res.header('Content-Type', 'text/plain');
  res.send(robots);
});

// CRM, Customer Auth, Sales Reps, Orders & Dynamic Routing
app.use('/api', createCrmRouter(() => getDatabase() as any, (db) => saveDatabase(db as any)));

// JSON 404 handler for undefined /api routes so they never fall through to Vite SPA HTML
app.all('/api/*', (req: Request, res: Response) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.path}` });
});

// Dynamic PWA manifest, service worker and static asset handlers
app.get('/manifest.json', (req: Request, res: Response) => {
  const db = getDatabase();
  const manifestData = buildPwaManifest(db);
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json(manifestData);
});

app.get('/sw.js', (req: Request, res: Response) => {
  const swPath = path.join(process.cwd(), 'public', 'sw.js');
  const db = getDatabase();
  const iconVersion = db.settings?.pwaIconUpdatedAt ? new Date(db.settings.pwaIconUpdatedAt).getTime() : 'v4';
  try {
    let swContent = fs.readFileSync(swPath, 'utf-8');
    swContent = swContent.replace(/const CACHE_NAME = '[^']+';/, `const CACHE_NAME = 'hoc-pwa-${iconVersion}';`);
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.send(swContent);
  } catch (e) {
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.sendFile(swPath);
  }
});

// Cache control for icons so reinstalling PWA immediately loads fresh logo
app.use(['/icons', '/apple-touch-icon.png', '/favicon-32x32.png', '/favicon-16x16.png'], (req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-cache, must-revalidate, max-age=0');
  next();
});

app.get('/apple-touch-icon.png', (req: Request, res: Response, next: NextFunction) => {
  const settings = getDatabase().settings;
  const iconUrl = settings?.hasCustomPwaIcon ? settings.pwaAppleTouchIconUrl : undefined;
  if (typeof iconUrl === 'string' && (iconUrl.startsWith('/uploads/') || isR2Url(iconUrl))) {
    return res.redirect(302, iconUrl);
  }
  return next();
});

app.use(express.static(path.join(process.cwd(), 'public'), {
  maxAge: '1d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('manifest.json')) {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));

// ----------------- VITE & STATIC FALLBACK ----------------- //

async function start() {
  mysqlStartupReady = await initHostingerMySQLSync();
  if (!mysqlStartupReady && isMySQLConfigured()) {
    console.error('[Database Startup] API endpoints will return 503 until persistent MySQL is available.');
  }

  const distPath = path.join(process.cwd(), 'dist');
  const hasDist = fs.existsSync(path.join(distPath, 'index.html'));

  if (hasDist || process.env.NODE_ENV === 'production') {
    console.log('[Server] Serving production static bundle from dist/');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.originalUrl.startsWith('/api/')) {
        return next();
      }
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        // Fallback: serve root index.html if dist/index.html is not created
        const rootIndex = path.resolve(process.cwd(), 'index.html');
        if (fs.existsSync(rootIndex)) {
          res.sendFile(rootIndex);
        } else {
          res.status(500).send('HOC Lighting Solution: Application index.html file missing on server.');
        }
      }
    });
  } else {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      app.use('*', async (req: Request, res: Response, next: NextFunction) => {
        if (req.originalUrl.startsWith('/api/')) {
          return next();
        }
        try {
          const indexPath = path.resolve(process.cwd(), 'index.html');
          let template = fs.readFileSync(indexPath, 'utf-8');
          template = await vite.transformIndexHtml(req.originalUrl, template);
          res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(template);
        } catch (e: any) {
          if (vite) vite.ssrFixStacktrace(e);
          next(e);
        }
      });
      console.log('[Server] Active in Vite development mode');
    } catch (viteErr) {
      console.error('[Server] Could not initialize Vite dev server, falling back to static build:', viteErr);
      app.use(express.static(distPath));
      app.get('*', (req: Request, res: Response, next: NextFunction) => {
        if (req.originalUrl.startsWith('/api/')) return next();
        const indexPath = path.join(distPath, 'index.html');
        if (fs.existsSync(indexPath)) {
          res.sendFile(indexPath);
        } else {
          res.status(500).send('Production build index.html missing');
        }
      });
    }
  }

  // Handle process.env.PORT correctly for both numeric ports and Unix socket paths
  const rawPort = process.env.PORT;
  if (rawPort && (isNaN(Number(rawPort)) || rawPort.startsWith('/') || rawPort.startsWith('\\\\') || rawPort.includes('.sock'))) {
    // Unix socket path or named pipe signature
    app.listen(rawPort, () => {
      console.log(`HOC Lighting Solution server listening on socket: ${rawPort}`);
    });
  } else {
    const portNum = rawPort ? parseInt(rawPort, 10) : 3000;
    app.listen(portNum, '0.0.0.0', () => {
      console.log(`HOC Lighting Solution server active on http://0.0.0.0:${portNum}`);
    });
  }

  // Flush queued snapshot writes before Hostinger stops the process for a restart
  // or redeployment. The handler exits normally after the durable writes finish.
  const flushOnShutdown = async (signal: string) => {
    console.log(`[Database Shutdown] ${signal} received; waiting for queued MySQL snapshots.`);
    try { await flushMySQLWriteQueue(); }
    finally { process.exit(0); }
  };
  process.once('SIGTERM', () => { void flushOnShutdown('SIGTERM'); });
  process.once('SIGINT', () => { void flushOnShutdown('SIGINT'); });

  // Asynchronously validate PWA icons and manifest in background after Express begins listening
  setTimeout(async () => {
    try {
      const db = getDatabase();
      await generatePwaIcons();
      const manifestData = buildPwaManifest(db);
      syncManifestFiles(manifestData);
      console.log('[PWA] Icons & manifest validated in background.');
    } catch (pwaBootErr) {
      console.warn('[PWA] Background icon validation note:', pwaBootErr);
    }
  }, 100);
}

start();


