type StockRecord = { id?: unknown; createdAt?: unknown; date?: unknown };

function sortKey(row: StockRecord): [string, string] {
  return [String(row.createdAt || row.date || ''), String(row.id || '')];
}
function compare(left: [string, string], right: [string, string]): number {
  return right[0].localeCompare(left[0]) || right[1].localeCompare(left[1]);
}

/** Paginate the merged SQL/legacy view without dropping legacy records. */
export function pageStockRecords<T extends StockRecord>(rows: T[], limitInput: unknown, cursorInput: unknown) {
  const limit = Math.max(1, Math.min(100, Math.floor(Number(limitInput) || 50)));
  let cursor: [string, string] | null = null;
  if (cursorInput) {
    const value = String(cursorInput);
    if (value.length > 2048) throw new Error('Invalid stock cursor.');
    try {
      const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
      if (!Array.isArray(decoded) || decoded.length !== 2 || !decoded.every(x => typeof x === 'string')) throw new Error();
      cursor = [decoded[0], decoded[1]];
    } catch { throw new Error('Invalid stock cursor.'); }
  }
  const sorted = [...rows].sort((a, b) => compare(sortKey(a), sortKey(b)));
  const remaining = cursor ? sorted.filter(row => compare(sortKey(row), cursor!) > 0) : sorted;
  const records = remaining.slice(0, limit);
  const hasMore = remaining.length > records.length;
  return {
    records, totalMatches: sorted.length, hasMore,
    nextCursor: hasMore && records.length ? Buffer.from(JSON.stringify(sortKey(records[records.length - 1]))).toString('base64url') : null
  };
}
