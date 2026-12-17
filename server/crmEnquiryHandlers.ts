import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { hasDuplicateInquiryRecord } from '../src/utils/inquiryDuplicateUtils';
import {
  CrmIdempotencyError,
  CrmRecordAccessError,
  CrmRecordConflictError,
  CrmRecordNotFoundError,
  CrmSqlUnavailableError,
  decodeCrmCursor,
  getCrmRecord,
  listCrmRecords,
  upsertCrmRecord,
  deleteCrmRecordWithTombstone
} from './crmSqlRepo';
import { isCrmSqlCutoverEnabled } from './mysqlAdapter';

interface DraftContext {
  database: any;
  liveDatabase: any;
  originalEnquiries: any[];
  dirty: boolean;
  persisted?: Promise<void>;
  responseRecord?: any;
  replayed?: boolean;
  request: Request;
  onCommit?: (database: any, domains: string[], changes?: { order: any; enquiry: any; auditLogs: any[]; notifications: any[] }) => void;
}

interface EnquiryHandlerDependencies {
  getDatabase: () => any;
  onCommit?: DraftContext['onCommit'];
  enabled?: () => boolean;
  repository?: CrmEnquirySqlRepository;
}

export interface CrmEnquirySqlRepository {
  listCrmRecords: typeof listCrmRecords;
  getCrmRecord: typeof getCrmRecord;
  upsertCrmRecord: typeof upsertCrmRecord;
  deleteCrmRecordWithTombstone: typeof deleteCrmRecordWithTombstone;
}

const defaultRepository: CrmEnquirySqlRepository = { listCrmRecords, getCrmRecord, upsertCrmRecord, deleteCrmRecordWithTombstone };

const requestDraft = new AsyncLocalStorage<DraftContext>();

export function getCrmEnquiryDraftDatabase(): any | null {
  return requestDraft.getStore()?.database || null;
}

export function interceptCrmEnquirySnapshotSave(database: any): boolean {
  const context = requestDraft.getStore();
  if (!context || context.database !== database) return false;
  context.dirty = true;
  return true;
}

function clone<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function stableJson(value: any): string {
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableJson(value[key])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'null';
}

function requestKey(req: Request): string {
  return String(req.get('Idempotency-Key') || (req.body as any)?.idempotencyKey || randomUUID()).trim();
}

function idempotencyPayload(req: Request): any {
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? { ...req.body } : req.body;
  if (body && typeof body === 'object') delete (body as any).idempotencyKey;
  const user: any = (req as any).user || (req as any).adminUser || {};
  const actorId = String(user.userId || user.id || user.memberId || user.email || user.mobile || req.ip || req.socket?.remoteAddress || 'anonymous');
  return { actorId, method: req.method.toUpperCase(), path: req.path, body };
}

async function listAllEnquiries(actor: any, scopeDatabase: any, repository = defaultRepository): Promise<any[]> {
  const records: any[] = [];
  let cursor: string | null = null;
  do {
    const page = await repository.listCrmRecords({ collection: 'enquiries', actor, scopeDatabase, limit: 100, cursor, slim: false });
    records.push(...page.records);
    cursor = page.hasMore ? page.nextCursor : null;
    if (page.hasMore && !cursor) throw new CrmSqlUnavailableError('CRM enquiry pagination did not return a continuation cursor.');
  } while (cursor);
  return records;
}

function adminActor(req: Request): any {
  const user: any = (req as any).user || (req as any).adminUser || {};
  return { ...user, role: 'MAIN_ADMIN', userId: user.userId || user.id || user.email || 'crm-internal' };
}

function enquiryScopeActor(actor: any, req?: Request): any {
  const role = String(actor?.role || '').toUpperCase().replace(/[\s-]+/g, '_');
  if (['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'CUSTOMER', 'SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(role)) return actor;
  const path = String(req?.path || '');
  const isAccountingPiRoute = role === 'ACCOUNTING' && (
    (req?.method.toUpperCase() === 'GET' && /\/crm\/inquiry-pis\/?$/.test(path)) ||
    /\/crm\/(?:enquiries|inquiries)\/[^/]+\/(?:pi|inquiry-pi)\/?$/.test(path)
  );
  if (isAccountingPiRoute) return { ...actor, allowEnquiryPi: true };
  return actor?.userId || actor?.id ? { ...actor, role: 'CRM_UNAUTHORIZED' } : actor;
}

function responseError(res: Response, error: any): void {
  if (error instanceof CrmRecordConflictError) {
    res.status(409).json({ error: error.message, currentRecord: error.currentRecord });
    return;
  }
  if (error instanceof CrmRecordAccessError) {
    res.status(403).json({ error: error.message });
    return;
  }
  if (error instanceof CrmRecordNotFoundError) {
    res.status(404).json({ error: error.message });
    return;
  }
  if (error instanceof CrmIdempotencyError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error('[CRM SQL Cutover] Enquiry operation failed:', error?.message || error);
  res.status(error instanceof CrmSqlUnavailableError ? error.statusCode : 503)
    .json({ error: 'CRM_SQL_UNAVAILABLE', message: 'Enquiries are temporarily unavailable from SQL. No changes were saved.' });
}

function mergeRelatedRows(target: any[], incoming: any[]): void {
  const existing = new Set((target || []).map(row => String(row?.id || '')));
  for (const row of incoming || []) {
    if (!row?.id || existing.has(String(row.id))) continue;
    target.unshift(row);
    existing.add(String(row.id));
  }
}

function commitToMemory(context: DraftContext, record: any | null, deleted: boolean, auditLogs: any[], notifications: any[], incrementedProductId?: string): void {
  const database = context.liveDatabase;
  if (!Array.isArray(database.enquiries)) database.enquiries = [];
  const id = String(record?.id || context.request.params.id || '');
  const index = database.enquiries.findIndex((item: any) => String(item?.id || '') === id);
  if (deleted) {
    if (index >= 0) database.enquiries.splice(index, 1);
    if (!Array.isArray(database.deletedRecordIds)) database.deletedRecordIds = [];
    if (!database.deletedRecordIds.includes(id)) database.deletedRecordIds.push(id);
  } else if (record) {
    if (index >= 0) database.enquiries[index] = record;
    else database.enquiries.unshift(record);
    if (Array.isArray(database.deletedRecordIds)) database.deletedRecordIds = database.deletedRecordIds.filter((value: any) => String(value) !== id);
  }
  if (!Array.isArray(database.auditLogs)) database.auditLogs = [];
  if (!Array.isArray(database.notifications)) database.notifications = [];
  mergeRelatedRows(database.auditLogs, auditLogs);
  mergeRelatedRows(database.notifications, notifications);
  if (incrementedProductId) {
    const product = (database.products || []).find((item: any) => String(item.id) === incrementedProductId);
    if (product) product.enquiriesCount = Number(product.enquiriesCount || 0) + 1;
  }
  if (context.database.inquiryCounters) database.inquiryCounters = { ...(database.inquiryCounters || {}), ...context.database.inquiryCounters };
}

async function persistDraft(context: DraftContext, repository = defaultRepository): Promise<void> {
  const current = Array.isArray(context.database.enquiries) ? context.database.enquiries : [];
  const before = new Map(context.originalEnquiries.map(record => [String(record.id), record]));
  const after = new Map(current.map(record => [String(record.id), record]));
  const changed = current.filter(record => !before.has(String(record.id)) || stableJson(before.get(String(record.id))) !== stableJson(record));
  const removed = context.originalEnquiries.filter(record => !after.has(String(record.id)));
  if (changed.length + removed.length !== 1) {
    throw new CrmSqlUnavailableError('An enquiry request must change exactly one enquiry record.');
  }
  const req = context.request;
  const actor: any = enquiryScopeActor((req as any).user || undefined, req);
  const scopeDatabase = context.liveDatabase;
  const key = requestKey(req);
  if (key.length > 255) throw new CrmIdempotencyError(400, 'Idempotency-Key must be 255 characters or fewer.');
  const body: any = req.body || {};
  const targetId = String((removed[0] || changed[0])?.id || '');
  const priorRecord = before.get(targetId);
  const expectedVersion = body.version === undefined && body.expectedVersion === undefined
    ? Number(priorRecord?.version || 0)
    : Number(body.version ?? body.expectedVersion);
  if (expectedVersion !== undefined && !Number.isFinite(expectedVersion)) {
    throw new CrmIdempotencyError(400, 'version must be a valid number.');
  }
  const auditLogs = Array.isArray(context.database.auditLogs) ? context.database.auditLogs : [];
  const notifications = Array.isArray(context.database.notifications) ? context.database.notifications : [];
  const productBefore = new Map((context.liveDatabase.products || []).map((item: any) => [String(item.id), Number(item.enquiriesCount || 0)]));
  const incrementedProduct = (context.database.products || []).find((item: any) =>
    Number(item.enquiriesCount || 0) > Number(productBefore.get(String(item.id)) || 0)
  );
  const common = {
    collection: 'enquiries' as const,
    requestKey: key,
    expectedVersion,
    requireAbsent: !priorRecord,
    auditLogs,
    notifications,
    actor,
    scopeDatabase,
    idempotencyPayload: idempotencyPayload(req)
  };
  if (removed.length) {
    const deleted = removed[0];
    const result = await repository.deleteCrmRecordWithTombstone({
      ...common,
      record: deleted,
      deletedBy: String(actor?.userId || actor?.id || actor?.name || 'system')
    });
    const saved = result.record || deleted;
    if (!result.replayed) {
      commitToMemory(context, saved, true, auditLogs, notifications);
      context.onCommit?.(context.liveDatabase, ['enquiries', 'notifications']);
    }
    return;
  }

  const incoming = changed[0];
  const result = await repository.upsertCrmRecord({
    ...common,
    record: incoming,
    incrementProductEnquiryCountId: incrementedProduct ? String(incrementedProduct.id) : undefined
  });
  const savedRecord = result.record || incoming;
  if (!result.replayed) commitToMemory(context, savedRecord, false, auditLogs, notifications, incrementedProduct ? String(incrementedProduct.id) : undefined);
  context.responseRecord = savedRecord;
  context.replayed = result.replayed;
  if (!result.replayed) context.onCommit?.(context.liveDatabase, ['enquiries', 'notifications']);
}

export function createCrmEnquiryDraftMiddleware(dependencies: EnquiryHandlerDependencies) {
  const enabled = dependencies.enabled || isCrmSqlCutoverEnabled;
  const repository = dependencies.repository || defaultRepository;
  return (req: Request, res: Response, next: NextFunction) => {
    if (!enabled() || req.path === '/crm/enquiries/convert-to-order' || /\/crm\/enquiries\/[^/]+\/convert-to-order\/?$/.test(req.path)) return next();
    const method = req.method.toUpperCase();
    const listPath = req.path === '/crm/enquiries' || req.path === '/crm/enquiries/';
    const detailMatch = req.path.match(/^\/crm\/enquiries\/([^/]+)\/?$/);
    const draftPath = /^\/crm\/(?:enquiries(?:\/[^/]+(?:\/(?:reminder|complete-reminder|status|pi-decision|items|pi|inquiry-pi))?)?|inquiries\/[^/]+\/pi|inquiry-pis)(?:\/export)?\/?$/.test(req.path);
    if (!listPath && !detailMatch && !draftPath) return next();

    const user: any = (req as any).user;
    const role = String(user?.role || '').toUpperCase().replace(/[\s-]+/g, '_');
    const isAdmin = ['MAIN_ADMIN','ADMIN','SUPER_ADMIN'].includes(role);
    const isSales = ['SALES_REPRESENTATIVE','SALES_HEAD'].includes(role);
    const isPiRoute = /\/crm\/(?:enquiries|inquiries)\/[^/]+\/(?:pi|inquiry-pi)\/?$/.test(req.path);
    const isAccountingPiRoute = role === 'ACCOUNTING' && (isPiRoute || (method === 'GET' && /\/crm\/inquiry-pis\/?$/.test(req.path)));
    if (method === 'GET' && /\/crm\/inquiry-pis\/?$/.test(req.path) && !(isAdmin || isSales || role === 'ACCOUNTING')) {
      return res.status(user ? 403 : 401).json({ error: 'Your role is not authorized to access inquiry PI records.' });
    }
    if ((listPath || detailMatch) && !user) return res.status(401).json({ error: 'Authentication required to access enquiries.' });
    if ((listPath || detailMatch) && user && !(isAdmin || isSales || role === 'CUSTOMER')) {
      return res.status(403).json({ error: 'Your role is not authorized to access inquiry records.' });
    }
    if (method === 'POST' && req.path === '/crm/enquiries' && user) {
      if (!(isAdmin || isSales || role === 'CUSTOMER')) return res.status(403).json({ error: 'Your role is not authorized to create inquiries.' });
      const requestedCustomerId = String((req.body as any)?.customerId || '').trim();
      if (role === 'CUSTOMER' && requestedCustomerId && requestedCustomerId !== String(user.userId || user.id || '')) {
        return res.status(403).json({ error: 'Customer accounts can submit inquiries only for their own account.' });
      }
    }
    const isEnquiryMutation = ['POST','PUT','PATCH','DELETE'].includes(method) && req.path !== '/crm/enquiries';
    // The PI history GET handler performs its own scoped SQL read. A draft is
    // only needed for mutations; loading every enquiry here duplicates that
    // read and delays the accounting response.
    if (method === 'GET' && /\/crm\/inquiry-pis\/?$/.test(req.path)) return next();
    if (isEnquiryMutation && !user) return res.status(401).json({ error: 'Authentication required to update inquiries.' });
    if (isEnquiryMutation && role === 'CUSTOMER') return res.status(403).json({ error: 'Customer accounts cannot change inquiry workflow records.' });
    if (isEnquiryMutation && role === 'ACCOUNTING' && !isAccountingPiRoute) return res.status(403).json({ error: 'Accounting access is limited to inquiry PI actions.' });
    if (isEnquiryMutation && req.path.includes('/pi-decision') && !(isAdmin || isSales)) return res.status(403).json({ error: 'Only authorized sales staff or administrators can decide an inquiry PI.' });
    if (isEnquiryMutation && !(isAdmin || isSales || isAccountingPiRoute)) return res.status(403).json({ error: 'Your role is not authorized to update inquiries.' });
    if (method === 'DELETE' && /^\/crm\/enquiries\/[^/]+\/?$/.test(req.path) && !['MAIN_ADMIN', 'ADMIN'].includes(String(user?.role || '').toUpperCase())) {
      return res.status(user ? 403 : 401).json({ error: user ? 'Forbidden: Access restricted to MAIN_ADMIN, ADMIN.' : 'Authentication required. Please log in.' });
    }

    if (method === 'GET' && (listPath || detailMatch)) {
      void (async () => {
        try {
          const database = dependencies.getDatabase();
          const actor = enquiryScopeActor((req as any).user || {}, req);
          if (detailMatch) {
            const id = decodeURIComponent(detailMatch[1]);
            const record = await repository.getCrmRecord('enquiries', id, actor, database);
            return res.status(record ? 200 : 404).json(record ? { success: true, enquiry: record } : { error: 'Inquiry record not found.' });
          }
          const q: any = req.query;
          const cursor = String(q.cursor || '');
          const paged = String(q.paged || '').toLowerCase() === 'true';
          const cursorMode = paged || Boolean(cursor && !/^\d+$/.test(cursor)) || String(q.slim || '').toLowerCase() === 'true';
          const filters = {
            collection: 'enquiries' as const,
            actor,
            scopeDatabase: database,
            status: String(q.status || '').toLowerCase() === 'all' ? undefined : String(q.status || ''),
            customerId: q.customerId ? String(q.customerId) : undefined,
            salesRepId: q.salesRepId ? String(q.salesRepId) : undefined,
            month: q.month && String(q.month).toUpperCase() !== 'ALL' ? String(q.month) : undefined,
            query: q.q ? String(q.q) : undefined,
            limit: cursorMode ? Math.max(1, Math.min(50, Number(q.limit) || 50)) : 100,
            cursor: cursorMode ? cursor || null : null,
            slim: cursorMode && !paged
          };
          if (cursorMode) {
            if (cursor) {
              try { decodeCrmCursor(cursor); }
              catch { return res.status(400).json({ error: 'Invalid enquiry pagination cursor.' }); }
            }
            const page = await repository.listCrmRecords(filters);
            return res.json({ ...page, statusCounts: page.statusCounts || {} });
          }
          let records: any[] = [];
          let next: string | null = null;
          let statusCounts: Record<string, number> = {};
          do {
            const page = await repository.listCrmRecords({ ...filters, cursor: next, limit: 100, slim: false });
            records.push(...page.records);
            statusCounts = page.statusCounts || statusCounts;
            next = page.hasMore ? page.nextCursor : null;
            if (page.hasMore && !next) throw new CrmSqlUnavailableError('CRM enquiry pagination did not return a continuation cursor.');
          } while (next);
          if (q.limit !== undefined || q.cursor !== undefined) {
            const offset = Number(cursor || 0);
            const pageSize = Math.max(1, Math.min(50, Number(q.limit) || 50));
            const page = records.slice(Number.isFinite(offset) && offset > 0 ? Math.floor(offset) : 0,
              (Number.isFinite(offset) && offset > 0 ? Math.floor(offset) : 0) + pageSize);
            const start = Number.isFinite(offset) && offset > 0 ? Math.floor(offset) : 0;
            const hasMore = start + pageSize < records.length;
            return res.json({ records: page, totalMatches: records.length, statusCounts, hasMore, nextCursor: hasMore ? String(start + pageSize) : null });
          }
          return res.json(records);
        } catch (error) {
          responseError(res, error);
        }
      })();
      return;
    }

    void (async () => {
      try {
        const liveDatabase = dependencies.getDatabase();
        const actor: any = enquiryScopeActor((req as any).user || {}, req);
        const allRecords = await listAllEnquiries(method === 'GET' ? actor : adminActor(req), liveDatabase, repository);
        const deletionMatch = method === 'DELETE' && req.path.match(/^\/crm\/enquiries\/([^/]+)\/?$/);
        if (deletionMatch && !allRecords.some(record => String(record.id) === decodeURIComponent(deletionMatch[1]))) {
          const id = decodeURIComponent(deletionMatch[1]);
          const key = requestKey(req);
          if (key.length > 255) return res.status(400).json({ error: 'Idempotency-Key must be 255 characters or fewer.' });
          const replay = await repository.deleteCrmRecordWithTombstone({
            collection: 'enquiries', record: { id }, requestKey: key,
            expectedVersion: req.body?.version === undefined ? undefined : Number(req.body.version),
            idempotencyPayload: idempotencyPayload(req), actor, scopeDatabase: liveDatabase,
            deletedBy: String(actor?.userId || actor?.id || actor?.name || 'system')
          });
          if (replay.replayed) return res.json({ success: true, message: `Duplicate inquiry #${id} removed; its matching inquiry remains.` });
          return res.status(404).json({ error: 'Inquiry record not found.' });
        }
        const draft = clone(liveDatabase);
        draft.enquiries = allRecords;
        draft.auditLogs = [];
        draft.notifications = [];
        const context: DraftContext = {
          database: draft,
          liveDatabase,
          originalEnquiries: clone(allRecords),
          dirty: false,
          request: req,
          onCommit: dependencies.onCommit
        };
        const sendJson = res.json.bind(res);
        (res as any).json = (body: any) => {
          if (!context.dirty || res.statusCode >= 400) return sendJson(body);
          if (!context.persisted) {
            context.persisted = persistDraft(context, repository).then(() => undefined);
          }
          context.persisted.then(() => {
            if (context.responseRecord && body && typeof body === 'object' && body.enquiry) body.enquiry = context.responseRecord;
            sendJson(body);
          }).catch(error => responseError(res, error));
          return res;
        };
        requestDraft.run(context, next);
      } catch (error) {
        responseError(res, error);
      }
    })();
  };
}

export async function handleApiEnquirySqlRoute(
  req: Request,
  res: Response,
  dependencies: { getDatabase: () => any; onCommit?: (database: any, domains: string[]) => void; repository?: CrmEnquirySqlRepository }
): Promise<any> {
  const database = dependencies.getDatabase();
  const repository = dependencies.repository || defaultRepository;
  try {
    if (req.method.toUpperCase() === 'GET') {
      return res.json(await listAllEnquiries(adminActor(req), database, repository));
    }
    if (req.method.toUpperCase() === 'POST') {
      const now = new Date();
      const enquiry: any = {
        id: `enq-${Date.now()}`,
        date: now.toLocaleDateString('en-GB'),
        time: now.toLocaleTimeString('en-GB'),
        createdAt: now.toISOString(),
        ...(req.body || {})
      };
      const sourceRepId = String(enquiry.salesRepId || '').trim();
      const customer = (database.customers || []).find((item: any) => item.id === enquiry.customerId);
      const linkedRepId = sourceRepId || String(customer?.assignedSalesRepId || '').trim();
      const linkedRep = (database.salesReps || []).find((rep: any) => rep.id === linkedRepId && rep.status !== 'inactive');
      const notification = {
        id: `notif-legacy-${Date.now()}-${randomUUID().slice(0, 6)}`,
        recipientId: linkedRep ? String(linkedRep.id) : 'member-admin-1',
        recipientRole: linkedRep ? 'SALES_REPRESENTATIVE' : 'MAIN_ADMIN',
        title: linkedRep ? 'New catalogue enquiry' : 'Unassigned catalogue enquiry',
        message: `Catalogue enquiry #${enquiry.id} for ${enquiry.productName || enquiry.productModel || 'lighting product'}.`,
        type: 'order', enquiryId: enquiry.id, read: false, readBy: [], createdAt: now.toISOString(), source: 'legacy-catalogue'
      };
      const key = requestKey(req);
      if (key.length > 255) return res.status(400).json({ error: 'Idempotency-Key must be 255 characters or fewer.' });
      const result = await repository.upsertCrmRecord({
        collection: 'enquiries', record: enquiry, requestKey: key, requireAbsent: true,
        idempotencyPayload: idempotencyPayload(req), notifications: [notification],
        incrementProductEnquiryCountId: enquiry.productId ? String(enquiry.productId) : undefined,
        clearEnquiryTombstone: true
      });
      const saved = result.record || enquiry;
      if (!result.replayed) {
        if (!Array.isArray(database.enquiries)) database.enquiries = [];
        database.enquiries.unshift(saved);
        if (Array.isArray(database.deletedRecordIds)) database.deletedRecordIds = database.deletedRecordIds.filter((id: any) => String(id) !== String(saved.id));
        mergeRelatedRows(database.notifications ||= [], [notification]);
        if (enquiry.productId) {
          const product = (database.products || []).find((item: any) => String(item.id) === String(enquiry.productId));
          if (product) product.enquiriesCount = Number(product.enquiriesCount || 0) + 1;
        }
      }
      if (!result.replayed) dependencies.onCommit?.(database, ['enquiries', 'notifications']);
      return res.status(201).json(saved);
    }
    if (req.method.toUpperCase() === 'DELETE') {
      const id = String(req.params.id || '').trim();
      const records = await listAllEnquiries(adminActor(req), database, repository);
      const target = records.find((record: any) => String(record.id).trim() === id);
      const key = requestKey(req);
      if (key.length > 255) return res.status(400).json({ error: 'Idempotency-Key must be 255 characters or fewer.' });
      if (!target) {
        try {
          const replay = await repository.deleteCrmRecordWithTombstone({
            collection: 'enquiries', record: { id }, requestKey: key,
            expectedVersion: req.body?.version === undefined ? undefined : Number(req.body.version),
            deletedBy: String((req as any).adminUser?.email || 'admin'), actor: adminActor(req), scopeDatabase: database,
            idempotencyPayload: idempotencyPayload(req)
          });
          if (replay.replayed) return res.json({ success: true, id, duplicateOnly: true });
        } catch (error) {
          if (!(error instanceof CrmRecordNotFoundError)) throw error;
        }
        return res.status(404).json({ error: 'Inquiry record not found.' });
      }
      if (!hasDuplicateInquiryRecord(records, target)) return res.status(409).json({ error: 'Only a verified duplicate inquiry can be removed. This inquiry was kept.' });
      const expectedVersion = req.body?.version === undefined ? undefined : Number(req.body.version);
      const result = await repository.deleteCrmRecordWithTombstone({
        collection: 'enquiries', record: target, requestKey: key, expectedVersion,
        deletedBy: String((req as any).adminUser?.email || 'admin'), actor: adminActor(req), scopeDatabase: database,
        idempotencyPayload: idempotencyPayload(req)
      });
      if (!result.replayed) {
        database.enquiries = (database.enquiries || []).filter((item: any) => String(item.id).trim() !== id);
        if (!Array.isArray(database.deletedRecordIds)) database.deletedRecordIds = [];
        if (!database.deletedRecordIds.includes(id)) database.deletedRecordIds.push(id);
      }
      if (!result.replayed) dependencies.onCommit?.(database, ['enquiries']);
      return res.json({ success: true, id, duplicateOnly: true });
    }
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (error) {
    responseError(res, error);
  }
}

