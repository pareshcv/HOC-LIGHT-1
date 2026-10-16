export function addDeletedCustomerIds(existing: unknown, idsToAdd: Iterable<unknown>): string[] {
  const ids = new Set<string>();
  if (Array.isArray(existing)) {
    for (const id of existing) {
      const normalized = String(id ?? '').trim();
      if (normalized) ids.add(normalized);
    }
  }
  for (const id of idsToAdd) {
    const normalized = String(id ?? '').trim();
    if (normalized) ids.add(normalized);
  }
  return Array.from(ids);
}

export function filterDeletedCustomerRecords<T extends { id?: unknown }>(records: T[], deletedIds: Iterable<unknown>): T[] {
  const deleted = new Set(Array.from(deletedIds, id => String(id ?? '').trim()).filter(Boolean));
  return records.filter(record => !deleted.has(String(record?.id ?? '').trim()));
}
