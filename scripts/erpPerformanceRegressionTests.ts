import assert from 'node:assert/strict';
import { pageStockRecords } from '../server/stockRecordPage';
import { buildMonthlyOrderSummarySql, monthlySummaryFields } from '../server/monthlyOrderSummarySql';
import { handleCrmActivitySqlRoute } from '../server/crmActivityHandlers';
import { handleCrmPipelineSqlRoute } from '../server/crmPipelineHandlers';
import { createIsolatedSnapshotView } from '../server/isolatedSnapshotView';

const stock = Array.from({ length: 257 }, (_, i) => ({
  id: String(i).padStart(4, '0'), createdAt: '2026-12-15T00:00:00Z'
}));
const seen = new Set<string>();
let cursor: string | null = null;
do {
  const page = pageStockRecords(stock, 37, cursor);
  assert.equal(page.totalMatches, stock.length);
  for (const row of page.records) {
    assert(!seen.has(row.id), 'A stock record must not occur twice');
    seen.add(row.id);
  }
  cursor = page.nextCursor;
  assert.equal(page.hasMore, Boolean(cursor));
} while (cursor);
assert.equal(seen.size, stock.length);
assert.equal(pageStockRecords(stock, 1000, null).records.length, 100);
assert.throws(() => pageStockRecords(stock, 10, 'invalid!'));
assert.equal(pageStockRecords([], 10, null).hasMore, false);

for (const scope of ['all', 'accounting', 'store']) {
  const sql = buildMonthlyOrderSummarySql(scope);
  assert(sql.includes('FROM orders'));
  assert(sql.includes('ORDER BY created_at DESC, id DESC'));
  for (const field of monthlySummaryFields) assert(sql.includes('AS `' + field + '`'));
  let balance = 0;
  for (const char of sql) {
    if (char === '(') balance++;
    if (char === ')') balance--;
    assert(balance >= 0);
  }
  assert.equal(balance, 0);
}
assert(buildMonthlyOrderSummarySql('accounting').includes('billingStatus'));
assert(buildMonthlyOrderSummarySql('store').includes('factoryDivision'));

const snapshot = { orders: [{ id: 'A', items: [{ quantity: 1 }] }], settings: { locked: false }, count: 1 };
const firstView = createIsolatedSnapshotView(snapshot);
const secondView = createIsolatedSnapshotView(snapshot);
assert.equal(firstView.settings.locked, false);
firstView.orders[0].items[0].quantity = 9;
firstView.settings.locked = true;
assert.equal(secondView.orders[0].items[0].quantity, 1);
assert.equal(snapshot.settings.locked, false);
firstView.count = 2;
assert.equal(JSON.parse(JSON.stringify(firstView)).count, 2);
assert.deepEqual(structuredClone(secondView), snapshot);
delete (firstView as Partial<typeof snapshot>).settings;
assert(!('settings' in firstView));
assert.equal(snapshot.count, 1);
firstView.orders = [{ id: 'B', items: [] }];
assert.equal(snapshot.orders[0].id, 'A');

for (const [handler, collection, path, key] of [
  [handleCrmActivitySqlRoute, 'crmCalls', '/crm/calls', 'calls'],
  [handleCrmPipelineSqlRoute, 'crmProspects', '/crm/prospects', 'prospects']
] as const) {
  const calls: any[] = [];
  const dependencies = {
    enabled: () => true, getDatabase: () => ({}),
    repository: { listCrmRecords: async (options: any) => {
      calls.push(options);
      return options.cursor
        ? { records: [{ id: 'B' }], hasMore: false, nextCursor: null, totalMatches: 2 }
        : { records: [{ id: 'A' }], hasMore: true, nextCursor: 'continuation', totalMatches: 2 };
    } }
  };
  let body: any;
  const response = { json: (value: unknown) => { body = value; return value; } };
  const request = { method: 'GET', path, query: {}, get: () => '', user: { role: 'MAIN_ADMIN' } };
  await (handler as any)(collection, request, response, dependencies);
  assert.equal(body[key].length, 2, 'Legacy requests retain all records');
  assert.equal(body.hasMore, undefined, 'Legacy response shape is unchanged');
  calls.length = 0;
  request.query = { limit: '50' } as any;
  await (handler as any)(collection, request, response, dependencies);
  assert.equal(calls.length, 1, 'Explicit paging returns one bounded page');
  assert.equal(calls[0].limit, 50);
  assert.equal(calls[0].slim, false);
  assert.equal(body[key].length, 1);
  assert.equal(body.hasMore, true);
  calls.length = 0;
  request.query = { all: 'true' } as any;
  await (handler as any)(collection, request, response, dependencies);
  assert.equal(body[key].length, 2, 'Explicit full reads retain every record');
}
console.log('ERP performance regression tests passed.');
