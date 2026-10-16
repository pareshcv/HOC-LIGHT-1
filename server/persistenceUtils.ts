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

/** Keeps a full KV record canonical while allowing recovery without a snapshot. */
export function mergeRecordWithSnapshot(snapshotRecord: any, relationalRecord: any, snapshotMissing: boolean): any {
  return snapshotMissing
    ? { ...(snapshotRecord || {}), ...(relationalRecord || {}) }
    : { ...(relationalRecord || {}), ...(snapshotRecord || {}) };
}

/** The full KV snapshot is canonical when present; relational rows only recover missing IDs. */
export function mergeRelationalRecords(base: any, records: any[], snapshotMissing: boolean): any[] {
  const map = new Map<string, any>();
  for (const record of (Array.isArray(base) ? base : [])) {
    if (record?.id) map.set(String(record.id), record);
  }
  for (const record of (Array.isArray(records) ? records : [])) {
    if (!record?.id) continue;
    const id = String(record.id);
    const existing = map.get(id);
    if (!existing || snapshotMissing) {
      map.set(id, existing ? mergeRecordWithSnapshot(existing, record, snapshotMissing) : record);
      continue;
    }
    // Relational tables are projections written after hoc_app_db. A newer SQL
    // updated_at can be caused by a partial/legacy projection write and must
    // never replace an existing full snapshot record.
  }
  return Array.from(map.values());
}

export function mergeRelationalSettings(base: any, relational: Record<string, any>, snapshotMissing: boolean): Record<string, any> {
  return snapshotMissing
    ? { ...(base || {}), ...(relational || {}) }
    : { ...(relational || {}), ...(base || {}) };
}
