import { randomUUID } from 'node:crypto';

let mysqlWriteTail: Promise<void> = Promise.resolve();

/** Runs MySQL writes in invocation order, recovering the queue after a failure. */
export function enqueueMySQLWrite<T>(operation: () => Promise<T>): Promise<T> {
  const result = mysqlWriteTail.then(operation, operation);
  mysqlWriteTail = result.then(() => undefined, () => undefined);
  return result;
}

export function flushMySQLWriteQueue(): Promise<void> {
  return mysqlWriteTail;
}

/** Stable fallback key for order lines without an application-assigned ID. */
export function getStableOrderItemId(orderId: string, item: any, index: number): string {
  const itemId = String(item?.id || '').trim();
  return itemId || `${String(orderId)}_line_${index + 1}`;
}

/** Create persistence-safe line identities for a Mixed Line child part. */
export function createMixedPartOrderItems(items: any[], partCode: 'A' | 'B'): any[] {
  return (Array.isArray(items) ? items : []).map(item => ({
    ...structuredClone(item),
    mixedSourceItemId: String(item?.id || ''),
    id: `mixed-${partCode}-${randomUUID()}`
  }));
}

/** Captures the request-time database state before an asynchronous save starts. */
export function cloneSnapshotForPersistence<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/** Select only newly added or changed records from a request-time snapshot. */
export function getChangedRecordIds<T extends { id?: unknown }>(before: T[] | undefined, after: T[] | undefined): string[] {
  const previous = new Map((Array.isArray(before) ? before : [])
    .filter(record => record?.id !== undefined && record?.id !== null && String(record.id).trim())
    .map(record => [String(record.id), JSON.stringify(record)] as const));
  return (Array.isArray(after) ? after : [])
    .filter(record => record?.id !== undefined && record?.id !== null && String(record.id).trim())
    .filter(record => previous.get(String(record.id)) !== JSON.stringify(record))
    .map(record => String(record.id));
}

/** Direct factory order routes live under /crm but must use Orders SQL persistence. */
export function isDirectFactoryOrderPersistencePath(path: unknown): boolean {
  return /^\/(?:api\/)?crm\/direct-factory-order(?:\/|$)/i.test(String(path || '').trim());
}

/** Customer registration creates an account without changing any existing order. */
export function isCustomerCreationPersistencePath(method: string, path: unknown): boolean {
  return method.toUpperCase() === 'POST' &&
    /^\/(?:api\/)?(?:customers|accounting\/customers|auth\/customer\/register)\/?$/i.test(String(path || ''));
}

/** Customer deletes preserve the historical orders attached to the account. */
export function isCustomerDeletionPersistencePath(method: string, path: unknown): boolean {
  return method.toUpperCase() === 'DELETE' &&
    /^\/(?:api\/)?customers\/[^/?]+\/?$/i.test(String(path || ''));
}

/**
 * Relational rows contain the most recent per-record data_json written by the
 * CRUD routes. Prefer that row for fields it owns, while retaining snapshot-only
 * fields for records written by older versions of the application.
 */
export function mergeRecordWithSnapshot(snapshotRecord: any, relationalRecord: any, snapshotMissing: boolean): any {
  if (!snapshotRecord) return relationalRecord;
  if (!relationalRecord) return snapshotRecord;

  const merged = { ...snapshotRecord, ...relationalRecord };

  // Credential Version Authority: Higher version or newer update wins
  const snapVer = Number(snapshotRecord.passwordVersion) || 0;
  const relVer = Number(relationalRecord.passwordVersion) || 0;
  const snapTime = snapshotRecord.passwordUpdatedAt ? new Date(snapshotRecord.passwordUpdatedAt).getTime() : 0;
  const relTime = relationalRecord.passwordUpdatedAt ? new Date(relationalRecord.passwordUpdatedAt).getTime() : 0;

  if (snapVer > relVer || (snapVer === relVer && snapTime > relTime)) {
    merged.passwordHash = snapshotRecord.passwordHash;
    merged.encryptedPassword = snapshotRecord.encryptedPassword;
    merged.passwordVersion = snapVer;
    merged.passwordUpdatedAt = snapshotRecord.passwordUpdatedAt;
  } else if (relVer > snapVer || (relVer === snapVer && relTime > snapTime)) {
    merged.passwordHash = relationalRecord.passwordHash;
    merged.encryptedPassword = relationalRecord.encryptedPassword;
    merged.passwordVersion = relVer;
    merged.passwordUpdatedAt = relationalRecord.passwordUpdatedAt;
  }

  // Purge obsolete plaintext credential properties
  delete merged.plainPassword;
  delete merged.password;

  return merged;
}

/** Merge per-record SQL state over the KV snapshot and preserve SQL-only records. */
export function mergeRelationalRecords(base: any, records: any[], snapshotMissing: boolean): any[] {
  const map = new Map<string, any>();
  for (const record of (Array.isArray(base) ? base : [])) {
    if (record?.id) map.set(String(record.id), record);
  }
  for (const record of (Array.isArray(records) ? records : [])) {
    if (!record?.id) continue;
    const id = String(record.id);
    const existing = map.get(id);
    map.set(id, existing ? mergeRecordWithSnapshot(existing, record, snapshotMissing) : record);
  }
  return Array.from(map.values());
}


/**
 * Include orders in relational snapshot sync only for requests explicitly classified
 * as Orders mutations. Generic writes (including login audit saves) must not retry
 * stale order rows and let an unrelated Orders version conflict fail their response.
 */
export function selectOrdersSnapshotForPersistence(
  ordersCutoverEnabled: boolean,
  requestDomains: readonly string[],
  orders: unknown
): any[] | undefined {
  if (!ordersCutoverEnabled || !requestDomains.includes('orders') || !Array.isArray(orders)) return undefined;
  return orders;
}

export function mergeRelationalSettings(base: any, relational: Record<string, any>, snapshotMissing: boolean): Record<string, any> {
  return { ...(base || {}), ...(relational || {}) };
}


/** Apply the indexed SQL row version as the optimistic-lock authority. */
export function applySqlOrderVersion(order: any, row: any): any {
  if (!order || typeof order !== 'object' || Array.isArray(order)) return order;
  const normalized = { ...order };
  const id = String(row?.id ?? '').trim();
  if (id) normalized.id = id;
  const sqlVersion = Number(row?.version);
  if (Number.isSafeInteger(sqlVersion) && sqlVersion > 0) normalized.version = sqlVersion;
  return normalized;
}
