import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { canAccessSalesRecord, publicCustomer } from './crmScope';
import {
  CrmIdempotencyError,
  CrmRecordConflictError,
  CrmRecordNotFoundError,
  CrmSqlUnavailableError,
  decodeCrmCursor,
  getCrmRecord,
  listCrmRecords,
  upsertCrmRecord
} from './crmSqlRepo';
import { isCrmSqlCutoverEnabled } from './mysqlAdapter';
import { indianDateKey } from '../src/utils/followupUtils';

type PipelineCollection = 'crmTargets' | 'crmContacts' | 'crmProspects' | 'crmOpportunities';
interface PipelineDependencies {
  getDatabase: () => any;
  onCommit?: (database: any, domains: string[]) => void;
  enabled?: () => boolean;
  repository?: {
    listCrmRecords: typeof listCrmRecords;
    getCrmRecord: typeof getCrmRecord;
    upsertCrmRecord: typeof upsertCrmRecord;
  };
}

const defaultRepository = { listCrmRecords, getCrmRecord, upsertCrmRecord };
const RESPONSE_KEY: Record<PipelineCollection, string> = {
  crmTargets: 'targets', crmContacts: 'contacts', crmProspects: 'prospects', crmOpportunities: 'opportunities'
};

function actorFor(request: Request): any {
  return (request as any).user || {};
}

function requestKey(request: Request): string {
  return String(request.get?.('Idempotency-Key') || (request.body as any)?.idempotencyKey || randomUUID()).trim();
}

function requestPayload(request: Request, operation: string): any {
  const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body) ? { ...request.body } : request.body;
  if (body && typeof body === 'object') delete body.idempotencyKey;
  const actor = actorFor(request);
  return {
    operation, actorId: String(actor.userId || actor.id || actor.email || actor.mobile || request.ip || 'anonymous'),
    method: request.method.toUpperCase(), path: request.path, body
  };
}

function auditRecord(request: Request, collection: PipelineCollection, action: string, id: string): any {
  const actor = actorFor(request);
  return {
    id: 'audit-' + Date.now() + '-' + randomUUID().replace(/-/g, '').slice(0, 8),
    userId: String(actor.userId || actor.id || ''), userName: String(actor.name || actor.identifier || 'Staff'),
    userRole: String(actor.role || ''), category: 'CRM_PIPELINE', action,
    entityType: collection, entityId: id, createdAt: new Date().toISOString()
  };
}

function respondError(response: Response, error: any): void {
  if (error instanceof CrmRecordConflictError) {
    response.status(409).json({ error: error.message, currentRecord: error.currentRecord });
    return;
  }
  if (error instanceof CrmRecordNotFoundError) {
    response.status(404).json({ error: error.message });
    return;
  }
  if (error instanceof CrmIdempotencyError) {
    response.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error('[CRM SQL Cutover] Pipeline operation failed:', error?.message || error);
  response.status(error instanceof CrmSqlUnavailableError ? error.statusCode : 503)
    .json({ error: 'CRM_SQL_UNAVAILABLE', message: 'CRM pipeline records are temporarily unavailable from SQL. No changes were saved.' });
}

function invalid(response: Response, message: string, status = 400): true {
  response.status(status).json({ error: message });
  return true;
}

function newId(prefix: 'target' | 'pros' | 'opp' | 'cust'): string {
  return prefix + '-' + Date.now() + '-' + randomUUID().replace(/-/g, '').slice(0, 6);
}

function updateMemory(database: any, collection: PipelineCollection, record: any, auditLogs: any[]): void {
  const key = collection;
  if (!Array.isArray(database[key])) database[key] = [];
  const index = database[key].findIndex((row: any) => String(row?.id || '') === String(record?.id || ''));
  if (index < 0) database[key].unshift(record);
  else database[key][index] = record;
  if (!Array.isArray(database.auditLogs)) database.auditLogs = [];
  const existing = new Set(database.auditLogs.map((row: any) => String(row?.id || '')));
  for (const row of auditLogs) if (row?.id && !existing.has(String(row.id))) database.auditLogs.unshift(row);
}

function emitCommit(dependencies: PipelineDependencies, database: any, domains: string[]): void {
  try {
    dependencies.onCommit?.(database, domains);
  } catch (error: any) {
    console.error('[CRM SQL Cutover] Post-commit pipeline notification failed:', error?.message || error);
  }
}

async function listAll(
  collection: PipelineCollection,
  actor: any,
  database: any,
  repository: NonNullable<PipelineDependencies['repository']>
): Promise<any[]> {
  const records: any[] = [];
  let cursor: string | null = null;
  do {
    const page = await repository.listCrmRecords({ collection, actor, scopeDatabase: database, limit: 100, cursor, slim: false });
    records.push(...page.records);
    cursor = page.hasMore ? page.nextCursor : null;
    if (page.hasMore && !cursor) throw new CrmSqlUnavailableError('CRM pipeline pagination did not return a continuation cursor.');
  } while (cursor);
  return records;
}

async function listRoute(
  collection: Exclude<PipelineCollection, 'crmTargets'>,
  request: Request,
  response: Response,
  dependencies: PipelineDependencies,
  repository: NonNullable<PipelineDependencies['repository']>
): Promise<boolean> {
  const q: any = request.query || {};
  const cursor = String(q.cursor || '');
  // Preserve the historical unpaginated response for callers without paging
  // parameters. Updated clients explicitly request bounded pages.
  const paged = String(q.all || '').toLowerCase() !== 'true'
    && (q.cursor !== undefined || q.limit !== undefined || String(q.slim || '').toLowerCase() === 'true');
  if (cursor) {
    try { decodeCrmCursor(cursor); }
    catch { return invalid(response, 'Invalid CRM pipeline pagination cursor.'); }
  }
  const database = dependencies.getDatabase();
  let records: any[];
  if (paged) {
    const page = await repository.listCrmRecords({
      collection, actor: actorFor(request), scopeDatabase: database,
      limit: Math.max(1, Math.min(100, Number(q.limit) || 50)), cursor: cursor || null,
      slim: String(q.slim || '').toLowerCase() === 'true'
    });
    records = page.records;
    const key = RESPONSE_KEY[collection];
    const output = collection === 'crmContacts' ? records.map((row: any) => publicCustomer(row)) : records;
    response.json({ [key]: output, totalMatches: page.totalMatches, hasMore: page.hasMore, nextCursor: page.nextCursor });
    return true;
  }
  records = await listAll(collection, actorFor(request), database, repository);
  const key = RESPONSE_KEY[collection];
  response.json({ [key]: collection === 'crmContacts' ? records.map((row: any) => publicCustomer(row)) : records });
  return true;
}

async function persist(
  request: Request,
  response: Response,
  dependencies: PipelineDependencies,
  repository: NonNullable<PipelineDependencies['repository']>,
  collection: PipelineCollection,
  record: any,
  operation: string,
  expectedVersion?: number,
  relatedCustomers?: any[],
  afterCommit?: (database: any, savedRecord: any) => void
): Promise<any | null> {
  const token = requestKey(request);
  if (token.length > 255) {
    invalid(response, 'Idempotency-Key must be 255 characters or fewer.');
    return null;
  }
  if (expectedVersion !== undefined && !Number.isFinite(expectedVersion)) {
    invalid(response, 'version must be a valid number.');
    return null;
  }
  const auditLogs = [auditRecord(request, collection, operation.toUpperCase(), String(record.id))];
  const result = await repository.upsertCrmRecord({
    collection, record, requestKey: token, expectedVersion,
    requireAbsent: operation === 'created',
    idempotencyPayload: requestPayload(request, operation),
    actor: actorFor(request), scopeDatabase: dependencies.getDatabase(),
    auditLogs, relatedCustomers
  } as any);
  if (!result.replayed) {
    const database = dependencies.getDatabase();
    updateMemory(database, collection, result.record || record, auditLogs);
    afterCommit?.(database, result.record || record);
    if (relatedCustomers?.length) {
      if (!Array.isArray(database.customers)) database.customers = [];
      for (const customer of relatedCustomers) {
        if (!database.customers.some((row: any) => String(row.id) === String(customer.id))) database.customers.push(customer);
      }
    }
    emitCommit(dependencies, database, [collection, 'auditLogs', ...(relatedCustomers?.length ? ['customers'] : [])]);
  }
  return result.record || record;
}

function customerFromProspect(prospect: any, customerId: string, createdAt: string): any {
  return {
    id: customerId,
    fullName: prospect.fullName || prospect.shopName, shopName: prospect.shopName,
    mobile: prospect.mobile, email: '', address: '', area: prospect.area,
    city: prospect.city || '', state: '', pincode: '',
    businessType: prospect.businessType || '', username: String(prospect.mobile || '').replace(/\\D/g, '').slice(-10),
    passwordHash: '', referenceId: prospect.userId,
    assignedSalesRepId: prospect.userId, assignedSalesRepName: prospect.userName,
    assignedSalesRepMobile: '', assignedSalesRepWhatsApp: '',
    isVerified: false, status: 'pending', createdAt
  };
}

export async function handleCrmPipelineSqlRoute(
  collection: PipelineCollection,
  request: Request,
  response: Response,
  dependencies: PipelineDependencies
): Promise<any> {
  if (!(dependencies.enabled || isCrmSqlCutoverEnabled)()) return false;
  const repository = dependencies.repository || defaultRepository;
  const actor = actorFor(request);
  const body: any = request.body || {};
  const method = request.method.toUpperCase();
  const path = request.path.replace(/\/+$/, '') || '/';
  const token = requestKey(request);
  if (token.length > 255 && method !== 'GET') return invalid(response, 'Idempotency-Key must be 255 characters or fewer.');

  try {
    if (collection === 'crmContacts' && method === 'GET' && path === '/crm/contacts') {
      return await listRoute(collection, request, response, dependencies, repository);
    }

    if (collection === 'crmTargets' && method === 'GET' && path === '/crm/targets') {
      const database = dependencies.getDatabase();
      const q: any = request.query || {};
      const cursor = String(q.cursor || '');
      const paged = q.cursor !== undefined || q.limit !== undefined || String(q.slim || '').toLowerCase() === 'true';
      if (cursor) {
        try { decodeCrmCursor(cursor); }
        catch { return invalid(response, 'Invalid CRM target pagination cursor.'); }
      }
      if (paged) {
        const page = await repository.listCrmRecords({
          collection, actor, scopeDatabase: database,
          limit: Math.max(1, Math.min(100, Number(q.limit) || 50)),
          cursor: cursor || null, slim: String(q.slim || '').toLowerCase() === 'true'
        });
        return response.json({ targets: page.records, totalMatches: page.totalMatches, hasMore: page.hasMore, nextCursor: page.nextCursor });
      }
      const targets = await listAll(collection, actor, database, repository);
      const month = indianDateKey().slice(0, 7);
      const current = targets.filter((row: any) => String(row.month || '') === month);
      const reps = (database.salesReps || []).filter((rep: any) =>
        canAccessSalesRecord(database, actor, { userId: rep.id })
      );
      return response.json({
        targets: reps.map((rep: any) => {
          const target = current.find((row: any) => String(row.repId) === String(rep.id));
          return {
            id: rep.id, name: rep.name,
            monthlyTarget: Number(target?.targets?.calls ?? target?.monthlyTarget ?? rep.monthlyTarget ?? 30)
          };
        })
      });
    }

    if (collection === 'crmProspects' && method === 'GET' && path === '/crm/prospects') {
      return await listRoute(collection, request, response, dependencies, repository);
    }

    if (collection === 'crmOpportunities' && method === 'GET' && path === '/crm/opportunities') {
      return await listRoute(collection, request, response, dependencies, repository);
    }

    if (collection === 'crmProspects' && method === 'POST' && path === '/crm/prospects') {
      const { fullName, shopName, mobile, area, city, businessType, notes, priority } = body;
      if (!shopName || !mobile) return invalid(response, 'Shop name and mobile number are required.');
      const record = {
        id: newId('pros'), fullName: fullName || '', shopName, mobile,
        area: area || '', city: city || '', businessType: businessType || '',
        notes: notes || '', priority: priority || 'Warm', stage: 'Prospect',
        userId: String(actor.userId || actor.id || ''), userName: actor.name || actor.identifier || 'Sales Rep',
        createdAt: new Date().toISOString()
      };
      const saved = await persist(request, response, dependencies, repository, collection, record, 'created',
        body.version === undefined ? undefined : Number(body.version));
      if (!saved) return true;
      return response.json({ success: true, prospect: saved });
    }

    if (collection === 'crmProspects' && method === 'POST' && /^\/crm\/prospects\/[^/]+\/convert$/.test(path)) {
      const prospectId = decodeURIComponent(path.split('/')[3] || '');
      const database = dependencies.getDatabase();
      const prospect = await repository.getCrmRecord('crmProspects', prospectId, actor, database);
      if (!prospect) throw new CrmRecordNotFoundError();
      const conversionFingerprint = JSON.stringify(requestPayload(request, 'converted'));
      if (prospect.convertedCustomerId) {
        if (String(prospect.conversionRequestKey || '') === token &&
            String(prospect.conversionRequestFingerprint || '') === conversionFingerprint) {
          const createdAt = String(prospect.convertedAt || prospect.updatedAt || prospect.createdAt || '');
          const replayCustomer = customerFromProspect(prospect, String(prospect.convertedCustomerId), createdAt);
          return response.json({ success: true, customer: publicCustomer(replayCustomer) });
        }
        return response.status(409).json({ error: 'Prospect is already converted.', customerId: prospect.convertedCustomerId });
      }
      const customerId = newId('cust');
      const convertedAt = new Date().toISOString();
      const customer = customerFromProspect(prospect, customerId, convertedAt);
      const converted = {
        ...prospect, stage: 'Converted', convertedCustomerId: customerId,
        conversionRequestKey: token, conversionRequestFingerprint: conversionFingerprint, convertedAt
      };
      const saved = await persist(request, response, dependencies, repository, collection, converted, 'converted',
        body.version === undefined ? undefined : Number(body.version), [customer]);
      if (!saved) return true;
      return response.json({ success: true, customer: publicCustomer(customer) });
    }

    if (collection === 'crmOpportunities' && method === 'POST' && path === '/crm/opportunities') {
      const { customerId, shopName, stage, priority, estimatedValue, lostReason } = body;
      if (!shopName) return invalid(response, 'Shop name is required for an opportunity.');
      const record = {
        id: newId('opp'), customerId: customerId || '', shopName,
        stage: stage || 'New', priority: priority || 'Warm',
        estimatedValue: Number(estimatedValue) || 0, lostReason: lostReason || '',
        userId: String(actor.userId || actor.id || ''), userName: actor.name || actor.identifier || 'Sales Rep',
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      const saved = await persist(request, response, dependencies, repository, collection, record, 'created',
        body.version === undefined ? undefined : Number(body.version));
      if (!saved) return true;
      return response.json({ success: true, opportunity: saved });
    }

    if (collection === 'crmOpportunities' && method === 'PUT' && /^\/crm\/opportunities\/[^/]+$/.test(path)) {
      const id = decodeURIComponent(path.split('/')[3] || '');
      const database = dependencies.getDatabase();
      const current = await repository.getCrmRecord('crmOpportunities', id, actor, database);
      if (!current) throw new CrmRecordNotFoundError();
      const record = { ...current };
      if (body.stage) record.stage = body.stage;
      if (body.priority) record.priority = body.priority;
      if (body.estimatedValue !== undefined) record.estimatedValue = Number(body.estimatedValue);
      if (body.lostReason !== undefined) record.lostReason = body.lostReason;
      record.updatedAt = new Date().toISOString();
      const saved = await persist(request, response, dependencies, repository, collection, record, 'updated',
        body.version === undefined ? undefined : Number(body.version));
      if (!saved) return true;
      return response.json({ success: true, opportunity: saved });
    }

    if (collection === 'crmTargets' && method === 'PUT' && path === '/crm/targets') {
      const database = dependencies.getDatabase();
      const { repId, monthlyTarget } = body;
      const rep = (database.salesReps || []).find((row: any) => String(row.id) === String(repId));
      if (!rep) return invalid(response, 'Sales Representative not found.', 404);
      if (!canAccessSalesRecord(database, actor, { userId: rep.id })) return invalid(response, 'Target is outside your sales scope.', 403);
      const month = String(body.month || indianDateKey().slice(0, 7));
      if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) return invalid(response, 'Use YYYY-MM for target month.');
      const supplied = body.targets && typeof body.targets === 'object' ? body.targets : { calls: monthlyTarget };
      const targets = {
        calls: Number(supplied.calls ?? monthlyTarget),
        visits: Number(supplied.visits ?? rep.monthlyVisitTarget ?? 0),
        inquiries: Number(supplied.inquiries ?? rep.monthlyInquiryTarget ?? 0),
        orders: Number(supplied.orders ?? rep.monthlyOrderTarget ?? 0),
        revenue: Number(supplied.revenue ?? rep.monthlyAmountTarget ?? 0)
      };
      if (Object.values(targets).some(value => !Number.isFinite(value) || value < 0)) return invalid(response, 'All five monthly targets must be valid non-negative numbers.');
      if (body.version !== undefined) {
        const currentTargets = await listAll('crmTargets', actor, database, repository);
        const current = currentTargets
          .filter((row: any) => String(row.repId) === String(rep.id) && String(row.month) === month)
          .sort((a: any, b: any) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))[0] || null;
        if (Number(body.version) !== Number(current?.version || 0)) {
          return response.status(409).json({ error: 'The CRM record changed. Reload it and retry.', currentRecord: current });
        }
      }
      const record = {
        id: newId('target'), repId: rep.id, month, targets, monthlyTarget: targets.calls,
        previousTarget: rep.monthlyTarget, actorId: String(actor.userId || actor.id || ''),
        updatedAt: new Date().toISOString()
      };
      const saved = await persist(request, response, dependencies, repository, collection, record, 'created',
        undefined, undefined, () => {
          if (month === indianDateKey().slice(0, 7)) {
            rep.monthlyTarget = targets.calls; rep.monthlyVisitTarget = targets.visits;
            rep.monthlyInquiryTarget = targets.inquiries; rep.monthlyOrderTarget = targets.orders;
            rep.monthlyAmountTarget = targets.revenue;
          }
        });
      if (!saved) return true;
      return response.json({ success: true, rep: publicCustomer(rep) });
    }
    return false;
  } catch (error) {
    respondError(response, error);
    return true;
  }
}
