import { issueGeneratedPiReceipt } from './server/generatedPiReceipt';
import { createRevisionJsonCache } from './server/revisionJsonCache';
import { createIsolatedSnapshotView } from './server/isolatedSnapshotView';
import { getOperationalThumbnail, thumbnailFromDataUrl } from './server/operationalThumbnail';
import { STAGE_PHOTO_ERROR } from './src/utils/stagePhotoDimensions';
import { getStagePhotoDimensions, isValidStagePhotoUpload } from './server/stagePhotoUpload';
import { createOrdersSqlMutationPreflight } from './server/orderMutationPreflight';
import { onAccountPermissionsChanged, onSessionRevoked, sessionRepository, sessionTokenHash } from './server/sessionStore';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import os from 'os';
import { AsyncLocalStorage } from 'async_hooks';
import { createServer as createViteServer } from 'vite';
import { initialSettings } from './src/data/catalogueData';

import { Product, Category, WebsiteSettings, EnquiryRecord, CustomerReview } from './src/types';
import { createCrmRouter, authenticateToken, ensureCrmDataInitialized, registerSession, generateSecureToken, isGlobalAccessLockActive, globalAccessLockDurationMs, revokeStaffSessions } from './server/crmServer';

import { recordAuthRequest, type AuthRateLimitEntry } from './server/authRateLimit';
import { generatePwaIcons, hasCustomIconSource, syncManifestFiles, deleteCustomIconSource } from './server/pwaIconGenerator';
import { generateProductPdf } from './server/productPdfGenerator';
import { ensureDefaultBrochureExists } from './server/brochureGenerator';
import { validateSceneImageDataUrl, hasEightValidSimulatorScenes } from './server/lightingSimulatorUtils';
import { LIGHTING_SCENES } from './src/utils/lightingSimulator';
import { isValidThemeConfig, normalizeThemeConfig } from './src/theme/themeConfig';
import { hasDuplicateInquiryRecord } from './src/utils/inquiryDuplicateUtils';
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
  isOrdersSqlCutoverEnabled,
  isOrdersSqlCutoverRequested,
  invalidateMonthlyOrderSummaryCache,
  acquireOrderWorkflowWriteLock,
  loadOrderByIdFromRelational,
  loadOrderSideEffectRecordsFromMySQL,
  isCrmSqlCutoverEnabled,
  isProductsSqlCutoverEnabled,
  isCategoriesSqlCutoverEnabled,
  loadProductsFromMySQL,
  loadCategoriesFromMySQL,
  saveProductToMySQL,
  duplicateCatalogProductToMySQL,
  saveProductsToMySQL,
  saveCategoryToMySQL,
  deleteCatalogProductFromMySQL,
  deleteCatalogCategoryFromMySQL,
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
  runMySQLReconciliationDiagnostic,
  runOrdersReconciliationPreflight,
  persistOrderDeletionTombstonesFromAuditLogs,
  is72HourRetentionPurgeEnabled,
  run72HourRetentionCleanupSweep,
  run72HourNotificationRetentionCleanupSweep
} from './server/mysqlAdapter';
import { getChangedRecordIds, isCustomerCreationPersistencePath, isCustomerDeletionPersistencePath, isDirectFactoryOrderPersistencePath, selectOrdersSnapshotForPersistence } from './server/persistenceUtils';
import { handleApiEnquirySqlRoute } from './server/crmEnquiryHandlers';
import { registerPageDesignRoutes } from './server/pageDesignRoutes';
import { registerCatalogueStudioRoutes } from './server/catalogueStudioRoutes';
import {
  loadPersistentMySQLConfig,
  savePersistentMySQLConfig
} from './server/mysqlConfigStore';
import {
  uploadToR2,
  isR2Configured,
  deleteFromR2ByKey,
  isR2Url,
  getR2Config, readR2PhotoForThumbnail
} from './server/r2Storage';
import {
  isPreviousDeploymentMarker,
  resolveHostingerDeploymentId,
  resolveHostingerPersistentDataDir,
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
app.use((req: Request, res: Response, next: NextFunction) => {
  const requestId = crypto.randomUUID();
  const startedAt = performance.now();
  (req as any).hocRequestId = requestId;
  res.setHeader('X-Request-ID', requestId);
  res.once('finish', () => {
    const durationMs = Math.round(performance.now() - startedAt);
    if (req.path.startsWith('/api/') && (durationMs >= 1000 || res.statusCode >= 500)) {
      console.info('[HTTP API Perf]', JSON.stringify({
        requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs,
        responseBytes: Number(res.getHeader('Content-Length')) || undefined,
        startupWaitMs: Number(res.getHeader('X-HOC-Startup-Wait-Ms')) || undefined
      }));
    }
  });
  next();
});
// Parse JSON/form request bodies before registering API routes. Simulator APIs
// and other JSON endpoints read req.body, so placing these parsers after the
// routes makes valid POST/PUT payloads look empty to those handlers.
app.use(express.json({ limit: '150mb' }));
app.use(express.urlencoded({ extended: true, limit: '150mb' }));
let mysqlStartupReady = false;
let persistenceStartup: Promise<void> | null = null;
let ordersSqlCutoverCache: Record<string, any> | null = null;
interface PersistenceRequestContext {
  writePromises: Promise<boolean>[];
  domains: string[];
  orderIds?: string[];
  rollbackSnapshot?: Record<string, unknown>;
  databaseRef?: Record<string, any>;
  requestId?: string;
  requestRef?: Request;
}
const ORDERS_SQL_OVERLAY_KEYS = [
  'orders', 'auditLogs', 'deletedOrderIds', 'notifications',
  'stockGeneral', 'materialRequests', 'enquiries', 'settings',
  'proformaInvoices', 'orderRequests', 'approvalRequests', 'stockJvRecords'
] as const;

function refreshOrdersSqlCutoverCache(db: any, orderIds?: string[]): void {
  if (!isOrdersSqlCutoverEnabled() || !db || typeof db !== 'object') return;
  const next: Record<string, any> = { ...(ordersSqlCutoverCache || {}) };
  if (orderIds?.length) {
    const targetIds = new Set(orderIds.map(id => String(id).trim()).filter(Boolean));
    const targetOrders = structuredClone((Array.isArray(db.orders) ? db.orders : [])
      .filter((order: any) => targetIds.has(String(order?.id || '').trim())));
    const inquiryIds = new Set(targetOrders.flatMap((order: any) => [
      order?.sourceInquiryId, order?.sourceEnquiryId, order?.inquiryId, order?.enquiryId
    ]).map((id: any) => String(id || '').trim()).filter(Boolean));
    const isRelated = (record: any, collection: string) => {
      if (collection === 'enquiries') return inquiryIds.has(String(record?.id || '').trim()) || targetIds.has(String(record?.wonOrderId || '').trim());
      const relatedIds = [record?.masterOrderId, record?.orderId, record?.orderNumber, record?.relatedOrderId];
      if (relatedIds.some((id: any) => targetIds.has(String(id || '').trim()))) return true;
      if (collection === 'auditLogs') {
        const details = [record?.action, record?.details, record?.description].map((value: any) => String(value || '')).join(' ');
        return Array.from(targetIds).some(id => details.includes(id));
      }
      return false;
    };
    const previousOrders = Array.isArray(next.orders) ? next.orders : [];
    next.orders = [...targetOrders, ...previousOrders.filter((order: any) => !targetIds.has(String(order?.id || '')))];
    for (const key of [
      'auditLogs', 'notifications', 'stockGeneral', 'materialRequests', 'enquiries',
      'proformaInvoices', 'orderRequests', 'approvalRequests', 'stockJvRecords'
    ] as const) {
      const previousRows = Array.isArray(next[key]) ? next[key] : [];
      const incomingRows = (Array.isArray(db[key]) ? db[key] : []).filter((record: any) => isRelated(record, key));
      const incomingRecordIds = new Set(incomingRows.map((record: any) => String(record?.id || '')).filter(Boolean));
      next[key] = [...structuredClone(incomingRows), ...previousRows.filter((record: any) => !incomingRecordIds.has(String(record?.id || '')))];
    }
    const previousDeleted = Array.isArray(next.deletedOrderIds) ? next.deletedOrderIds.map(String) : [];
    const currentDeleted = new Set((Array.isArray(db.deletedOrderIds) ? db.deletedOrderIds : []).map((id: any) => String(id || '').trim()));
    next.deletedOrderIds = [...new Set([
      ...previousDeleted.filter(id => !targetIds.has(id)),
      ...Array.from(targetIds).filter(id => currentDeleted.has(id))
    ])];
    ordersSqlCutoverCache = next;
    return;
  }
  for (const key of ORDERS_SQL_OVERLAY_KEYS) {
    next[key] = db[key] === undefined ? undefined : JSON.parse(JSON.stringify(db[key]));
  }
  ordersSqlCutoverCache = next;
}

function classifyRevisionDomains(req: Request): string[] {
  const path = String(req.path || '').toLowerCase();
  if (isCustomerCreationPersistencePath(req.method, path) || isCustomerDeletionPersistencePath(req.method, path)) return ['crm', 'notifications'];
  if (/\/enquiries\/[^/]+\/convert-to-order(?:\/|$)/.test(path)) return ['orders', 'enquiries', 'notifications'];
  // Direct factory orders are created under /crm, but they are order writes:
  // route them through the SQL-cutover transaction and wait for its commit.
  if (isDirectFactoryOrderPersistencePath(path)) return ['orders', 'notifications'];
  if (/\/admin\/recover-missing-direct-factory-orders(?:\/|$)/.test(path)) return ['orders', 'notifications'];
  if (/\/material-requests\/[^/]+\/issue(?:\/|$)/.test(path)) return ['orders', 'operations', 'notifications'];
  const orderReference = String(req.body?.orderId || req.body?.masterOrderId || req.body?.order?.id || '').trim();
  // PCB mounting vouchers are independent operations unless they explicitly
  // reference an order. Do not pull the whole legacy order snapshot into an
  // unrelated PCB save.
  if (/\/mounting-pcb(\/|$)/.test(path)) {
    return orderReference ? ['operations', 'orders', 'notifications'] : ['operations'];
  }
  if (orderReference) return ['orders', 'notifications'];
  if (/\/(orders?|order-)/.test(path)) return ['orders', 'notifications'];
  if (/\/(enquiries|inquiries|enquiry|inquiry)(\/|$|-)/.test(path)) return ['enquiries', 'notifications'];
  if (/\/crm\//.test(path)) return ['crm', 'notifications'];
  // Customer create/update/reassign/status routes do not mutate Orders. Keeping
  // them out of the Orders SQL cutover prevents an unrelated stale order version
  // from rejecting a valid customer save.
  if (/\/customers?(\/|$|-)/.test(path)) return ['crm', 'notifications'];
  if (/\/notifications?(\/|$)/.test(path)) return ['notifications'];
  if (/\/(products?|catalogue|categories|brochure|wishlist)(\/|$|-)/.test(path)) return ['catalogue'];
  if (/\/(stock|inventory|mounting-pcb|production|packing|dispatch)(\/|$|-)/.test(path)) return ['operations', 'orders'];
  if (/\/(settings?|users?|members|customers?)(\/|$|-)/.test(path)) return ['settings'];
  return ['global'];
}

// Order and operations routes mutate the shared in-memory database before their
// asynchronous MySQL write is confirmed. Serialize those writes for the lifetime
// of the HTTP request so a concurrent request cannot be mistaken for part of
// another request's rollback-snapshot diff.
let orderMutationRequestTail: Promise<void> = Promise.resolve();
app.use((req: Request, res: Response, next: NextFunction) => {
  const method = String(req.method || '').toUpperCase();
  const isWriteRequest = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  const isOrderMutation = String(req.path || '').startsWith('/api/') &&
    isWriteRequest &&
    (classifyRevisionDomains(req).includes('orders') || isCustomerCreationPersistencePath(method, req.path) || isCustomerDeletionPersistencePath(method, req.path));
  if (!isOrderMutation) return next();

  const previousRequest = orderMutationRequestTail;
  let releaseCurrent!: () => void;
  orderMutationRequestTail = new Promise<void>(resolve => { releaseCurrent = resolve; });

  void previousRequest.then(async () => {
    let released = false;
    let releaseDatabaseLock: (() => Promise<void>) | null = null;
    const release = () => {
      if (released) return;
      released = true;
      res.off('finish', release);
      res.off('close', release);
      const finishRelease = () => releaseCurrent();
      if (releaseDatabaseLock) {
        const unlock = releaseDatabaseLock;
        releaseDatabaseLock = null;
        void unlock().catch(error => {
          console.warn('[Order Mutation Lock] Could not release MariaDB advisory lock cleanly:', error?.message || error);
        }).finally(finishRelease);
      } else {
        finishRelease();
      }
    };

    try {
      if (isOrdersSqlCutoverRequested()) {
        releaseDatabaseLock = await acquireOrderWorkflowWriteLock(45);
        if (!releaseDatabaseLock) {
          releaseCurrent();
          res.status(503).json({
            success: false,
            error: 'ORDER_MUTATION_LOCK_UNAVAILABLE',
            retryable: true,
            message: 'Order processing is busy. No change was applied; please retry.'
          });
          return;
        }
      }
      res.once('finish', release);
      res.once('close', release);
      next();
    } catch (error: any) {
      console.error('[Order Mutation Lock] Could not acquire the MariaDB write lock:', error?.message || error);
      if (releaseDatabaseLock) release();
      else releaseCurrent();
      if (!res.headersSent) {
        res.status(503).json({
          success: false,
          error: 'ORDER_MUTATION_LOCK_UNAVAILABLE',
          retryable: true,
          message: 'Order processing is temporarily unavailable. No change was applied; please retry.'
        });
      }
    }
  }).catch(error => {
    releaseCurrent();
    next(error);
  });
});

const persistenceRequestContext = new AsyncLocalStorage<PersistenceRequestContext>();
const databaseRevisionSubscribers = new Map<Response, { tokenHash: string; identities: string[] }>();

function broadcastDatabaseRevision(revision: number, lastModified: string, domains: string[]): void {
  const frame = 'event: revision\ndata: ' + JSON.stringify({ revision, lastModified, domains }) + '\n\n';
  for (const subscriber of databaseRevisionSubscribers.keys()) {
    try { subscriber.write(frame); } catch { databaseRevisionSubscribers.delete(subscriber); }
  }
}

function notifyCatalogSqlCommit(): void {
  dbRevision++;
  dbLastModified = new Date().toISOString();
  broadcastDatabaseRevision(dbRevision, dbLastModified, ['catalogue']);
}

function notifyCrmEnquirySqlCommit(database: any, domains: string[]): void {
  if (domains.includes('orders')) invalidateMonthlyOrderSummaryCache();
  if (isOrdersSqlCutoverEnabled()) refreshOrdersSqlCutoverCache(database);
  dbRevision++;
  dbLastModified = new Date().toISOString();
  broadcastDatabaseRevision(dbRevision, dbLastModified, domains);
}

onSessionRevoked((tokenHash) => {
  const frame = 'event: session-revoked\ndata: {}\n\n';
  for (const [subscriber, subscriberTokenHash] of databaseRevisionSubscribers) {
    if (subscriberTokenHash.tokenHash !== tokenHash) continue;
    try { subscriber.write(frame); } catch { databaseRevisionSubscribers.delete(subscriber); }
  }
});

onAccountPermissionsChanged((identities) => {
  const frame = 'event: account-permissions-changed\ndata: ' + JSON.stringify({
    ...getDbRevisionInfo(), domains: ['orders', 'settings']
  }) + '\n\n';
  const changed = new Set(identities);
  for (const [subscriber, session] of databaseRevisionSubscribers) {
    if (!session.identities.some(identity => changed.has(identity))) continue;
    try { subscriber.write(frame); } catch { databaseRevisionSubscribers.delete(subscriber); }
  }
});

app.get('/api/events/database-revision', authenticateToken, (req: Request, res: Response) => {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  const sessionToken = String((req as any).user?.token || '');
  const sessionUser = (req as any).user || {};
  const identities = [sessionUser.userId, sessionUser.identifier]
    .map(value => String(value || '').trim().toLowerCase()).filter(Boolean);
  if (sessionToken) databaseRevisionSubscribers.set(res, { tokenHash: sessionTokenHash(sessionToken), identities });
  res.write('event: revision\ndata: ' + JSON.stringify({ ...getDbRevisionInfo(), domains: ['global'] }) + '\n\n');
  const heartbeat = setInterval(() => { try { res.write(': keep-alive\n\n'); } catch {} }, 25000);
  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    clearInterval(heartbeat);
    databaseRevisionSubscribers.delete(res);
  };
  res.on('close', cleanup);
  res.on('error', cleanup);
  req.on('close', () => {
    // IncomingMessage 'close' also follows a normally completed GET request.
    // Keep the SSE subscription alive unless the response connection actually closed.
    if (req.complete && !res.destroyed) return;
    cleanup();
  });
});

// A database-backed API response is not reported as successful until the
// canonical hoc_app_db snapshot has been confirmed in MySQL (when connected).
app.use((req: Request, res: Response, next: NextFunction) => {
  const originalJson = res.json.bind(res);
  const originalStatus = res.status.bind(res);
  res.json = ((body: any) => {
    const context = persistenceRequestContext.getStore();
    if (!context || context.writePromises.length === 0) return originalJson(body);

    const pendingWrites = [...context.writePromises];
    context.writePromises.length = 0;

    // In resilient local storage mode, await the atomic local file write and
    // continue to serve data even when the configured remote DB is offline.
    if (!getMySQLStatusInfo().connected &&
        !(isOrdersSqlCutoverEnabled() && context.domains.includes('orders'))) {
      void Promise.all(pendingWrites).then(results => {
        if (results.every(Boolean)) originalJson(body);
        else {
          originalStatus(503);
          originalJson({ success: false, error: 'PERSISTENCE_FAILED', message: 'Could not save the local database snapshot.' });
        }
      }).catch(error => {
        console.error('[Database API] Local snapshot confirmation failed:', error);
        originalStatus(503);
        originalJson({ success: false, error: 'PERSISTENCE_FAILED', message: 'Could not save the local database snapshot.' });
      });
      return res;
    }

    const confirmationStartedAt = Date.now();
    const restoreOrderRequestState = () => {
      if (!context?.databaseRef || !context.rollbackSnapshot) return;
      for (const [key, value] of Object.entries(context.rollbackSnapshot)) {
        context.databaseRef[key] = value === undefined ? undefined : JSON.parse(JSON.stringify(value));
      }
    };
    const logSlowPersistenceConfirmation = (outcome: 'confirmed' | 'failed') => {
      const durationMs = Date.now() - confirmationStartedAt;
      if (durationMs >= 1000) {
        console.warn(
          `[Database API] Persistence confirmation ${outcome} requestId=${context.requestId || 'unknown'} ${req.method} ${req.path} took ${durationMs}ms`
        );
      }
    };

    void Promise.all(pendingWrites).then((results) => {
      logSlowPersistenceConfirmation(results.every(Boolean) ? 'confirmed' : 'failed');
      if (results.every(Boolean)) {
        originalJson(body);
        return;
      }
      restoreOrderRequestState();
      originalStatus(503);
      originalJson({
        success: false,
        error: 'PERSISTENCE_FAILED',
        message: 'MySQL did not confirm saving this change. The request was not reported as successful.'
      });
    }).catch(async (error: any) => {
      logSlowPersistenceConfirmation('failed');
      console.error('[Database API] Save confirmation failed:', error);
      restoreOrderRequestState();
      if (error?.code === 'ORDER_VERSION_CONFLICT') {
        const latest = error.orderId ? await loadOrderByIdFromRelational(String(error.orderId)) : null;
        originalStatus(409);
        originalJson({
          success: false,
          error: 'ORDER_VERSION_CONFLICT',
          message: 'This order changed in another request. Refresh it before retrying.',
          orderId: error.orderId,
          currentVersion: latest?.order?.version ?? error.currentVersion,
          order: latest?.order || undefined,
          refreshPath: error.orderId ? `/api/orders/${encodeURIComponent(String(error.orderId))}` : '/api/orders'
        });
        return;
      }
      originalStatus(503);
      originalJson({
        success: false,
        error: 'PERSISTENCE_FAILED',
        message: 'Could not confirm that this change was saved to MySQL.'
      });
    });
    return res;
  }) as Response['json'];

  const domains = classifyRevisionDomains(req);
  const orderPathMatch = String(req.path || '').match(/\/(?:orders?|order)\/([^/?]+)/i);
  const stockJournalPathMatch = String(req.path || '').match(/\/stock-jv\/([^/?]+)/i);
  const requestedOrderId = orderPathMatch || stockJournalPathMatch
    ? decodeURIComponent((orderPathMatch || stockJournalPathMatch)![1])
    : String(req.body?.orderId || req.body?.masterOrderId || req.body?.order?.id || '').trim();
  const context: PersistenceRequestContext = {
    writePromises: [],
    domains,
    requestId: (req as any).hocRequestId,
    requestRef: req,
    ...(requestedOrderId ? { orderIds: [requestedOrderId] } : {})
  };
  const isMutationRequest = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(req.method || '').toUpperCase());
  if (isOrdersSqlCutoverEnabled() && domains.includes('orders') && isMutationRequest) {
    try {
      const baseline = getDatabase() as any;
      context.databaseRef = baseline;
      const rollbackKeys = [
        'orders', 'auditLogs', 'deletedOrderIds', 'notifications', 'stockGeneral',
        'materialRequests', 'enquiries', 'proformaInvoices', 'orderRequests',
        'approvalRequests', 'stockJvRecords', 'settings'
      ];
      context.rollbackSnapshot = Object.fromEntries(rollbackKeys.map(key => [
        key, baseline[key] === undefined ? undefined : JSON.parse(JSON.stringify(baseline[key]))
      ]));
    } catch (error) {
      console.error('[Orders SQL Cutover] Could not capture request rollback state:', error);
      res.status(503).json({
        success: false,
        error: 'ORDER_ROLLBACK_SNAPSHOT_UNAVAILABLE',
        message: 'Could not safely start this order update.'
      });
      return;
    }
  }
  persistenceRequestContext.run(context, () => next());
});

// Do not serve API reads or writes from deployment-local defaults while the
// configured MySQL store is unavailable or has not finished hydration.
app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
  const bypassStartupWait = req.path === '/admin/hostinger-db-status' || req.path === '/health';
  if (isMySQLConfigured() && !mysqlStartupReady && !bypassStartupWait) {
    // Keep the first page-load API requests pending while the canonical database
    // snapshot and session tables hydrate. This avoids transient empty dashboards
    // and lets the HTTP service serve the app shell during a cold start.
    if (persistenceStartup) {
      const startupWaitStartedAt = performance.now();
      try { await persistenceStartup; } catch {}
      res.setHeader('X-HOC-Startup-Wait-Ms', String(Math.round(performance.now() - startupWaitStartedAt)));
    }
    if (!mysqlStartupReady) {
      res.setHeader('X-Session-Store-Unavailable', '1');
      res.setHeader('Retry-After', '2');
      return res.status(503).json({
        success: false,
        error: 'DATABASE_NOT_READY',
        message: 'The persistent database is not ready. Please retry after MySQL startup completes.'
      });
    }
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

// Every API guard receives the same verified durable session before routing.
app.use('/api', authenticateToken);
registerCatalogueStudioRoutes(app);
app.use('/api', createOrdersSqlMutationPreflight({
  getDatabase: () => getDatabase() as any,
  isCutoverRequested: isOrdersSqlCutoverRequested,
  isCutoverEnabled: isOrdersSqlCutoverEnabled,
  loadOrder: loadOrderByIdFromRelational,
  loadSideEffectRows: loadOrderSideEffectRecordsFromMySQL
}));
// Party portal sessions are restricted at the API boundary as well as inside
// the CRM router, so no unrelated authenticated endpoint can expose staff data.
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const user = (req as any).user;
  if (String(user?.role || '').toUpperCase() !== 'PCB_JOB_WORK_PARTY') return next();
  const isPartyDashboard = req.method === 'GET' && req.path === '/mounting-pcb/party-dashboard';
  const isPartyVoucherPhotoUpload = req.method === 'POST' && req.path === '/mounting-pcb/party-return-photo';
  const isPartyReturnSubmission = req.method === 'POST' && req.path === '/mounting-pcb/party-return-submissions';
  const isPartyReturnResubmission = req.method === 'PUT' && /^\/mounting-pcb\/party-return-submissions\/[^/]+$/.test(req.path);
  const isSessionMaintenance = (req.method === 'GET' && req.path === '/auth/validate-session') ||
    (req.method === 'POST' && req.path === '/auth/logout');
  const isSelfPasswordUpdate = req.method === 'POST' && req.path === '/mounting-pcb/party/change-password';
  if (isPartyDashboard || isPartyReturnSubmission || isPartyReturnResubmission || isPartyVoucherPhotoUpload || isSessionMaintenance || isSelfPasswordUpdate) return next();
  return res.status(403).json({ error: 'PCB job-work party accounts can access only their own PCB job-work portal.' });
});

// Admin Authorization Guard Middleware for Catalog & System Settings (Server Session Verified)
function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  if (isGlobalAccessLockActive(getDatabase()) && req.path !== '/api/settings') {
    return res.status(204).end();
  }
  const authHeader = req.headers.authorization;
  const token = (authHeader && authHeader.startsWith('Bearer ') 
    ? authHeader.substring(7).trim() 
    : ((req.headers['x-auth-token'] as string) || (req.query.token as string) || '')).trim();

  if (!token) {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication token required.' });
  }

  const session = (req as any).user;
  if (!session) {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid or expired session. Please log in again.' });
  }

  const userRole = String(session.role || '').toUpperCase();
  const isAdminRole = (
    userRole === 'MAIN_ADMIN' || 
    userRole === 'ADMIN' || 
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

  (req as any).adminSession = session;
  (req as any).user = session;
  return next();
}

function requireMainAdminAuth(req: Request, res: Response, next: NextFunction) {
  return requireAdminAuth(req, res, () => {
    const session = (req as any).adminSession;
    if (!session || !['MAIN_ADMIN', 'ADMIN'].includes(String(session.role || '').toUpperCase())) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Only the main administrator can manage HOC Lighting Simulators.' });
    }
    return next();
  });
}

registerPageDesignRoutes(app, requireMainAdminAuth);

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
const authRateLimitMap = new Map<string, AuthRateLimitEntry>();

app.use('/api/auth', (req: Request, res: Response, next: NextFunction) => {
  const isCredentialLogin = req.method === 'POST' && ['/login', '/member-login', '/customer/login', '/rep/login'].includes(req.path);
  if (req.method === 'POST') {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const decision = recordAuthRequest(authRateLimitMap, ip, Date.now(), isCredentialLogin);
    if (decision) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      return res.status(429).json({ error: decision.message, code: 'AUTH_RATE_LIMITED' });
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
const HOSTINGER_PERSISTENT_DATA_DIR = resolveHostingerPersistentDataDir(process.cwd());
const DB_DIR = process.env.HOC_DATA_DIR
  ? path.resolve(process.env.HOC_DATA_DIR)
  : process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : HOSTINGER_PERSISTENT_DATA_DIR || path.join(process.cwd(), 'data');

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

// 1. Direct raw binary stream upload for PDF brochure (Placed BEFORE json body parser so stream is unconsumed & uses zero RAM)
app.post('/api/brochure/upload-raw', requireAdminAuth, (req: Request, res: Response) => {
  try {
    const rawFileNameHeader = req.headers['x-file-name'] as string;
    const rawFileName = rawFileNameHeader ? decodeURIComponent(rawFileNameHeader) : 'HOC_Lighting_Brochure.pdf';
    const cleanFileName = rawFileName.replace(/[^a-zA-Z0-9_.-]/g, '_');

    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }

    const tempFile = path.join(DB_DIR, `brochure_upload_${Date.now()}.tmp`);
    const writeStream = fs.createWriteStream(tempFile);

    let bytesReceived = 0;
    req.on('data', (chunk: Buffer) => {
      bytesReceived += chunk.length;
    });

    req.pipe(writeStream);

    writeStream.on('finish', () => {
      if (bytesReceived === 0) {
        if (fs.existsSync(tempFile)) {
          try { fs.unlinkSync(tempFile); } catch (e) {}
        }
        return res.status(400).json({ error: 'Uploaded PDF is empty (0 bytes received)' });
      }

      // Replace brochure.pdf with the uploaded uncompressed original PDF
      if (fs.existsSync(BROCHURE_FILE)) {
        try { fs.unlinkSync(BROCHURE_FILE); } catch (e) {}
      }
      fs.renameSync(tempFile, BROCHURE_FILE);

      const db = getDatabase();
      const calculatedSize = bytesReceived >= 1024 * 1024
        ? `${(bytesReceived / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.round(bytesReceived / 1024)} KB`;
      const nowIso = new Date().toISOString();

      db.settings = {
        ...db.settings,
        catalogPdfName: cleanFileName,
        catalogPdfSize: calculatedSize,
        catalogPdfUpdatedAt: nowIso,
        hasCustomPdf: true
      };
      saveDatabase(db);

      console.log(`Brochure successfully streamed and saved: ${cleanFileName} (${calculatedSize}, ${bytesReceived} bytes)`);

      return res.json({
        success: true,
        fileName: cleanFileName,
        fileSize: calculatedSize,
        updatedAt: nowIso,
        hasCustomPdf: true
      });
    });

    writeStream.on('error', (err) => {
      console.error('Error writing brochure stream to disk:', err);
      if (fs.existsSync(tempFile)) {
        try { fs.unlinkSync(tempFile); } catch (e) {}
      }
      return res.status(500).json({ error: 'Failed to write brochure on server', details: err.message });
    });

    req.on('error', (err) => {
      console.error('Network stream error during brochure upload:', err);
      if (fs.existsSync(tempFile)) {
        try { fs.unlinkSync(tempFile); } catch (e) {}
      }
      return res.status(500).json({ error: 'Network error receiving brochure stream', details: err.message });
    });

  } catch (err: any) {
    console.error('Exception in brochure raw upload handler:', err);
    return res.status(500).json({ error: 'Server error while processing brochure', details: err?.message });
  }
});

// Helper to parse cookie from headers
function parseCookie(req: Request, name: string): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp(`(^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[2]) : null;
}

// F14 / PR 58: Local media gate for private order/billing files vs public catalogue assets
async function checkMediaAuthorization(req: Request, res: Response, next: NextFunction) {
  const filePath = req.path || '';
  const filename = path.basename(filePath);
  const lower = filename.toLowerCase();

  // Public assets are immediately allowed with long-term cache:
  // product photos, category images, brand logos, settings icons, and brochure PDFs
  const isPublicAsset = 
    lower.startsWith('prod_') ||
    lower.startsWith('cat_') ||
    lower.startsWith('category_') ||
    lower.startsWith('setting_') ||
    lower.startsWith('hoc_logo') ||
    lower.startsWith('lacto_logo') ||
    lower.startsWith('brand_') ||
    lower.startsWith('pwa_') ||
    lower.startsWith('icon_') ||
    lower.startsWith('favicon') ||
    lower.startsWith('brochure') ||
    lower.includes('brochure') ||
    lower.endsWith('.svg');

  if (isPublicAsset) {
    return next();
  }

  // Private media documents (Invoices, Bilty photos, Stock JV, Private Order attachments)
  const isPrivateDoc = 
    lower.includes('invoice') ||
    lower.includes('stock_jv') ||
    lower.includes('jv_') ||
    lower.includes('pi_') ||
    lower.includes('bilty') ||
    lower.startsWith('order_') ||
    lower.includes('internal');

  if (!isPrivateDoc) {
    return next();
  }

  // Extract session token from Authorization header, x-auth-token, query param, or HttpOnly media cookie
  const authHeader = req.headers.authorization;
  const token = (authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null) ||
    (req.headers['x-auth-token'] as string) ||
    (req.query.token as string) ||
    parseCookie(req, 'hoc_media_token');

  if (token) {
    req.headers.authorization = `Bearer ${token}`;
    let verified = false;
    await authenticateToken(req, res, () => { verified = true; });
    if (!verified) return;
  }
  const session = (req as any).user;
  if (!session) {
    return res.status(401).json({ error: 'UNAUTHORIZED_MEDIA', message: 'Authentication required to view private order documents.' });
  }

  const role = String(session.role || '').toUpperCase();
  // Staff and Admin roles are authorized
  if (['MAIN_ADMIN', 'ADMIN', 'ACCOUNTING', 'FACTORY_MANAGER', 'STORE_KEEPER_WAREHOUSE', 'PRODUCTION_TEAM', 'SALES_HEAD'].includes(role)) {
    res.setHeader('Cache-Control', 'private, no-store, must-revalidate');
    return next();
  }

  if (role === 'SALES_REPRESENTATIVE') {
    res.setHeader('Cache-Control', 'private, no-store, must-revalidate');
    return next();
  }

  if (role === 'CUSTOMER') {
    // If it's an internal invoice or stock JV: deny
    if (lower.includes('invoice') || lower.includes('jv')) {
      return res.status(403).json({ error: 'FORBIDDEN_MEDIA', message: 'Internal billing files are restricted.' });
    }
    res.setHeader('Cache-Control', 'private, no-store, must-revalidate');
    return next();
  }

  return res.status(403).json({ error: 'FORBIDDEN_MEDIA', message: 'Access denied.' });
}

app.use('/uploads', checkMediaAuthorization);
app.use('/data/uploads', checkMediaAuthorization);

// Serve permanently stored uploaded product images from all candidate folders
for (const dir of getAllCandidateUploadDirs()) {
  try {
    if (!fs.existsSync(dir)) {
      try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    }
    app.use('/uploads', express.static(dir, { maxAge: '30d', immutable: true }));
    app.use('/data/uploads', express.static(dir, { maxAge: '30d', immutable: true }));
  } catch (e) {}
}

// Helper: Save Base64 media or PDF to Hostinger verified persistent disk or Cloudflare R2
async function saveBase64Image(dataUrl: string, prefix = 'upload'): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return dataUrl;
  if (!dataUrl.startsWith('data:image/') && !dataUrl.startsWith('data:video/webm') && !dataUrl.startsWith('data:application/pdf') && !dataUrl.startsWith('data:application/octet-stream')) return dataUrl;

  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return dataUrl;

    const metaPart = dataUrl.substring(0, commaIdx);
    const base64Data = dataUrl.substring(commaIdx + 1);

    let ext = 'jpg';
    let mimeType = 'image/jpeg';
    if (metaPart.includes('image/png')) { ext = 'png'; mimeType = 'image/png'; }
    else if (metaPart.includes('image/avif')) { ext = 'avif'; mimeType = 'image/avif'; }
    else if (metaPart.includes('image/webp')) { ext = 'webp'; mimeType = 'image/webp'; }
    else if (metaPart.includes('image/gif')) { ext = 'gif'; mimeType = 'image/gif'; }
    else if (metaPart.includes('image/bmp') || metaPart.includes('image/x-ms-bmp')) { ext = 'bmp'; mimeType = 'image/bmp'; }
    else if (metaPart.includes('video/webm')) { ext = 'webm'; mimeType = 'video/webm'; }
    else if (metaPart.includes('image/svg')) { ext = 'svg'; mimeType = 'image/svg+xml'; }
    else if (metaPart.includes('image/jpeg') || metaPart.includes('image/jpg')) { ext = 'jpg'; mimeType = 'image/jpeg'; }
    else if (metaPart.includes('application/pdf')) { ext = 'pdf'; mimeType = 'application/pdf'; }
    else {
      const declaredMimeType = /^data:([^;,]+)/i.exec(metaPart)?.[1]?.toLowerCase() || '';
      if (declaredMimeType.startsWith('image/')) {
        mimeType = declaredMimeType;
        const subtype = declaredMimeType.split('/')[1] || 'bin';
        ext = (subtype.split('+')[0] || 'img').replace(/[^a-z0-9]/g, '').slice(0, 10) || 'img';
        if (ext === 'jpeg') ext = 'jpg';
      }
    }

    const buffer = Buffer.from(base64Data, 'base64');

    // 15MB Maximum Base64 Upload File Size Validation
    const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
    if (buffer.length > MAX_UPLOAD_BYTES) {
      throw new Error(`File size (${(buffer.length / (1024 * 1024)).toFixed(1)}MB) exceeds maximum 15MB limit.`);
    }

    // 1. If Cloudflare R2 is configured, try uploading to R2 first
    if (isR2Configured()) {
      try {
        const cleanPrefix = (prefix || 'upload').replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 30);
        const r2Result = await uploadToR2(buffer, cleanPrefix, mimeType);
        if (r2Result && r2Result.url) {
          console.log(`[FileStorage] Saved asset to Cloudflare R2: ${r2Result.url}`);
          return r2Result.url;
        }
      } catch (r2Err: any) {
        // If durable object storage is configured but unavailable, fail the
        // upload. A successful-looking local fallback would lose the asset on
        // the next Hostinger deployment.
        throw new Error(`Persistent Cloudflare R2 upload failed; asset was not saved to temporary disk: ${r2Err?.message || 'unknown R2 error'}`);
      }
    }

    // 2. Select verified writable uploads directory
    const { dir: targetDir, status: storageStatus } = getWritableUploadsDir();
    if (!storageStatus.writable) {
      throw new Error(`Upload failed: Target storage path is not writable on server (${storageStatus.errorMessage || 'Permission denied'}). Please configure UPLOAD_STORAGE_PATH on Hostinger.`);
    }

    if (!storageStatus.configured || !storageStatus.isOutsideDeploymentFolder || storageStatus.persistenceStatus !== 'verified') {
      throw new Error(`Persistent photo storage is not verified (${storageStatus.configurationMessage}). Configure Cloudflare R2 or a verified absolute UPLOAD_STORAGE_PATH before uploading files.`);
    }

    if (!fs.existsSync(targetDir)) {
      try { fs.mkdirSync(targetDir, { recursive: true }); } catch (e) {}
    }

    const uniqueHash = crypto.randomBytes(4).toString('hex');
    const fileName = `${prefix}_${Date.now()}_${uniqueHash}.${ext}`;
    const filePath = path.join(targetDir, fileName);
    fs.writeFileSync(filePath, buffer);

    console.log(`[FileStorage] Saved asset to storage (${storageStatus.sanitizedPath}): /uploads/${fileName} (${buffer.length} bytes)`);
    return `/uploads/${fileName}`;
  } catch (err: any) {
    console.error('[FileStorage] Failed to save asset:', err.message);
    throw err;
  }
}

// Normalize product images so huge base64 strings become lightweight URLs (R2 or local)
async function normalizeProductImages(product: any): Promise<any> {
  if (!product) return product;
  const p = { ...product };
  const prefix = (p.modelNumber || p.id || 'prod').replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();

  if (p.mainImage && typeof p.mainImage === 'string' && p.mainImage.startsWith('data:image/')) {
    p.mainImage = await saveBase64Image(p.mainImage, `${prefix}_main`);
  }
  if (Array.isArray(p.images) && p.images.length > 0) {
    p.images = await Promise.all(p.images.map(async (img: string, idx: number) => {
      if (typeof img === 'string' && img.startsWith('data:image/')) {
        return await saveBase64Image(img, `${prefix}_img${idx + 1}`);
      }
      return img;
    }));
  }
  // Ensure mainImage is not empty if images has items
  if (!p.mainImage && Array.isArray(p.images) && p.images.length > 0) {
    p.mainImage = p.images[0];
  }
  return p;
}

// Normalize website settings so uploaded logos & base64 images become clean URLs
async function normalizeSettings(settings: any): Promise<any> {
  if (!settings || typeof settings !== 'object') return settings;
  const s = { ...settings };
  if (typeof s.hocLogoUrl === 'string' && s.hocLogoUrl.startsWith('data:image/')) {
    s.hocLogoUrl = await saveBase64Image(s.hocLogoUrl, 'hoc_logo');
  }
  if (typeof s.lactoLogoUrl === 'string' && s.lactoLogoUrl.startsWith('data:image/')) {
    s.lactoLogoUrl = await saveBase64Image(s.lactoLogoUrl, 'lacto_logo');
  }
  for (const key of Object.keys(s)) {
    if (typeof s[key] === 'string' && s[key].startsWith('data:image/')) {
      s[key] = await saveBase64Image(s[key], `setting_${key}`);
    }
  }
  // Keep the versioned global theme typed and recover old/invalid persisted values safely.
  s.themeConfig = normalizeThemeConfig(s.themeConfig || initialSettings.themeConfig);
  return s;
}

/**
 * Safely deletes an image from Cloudflare R2 or local disk if it's no longer referenced
 * by any other product or settings record in the database.
 */
async function deleteUnusedImage(imageUrl: string, excludeProductId?: string) {
  if (!imageUrl || typeof imageUrl !== 'string') return;
  if (!imageUrl.startsWith('/uploads/') && !isR2Url(imageUrl)) return;

  const db = getDatabase();
  let countUsage = 0;

  // Check if image is used by any other product
  for (const prod of db.products) {
    if (excludeProductId && prod.id === excludeProductId) continue;
    if (prod.mainImage === imageUrl) countUsage++;
    if (Array.isArray(prod.images) && prod.images.includes(imageUrl)) countUsage++;
  }

  // Check if image is used in settings
  if (db.settings) {
    if (db.settings.hocLogoUrl === imageUrl) countUsage++;
    if (db.settings.lactoLogoUrl === imageUrl) countUsage++;
    for (const val of Object.values(db.settings)) {
      if (val === imageUrl) countUsage++;
    }
  }

  // If used elsewhere, preserve file!
  if (countUsage > 0) {
    console.log(`[ImageCleanup] Image ${imageUrl} is still referenced by ${countUsage} record(s). Preserving.`);
    return;
  }

  // If object is stored in Cloudflare R2, delete from R2
  if (isR2Url(imageUrl) || (isR2Configured() && imageUrl.includes('/uploads/'))) {
    await deleteFromR2ByKey(imageUrl);
    return;
  }

  // If local disk upload, delete file from candidate upload dirs
  if (imageUrl.startsWith('/uploads/') || imageUrl.startsWith('/data/uploads/') || imageUrl.startsWith('data/uploads/')) {
    try {
      const filename = path.basename(imageUrl);
      for (const dir of getAllCandidateUploadDirs()) {
        const filePath = path.join(dir, filename);
        if (fs.existsSync(filePath)) {
          try {
            fs.unlinkSync(filePath);
            console.log(`[ImageCleanup] Removed unused local image file: ${filePath}`);
          } catch (e) {}
        }
      }
    } catch (e: any) {
      console.warn(`[ImageCleanup] Could not delete local file (${imageUrl}):`, e.message);
    }
  }
}

interface DatabaseSchema {
  products: Product[];
  categories: Category[];
  settings: WebsiteSettings;
  enquiries: EnquiryRecord[];
  reviews?: CustomerReview[];
  deletedRecordIds?: string[];
  deletedCustomerIds?: string[];
  deletedMemberIds?: string[];
  deletedSalesRepIds?: string[];
  admin: {
    email: string;
    passwordHash: string; // simple verification token or hash
    mobile?: string;
    resetOtp?: {
      code: string;
      expiresAt: number;
    };
  };
  adminGlobalAccessLock?: {
    startedAt: number;
    until: number;
  };
}

// Initialize database file
// Cache the initialized disk snapshot by file identity. Each request still
// receives an independent copy, so mutations cannot leak between requests.
let initializedSnapshotCache: { signature: string; database: DatabaseSchema } | undefined;

function getDatabase(): DatabaseSchema {
  const requestContext = persistenceRequestContext.getStore();
  if (requestContext?.databaseRef) return requestContext.databaseRef as DatabaseSchema;
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const stat = fs.statSync(DB_FILE);
      const signature = `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
      if (!initializedSnapshotCache || initializedSnapshotCache.signature !== signature) {
        const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
        if (parsed.settings) {
          if (parsed.settings.hocDivisionPoint1 === '36 Catalogue Models ready for rapid project dispatch') {
            parsed.settings.hocDivisionPoint1 = 'Complete Catalogue Models ready for rapid project dispatch';
          }
          if (parsed.settings.heroExploreBtnText === 'Explore All 36+ Products') {
            parsed.settings.heroExploreBtnText = 'Explore All Products';
          }
          if (!parsed.settings.whatsappTemplate || parsed.settings.whatsappTemplate.includes('I am interested in inquiry for:') || parsed.settings.whatsappTemplate.includes('Hello HOC Light & Lacto Enterprise')) {
            parsed.settings.whatsappTemplate = 'Hello!  Lacto Enterprise,\n\nI am interested in your Products \n\nPlease share your Products catelogue.\n\nThank you.';
          }
        }
        initializedSnapshotCache = { signature, database: ensureCrmDataInitialized(parsed) };
      }
      // Capture the current top-level references before exposing a lazy,
      // request-local copy. Never return cached mutable collections directly.
      const source = { ...initializedSnapshotCache.database } as any;
      if (isOrdersSqlCutoverEnabled() && ordersSqlCutoverCache) {
        for (const key of ORDERS_SQL_OVERLAY_KEYS) {
          if (ordersSqlCutoverCache[key] !== undefined) source[key] = ordersSqlCutoverCache[key];
        }
      }
      const hydrated = createIsolatedSnapshotView(source);
      if (requestContext) requestContext.databaseRef = hydrated;
      return hydrated;
    } else {
      console.log(`[CMS Storage] Deployment initialization: Starting with default data snapshot (MySQL will hydrate if configured).`);
    }
  } catch (err) {
    console.error('Error reading database file:', err);
  }

  const defaultDb: DatabaseSchema = {
    products: [],
    categories: [],
    settings: initialSettings,
    enquiries: [],
    reviews: [],
    admin: undefined as any
  };

  const initialized = ensureCrmDataInitialized(defaultDb);

  try {
    const tempFile = path.join(DB_DIR, `.hoc_db_init_${Date.now()}.tmp`);
    fs.writeFileSync(tempFile, JSON.stringify(initialized, null, 2), 'utf-8');
    fs.renameSync(tempFile, DB_FILE);
  } catch (err) {
    console.error('Error initializing database file:', err);
  }

  return initialized as any;
}

function getDatabaseReadOnlyForConversion(): DatabaseSchema {
  try {
    if (fs.existsSync(DB_FILE)) {
      const snapshot = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as DatabaseSchema;
      if (isOrdersSqlCutoverEnabled() && ordersSqlCutoverCache) {
        for (const key of ORDERS_SQL_OVERLAY_KEYS) {
          if (ordersSqlCutoverCache[key] !== undefined) {
            (snapshot as any)[key] = JSON.parse(JSON.stringify(ordersSqlCutoverCache[key]));
          }
        }
      }
      return snapshot;
    }
  } catch (error) {
    console.warn('[CRM Conversion] Read-only preflight snapshot was unavailable:', error);
  }
  return {
    products: [], categories: [], settings: {}, enquiries: [], members: [], salesReps: [], customers: [], orders: []
  } as any;
}

// Real-Time Database Revision Counter & Timestamp
let dbRevision = 1;
let dbLastModified = new Date().toISOString();
let localSnapshotWriteTail: Promise<void> = Promise.resolve();
let pendingLocalSnapshot: { serialized: string; write: Promise<boolean> } | null = null;

export function getDbRevisionInfo() {
  return {
    revision: dbRevision,
    lastModified: dbLastModified
  };
}

function saveDatabase(db: DatabaseSchema, syncCloud = true): Promise<boolean> {
  let pendingWrite: Promise<boolean> = Promise.resolve(true);
  try {
    const requestContext = persistenceRequestContext.getStore();
    const requestDomains = requestContext?.domains || [];
    const isOrderMutationRequest = requestDomains.includes('orders');
    const ordersCutoverEnabled = isOrdersSqlCutoverEnabled();
    if (ordersCutoverEnabled && isOrderMutationRequest && requestContext) {
      const explicitOrderIds = (requestContext.requestRef as any)?.hocOrderMutationIds;
      if (Array.isArray(explicitOrderIds)) {
        requestContext.orderIds = Array.from(new Set([
          ...(requestContext.orderIds || []),
          ...explicitOrderIds.map((id: any) => String(id || '').trim()).filter(Boolean)
        ]));
      }
      if (!requestContext.orderIds?.length && Array.isArray(requestContext.rollbackSnapshot?.orders)) {
        requestContext.orderIds = getChangedRecordIds(
          requestContext.rollbackSnapshot.orders as any[],
          (db as any).orders
        );
      }
    }
    const ordersSnapshot = selectOrdersSnapshotForPersistence(
      ordersCutoverEnabled && Boolean(requestContext?.orderIds?.length),
      requestDomains,
      (db as any).orders
    );
    if (ordersCutoverEnabled && isOrderMutationRequest && requestContext?.orderIds?.length) {
      // Only requests classified as order mutations enter the narrow relational
      // transaction. Other domains continue through their legacy persistence path.
      pendingWrite = saveToMySQL('hoc_app_db', db, undefined, (db as any).orders, true, requestContext.orderIds, requestContext.requestId);
      if (requestContext) {
        requestContext.databaseRef = db as any;
        requestContext.writePromises.push(pendingWrite);
      }
      const changedDomains = ['orders', 'notifications', 'auditLogs', 'operations'];
      pendingWrite.then(success => {
        if (!success) return;
        refreshOrdersSqlCutoverCache(db, requestContext?.orderIds);
        dbRevision++;
        dbLastModified = new Date().toISOString();
        broadcastDatabaseRevision(dbRevision, dbLastModified, changedDomains);
      }).catch(err => {
        console.error('[Orders SQL Cutover] Relational persistence failed:', err?.message || err);
      });
      return pendingWrite;
    }

    const startedAt = performance.now();
    const ordersCutover = isOrdersSqlCutoverEnabled();
    const snapshotForPersistence = ordersCutover ? { ...db, orders: undefined } : db;
    const serializedSnapshot = JSON.stringify(snapshotForPersistence);
    const serializedAt = performance.now();
    // Reuse only the immediately preceding identical, still-pending disk
    // write. Database commits and request confirmations remain independent.
    const queuedAt = performance.now();
    const reuseLocalWrite = pendingLocalSnapshot?.serialized === serializedSnapshot;
    const localSnapshotWrite = reuseLocalWrite ? pendingLocalSnapshot!.write : localSnapshotWriteTail.then(async () => {
      const tempFile = path.join(DB_DIR, `.hoc_db_write_${Date.now()}_${Math.random().toString(36).slice(2)}.tmp`);
      try {
        await fs.promises.mkdir(DB_DIR, { recursive: true });
        await fs.promises.writeFile(tempFile, serializedSnapshot, 'utf-8');
        await fs.promises.rename(tempFile, DB_FILE);
        const localWriteMs = performance.now() - queuedAt;
        const serializeMs = serializedAt - startedAt;
        if (localWriteMs >= 100 || serializeMs >= 100) {
          console.info('[Database Perf] Local snapshot write', JSON.stringify({
            snapshotBytes: Buffer.byteLength(serializedSnapshot),
            serializeMs: Math.round(serializeMs),
            queueAndWriteMs: Math.round(localWriteMs),
            requestId: persistenceRequestContext.getStore()?.requestId
          }));
        }
        return true;
      } catch (error: any) {
        try { await fs.promises.unlink(tempFile); } catch { /* Best-effort cleanup after a failed atomic write. */ }
        console.error('[Database Persistence] Local snapshot write failed:', error?.message || error);
        return false;
      }
    });
    if (!reuseLocalWrite) {
      pendingLocalSnapshot = { serialized: serializedSnapshot, write: localSnapshotWrite };
      localSnapshotWriteTail = localSnapshotWrite.then(() => undefined, () => undefined);
      const clearPending = () => {
        if (pendingLocalSnapshot?.write === localSnapshotWrite) pendingLocalSnapshot = null;
      };
      void localSnapshotWrite.then(clearPending, clearPending);
    }
    pendingWrite = localSnapshotWrite;
    // Increment real-time revision
    dbRevision++;
    dbLastModified = new Date().toISOString();
    const savedRevision = dbRevision;
    const savedAt = dbLastModified;

    // Save instantly to Hostinger MySQL Database if configured. While MySQL is
    // disconnected, local disk remains the established fallback and is still awaited.
    const context = persistenceRequestContext.getStore();
    if (context) context.writePromises.push(localSnapshotWrite);
    if (isMySQLConfigured()) {
      const mysqlStartedAt = performance.now();
      const mysqlWrite = saveToMySQL('hoc_app_db', snapshotForPersistence, serializedSnapshot, ordersSnapshot, false, undefined, context?.requestId);
      void mysqlWrite.then(() => {
        const durationMs = Math.round(performance.now() - mysqlStartedAt);
        if (durationMs >= 500) console.info('[Database Perf] Snapshot MySQL write', JSON.stringify({
          durationMs, snapshotBytes: Buffer.byteLength(serializedSnapshot), requestId: context?.requestId
        }));
      }).catch(() => {});
      const mysqlConnected = getMySQLStatusInfo().connected;
      pendingWrite = Promise.all([localSnapshotWrite, mysqlWrite]).then(([localSaved, mysqlSaved]) => localSaved && mysqlSaved);
      if (context && mysqlConnected) context.writePromises.push(mysqlWrite);
      pendingWrite.then(success => {
        if (success) {
          console.log(`[Hostinger MySQL Real-Time] Synced database revision ${dbRevision} to Hostinger MySQL`);
        } else {
          console.error(`[Hostinger MySQL Real-Time] Failed to persist database revision ${dbRevision} to Hostinger MySQL`);
        }
      }).catch(err => {
        console.warn('[Hostinger MySQL Real-Time] Background save error:', err?.message || err);
      });
    }

    const changedDomains = persistenceRequestContext.getStore()?.domains || ['global'];
    pendingWrite.then(success => {
      if (!success) return;
      const request = requestContext?.requestRef;
      if (!request || (!isCustomerCreationPersistencePath(request.method, request.path) && !isCustomerDeletionPersistencePath(request.method, request.path))) {
        refreshOrdersSqlCutoverCache(db);
      }
      broadcastDatabaseRevision(savedRevision, savedAt, changedDomains);
    }).catch(err => {
      console.error('[Database Persistence] Revision broadcast failed:', err?.message || err);
    });

    // Critical access-control changes are sent to Firestore only after MySQL
    // confirms the primary write.
    if (syncCloud) scheduleFirestoreSync(snapshotForPersistence);
  } catch (err) {
    console.error('Error saving database:', err);
    const context = persistenceRequestContext.getStore();
    if (context) context.writePromises.push(Promise.resolve(false));
    return Promise.resolve(false);
  }
  return pendingWrite;
}

// Automated Snapshot Creator for Disaster Recovery
function createLocalSnapshot(reason = 'auto'): string | null {
  try {
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFile = path.join(BACKUPS_DIR, `snapshot_${reason}_${timestamp}.json`);
      fs.copyFileSync(DB_FILE, backupFile);

      // Keep latest 10 snapshots to save disk space
      try {
        const files = fs.readdirSync(BACKUPS_DIR)
          .filter(f => f.startsWith('snapshot_'))
          .sort()
          .reverse();
        if (files.length > 10) {
          for (const oldFile of files.slice(10)) {
            fs.unlinkSync(path.join(BACKUPS_DIR, oldFile));
          }
        }
      } catch (e) {}

      return backupFile;
    }
  } catch (e) {
    console.warn('[Disaster Recovery] Warning creating snapshot:', e);
  }
  return null;
}

// Bootstrap Hostinger MySQL database connection on startup & Hydrate State (Relational Primary)
async function initHostingerMySQLSync(): Promise<boolean> {
  if (!isMySQLConfigured()) {
    console.log('[Database Startup] MySQL is not configured; local storage mode is active.');
    return true;
  }

  console.log('[Hostinger MySQL] Hydrating the persistent snapshot before accepting API requests...');
  try {
    const pool = await initMySQLPool(true);
    if (!pool) {
      const status = getMySQLStatusInfo();
      console.log(`[Hostinger MySQL] Remote database not reachable on startup (${status.lastError || 'connection unavailable'}). Operating in resilient local storage mode.`);
      return true;
    }

    // This may create a deployment-local fallback file, but it is never sent to
    // MySQL until the remote snapshot and relational tables have been checked.
    const localCurrent = getDatabase();
    const state = await loadFullRelationalDatabase(localCurrent);
    if (!state.isRelational || !state.db) {
      console.warn('[Hostinger MySQL] Remote state could not be read; continuing in resilient local storage mode.');
      return true;
    }

    if (state.hasRemoteSnapshot || state.hasRelationalData) {
      const consolidatedDb = state.db;
      if (isOrdersSqlCutoverEnabled()) refreshOrdersSqlCutoverCache(consolidatedDb);
      createLocalSnapshot('pre_mysql_hydrate');
      const tempFile = path.join(DB_DIR, `.hoc_db_hydrate_${Date.now()}.tmp`);
      fs.writeFileSync(tempFile, JSON.stringify(consolidatedDb, null, 2), 'utf-8');
      fs.renameSync(tempFile, DB_FILE);
      dbRevision++;
      dbLastModified = new Date().toISOString();

      // The remote snapshot is the durable canonical store. Hydration is read
      // only; never rewrite MySQL just because a new deployment has started.
      console.log(`[Hostinger MySQL Startup] Hydrated ${consolidatedDb.products?.length || 0} products, ${consolidatedDb.customers?.length || 0} customers, ${consolidatedDb.members?.length || 0} members, ${consolidatedDb.orders?.length || 0} orders, ${consolidatedDb.enquiries?.length || 0} enquiries and settings before serving requests.`);
      return true;
    }

    // Seed only when both the canonical snapshot and every relational data
    // table are confirmed empty. A failed read must never be treated as empty.
    const currentDb = getDatabase();
    const seeded = await saveToMySQL('hoc_app_db', currentDb);
    if (!seeded) {
      console.warn('[Hostinger MySQL] Initial seed note; continuing in resilient local storage mode.');
      return true;
    }
    console.log('[Hostinger MySQL] Seeded the confirmed-empty database.');
    return true;
  } catch (e) {
    console.warn('[Hostinger MySQL] Startup note: Continuing in resilient local storage mode:', e);
    return true;
  }
}

// ----------------- API ROUTES ----------------- //

// Hostinger MySQL Diagnostics
app.get('/api/admin/hostinger-db-status', async (req: Request, res: Response) => {
  try {
    const isConfigured = isMySQLConfigured();
    const config = getMySQLConfig();
    const statusInfo = getMySQLStatusInfo();
    
    // Attempt pool if not yet connected
    let pool = null;
    try {
      pool = await initMySQLPool();
    } catch (e) {}

    const isConnected = !!pool;
    let message = isConnected 
      ? `Hostinger MySQL (${config.host}:${config.port}) is connected and live!`
      : `Hostinger MySQL is disconnected.`;

    if (!isConnected && statusInfo.accessDeniedIp) {
      message = `Hostinger Whitelist Required: Add Remote IP '${statusInfo.accessDeniedIp}' (or '%') in Hostinger hPanel > Databases > Remote MySQL for user '${statusInfo.user}'.`;
    } else if (!isConnected && statusInfo.lastError) {
      message = `MySQL Standby: ${statusInfo.lastError}`;
    }

    return res.json({
      configured: isConfigured,
      connected: isConnected,
      database: statusInfo.database,
      host: statusInfo.host,
      port: statusInfo.port,
      user: statusInfo.user,
      lastError: statusInfo.lastError,
      accessDeniedIp: statusInfo.accessDeniedIp,
      message
    });
  } catch (err: any) {
    res.status(200).json({ configured: true, connected: false, error: err.message });
  }
});

// Get current MySQL configuration (safe for UI)
app.get('/api/admin/mysql-config', requireAdminAuth, (req: Request, res: Response) => {
  try {
    const persistent = loadPersistentMySQLConfig();
    const status = getMySQLStatusInfo();
    res.json({
      host: persistent.host,
      user: persistent.user,
      hasPassword: !!persistent.password,
      database: persistent.database,
      port: persistent.port,
      updatedAt: persistent.updatedAt,
      connected: status.connected,
      accessDeniedIp: status.accessDeniedIp
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Update & save persistent MySQL credentials
app.post('/api/admin/mysql-config', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { host, user, password, database, port } = req.body || {};
    const explicitConfig = {
      host: String(host || '').trim(),
      user: String(user || '').trim(),
      password: String(password || ''),
      database: String(database || '').trim(),
      port: Number(port)
    };

    if (!explicitConfig.host || !explicitConfig.user || !explicitConfig.password ||
        !Number.isInteger(explicitConfig.port) || explicitConfig.port < 1 || explicitConfig.port > 65535 ||
        !explicitConfig.database) {
      return res.status(400).json({
        success: false,
        error: 'Enter a complete database configuration. No values are filled from defaults.'
      });
    }

    // Verify the exact values entered in the form before storing them. A failed
    // connection must not be reported as a successful save/reconnect.
    const test = await testMySQLConnection(explicitConfig);
    if (!test.success) {
      return res.status(400).json({
        success: false,
        connected: false,
        error: test.message,
        status: getMySQLStatusInfo()
      });
    }

    const updated = savePersistentMySQLConfig(explicitConfig);
    resetMySQLPool();
    const activePool = await initMySQLPool(true);
    const status = getMySQLStatusInfo();

    if (!activePool) {
      return res.status(503).json({
        success: false,
        connected: false,
        error: status.lastError || 'The entered MySQL credentials passed the one-off test but the application pool did not reconnect.',
        status
      });
    }

    return res.json({
      success: true,
      connected: true,
      config: {
        host: updated.host,
        user: updated.user,
        database: updated.database,
        port: updated.port,
        hasPassword: !!updated.password
      },
      status
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, connected: false, error: err.message });
  }
});

// Live test MySQL credentials without saving
app.post('/api/admin/mysql-test', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { host, user, password, database, port } = req.body || {};
    const result = await testMySQLConnection({ host, user, password, database, port });
    res.json(result);
  } catch (err: any) {
    res.status(200).json({ success: false, message: err?.message || 'Connection test failed' });
  }
});

// Pull all data from Hostinger MySQL (Emergency Recovery - Relational Primary)
app.post('/api/admin/mysql-pull', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const pool = await initMySQLPool(true);
    if (!pool) {
      const status = getMySQLStatusInfo();
      return res.status(400).json({ 
        success: false, 
        message: status.accessDeniedIp 
          ? `Cannot connect: Add IP ${status.accessDeniedIp} (or %) in Hostinger hPanel > Databases > Remote MySQL`
          : `Hostinger MySQL connection failed: ${status.lastError || 'Standby'}` 
      });
    }

    const localCurrent = getDatabase();
    const { db: dbFromMySQL, relationalProductsCount, relationalEnquiriesCount } = await loadFullRelationalDatabase(localCurrent);
    if (!dbFromMySQL) {
      return res.status(404).json({ success: false, message: 'No stored app database found in Hostinger MySQL tables.' });
    }

    createLocalSnapshot('manual_pull_backup');
    fs.writeFileSync(DB_FILE, JSON.stringify(dbFromMySQL, null, 2), 'utf-8');
    dbRevision++;
    dbLastModified = new Date().toISOString();

    // Synchronize hoc_kv_store so JSON snapshot aligns with relational tables
    saveToMySQL('hoc_app_db', dbFromMySQL).catch(() => {});

    res.json({
      success: true,
      message: `Successfully pulled & restored ${dbFromMySQL.products?.length || 0} products (${relationalProductsCount} from relational table), ${dbFromMySQL.categories?.length || 0} categories, and ${dbFromMySQL.enquiries?.length || 0} enquiries (${relationalEnquiriesCount} from relational table) from Hostinger MySQL!`,
      productsCount: dbFromMySQL.products?.length || 0,
      categoriesCount: dbFromMySQL.categories?.length || 0,
      enquiriesCount: dbFromMySQL.enquiries?.length || 0,
      relationalProductsCount,
      relationalEnquiriesCount
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Safe, Read-Only MySQL Reconciliation Diagnostic Endpoint (No mutations, no deletions, no auto-sync)
app.get('/api/admin/mysql-reconciliation', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const localDb = getDatabase();
    const report = await runMySQLReconciliationDiagnostic(localDb);
    res.json(report);
  } catch (err: any) {
    console.error('[MySQL Reconciliation Endpoint Error]:', err);
    res.status(500).json({ error: err?.message || 'Reconciliation diagnostic failed' });
  }
});

// Read-only Orders/Order Items parity preflight. Admin authorization is required;
// the helper does not initialize MySQL or repair/save either data source.
app.get('/api/admin/orders-reconciliation/preflight', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const report = await runOrdersReconciliationPreflight(getDatabase());
    res.json(report);
  } catch (err: any) {
    console.error('[Orders Reconciliation Endpoint Error]:', err);
    res.status(500).json({ error: err?.message || 'Orders reconciliation preflight failed' });
  }
});

// Explicit Admin Reconciliation Recovery Endpoint (Creates pre-recovery snapshot and merges missing records)
app.post('/api/admin/mysql-reconciliation-recover', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { recoverProducts = true, recoverEnquiries = true, specificProductIds, specificEnquiryIds } = req.body || {};

    // 1. Safe snapshot prior to any mutation
    createLocalSnapshot('pre_reconciliation_recovery');

    const db = getDatabase();
    const result = await recoverMissingMySQLRecords(db, {
      recoverProducts,
      recoverEnquiries,
      specificProductIds,
      specificEnquiryIds
    });

    if (result.success) {
      // 2. Persist reconciled database locally and to hoc_kv_store
      saveDatabase(db);

      // 3. Log admin audit action
      const adminUser = (req as any).adminUser?.email || 'admin';
      logAdminAuditAction(
        adminUser,
        'RECONCILIATION_RECOVERY',
        'DATABASE',
        'MULTIPLE',
        {
          recoveredProductsCount: result.recoveredProducts.length,
          recoveredEnquiriesCount: result.recoveredEnquiries.length,
          recoveredProducts: result.recoveredProducts,
          newTotalProducts: result.newTotalProducts,
          newTotalEnquiries: result.newTotalEnquiries
        }
      ).catch(() => {});
    }

    res.json(result);
  } catch (err: any) {
    console.error('[MySQL Reconciliation Recovery Error]:', err);
    res.status(500).json({ success: false, message: err?.message || 'Recovery failed' });
  }
});

// Export full JSON database backup
app.get('/api/admin/database-export', requireAdminAuth, (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const filename = `hoc_backup_${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(db, null, 2));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Import full JSON database backup
app.post('/api/admin/database-import', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const imported = req.body;
    if (!imported || typeof imported !== 'object' || !Array.isArray(imported.products)) {
      return res.status(400).json({ success: false, message: 'Invalid backup file: missing products array.' });
    }

    createLocalSnapshot('pre_import_backup');
    saveDatabase(imported);

    res.json({
      success: true,
      message: `Successfully imported backup with ${imported.products.length} products and ${imported.categories?.length || 0} categories!`,
      productsCount: imported.products.length
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/admin/mysql-sync', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    resetMySQLPool();
    const pool = await initMySQLPool(true);
    const db = getDatabase();
    const success = await saveToMySQL('hoc_app_db', db);
    const statusInfo = getMySQLStatusInfo();
    if (success && pool) {
      return res.json({ 
        success: true, 
        connected: true, 
        message: 'All records and photos successfully synchronized with Hostinger MySQL Database!' 
      });
    } else {
      return res.status(503).json({
        success: false,
        fallback: false,
        connected: false,
        error: 'PERSISTENCE_FAILED',
        accessDeniedIp: statusInfo.accessDeniedIp,
        message: 'MySQL sync was not confirmed. No success was reported; review the database state before retrying.'
      });
    }
  } catch (err: any) {
    res.status(503).json({ success: false, fallback: false, connected: false, error: 'PERSISTENCE_FAILED', message: 'MySQL sync could not be confirmed: ' + (err.message || '') });
  }
});

// Firestore Cloud Synchronization Diagnostics & Manual Trigger
app.get('/api/admin/firestore-status', async (req: Request, res: Response) => {
  try {
    const status = await getFirestoreSyncStatus();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/firestore-sync', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { action } = req.body || {};
    const db = getDatabase();
    if (action === 'pull') {
      const cloudDb = await pullDatabaseFromFirestore();
      if (cloudDb && cloudDb.products) {
        const mergedDb = {
          ...db,
          ...cloudDb,
          products: cloudDb.products,
          categories: cloudDb.categories && cloudDb.categories.length ? cloudDb.categories : db.categories,
          settings: cloudDb.settings || db.settings
        };
        const initialized = ensureCrmDataInitialized(mergedDb);
        fs.writeFileSync(DB_FILE, JSON.stringify(initialized, null, 2), 'utf-8');
        return res.json({ success: true, message: `Successfully pulled ${cloudDb.products.length} products from Firestore cloud` });
      }
      return res.json({ success: false, message: 'Firestore returned no records to pull' });
    } else {
      const ok = await pushDatabaseToFirestore(db);
      return res.json({ success: ok, message: ok ? 'Database successfully pushed to Firestore cloud' : 'Failed to push to Firestore' });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Health & Real-Time Sync Status
app.get(['/health', '/ping'], (req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    databaseReady: !isMySQLConfigured() || mysqlStartupReady,
    time: new Date().toISOString()
  });
});

app.get('/api/health', (req: Request, res: Response) => {
  // This is a liveness endpoint: keep it available while persistence hydrates.
  res.json({
    status: 'ok',
    databaseReady: !isMySQLConfigured() || mysqlStartupReady,
    time: new Date().toISOString()
  });
});

// Real-Time Database Revision Check (for instant multi-tab & multi-user live synchronization)
app.get('/api/db-version', (req: Request, res: Response) => {
  const mysqlStatus = getMySQLStatusInfo();
  res.json({
    revision: dbRevision,
    lastModified: dbLastModified,
    mySqlConnected: !!mysqlStatus.connected,
    mySqlConfigured: isMySQLConfigured()
  });
});

// Helper to verify admin authority on public endpoints
function isRequestAdmin(req: Request): boolean {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') 
    ? authHeader.substring(7).trim() 
    : ((req.headers['x-auth-token'] as string) || (req.query.token as string) || '').trim();

  if (!token) return false;
  if ((req as any).user) {
    const session = (req as any).user;
    const role = String(session?.role || '').toUpperCase();
    return role === 'MAIN_ADMIN' || role === 'ADMIN';
  }
  return false;
}

// These reads are scoped to the current revision. Authentication middleware
// runs before this cache; private enquiry reads additionally require admin auth.
const settingsResponseCache = createRevisionJsonCache({ revision: () => dbRevision, eligible: () => true });
const catalogueResponseCache = createRevisionJsonCache({ revision: () => dbRevision, eligible: () => true });
const enquiryResponseCache = createRevisionJsonCache({ revision: () => dbRevision, eligible: () => true });

// Products
app.get('/api/products', catalogueResponseCache, async (req: Request, res: Response) => {
  const db = getDatabase();
  const { category, search, status, featured } = req.query;
  const isAdmin = isRequestAdmin(req);

  let filtered = [...(isProductsSqlCutoverEnabled() ? await loadProductsFromMySQL() : db.products)];

  // PUBLIC API PRIVACY GUARD: Public visitors cannot view hidden or test products
  if (isAdmin) {
    if (status && status !== 'all') {
      filtered = filtered.filter(p => p.status === status);
    }
  } else {
    // Non-admin / public callers only receive active products
    filtered = filtered.filter(p => p.status === 'active');
  }

  if (featured === 'true') {
    filtered = filtered.filter(p => p.featured);
  }

  if (category && category !== 'all') {
    filtered = filtered.filter(p => p.categoryId === category || p.categoryName?.toLowerCase() === (category as string).toLowerCase());
  }

  if (search) {
    const q = (search as string).toLowerCase().trim();
    filtered = filtered.filter(p => {
      const inModel = p.modelNumber?.toLowerCase().includes(q);
      const inName = p.name?.toLowerCase().includes(q);
      const inCat = p.categoryName?.toLowerCase().includes(q);
      const inWatt = p.wattage?.toLowerCase().includes(q);
      const inDesc = p.description?.toLowerCase().includes(q);
      const inLed = p.ledType?.toLowerCase().includes(q);
      const inSpec = p.specifications?.some(s => s.name?.toLowerCase().includes(q) || s.value?.toLowerCase().includes(q));
      return inModel || inName || inCat || inWatt || inDesc || inLed || inSpec;
    });
  }

  filtered.sort((a, b) => (a.displayOrder || 999) - (b.displayOrder || 999));
  res.json(filtered);
});

app.get('/api/products/:slugOrId', async (req: Request, res: Response, next: NextFunction) => {
  const { slugOrId } = req.params;
  if (slugOrId === 'compatibility-rules' || slugOrId === 'compatibility-logic' || slugOrId.startsWith('compatibility-logic/')) {
    return next();
  }
  const db = getDatabase();
  const productRecords = isProductsSqlCutoverEnabled() ? await loadProductsFromMySQL() : db.products;
  const product = productRecords.find(p => p.slug === slugOrId || p.id === slugOrId);

  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }

  // PUBLIC API PRIVACY GUARD: If product is hidden, only authenticated admin can view it
  const isAdmin = isRequestAdmin(req);
  if (product.status === 'hidden' && !isAdmin) {
    return res.status(404).json({ error: 'Product not found' });
  }

  // Increment views
  const expectedUpdatedAt = product.updatedAt;
  product.viewsCount = (product.viewsCount || 0) + 1;
  if (isProductsSqlCutoverEnabled()) { await saveProductToMySQL(product, expectedUpdatedAt); notifyCatalogSqlCommit(); }
  else saveDatabase(db);

  res.json(product);
});

// Individual Product Architectural PDF Specification Sheet
app.get('/api/products/:slugOrId/pdf-spec', async (req: Request, res: Response) => {
  try {
    const db = getDatabase();
    const { slugOrId } = req.params;
    const cleanId = String(slugOrId).trim().toLowerCase();
    const productRecords = isProductsSqlCutoverEnabled() ? await loadProductsFromMySQL() : db.products;
    const product = productRecords.find(p => 
      p.slug?.toLowerCase() === cleanId || 
      p.id?.toLowerCase() === cleanId || 
      p.modelNumber?.toLowerCase() === cleanId
    );

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const pdfBuffer = await generateProductPdf(product, db.settings);
    const cleanFileName = `HOC_Light_Model_${product.modelNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}_Datasheet.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', pdfBuffer.length.toString());
    res.setHeader('Content-Disposition', `attachment; filename="${cleanFileName}"`);
    return res.end(Buffer.from(pdfBuffer));
  } catch (err: any) {
    console.error('Error generating product PDF specification:', err);
    return res.status(500).json({ error: 'Failed to generate product specification PDF', details: err?.message });
  }
});

const isSettingsMediaName = (name: string) => /^(?:startup|hoc_sim|setting|hoc_logo|lacto_logo|brand|pwa|icon|favicon|brochure|prod|cat|category)[_-]/i.test(name);
const operationalPhotoKey = (url: URL) => /^https?:/.test(url.protocol) ? url.origin + url.pathname : '';
const localOperationalPhotoOrigin = 'https://local-operational-media.invalid';
const getPhotoKey = (source: string) => operationalPhotoKey(new URL(source, localOperationalPhotoOrigin));

async function cacheUploadedOperationalPhoto(source: string, fileData: string): Promise<Buffer | null> {
  const bytes = thumbnailFromDataUrl(fileData);
  if (!bytes) return null;
  try {
    return await getOperationalThumbnail(getPhotoKey(source), async () => bytes);
  } catch (error) {
    console.warn('[Operational thumbnail] Upload preview deferred:', (error as Error).name);
    return null;
  }
}

// Historic photos acquire a small, persistent MySQL preview on their first visible request.
app.get('/api/operational-photo-thumbnail', async (req: Request, res: Response) => {
  const role = String((req as any).user?.role || '').toUpperCase();
  if (!['MAIN_ADMIN', 'ADMIN', 'FACTORY_MANAGER', 'FACTORY_HEAD', 'ACCOUNTING',
    'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE', 'SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(role)) {
    return res.sendStatus(403);
  }
  const source = typeof req.query.source === 'string' ? req.query.source : '';
  if (!source || source.length > 4096) return res.sendStatus(400);
  try {
    const url = new URL(source, localOperationalPhotoOrigin);
    const filename = path.posix.basename(url.pathname);
    if (!/^[\w.-]+\.(?:jpe?g|png|webp|gif|bmp|avif)$/i.test(filename) || isSettingsMediaName(filename)) return res.sendStatus(404);
    const local = source.startsWith('/') && !source.startsWith('//') &&
      ['/uploads/' + filename, '/data/uploads/' + filename].includes(url.pathname);
    const thumbnail = await getOperationalThumbnail(local ? getPhotoKey(url.pathname.replace(/^\/data\//, '/')) : getPhotoKey(source), async () => {
      if (!local) return readR2PhotoForThumbnail(source);
      for (const dir of getAllCandidateUploadDirs()) {
        const filePath = path.join(dir, filename);
        const stat = await fs.promises.stat(filePath).catch(() => null);
        if (stat?.isFile() && stat.size <= 15 * 1024 * 1024) return fs.promises.readFile(filePath);
      }
      return null;
    });
    if (!thumbnail) return res.sendStatus(404);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.type('image/webp').send(thumbnail);
  } catch {
    return res.sendStatus(404);
  }
});

// Scoped image upload for authenticated PCB job-work parties. The return submission
// stores the persistent photo URL alongside its voucher details in the application database.
app.post('/api/mounting-pcb/party-return-photo', async (req: Request, res: Response) => {
  const user = (req as any).user;
  if (String(user?.role || '').toUpperCase() !== 'PCB_JOB_WORK_PARTY') {
    return res.status(403).json({ error: 'PCB job-work party access is required to upload this voucher photo.' });
  }
  try {
    const { dataUrl, name } = req.body || {};
    if (typeof dataUrl !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,/i.test(dataUrl)) {
      return res.status(400).json({ error: 'Choose a valid JPEG, PNG, WebP, or GIF voucher image.' });
    }
    const cleanPrefix = String(name || 'pcb_return_voucher').replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 60);
    const savedUrl = await saveBase64Image(dataUrl, cleanPrefix);
    const thumbnail = await cacheUploadedOperationalPhoto(savedUrl, dataUrl);
    const thumbnailUrl = thumbnail
      ? await saveBase64Image('data:image/webp;base64,' + thumbnail.toString('base64'), cleanPrefix + '_thumb')
      : undefined;
    const browserUrl = thumbnailUrl ? savedUrl + '?thumbnail=' + encodeURIComponent(thumbnailUrl) : savedUrl;
    const { status: storageStatus } = getWritableUploadsDir();
    const isPersistent = isR2Url(savedUrl) || storageStatus.persistenceStatus === 'verified';
    if (!isPersistent) {
      return res.status(503).json({ error: 'Voucher photo storage is not configured for durable uploads. Contact the administrator before submitting this voucher.' });
    }
    return res.json({
      success: true,
      url: browserUrl,
      fullUrl: savedUrl,
      thumbnailUrl,
      storage: isR2Url(savedUrl) ? 'cloudflare_r2' : 'persistent_disk',
      isPersistent: true
    });
  } catch (err: any) {
    console.error('Error in PCB party voucher photo upload:', err);
    return res.status(500).json({ error: err?.message || 'Failed to save the PCB voucher photo.' });
  }
});

// Standalone upload endpoint for images, WebM clips, PDFs, camera photos, Bilty receipts, and invoices (Requires Admin Auth)
app.post(['/api/upload', '/api/upload/image', '/api/upload/stage-photo'], requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { image, file, dataUrl, thumbnailDataUrl, name } = req.body || {};
    const fileData = file || image || dataUrl;
    if (!fileData || typeof fileData !== 'string') {
      return res.status(400).json({ error: 'Missing file data in upload request payload.' });
    }

    if (req.path === '/api/upload/stage-photo' && !isValidStagePhotoUpload(fileData)) {
      return res.status(422).json({ error: STAGE_PHOTO_ERROR });
    }
    const stagePhotoDimensions = req.path === '/api/upload/stage-photo' ? getStagePhotoDimensions(fileData) : null;

    const cleanPrefix = (name || 'upload').replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 30);
    const isStartupSceneUpload = cleanPrefix.startsWith('startup_scene_');
    if (isStartupSceneUpload) {
      const startupMediaType = /^data:([^;,]+)/i.exec(fileData)?.[1]?.toLowerCase();
      const supportedStartupTypes = new Set([
        'video/webm',
        'image/webp',
        'image/gif',
        'image/jpeg',
        'image/png',
        'image/bmp'
      ]);
      if (!startupMediaType || !supportedStartupTypes.has(startupMediaType)) {
        return res.status(415).json({ error: 'Startup preview supports WebM video and WebP, GIF, JPG, PNG, or BMP images.' });
      }
    }
    const savedUrl = await saveBase64Image(fileData, cleanPrefix);
    if (req.path === '/api/upload/stage-photo' || (!isSettingsMediaName(cleanPrefix) &&
        /(?:visit|packing|parcel|bilty|dispatch|material|quality|pcb|qc|delivery|order)/i.test(cleanPrefix))) {
      await cacheUploadedOperationalPhoto(savedUrl, fileData);
    }
    const thumbnailUrl = typeof thumbnailDataUrl === 'string' && thumbnailDataUrl.startsWith('data:image/')
      ? await saveBase64Image(thumbnailDataUrl, cleanPrefix + '_thumb')
      : undefined;
    const browserUrl = thumbnailUrl
      ? savedUrl + (savedUrl.includes('?') ? '&' : '?') + 'thumbnail=' + encodeURIComponent(thumbnailUrl)
      : savedUrl;

    const { status: storageStatus } = getWritableUploadsDir();
    const isR2 = isR2Url(savedUrl);

    const warningMessage = (!isR2 && !storageStatus.configured && !storageStatus.isOutsideDeploymentFolder)
      ? storageStatus.configurationMessage
      : undefined;

    return res.json({
      success: true,
      url: savedUrl,
      ...(stagePhotoDimensions ? stagePhotoDimensions : {}),
      storage: isR2 ? 'cloudflare_r2' : (storageStatus.persistenceStatus === 'verified' ? 'persistent_disk' : 'local_disk'),
      isPersistent: isR2 || storageStatus.persistenceStatus === 'verified',
      warning: warningMessage,
      message: warningMessage ? `Image saved on server, but persistent storage is unverified: ${warningMessage}` : 'Image saved successfully on persistent storage.'
    });
  } catch (err: any) {
    console.error('Error in /api/upload endpoint:', err);
    return res.status(500).json({ error: err?.message || 'Failed to process image upload' });
  }
});

// Generated PI images use the same staff roles as the order and inquiry PI flows.
app.post('/api/upload/generated-pi', async (req: Request, res: Response) => {
  const actor = (req as any).user;
  if (!actor) return res.status(401).json({ error: 'Sign in again to upload the PI image.' });
  if (!['ACCOUNTING', 'SALES_REPRESENTATIVE', 'SALES_HEAD', 'ADMIN', 'MAIN_ADMIN'].includes(String(actor.role || '').toUpperCase())) {
    return res.status(403).json({ error: 'Your role cannot upload generated PI images.' });
  }

  const { dataUrl, name } = req.body || {};
  const imageMatch = typeof dataUrl === 'string'
    ? /^data:(image\/(?:png|jpeg|webp));base64,([a-z0-9+/=]+)$/i.exec(dataUrl)
    : null;
  if (!imageMatch) return res.status(400).json({ error: 'A generated PNG, JPEG, or WebP image is required.' });
  const imageBytes = Buffer.from(imageMatch[2], 'base64');
  const imageMime = imageMatch[1].toLowerCase();
  const validSignature = imageMime === 'image/png'
    ? imageBytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : imageMime === 'image/jpeg'
      ? imageBytes[0] === 0xff && imageBytes[1] === 0xd8 && imageBytes[2] === 0xff
      : imageBytes.subarray(0, 4).toString('ascii') === 'RIFF' && imageBytes.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!validSignature) return res.status(400).json({ error: 'Generated PI image data is invalid.' });
  if (imageBytes.length > 409600) return res.status(413).json({ error: 'Generated PI images must be 400 KB or smaller.' });

  try {
    const reference = typeof name === 'string' ? name.replace(/^PI-/i, '') : '';
    const url = await saveBase64Image(dataUrl, 'PI-' + reference.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 27));
    return res.json({ success: true, url, generatedPiReceipt: issueGeneratedPiReceipt(url, String(req.body?.referenceId || ''), actor) });
  } catch (error) {
    console.error('Generated PI image upload failed:', error);
    return res.status(500).json({ error: 'Could not store the generated PI image. Please retry.' });
  }
});

// Admin Safe Storage Diagnostic Endpoint (Requires Admin Auth)
app.get('/api/admin/upload-storage-diagnostics', requireAdminAuth, (req: Request, res: Response) => {
  const { status } = getWritableUploadsDir();

  res.json({
    configured: status.configured,
    exists: status.exists,
    readable: status.readable,
    writable: status.writable,
    isOutsideDeploymentFolder: status.isOutsideDeploymentFolder,
    persistenceStatus: status.persistenceStatus,
    currentDeploymentId: status.currentDeploymentId,
    markerFound: status.markerFound,
    fileCount: status.fileCount,
    sanitizedPath: status.sanitizedPath,
    message: status.configurationMessage
  });
});

// Admin Cloudflare R2 Storage Status Diagnostic
app.get('/api/admin/r2-status', requireAdminAuth, (req: Request, res: Response) => {
  const configured = isR2Configured();
  const config = getR2Config();
  res.json({
    configured,
    bucketName: config?.bucketName || null,
    publicUrl: config?.publicUrl || null,
    message: configured
      ? `Cloudflare R2 object storage is ACTIVE for bucket "${config?.bucketName}"!`
      : 'Cloudflare R2 is not configured. Uploads are using local persistent disk storage.'
  });
});

// Admin One-Click Cloudflare R2 Migration Endpoint
app.post('/api/admin/r2-migrate', requireAdminAuth, async (req: Request, res: Response) => {
  if (!isR2Configured()) {
    return res.status(400).json({
      success: false,
      message: 'Cloudflare R2 environment variables are not configured on server.'
    });
  }

  try {
    const db = getDatabase();
    let migratedCount = 0;
    const urlMap: Record<string, string> = {};

    const migrateLocalUrl = async (localUrl: string, prefix = 'migrated'): Promise<string> => {
      if (!localUrl || typeof localUrl !== 'string' || !localUrl.startsWith('/uploads/')) {
        return localUrl;
      }
      if (urlMap[localUrl]) {
        return urlMap[localUrl];
      }

      const fileName = path.basename(localUrl);
      let filePath = '';
      for (const dir of getAllCandidateUploadDirs()) {
        const candidatePath = path.join(dir, fileName);
        if (fs.existsSync(candidatePath)) {
          filePath = candidatePath;
          break;
        }
      }

      if (filePath && fs.existsSync(filePath)) {
        const fileBuffer = fs.readFileSync(filePath);
        let mimeType = 'image/jpeg';
        if (fileName.endsWith('.png')) mimeType = 'image/png';
        else if (fileName.endsWith('.webp')) mimeType = 'image/webp';
        else if (fileName.endsWith('.svg')) mimeType = 'image/svg+xml';
        else if (fileName.endsWith('.pdf')) mimeType = 'application/pdf';

        const r2Res = await uploadToR2(fileBuffer, `${prefix}_${fileName.split('.')[0]}`, mimeType);
        urlMap[localUrl] = r2Res.url;
        migratedCount++;
        console.log(`[R2Migrate] Migrated local file ${fileName} -> R2 URL: ${r2Res.url}`);
        return r2Res.url;
      }

      return localUrl;
    };

    // Migrate product images
    for (const prod of db.products) {
      if (prod.mainImage) {
        prod.mainImage = await migrateLocalUrl(prod.mainImage, `prod_${prod.modelNumber || prod.id}`);
      }
      if (Array.isArray(prod.images)) {
        prod.images = await Promise.all(
          prod.images.map(img => migrateLocalUrl(img, `prod_${prod.modelNumber || prod.id}`))
        );
      }
    }

    // Migrate settings logos
    if (db.settings) {
      if (db.settings.hocLogoUrl) {
        db.settings.hocLogoUrl = await migrateLocalUrl(db.settings.hocLogoUrl, 'setting_hoc_logo');
      }
      if (db.settings.lactoLogoUrl) {
        db.settings.lactoLogoUrl = await migrateLocalUrl(db.settings.lactoLogoUrl, 'setting_lacto_logo');
      }
    }

    saveDatabase(db);

    res.json({
      success: true,
      migratedCount,
      message: `Successfully migrated ${migratedCount} local image(s) to Cloudflare R2 object storage!`
    });
  } catch (err: any) {
    console.error('Error during R2 migration:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/products', requireAdminAuth, async (req: Request, res: Response) => {
  const db = getDatabase();
  const productData = req.body;
  const normalized = await normalizeProductImages(productData);

  const newProduct: Product = {
    ...normalized,
    id: normalized.id || `prod-${Date.now()}`,
    displayOrder: normalized.displayOrder || db.products.length + 1,
    status: normalized.status || 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (isProductsSqlCutoverEnabled()) { await saveProductToMySQL(newProduct); db.products.push(newProduct); notifyCatalogSqlCommit(); }
  else { db.products.push(newProduct); saveDatabase(db); }
  // Persist directly to Firestore collection
  syncDocToFirestore('products', newProduct.id, newProduct).catch(err => {
    console.error('[FirestoreSync] Error syncing new product to cloud:', err);
  });

  res.status(201).json(newProduct);
});

app.put('/api/products/:id', requireAdminAuth, async (req: Request, res: Response, next: NextFunction) => {
  const { id } = req.params;
  if (id === 'compatibility-rules' || id === 'compatibility-logic' || id.startsWith('compatibility-logic/') || id.includes('compatibility-logic')) {
    return next();
  }
  const db = getDatabase();
  const productRecords = isProductsSqlCutoverEnabled() ? await loadProductsFromMySQL() : db.products;
  const index = productRecords.findIndex(p => p.id === id);

  if (index === -1) {
    return res.status(404).json({ error: 'Product not found' });
  }

  const existingProduct = productRecords[index];
  const oldMainImage = existingProduct.mainImage;
  const oldImages = Array.isArray(existingProduct.images) ? [...existingProduct.images] : [];

  const normalized = await normalizeProductImages(req.body);

  // Preserve existing uploaded photos if update payload didn't supply replacement photos
  if (!normalized.mainImage && existingProduct.mainImage) {
    normalized.mainImage = existingProduct.mainImage;
  }
  if ((!normalized.images || normalized.images.length === 0) && existingProduct.images && existingProduct.images.length > 0) {
    normalized.images = existingProduct.images;
  }

  productRecords[index] = {
    ...existingProduct,
    ...normalized,
    ...(isProductsSqlCutoverEnabled() ? { id } : {}),
    updatedAt: new Date().toISOString()
  };

  if (isProductsSqlCutoverEnabled()) {
    const expectedUpdatedAt = String(req.header('If-Match') || '').replace(/^"|"$/g, '');
    await saveProductToMySQL(productRecords[index], expectedUpdatedAt || undefined);
    notifyCatalogSqlCommit();
    db.products = db.products.map(product => product.id === id ? productRecords[index] : product);
  } else {
    db.products[index] = productRecords[index];
    saveDatabase(db);
  }
  // Persist directly to Firestore collection
  syncDocToFirestore('products', id, productRecords[index]).catch(err => {
    console.error('[FirestoreSync] Error syncing updated product to cloud:', err);
  });

  // Identify removed images and clean up if unused
  const newMainImage = productRecords[index].mainImage;
  const newImages = Array.isArray(productRecords[index].images) ? productRecords[index].images : [];

  if (oldMainImage && oldMainImage !== newMainImage && !newImages.includes(oldMainImage)) {
    deleteUnusedImage(oldMainImage, id).catch(() => {});
  }
  for (const img of oldImages) {
    if (img && img !== newMainImage && !newImages.includes(img)) {
      deleteUnusedImage(img, id).catch(() => {});
    }
  }

  res.json(productRecords[index]);
});

app.delete('/api/products/:id', requireAdminAuth, async (req: Request, res: Response, next: NextFunction) => {
  const { id } = req.params;
  if (id === 'compatibility-rules' || id === 'compatibility-logic' || id.startsWith('compatibility-logic/') || id.includes('compatibility-logic')) {
    return next();
  }
  const db = getDatabase();
  const productRecords = isProductsSqlCutoverEnabled() ? await loadProductsFromMySQL() : db.products;
  const productToDelete = productRecords.find(p => p.id === id);

  if (!productToDelete) {
    return res.status(404).json({ error: 'Product not found' });
  }
  if (isProductsSqlCutoverEnabled()) {
    const expectedUpdatedAt = String(req.header('If-Match') || '').replace(/^"|"$/g, '');
    if (!expectedUpdatedAt || expectedUpdatedAt !== String(productToDelete.updatedAt || '')) {
      return res.status(409).json({ error: 'Product changed since it was loaded. Refresh and retry.' });
    }
  }

  if (isProductsSqlCutoverEnabled()) {
    await deleteCatalogProductFromMySQL(id, String(productToDelete.updatedAt || ''));
    db.products = db.products.filter(p => p.id !== id);
    if (!db.deletedRecordIds) db.deletedRecordIds = [];
    if (!db.deletedRecordIds.includes(id)) db.deletedRecordIds.push(id);
    notifyCatalogSqlCommit();
  } else {
    db.products = db.products.filter(p => p.id !== id);
    if (!db.deletedRecordIds) db.deletedRecordIds = [];
    if (!db.deletedRecordIds.includes(id)) db.deletedRecordIds.push(id);
    saveDatabase(db);
    deleteProductFromMySQL(id).catch(() => {});
  }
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

app.post('/api/products/clear-configurations', requireAdminAuth, async (req: Request, res: Response) => {
  const db = getDatabase();
  const productRecords = isProductsSqlCutoverEnabled() ? await loadProductsFromMySQL() : db.products;
  const configuredProducts = productRecords.map(p => ({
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
  if (isProductsSqlCutoverEnabled()) { await saveProductsToMySQL(configuredProducts, Object.fromEntries(productRecords.map(product => [String(product.id), String(product.updatedAt || '')]))); db.products = configuredProducts; notifyCatalogSqlCommit(); }
  else { db.products = configuredProducts; saveDatabase(db); }
  res.json({ success: true, message: 'All preset configurations cleared across all products' });
});

app.post('/api/products/:id/duplicate', requireAdminAuth, async (req: Request, res: Response) => {
  const db = getDatabase();
  const { id } = req.params;
  const productRecords = isProductsSqlCutoverEnabled() ? await loadProductsFromMySQL() : db.products;
  const source = productRecords.find(p => p.id === id);

  if (!source) {
    return res.status(404).json({ error: 'Product not found' });
  }

  const duplicated: Product = {
    ...JSON.parse(JSON.stringify(source)),
    id: `prod-${Date.now()}`,
    name: `${source.name} (Copy)`,
    slug: `${source.slug}-copy-${Date.now().toString().slice(-4)}`,
    displayOrder: productRecords.length + 1,
    viewsCount: 0,
    enquiriesCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  if (isProductsSqlCutoverEnabled()) { await duplicateCatalogProductToMySQL(id, String(source.updatedAt || ''), duplicated); db.products.push(duplicated); notifyCatalogSqlCommit(); }
  else { db.products.push(duplicated); saveDatabase(db); }
  res.status(201).json(duplicated);
});

app.put('/api/products/reorder', requireAdminAuth, async (req: Request, res: Response) => {
  const db = getDatabase();
  const { orderedIds } = req.body; // array of product ids in order
  const productRecords = isProductsSqlCutoverEnabled() ? await loadProductsFromMySQL() : db.products;

  if (!Array.isArray(orderedIds)) {
    return res.status(400).json({ error: 'orderedIds must be an array' });
  }

  orderedIds.forEach((id: string, index: number) => {
    const prod = productRecords.find(p => p.id === id);
    if (prod) {
      prod.displayOrder = index + 1;
    }
  });

  if (isProductsSqlCutoverEnabled()) { await saveProductsToMySQL(productRecords, Object.fromEntries(productRecords.map(product => [String(product.id), String(product.updatedAt || '')]))); db.products = productRecords; notifyCatalogSqlCommit(); }
  else saveDatabase(db);
  res.json({ success: true });
});

// Categories
app.get('/api/categories', catalogueResponseCache, async (req: Request, res: Response) => {
  const db = getDatabase();
  const categoryRecords = isCategoriesSqlCutoverEnabled() ? await loadCategoriesFromMySQL() : db.categories;
  if (isCategoriesSqlCutoverEnabled()) {
    res.setHeader('X-Catalogue-Version-Map', JSON.stringify(Object.fromEntries(categoryRecords.map((category: any) => [category.id, category.sqlUpdatedAt]))));
  }
  const sorted = [...categoryRecords].sort((a, b) => (a.displayOrder || 99) - (b.displayOrder || 99));
  res.json(sorted.map((category: any) => { const { sqlUpdatedAt, ...payload } = category; return payload; }));
});

app.post('/api/categories', requireAdminAuth, async (req: Request, res: Response) => {
  const db = getDatabase();
  const newCat: Category = {
    ...req.body,
    id: req.body.id || `cat-${Date.now()}`,
    displayOrder: req.body.displayOrder || db.categories.length + 1
  };
  if (isCategoriesSqlCutoverEnabled()) {
    const version = await saveCategoryToMySQL(newCat, undefined, true);
    db.categories.push(newCat);
    notifyCatalogSqlCommit();
    res.setHeader('ETag', '"' + version + '"');
  } else { db.categories.push(newCat); saveDatabase(db); }
  res.status(201).json(newCat);
});

app.put('/api/categories/:id', requireAdminAuth, async (req: Request, res: Response) => {
  const db = getDatabase();
  const { id } = req.params;
  const categoryRecords = isCategoriesSqlCutoverEnabled() ? await loadCategoriesFromMySQL() : db.categories;
  const index = categoryRecords.findIndex(c => c.id === id);
  if (index === -1) return res.status(404).json({ error: 'Category not found' });
  categoryRecords[index] = { ...categoryRecords[index], ...req.body, ...(isCategoriesSqlCutoverEnabled() ? { id } : {}) };
  if (isCategoriesSqlCutoverEnabled()) {
    const expectedVersion = String(req.header('If-Match') || '').replace(/^"|"$/g, '');
    const version = await saveCategoryToMySQL(categoryRecords[index], expectedVersion || undefined);
    notifyCatalogSqlCommit();
    (categoryRecords[index] as any).sqlUpdatedAt = version;
    const { sqlUpdatedAt, ...categoryWithoutVersion } = categoryRecords[index];
    db.categories = db.categories.map(category => category.id === id ? categoryWithoutVersion : category);
    res.setHeader('ETag', '"' + version + '"');
  } else { db.categories[index] = categoryRecords[index]; saveDatabase(db); }
  const { sqlUpdatedAt, ...categoryResponse } = categoryRecords[index];
  res.json(categoryResponse);
});

app.delete('/api/categories/:id', requireAdminAuth, async (req: Request, res: Response) => {
  const db = getDatabase();
  const { id } = req.params;
  const categoryRecords = isCategoriesSqlCutoverEnabled() ? await loadCategoriesFromMySQL() : db.categories;
  const categoryToDelete = categoryRecords.find(category => category.id === id);
  if (isCategoriesSqlCutoverEnabled() && !categoryToDelete) return res.status(404).json({ error: 'Category not found' });
  if (isCategoriesSqlCutoverEnabled()) {
    const expectedVersion = String(req.header('If-Match') || '').replace(/^"|"$/g, '');
    await deleteCatalogCategoryFromMySQL(id, expectedVersion || undefined);
    db.categories = db.categories.filter(c => c.id !== id);
    notifyCatalogSqlCommit();
  } else { db.categories = db.categories.filter(c => c.id !== id); saveDatabase(db); }
  deleteDocFromFirestore('categories', id).catch(() => {});
  res.json({ success: true });
});

// Settings
function buildPwaManifest(db: DatabaseSchema) {
  const appName = db.settings?.pwaAppName || 'HOC Light • Lacto Enterprise';
  const shortName = db.settings?.pwaAppShortName || 'HOC Light';
  const themeColor = db.settings?.pwaThemeColor || '#0f172a';
  const bgColor = db.settings?.pwaBgColor || '#ffffff';
  const icon192Url = db.settings?.pwaAppIcon192Url || '/icons/icon-192.png';
  const icon512Url = db.settings?.pwaAppIconUrl || '/icons/icon-512.png';
  const maskableIconUrl = db.settings?.pwaAppMaskableIconUrl || '/icons/icon-maskable.png';
  const iconMimeType = (url: string) => {
    const pathname = url.toLowerCase().split('?')[0].split('#')[0];
    if (pathname.endsWith('.webp')) return 'image/webp';
    if (pathname.endsWith('.jpg') || pathname.endsWith('.jpeg')) return 'image/jpeg';
    if (pathname.endsWith('.gif')) return 'image/gif';
    if (pathname.endsWith('.bmp')) return 'image/bmp';
    if (pathname.endsWith('.svg')) return 'image/svg+xml';
    if (pathname.endsWith('.avif')) return 'image/avif';
    const extension = pathname.split('.').pop() || '';
    return /^[a-z0-9]{1,10}$/.test(extension) ? `image/${extension}` : 'image/png';
  };
  const sameOriginalIcon = icon192Url === icon512Url && icon512Url === maskableIconUrl;
  const iconSize = (size: string) => sameOriginalIcon ? {} : { sizes: size };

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
        src: icon192Url,
        ...iconSize('192x192'),
        type: iconMimeType(icon192Url),
        purpose: 'any'
      },
      {
        src: icon512Url,
        ...iconSize('512x512'),
        type: iconMimeType(icon512Url),
        purpose: 'any'
      },
      {
        src: maskableIconUrl,
        ...iconSize('512x512'),
        type: iconMimeType(maskableIconUrl),
        purpose: 'maskable'
      }
    ]
  };
}

app.get('/api/settings', settingsResponseCache, (req: Request, res: Response) => {
  const db = getDatabase();
  const raw = { ...initialSettings, ...db.settings } as any;
  raw.themeConfig = normalizeThemeConfig(raw.themeConfig);
  const {
    adminPassword,
    passwordHash,
    secret,
    r2AccessKey,
    r2SecretKey,
    dbPassword,
    mysqlPassword,
    ...safeSettings
  } = raw;
  res.json(safeSettings);
});

// Login preflight uses empty responses so a temporary global access lock never
// reveals its status or duration in the sign-in UI.
app.get('/api/auth/login-window', (req: Request, res: Response) => {
  if (isGlobalAccessLockActive(getDatabase())) return res.status(204).end();
  return res.status(200).end();
});

function summarizeStaffAccess(db: DatabaseSchema) {
  const nonAdminMembers = ((db as any).members || []).filter((member: any) => !['MAIN_ADMIN', 'ADMIN', 'CUSTOMER'].includes(String(member.role || '').toUpperCase()));
  const repIds = new Set(nonAdminMembers
    .filter((member: any) => ['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(String(member.role || '').toUpperCase()))
    .map((member: any) => String(member.id || '').replace(/^member-/, '')));
  const staff = [
    ...nonAdminMembers.map((member: any) => ({ id: String(member.id), status: member.status })),
    ...(((db as any).salesReps || []).filter((rep: any) => !repIds.has(String(rep.id))).map((rep: any) => ({ id: String(rep.id), status: rep.status }))),
    ...(((db as any).mountingPcbParties || []).map((party: any) => ({ id: String(party.id || party.memberId), status: party.active ? 'active' : 'inactive' })))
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
  const startedAt = Date.now();
  const until = startedAt + durationMs;

  // The timed lock revokes staff sessions and blocks staff sign-in until expiry.
  // Preserve account status so access resumes automatically when the timer ends.
  db.adminGlobalAccessLock = { startedAt, until };

  // Do not publish a lock to secondary cloud storage until the authoritative
  // Hostinger MySQL snapshot confirms it. This prevents a failed DB write from
  // leaving users locked out after the in-memory rollback.
  const saved = await saveDatabase(db, false);
  if (!saved) {
    if (previousLock) db.adminGlobalAccessLock = previousLock;
    else delete db.adminGlobalAccessLock;
    await saveDatabase(db, false);
    return res.status(503).json({ success: false, error: 'PERSISTENCE_FAILED', message: 'The access lock was not confirmed in MySQL.' });
  }

  scheduleFirestoreSync(db);
  await revokeStaffSessions();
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
  const previousMountingPcbParties = ((db as any).mountingPcbParties || []).map((party: any) => ({ ...party }));
  ((db as any).members || []).forEach((member: any) => {
    if (!['MAIN_ADMIN', 'ADMIN', 'CUSTOMER'].includes(String(member.role || '').toUpperCase())) member.status = 'active';
  });
  ((db as any).salesReps || []).forEach((rep: any) => { rep.status = 'active'; });
  ((db as any).mountingPcbParties || []).forEach((party: any) => { party.active = true; });

  const saved = await saveDatabase(db, false);
  if (!saved) {
    (db as any).members = previousMembers;
    (db as any).salesReps = previousSalesReps;
    (db as any).mountingPcbParties = previousMountingPcbParties;
    await saveDatabase(db, false);
    return res.status(503).json({ success: false, error: 'PERSISTENCE_FAILED', message: 'Account activation was not confirmed in MySQL.' });
  }
  scheduleFirestoreSync(db);
  return res.json({ success: true, staff: summarizeStaffAccess(db) });
});

app.put('/api/settings', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'themeConfig') && !isValidThemeConfig(req.body.themeConfig)) {
      return res.status(400).json({ success: false, error: 'INVALID_THEME_CONFIG', message: 'Theme settings are invalid or fail the WCAG AA contrast check.' });
    }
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
    const {
      originalIconDataUrl,
      icon192Base64,
      icon512Base64,
      maskableBase64,
      appleTouchBase64,
      appName,
      appShortName,
      resetToDefault
    } = req.body;
    const db = getDatabase();
    const isCustom = !resetToDefault;
    const isOriginalIcon = typeof originalIconDataUrl === 'string';
    const isValidOriginalPwaIcon = (value: unknown): value is string => {
      if (typeof value !== 'string') return false;
      const match = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i.exec(value);
      if (!match || !match[1].toLowerCase().startsWith('image/')) return false;
      const bytes = Buffer.from(match[2], 'base64');
      return bytes.length > 0 && bytes.length <= 8 * 1024 * 1024;
    };
    const isValidCappedPwaIcon = (value: unknown): value is string => {
      if (typeof value !== 'string') return false;
      const match = /^data:(image\/(?:png|jpeg|webp));base64,([a-z0-9+/=]+)$/i.exec(value);
      if (!match) return false;
      const bytes = Buffer.from(match[2], 'base64');
      if (!bytes.length || bytes.length > 409600) return false;
      const mimeType = match[1].toLowerCase();
      if (mimeType === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      if (mimeType === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      return bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
    };
    if (isCustom && isOriginalIcon && !isValidOriginalPwaIcon(originalIconDataUrl)) {
      return res.status(400).json({ success: false, error: 'INVALID_ORIGINAL_ICON', message: 'Choose a valid image file no larger than 8 MB.' });
    }
    if (isCustom && !isOriginalIcon && ![icon192Base64, icon512Base64, maskableBase64, appleTouchBase64].every(isValidCappedPwaIcon)) {
      return res.status(400).json({ success: false, error: 'INVALID_ICON_SET', message: 'Every generated PWA icon must be a valid PNG, JPEG, or WebP image no larger than 400 KB.' });
    }

    const originalIconUrl = isCustom && isOriginalIcon
      ? await saveBase64Image(originalIconDataUrl, 'pwa_icon_original')
      : undefined;
    const iconUrls = isCustom ? originalIconUrl ? {
      pwaAppIcon192Url: originalIconUrl,
      pwaAppIconUrl: originalIconUrl,
      pwaAppMaskableIconUrl: originalIconUrl,
      pwaAppleTouchIconUrl: originalIconUrl
    } : {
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

    console.log(`[PWA] Saved icon & updated settings for App Name: "${updatedSettings.pwaAppName}" (custom: ${isCustom})`);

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
      await ensureDefaultBrochureExists(BROCHURE_FILE, { products: db.products, settings: db.settings });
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
    const db = getDatabase();
    const resetBrochurePath = `${BROCHURE_FILE}.${process.pid}.${Date.now()}.reset`;
    const generated = await ensureDefaultBrochureExists(resetBrochurePath, {
      products: db.products,
      settings: db.settings
    });
    if (!generated) {
      return res.status(409).json({ error: 'No active products are available to generate a default catalogue.' });
    }
    fs.renameSync(resetBrochurePath, BROCHURE_FILE);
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
app.get('/api/enquiries', requireAdminAuth, enquiryResponseCache, async (req: Request, res: Response) => {
  if (isCrmSqlCutoverEnabled()) return handleApiEnquirySqlRoute(req, res, { getDatabase, onCommit: notifyCrmEnquirySqlCommit });
  const db = getDatabase();
  res.json(db.enquiries || []);
});

app.post('/api/enquiries', async (req: Request, res: Response) => {
  if (isCrmSqlCutoverEnabled()) return handleApiEnquirySqlRoute(req, res, { getDatabase, onCommit: notifyCrmEnquirySqlCommit });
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

  // F01 / Option B: preserve the legacy enquiry record and response. Add a
  // targeted notice without silently moving the record into CRM or assigning it.
  // This legacy route deliberately has no mandatory login (public product form).
  const operationalDb = db as any;
  const sourceRepId = String(newEnquiry.salesRepId || '').trim();
  const customer = (operationalDb.customers || []).find((c: any) => c.id === newEnquiry.customerId);
  const linkedRepId = sourceRepId || String(customer?.assignedSalesRepId || '').trim();
  const linkedRep = (operationalDb.salesReps || []).find((rep: any) => rep.id === linkedRepId && rep.status !== 'inactive');
  const entryId = newEnquiry.id;
  if (!operationalDb.notifications) operationalDb.notifications = [];
  operationalDb.notifications.unshift({
    id: `notif-legacy-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    recipientId: linkedRep ? String(linkedRep.id) : 'member-admin-1',
    recipientRole: linkedRep ? 'SALES_REPRESENTATIVE' : 'MAIN_ADMIN',
    title: linkedRep ? 'New catalogue enquiry' : 'Unassigned catalogue enquiry',
    message: `Catalogue enquiry #${entryId} for ${newEnquiry.productName || newEnquiry.productModel || 'lighting product'}.`,
    type: 'order', enquiryId: entryId, read: false, readBy: [],
    createdAt: now.toISOString(), source: 'legacy-catalogue'
  });
  operationalDb.notifications = operationalDb.notifications.slice(0, 5000);

  saveDatabase(db);

  res.status(201).json(newEnquiry);
});

app.delete('/api/enquiries/:id', requireAdminAuth, async (req: Request, res: Response) => {
  if (isCrmSqlCutoverEnabled()) return handleApiEnquirySqlRoute(req, res, { getDatabase, onCommit: notifyCrmEnquirySqlCommit });
  const db = getDatabase();
  const targetId = String(req.params.id).trim();
  const target = (db.enquiries || []).find(e => String(e.id).trim() === targetId);
  if (!target) return res.status(404).json({ error: 'Inquiry record not found.' });
  if (!hasDuplicateInquiryRecord(db.enquiries || [], target)) {
    return res.status(409).json({ error: 'Only a verified duplicate inquiry can be removed. This inquiry was kept.' });
  }
  db.enquiries = (db.enquiries || []).filter(e => String(e.id).trim() !== targetId);
  if (!db.deletedRecordIds) db.deletedRecordIds = [];
  if (!db.deletedRecordIds.includes(targetId)) db.deletedRecordIds.push(targetId);
  saveDatabase(db);
  deleteEnquiryFromMySQL(targetId).catch(() => {});
  res.json({ success: true, id: targetId, duplicateOnly: true });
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
app.use('/api', createCrmRouter(
  () => getDatabase() as any,
  (db) => saveDatabase(db as any),
  (db, domains, changes) => {
    if (domains.includes('orders')) invalidateMonthlyOrderSummaryCache();
    if (isOrdersSqlCutoverEnabled() && changes) {
      const next: Record<string, any> = { ...(ordersSqlCutoverCache || {}) };
      for (const [key, rows] of [
        ['orders', [changes.order]],
        ['enquiries', [changes.enquiry]],
        ['auditLogs', changes.auditLogs],
        ['notifications', changes.notifications]
      ] as const) {
        const incoming = (rows || []).filter((row: any) => row?.id);
        if (!incoming.length) continue;
        const existing = Array.isArray(next[key]) ? next[key] : (Array.isArray((db as any)[key]) ? (db as any)[key] : []);
        const incomingIds = new Set(incoming.map((row: any) => String(row.id)));
        next[key] = [...structuredClone(incoming), ...existing.filter((row: any) => !incomingIds.has(String(row?.id || '')))];
      }
      ordersSqlCutoverCache = next;
    } else if (isOrdersSqlCutoverEnabled()) {
      refreshOrdersSqlCutoverCache(db);
    }
    dbRevision++;
    dbLastModified = new Date().toISOString();
    broadcastDatabaseRevision(dbRevision, dbLastModified, domains);
  },
  () => getDatabaseReadOnlyForConversion() as any,
  undefined,
  () => dbRevision
));

// Normalize errors from async API routes so clients always receive JSON.
app.use('/api', (error: any, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(error);
  const requestId = String((req as any).hocRequestId || 'unknown');
  if (error?.code === 'ORDER_VERSION_CONFLICT') {
    console.warn('[API Error]', JSON.stringify({ requestId, method: req.method, path: req.path, code: error.code, orderId: error.orderId }));
    return res.status(409).json({ success: false, error: 'ORDER_VERSION_CONFLICT', message: 'This order changed in another request. Refresh it before retrying.', orderId: error.orderId, currentVersion: error.currentVersion, requestId });
  }
  console.error('[API Error]', JSON.stringify({ requestId, method: req.method, path: req.path, message: error?.message || String(error) }));
  return res.status(500).json({ success: false, error: 'INTERNAL_API_ERROR', message: 'The request could not be completed. Refresh the dashboard before retrying.', requestId });
});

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
    if (path.basename(filePath) === 'sw.js') res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    if (filePath.endsWith('manifest.json')) {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));

// ----------------- VITE & STATIC FALLBACK ----------------- //

async function start() {
  const distPath = path.join(process.cwd(), 'dist');
  const hasDist = fs.existsSync(path.join(distPath, 'index.html'));
  const isDevLifecycle = process.env.npm_lifecycle_event === 'dev' && process.env.NODE_ENV !== 'production';

  if ((hasDist && !isDevLifecycle) || process.env.NODE_ENV === 'production') {
    console.log('[Server] Serving production static bundle from dist/');
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        const basename = path.basename(filePath);
        if (basename === 'index.html' || basename === 'sw.js') {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (path.dirname(filePath) === path.join(distPath, 'assets')
          && /-[A-Za-z0-9_-]{8}\.(?:js|css|mjs)$/.test(basename)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      }
    }));
    // A missing old-deployment chunk must not return the HTML application shell.
    app.use('/assets', (_req, res) => res.status(404).end());
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.originalUrl.startsWith('/api/')) {
        return next();
      }
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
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
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.sendFile(indexPath);
        } else {
          res.status(500).send('Production build index.html missing');
        }
      });
    }
  }

  // Handle process.env.PORT correctly for Phusion Passenger, Unix sockets, and TCP ports
  const rawPort = process.env.PORT;
  if (typeof (global as any).PhusionPassenger !== 'undefined' || process.env.PASSENGER_APP_ENV) {
    // Phusion Passenger reverse port binding (Hostinger production)
    app.listen('passenger', () => {
      console.log('HOC Lighting Solution server active via Phusion Passenger');
    });
  } else if (rawPort && (rawPort === 'passenger' || isNaN(Number(rawPort)) || rawPort.startsWith('/') || rawPort.startsWith('\\\\') || rawPort.includes('.sock'))) {
    // Explicit passenger string, Unix socket path or named pipe signature
    app.listen(rawPort, () => {
      console.log(`HOC Lighting Solution server listening on socket/target: ${rawPort}`);
    });
  } else {
    // Standard TCP port: listen(portNum) without hardcoded '0.0.0.0' enables both local
    // execution and proxy/container socket capture without bypass.
    const portNum = rawPort ? parseInt(rawPort, 10) : 3000;
    app.listen(portNum, () => {
      console.log(`HOC Lighting Solution server active on port ${portNum}`);
    });
  }

  // Start accepting HTTP traffic before remote MySQL hydration. Hostinger's
  // app-service health check can then reach the process immediately, and the
  // API middleware above waits for persistence before serving data requests.
  persistenceStartup = (async () => {
    const startupStartedAt = performance.now();
    const databaseReady = await initHostingerMySQLSync();
    const databaseFinishedAt = performance.now();
    if (!databaseReady && isMySQLConfigured()) {
      console.error('[Database Startup] API endpoints will remain unavailable until persistent MySQL is ready.');
    }

    try {
      await sessionRepository();
    } catch {
      console.warn('[SessionStorage] Unavailable at startup; requests will retry without discarding browser tokens.');
    }

    mysqlStartupReady = databaseReady;
    console.info('[Database Perf] Persistence startup', JSON.stringify({
      databaseReady,
      databaseMs: Math.round(databaseFinishedAt - startupStartedAt),
      sessionMs: Math.round(performance.now() - databaseFinishedAt),
      totalMs: Math.round(performance.now() - startupStartedAt)
    }));
  })().catch((startupError) => {
    mysqlStartupReady = false;
    console.error('[Database Startup] Background initialization failed:', startupError);
  });

  // Notification rows have a fixed 72-hour lifetime. Audit-log deletion
  // remains separately gated because it must persist order tombstones first.
  const retentionCleanupTimer = setInterval(async () => {
    if (!mysqlStartupReady) return;
    try {
      const db: any = getDatabase();
      const notificationResult = await run72HourNotificationRetentionCleanupSweep();
      const cutoff = Date.now() - (72 * 60 * 60 * 1000);
      const beforeNotifications = Array.isArray(db.notifications) ? db.notifications.length : 0;
      const isRecent = (record: any) => {
        const raw = record?.createdAt ?? record?.created_at ?? record?.timestamp ?? record?.date;
        const timestamp = raw == null || raw === '' ? Number.NaN : Date.parse(String(raw));
        return !Number.isFinite(timestamp) || timestamp >= cutoff;
      };
      if (Array.isArray(db.notifications)) db.notifications = db.notifications.filter(isRecent);
      const notificationsTrimmed = Array.isArray(db.notifications) && beforeNotifications !== db.notifications.length;
      if (notificationsTrimmed) await saveDatabase(db);

      let auditLogsDeleted = 0;
      let auditLogsTrimmed = false;
      if (is72HourRetentionPurgeEnabled()) {
        // Save tombstones before audit rows are removed, so deleted orders
        // cannot reappear during a later reconciliation.
        await persistOrderDeletionTombstonesFromAuditLogs(Array.isArray(db.auditLogs) ? db.auditLogs : []);
        const auditResult = await run72HourRetentionCleanupSweep();
        auditLogsDeleted = auditResult.auditLogs;
        const beforeAuditLogs = Array.isArray(db.auditLogs) ? db.auditLogs.length : 0;
        if (Array.isArray(db.auditLogs)) db.auditLogs = db.auditLogs.filter(isRecent);
        auditLogsTrimmed = Array.isArray(db.auditLogs) && beforeAuditLogs !== db.auditLogs.length;
        if (auditLogsTrimmed) await saveDatabase(db);
      }
      console.info('[Retention72h] Sweep complete', {
        notificationsDeleted: notificationResult.notifications,
        auditLogsDeleted,
        kvSnapshotTrimmed: notificationsTrimmed || auditLogsTrimmed
      });
    } catch (error: any) {
      console.error('[Retention72h] Cleanup sweep failed safely:', error?.message || error);
    }
  }, 45 * 60 * 1000);
  retentionCleanupTimer.unref?.();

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



