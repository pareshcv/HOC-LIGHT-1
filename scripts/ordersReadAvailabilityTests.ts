import assert from 'node:assert/strict';
import {
  createSalesOrderScopeMatcher,
  loadOrdersFromPool,
  readOrderListWithoutBackfillGate
} from '../server/mysqlAdapter';

const storedOrders = [
  {
    id: 'ORD-A',
    version: 7,
    data_json: JSON.stringify({ id: 'ORD-A', customerId: 'C-1', salesRepId: 'REP-A', items: [{ id: 'ITEM-A', quantity: 2 }] })
  },
  {
    id: 'ORD-B',
    version: 3,
    data_json: JSON.stringify({ id: 'ORD-B', customerId: 'C-2', salesRepId: 'REP-B', referenceId: '+91 90000 00000' })
  }
];
const statements: string[] = [];
const pool: any = {
  execute: async (sql: string, params?: unknown[]) => {
    statements.push(sql);
    if (sql.includes('FROM order_items')) {
      assert.deepEqual(params, ['ORD-B'], 'legacy headers with items do not need an item query');
      return [[{
        id: 'ITEM-B',
        order_id: 'ORD-B',
        product_id: 'P-2',
        model_number: 'M-2',
        item_name: 'Second item',
        quantity: 4,
        unit_price: 12,
        wattage: '',
        data_json: JSON.stringify({ id: 'ignored-item-id', productName: 'Second item', quantity: 4 })
      }], []];
    }
    assert.match(sql, /SELECT id, data_json, version FROM orders/);
    return [storedOrders, []];
  }
};

async function main() {
  let backfillStarts = 0;
  const read = readOrderListWithoutBackfillGate(
    pool,
    () => false,
    () => {
      backfillStarts++;
      return new Promise<void>(() => {});
    }
  );
  const timeout = new Promise<symbol>(resolve => setTimeout(() => resolve(Symbol.for('timeout')), 100));
  const result = await Promise.race([read, timeout]);
  assert.notEqual(result, Symbol.for('timeout'), 'ordinary order reads must not wait for the full list-index backfill');
  assert.equal(backfillStarts, 1);
  assert.ok(Array.isArray(result));
  assert.equal(result.length, 2, 'all SQL order headers must be returned while the backfill is pending');
  assert.equal(result[0].version, 7);
  assert.equal(result[0].items[0].id, 'ITEM-A');
  assert.equal(result[1].items[0].id, 'ITEM-B');
  assert.ok(statements.some(sql => sql.includes('FROM orders')));
  assert.ok(statements.some(sql => sql.includes('FROM order_items')));

  const scope = createSalesOrderScopeMatcher({
    salesRepIds: ['REP-A'],
    referenceMobiles: ['9000000000']
  });
  assert.equal(scope(result[0]), true);
  assert.equal(scope(result[1]), true, 'normalized mobile ownership remains visible in the full-scan fallback');
  assert.equal(scope({ id: 'ORD-C', salesRepId: 'REP-C', customerId: 'C-3' }), false);
  assert.equal(scope({ id: 'ORD-ARCHIVED', salesRepId: 'REP-A', archivedAt: '2026-12-01' }), false);

  const emptyPool: any = { execute: async (sql: string) => sql.includes('FROM order_items') ? [[], []] : [[], []] };
  assert.deepEqual(await loadOrdersFromPool(emptyPool), []);
  console.log('Orders read availability and role-scope fallback checks passed.');
}
void main();
