import { encodeVisitThumbnail } from './operationalThumbnail';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { STAGE_PHOTO_ERROR } from '../src/utils/stagePhotoDimensions';
import { isValidFollowupDate } from '../src/utils/followupUtils';
import { isValidStagePhotoUpload } from './stagePhotoUpload';
import { canAccessSalesRecord } from './crmScope';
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
  upsertCrmRecords,
  deleteCrmRecordWithTombstone
} from './crmSqlRepo';
import { isCrmSqlCutoverEnabled } from './mysqlAdapter';

type ActivityCollection = 'crmCalls' | 'crmVisits' | 'crmFollowUps';
interface ActivityDependencies {
  getDatabase: () => any;
  onCommit?: (database: any, domains: string[]) => void;
  enabled?: () => boolean;
  repository?: {
    listCrmRecords: typeof listCrmRecords;
    getCrmRecord: typeof getCrmRecord;
    upsertCrmRecord: typeof upsertCrmRecord;
    upsertCrmRecords: typeof upsertCrmRecords;
    deleteCrmRecordWithTombstone: typeof deleteCrmRecordWithTombstone;
  };
}

const defaultRepository = { listCrmRecords, getCrmRecord, upsertCrmRecord, upsertCrmRecords, deleteCrmRecordWithTombstone };
const KEY_BY_COLLECTION: Record<ActivityCollection, 'calls' | 'visits' | 'followups'> = {
  crmCalls: 'calls',
  crmVisits: 'visits',
  crmFollowUps: 'followups'
};

function actorFor(request: Request): any {
  return (request as any).user || {};
}

function customerIsAccessible(database: any, actor: any, customerId: string): boolean {
  const customer = (database?.customers || []).find((row: any) => String(row?.id || '') === customerId);
  const contact = (database?.crmContacts || []).find((row: any) => String(row?.id || '') === customerId);
  return customer
    ? canAccessSalesRecord(database, actor, customer, ['assignedSalesRepId'])
    : Boolean(contact && canAccessSalesRecord(database, actor, contact, ['userId']));
}

function requestKey(request: Request): string {
  return String(request.get?.('Idempotency-Key') || (request.body as any)?.idempotencyKey || randomUUID()).trim();
}

function idempotencyPayload(request: Request): any {
  const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body) ? { ...request.body } : request.body;
  if (body && typeof body === 'object') delete body.idempotencyKey;
  const actor = actorFor(request);
  return {
    actorId: String(actor.userId || actor.id || actor.memberId || actor.email || actor.mobile || request.ip || 'anonymous'),
    method: request.method.toUpperCase(),
    path: request.path,
    body
  };
}

function errorResponse(response: Response, error: any): void {
  if (error instanceof CrmRecordConflictError) {
    response.status(409).json({ error: error.message, currentRecord: error.currentRecord });
    return;
  }
  if (error instanceof CrmRecordAccessError) {
    response.status(403).json({ error: error.message });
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
  console.error('[CRM SQL Cutover] Activity operation failed:', error?.message || error);
  response.status(error instanceof CrmSqlUnavailableError ? error.statusCode : 503)
    .json({ error: 'CRM_SQL_UNAVAILABLE', message: 'CRM activity records are temporarily unavailable from SQL. No changes were saved.' });
}

function newId(prefix: 'call' | 'visit' | 'fup'): string {
  return prefix + '-' + Date.now() + '-' + randomUUID().replace(/-/g, '').slice(0, 6);
}

function makeAudit(request: Request, collection: ActivityCollection, action: string, id: string): any {
  const actor = actorFor(request);
  return {
    id: 'audit-' + Date.now() + '-' + randomUUID().replace(/-/g, '').slice(0, 8),
    userId: String(actor.userId || actor.id || ''),
    userName: String(actor.name || actor.identifier || 'Staff'),
    userRole: String(actor.role || ''),
    category: 'CRM_ACTIVITY',
    action,
    entityType: collection,
    entityId: id,
    createdAt: new Date().toISOString()
  };
}

function updateMemory(database: any, collection: ActivityCollection, record: any | null, deleted = false, auditLogs: any[] = []): void {
  const key = collection;
  if (!Array.isArray(database[key])) database[key] = [];
  const id = String(record?.id || '');
  const index = database[key].findIndex((item: any) => String(item?.id || '') === id);
  if (deleted) {
    if (index >= 0) database[key].splice(index, 1);
    if (!Array.isArray(database.deletedRecordIds)) database.deletedRecordIds = [];
    if (!database.deletedRecordIds.includes(id)) database.deletedRecordIds.push(id);
  } else if (record) {
    if (index >= 0) database[key][index] = record;
    else database[key].unshift(record);
  }
  if (!Array.isArray(database.auditLogs)) database.auditLogs = [];
  const existing = new Set(database.auditLogs.map((item: any) => String(item?.id || '')));
  for (const item of auditLogs) if (item?.id && !existing.has(String(item.id))) database.auditLogs.unshift(item);
}

function afterCommitMany(
  dependencies: ActivityDependencies,
  changes: Array<{ collection: ActivityCollection; record: any; auditLogs: any[]; replayed: boolean }>
): void {
  const committed = changes.filter(change => !change.replayed);
  if (!committed.length) return;
  const database = dependencies.getDatabase();
  const domains = new Set<string>();
  for (const change of committed) {
    updateMemory(database, change.collection, change.record, false, change.auditLogs);
    domains.add(change.collection);
    if (change.auditLogs.length) domains.add('auditLogs');
  }
  try {
    dependencies.onCommit?.(database, Array.from(domains));
  } catch (error: any) {
    console.error('[CRM SQL Cutover] Post-commit activity notification failed:', error?.message || error);
  }
}

function afterCommit(dependencies: ActivityDependencies, collection: ActivityCollection, record: any | null, deleted: boolean, auditLogs: any[], replayed: boolean): void {
  if (replayed) return;
  const database = dependencies.getDatabase();
  updateMemory(database, collection, record, deleted, auditLogs);
  try {
    dependencies.onCommit?.(database, [collection, 'auditLogs']);
  } catch (error: any) {
    console.error('[CRM SQL Cutover] Post-commit activity notification failed:', error?.message || error);
  }
}

function afterDeleteCommit(
  dependencies: ActivityDependencies,
  collection: ActivityCollection,
  record: any,
  auditLogs: any[],
  followUps: any[],
  replayed: boolean
): void {
  if (replayed) return;
  const database = dependencies.getDatabase();
  updateMemory(database, collection, record, true, auditLogs);
  const updatedAt = new Date().toISOString();
  for (const followUp of followUps) {
    updateMemory(database, 'crmFollowUps', {
      ...followUp, status: 'Cancelled',
      version: Number(followUp.version || 0) + 1, updatedAt
    }, false, []);
  }
  try {
    const domains = [collection, 'auditLogs', ...(followUps.length ? ['crmFollowUps'] : [])];
    dependencies.onCommit?.(database, domains);
  } catch (error: any) {
    console.error('[CRM SQL Cutover] Post-commit activity notification failed:', error?.message || error);
  }
}

async function linkedPendingFollowUps(
  request: Request,
  collection: ActivityCollection,
  id: string,
  dependencies: ActivityDependencies,
  repository: NonNullable<ActivityDependencies['repository']>
): Promise<any[]> {
  if (!['crmCalls', 'crmVisits'].includes(collection)) return [];
  const records: any[] = [];
  let cursor: string | null = null;
  do {
    const page = await repository.listCrmRecords({
      collection: 'crmFollowUps', actor: actorFor(request),
      scopeDatabase: dependencies.getDatabase(), limit: 100, cursor, slim: false
    });
    records.push(...page.records);
    cursor = page.hasMore ? page.nextCursor : null;
    if (page.hasMore && !cursor) throw new CrmSqlUnavailableError('CRM follow-up pagination did not return a continuation cursor.');
  } while (cursor);
  return records.filter((row: any) => String(row.sourceActivityId || '') === id && row.status === 'Pending');
}

function statusError(response: Response, message: string, status = 400): boolean {
  response.status(status).json({ error: message });
  return true;
}

async function listRecords(collection: ActivityCollection, request: Request, response: Response, dependencies: ActivityDependencies, repository: NonNullable<ActivityDependencies['repository']>): Promise<boolean> {
  const actor = actorFor(request);
  const database = dependencies.getDatabase();
  const q: any = request.query || {};
  const suppliedCursor = String(q.cursor || '');
  // Preserve the historical unpaginated response for callers without paging
  // parameters. Updated clients explicitly request bounded pages.
  const paged = String(q.all || '').toLowerCase() !== 'true'
    && (q.cursor !== undefined || q.limit !== undefined || String(q.slim || '').toLowerCase() === 'true');
  const slim = String(q.slim || '').toLowerCase() === 'true';
  if (suppliedCursor) {
    try { decodeCrmCursor(suppliedCursor); }
    catch { return statusError(response, 'Invalid CRM activity pagination cursor.'); }
  }
  const key = KEY_BY_COLLECTION[collection];
  if (paged) {
    const page = await repository.listCrmRecords({
      collection, actor, scopeDatabase: database,
      limit: Math.max(1, Math.min(100, Number(q.limit) || 50)),
      cursor: suppliedCursor || null, slim
    });
    response.json({ [key]: page.records, totalMatches: page.totalMatches, hasMore: page.hasMore, nextCursor: page.nextCursor });
    return true;
  }
  const records: any[] = [];
  let cursor: string | null = null;
  do {
    const page = await repository.listCrmRecords({
      collection, actor, scopeDatabase: database, limit: 100, cursor, slim: false
    });
    records.push(...page.records);
    cursor = page.hasMore ? page.nextCursor : null;
    if (page.hasMore && !cursor) throw new CrmSqlUnavailableError('CRM activity pagination did not return a continuation cursor.');
  } while (cursor);
  response.json({ [key]: records });
  return true;
}

export async function handleCrmActivitySqlRoute(
  collection: ActivityCollection,
  request: Request,
  response: Response,
  dependencies: ActivityDependencies
): Promise<boolean> {
  if (!(dependencies.enabled || isCrmSqlCutoverEnabled)()) return false;
  const repository = dependencies.repository || defaultRepository;
  const method = request.method.toUpperCase();
  const user = actorFor(request);
  const body: any = request.body || {};
  const path = request.path.replace(/\/+$/, '') || '/';
  const itemPath = path.match(/^\/crm\/(calls|visits|followups)\/([^/]+)(?:\/status)?$/);
  const id = itemPath ? decodeURIComponent(itemPath[2]) : '';
  const requestToken = requestKey(request);
  if (requestToken.length > 255) return statusError(response, 'Idempotency-Key must be 255 characters or fewer.');

  try {
    if (method === 'GET' && path === '/crm/' + KEY_BY_COLLECTION[collection]) {
      return await listRecords(collection, request, response, dependencies, repository);
    }

    if (method === 'POST' && path === '/crm/' + KEY_BY_COLLECTION[collection]) {
      const now = new Date().toISOString();
      let record: any;
      if (collection === 'crmCalls') {
        const { customerId, shopName, contactPerson, mobileNumber, city, state, purpose, outcome, notes, productInterest, nextFollowUpDate, linkedEnquiryId, linkedOrderId } = body;
        if (!shopName || !purpose) return statusError(response, 'Shop name and purpose are required.');
        if (customerId && !customerIsAccessible(dependencies.getDatabase(), user, String(customerId))) return statusError(response, 'Customer is outside your sales scope.', 403);
        record = {
          id: newId('call'), customerId: customerId || '', shopName, contactPerson: contactPerson || '',
          mobileNumber: mobileNumber || '', city: city || '', state: state || '', purpose,
          outcome: outcome || 'Connected', notes: notes || '', productInterest: productInterest || '',
          userId: String(user.userId || user.id || ''), userName: user.name || user.identifier || 'Sales Rep',
          userRole: user.role || 'SALES_REPRESENTATIVE', timestamp: now,
          nextFollowUpDate: nextFollowUpDate || '', linkedEnquiryId: linkedEnquiryId || '', linkedOrderId: linkedOrderId || ''
        };
      } else if (collection === 'crmVisits') {
        const { customerId, shopName, contactPerson, mobileNumber, city, state, area, nearbyLocation, purpose, response: visitResponse, interestStatus, orderStatus, nextVisitRequired, conversationQuality, notes, photoUrl, productInterest, followUpDate, gpsLocation } = body;
        if (!shopName || !area) return statusError(response, 'Shop name and area are required.');
        if (customerId && !customerIsAccessible(dependencies.getDatabase(), user, String(customerId))) return statusError(response, 'Customer is outside your sales scope.', 403);
        if (!photoUrl || !gpsLocation || !Number.isFinite(Number(gpsLocation.latitude)) || !Number.isFinite(Number(gpsLocation.longitude)) || !gpsLocation.capturedAt) return statusError(response, 'A live GPS-stamped shop photo is required.');
        if (!isValidStagePhotoUpload(photoUrl)) return statusError(response, STAGE_PHOTO_ERROR, 422);
        record = {
          id: newId('visit'), customerId: customerId || '', shopName, contactPerson: contactPerson || '',
          mobileNumber: mobileNumber || '', city: city || '', state: state || '', area,
          nearbyLocation: String(nearbyLocation || '').trim().slice(0, 120), purpose: purpose || 'Shop Visit',
          response: visitResponse || 'Positive', interestStatus: interestStatus || '', orderStatus: orderStatus || '',
          nextVisitRequired: nextVisitRequired || '', conversationQuality: conversationQuality || '', notes: notes || '',
          photoUrl, photoThumbnailDataUrl: await encodeVisitThumbnail(photoUrl), productInterest: productInterest || '', followUpDate: followUpDate || '', gpsLocation,
          userId: String(user.userId || user.id || ''), userName: user.name || user.identifier || 'Sales Rep',
          userRole: user.role || 'SALES_REPRESENTATIVE', timestamp: now
        };
      } else {
        const { title, description, customerId, shopName, dueDate, type } = body;
        if (!shopName || !dueDate) return statusError(response, 'Shop name and due date are required.');
        if (!isValidFollowupDate(dueDate)) return statusError(response, 'Invalid due date.');
        record = {
          id: newId('fup'), title: title || 'Follow-up', description: description || '',
          customerId: customerId || '', shopName, dueDate, status: 'Pending', type: type || 'call',
          userId: String(user.userId || user.id || ''), userName: user.name || user.identifier || 'Sales Rep',
          createdAt: now
        };
      }
      const records: Array<{ collection: ActivityCollection; record: any }> = [{ collection, record }];
      if (collection === 'crmCalls' && record.nextFollowUpDate) {
        records.push({ collection: 'crmFollowUps', record: {
          id: newId('fup'), title: 'Call follow-up', customerId: record.customerId, shopName: record.shopName,
          dueDate: record.nextFollowUpDate, status: 'Pending', type: 'call', sourceActivityId: record.id,
          userId: record.userId, userName: record.userName, createdAt: now
        } });
      }
      if (collection === 'crmVisits' && record.followUpDate) {
        records.push({ collection: 'crmFollowUps', record: {
          id: newId('fup'), title: 'Visit follow-up', customerId: record.customerId, shopName: record.shopName,
          dueDate: record.followUpDate, status: 'Pending', type: 'visit', sourceActivityId: record.id,
          userId: record.userId, userName: record.userName, createdAt: now
        } });
      }
      const writes = records.map((entry, index) => {
        const auditLogs = [makeAudit(request, entry.collection, 'CREATED', entry.record.id)];
        return {
          collection: entry.collection, record: entry.record,
          requestKey: index === 0 ? requestToken : requestToken.slice(0, 220) + ':linked-followup',
          requireAbsent: true,
          expectedVersion: index === 0 && body.version !== undefined ? Number(body.version) : undefined,
          idempotencyPayload: { ...idempotencyPayload(request), operation: 'create-linked', entityId: entry.record.id, index },
          actor: user, scopeDatabase: dependencies.getDatabase(), auditLogs
        };
      });
      if (body.version !== undefined && !Number.isFinite(Number(body.version))) return statusError(response, 'version must be a valid number.');
      const results = await repository.upsertCrmRecords(writes as any);
      const saved = results[0]?.record || record;
      afterCommitMany(dependencies, records.map((entry, index) => ({
        collection: entry.collection,
        record: results[index]?.record || entry.record,
        auditLogs: writes[index].auditLogs,
        replayed: Boolean(results[index]?.replayed)
      })));
      const resultKey = collection === 'crmCalls' ? 'call' : collection === 'crmVisits' ? 'visit' : 'followup';
      response.json({ success: true, [resultKey]: saved });
      return true;
    }

    if ((method === 'PUT' && (collection !== 'crmFollowUps' || /\/status$/.test(path))) ||
        (method === 'DELETE' && collection !== 'crmFollowUps')) {
      if (!id) return false;
      const current = await repository.getCrmRecord(collection, id, user, dependencies.getDatabase());
      if (!current) throw new CrmRecordNotFoundError();
      const expectedVersion = body.version === undefined ? undefined : Number(body.version);
      if (expectedVersion !== undefined && !Number.isFinite(expectedVersion)) return statusError(response, 'version must be a valid number.');
      let record = { ...current };
      if (method === 'DELETE') {
        const auditLogs = [makeAudit(request, collection, 'DELETED', id)];
        const linkedFollowUps = await linkedPendingFollowUps(request, collection, id, dependencies, repository);
        const relatedUpserts = linkedFollowUps.map((followUp: any, index: number) => ({
          collection: 'crmFollowUps' as const,
          record: { ...followUp, status: 'Cancelled' },
          requestKey: requestToken.slice(0, 150) + ':cancel:' + String(followUp.id || index).slice(-80),
          expectedVersion: followUp.version === undefined ? undefined : Number(followUp.version),
          idempotencyPayload: { ...idempotencyPayload(request), operation: 'cancel-linked-follow-up', id: followUp.id, activityId: id },
          actor: user, scopeDatabase: dependencies.getDatabase()
        }));
        const result = await repository.deleteCrmRecordWithTombstone({
          collection, record: { ...current, id }, requestKey: requestToken, expectedVersion,
          idempotencyPayload: { ...idempotencyPayload(request), linkedFollowUpIds: linkedFollowUps.map((row: any) => row.id) },
          actor: user, scopeDatabase: dependencies.getDatabase(),
          deletedBy: String(user.userId || user.id || user.name || 'system'), auditLogs, relatedUpserts
        });
        afterDeleteCommit(dependencies, collection, result.record || current, auditLogs, linkedFollowUps, result.replayed);
        response.json({ success: true });
        return true;
      }

      if (collection === 'crmCalls') {
        const { customerId, shopName, contactPerson, mobileNumber, city, state, purpose, outcome, notes, productInterest, nextFollowUpDate } = body;
        if (!shopName || !purpose) return statusError(response, 'Shop name and purpose are required.');
        if (customerId && !customerIsAccessible(dependencies.getDatabase(), user, String(customerId))) return statusError(response, 'Customer is outside your sales scope.', 403);
        Object.assign(record, {
          customerId: customerId || '', shopName, contactPerson: contactPerson || '',
          mobileNumber: mobileNumber || '', city: city || '', state: state || '', purpose,
          outcome: outcome || 'Connected', notes: notes || '', productInterest: productInterest || '',
          nextFollowUpDate: nextFollowUpDate || ''
        });
      } else if (collection === 'crmVisits') {
        const { customerId, shopName, contactPerson, mobileNumber, city, state, area, nearbyLocation, purpose, response: visitResponse, interestStatus, orderStatus, nextVisitRequired, conversationQuality, notes, photoUrl, productInterest, followUpDate, gpsLocation } = body;
        if (!shopName || !area) return statusError(response, 'Shop name and area are required.');
        if (customerId && !customerIsAccessible(dependencies.getDatabase(), user, String(customerId))) return statusError(response, 'Customer is outside your sales scope.', 403);
        if (followUpDate && !isValidFollowupDate(followUpDate)) return statusError(response, 'Invalid follow-up date.');
        if (photoUrl && photoUrl !== current.photoUrl && !isValidStagePhotoUpload(photoUrl)) return statusError(response, STAGE_PHOTO_ERROR, 422);
        Object.assign(record, {
          customerId: customerId || '', shopName, contactPerson: contactPerson || '', mobileNumber: mobileNumber || '',
          city: city || '', state: state || '', area, nearbyLocation: String(nearbyLocation || '').trim().slice(0, 120),
          purpose: purpose || 'Shop Visit', response: visitResponse || 'Positive', interestStatus: interestStatus || '',
          orderStatus: orderStatus || '', nextVisitRequired: nextVisitRequired || '',
          conversationQuality: conversationQuality || '', notes: notes || '',
          ...(photoUrl !== undefined ? { photoUrl, photoThumbnailDataUrl: photoUrl === current.photoUrl ? current.photoThumbnailDataUrl : await encodeVisitThumbnail(photoUrl) } : {}),
          productInterest: productInterest || '', followUpDate: followUpDate || '',
          ...(gpsLocation !== undefined ? { gpsLocation } : {})
        });
      } else {
        const { status, rescheduleDate } = body;
        if (status !== undefined && (typeof status !== 'string' || !['PENDING', 'COMPLETED', 'CANCELLED', 'RESCHEDULED', 'DONE'].includes(status.trim().toUpperCase()))) return statusError(response, 'Invalid follow-up status.');
        if (rescheduleDate !== undefined && !isValidFollowupDate(rescheduleDate)) return statusError(response, 'Invalid reschedule date.');
        if (status === undefined && rescheduleDate === undefined) return statusError(response, 'Status or reschedule date is required.');
        if (String(status || '').toUpperCase() === 'RESCHEDULED' && !rescheduleDate) return statusError(response, 'Reschedule date is required.');
        const previousStatus = record.status;
        const previousDueDate = record.dueDate;
        const statuses: Record<string, string> = { PENDING: 'Pending', COMPLETED: 'Completed', DONE: 'Completed', CANCELLED: 'Cancelled', RESCHEDULED: 'Rescheduled' };
        if (status !== undefined) record.status = statuses[status.trim().toUpperCase()];
        if (rescheduleDate !== undefined) record.dueDate = rescheduleDate;
        if (previousStatus !== record.status || previousDueDate !== record.dueDate) {
          if (!Array.isArray(record.history)) record.history = [];
          record.history.push({ previousStatus, status: record.status, previousDueDate, dueDate: record.dueDate,
            actorId: String(user.userId || user.id || ''), actorName: user.name, timestamp: new Date().toISOString() });
        }
      }
      const auditLogs = [makeAudit(request, collection, 'UPDATED', id)];
      const result = await repository.upsertCrmRecord({
        collection, record, requestKey: requestToken, expectedVersion,
        idempotencyPayload: idempotencyPayload(request), actor: user, scopeDatabase: dependencies.getDatabase(),
        auditLogs
      });
      const saved = result.record || record;
      afterCommit(dependencies, collection, saved, false, auditLogs, result.replayed);
      const resultKey = collection === 'crmCalls' ? 'call' : collection === 'crmVisits' ? 'visit' : 'followup';
      response.json({ success: true, [resultKey]: saved });
      return true;
    }
    return false;
  } catch (error) {
    errorResponse(response, error);
    return true;
  }
}
