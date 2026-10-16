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

/** Captures the request-time database state before an asynchronous save starts. */
export function cloneSnapshotForPersistence<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/**
 * Relational rows contain the most recent per-record data_json written by the
 * CRUD routes. Prefer that row for fields it owns, while retaining snapshot-only
 * fields for records written by older versions of the application.
 */
export function mergeRecordWithSnapshot(snapshotRecord: any, relationalRecord: any, snapshotMissing: boolean): any {
  return { ...(snapshotRecord || {}), ...(relationalRecord || {}) };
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

export function mergeRelationalSettings(base: any, relational: Record<string, any>, snapshotMissing: boolean): Record<string, any> {
  return { ...(base || {}), ...(relational || {}) };
}
