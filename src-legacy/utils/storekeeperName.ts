type StorekeeperRecord = {
  materialIssuedByName?: unknown;
  storeKeeperName?: unknown;
  materialIssuedBy?: unknown;
};

/** Returns an issued-by name only when the record contains an actual person name. */
export function getRecordedStorekeeperName(record: StorekeeperRecord): string {
  const candidates = [record.materialIssuedByName, record.storeKeeperName, record.materialIssuedBy];
  for (const candidate of candidates) {
    const name = String(candidate ?? '').trim();
    if (!name) continue;
    if (/^(store\s*keeper|store\s*in[- ]?charge|unknown|not recorded)$/i.test(name)) continue;
    if (/test|hardcoded|dummy|undefined|null|auto[- ]?bypass/i.test(name)) continue;
    return name;
  }
  return 'Not recorded';
}
