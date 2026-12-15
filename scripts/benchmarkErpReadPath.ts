import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { hydrateOrderItems } from '../server/mysqlAdapter';
import { TtlSingleFlightCache } from '../server/ttlSingleFlightCache';
import { createIsolatedSnapshotView } from '../server/isolatedSnapshotView';

// Isolated synthetic benchmark. SQL is simulated, with a fixed 2 ms delay.
// This measures the hydration/cache path only, not network or production latency.
const count = 5000;
const fixtures = Array.from({ length: count }, (_, i) => ({ id: 'TEST-' + i }));
const sleep = () => new Promise(resolve => setTimeout(resolve, 2));
let queries = 0;
const pool = {
  async execute(_sql: string, ids: string[]) {
    queries++;
    await sleep();
    return [ids.map(id => ({ id: id + '-1', order_id: id, data_json: '{"quantity":1,"linePosition":0}' }))];
  }
};
async function baseline() {
  const orders: any[] = structuredClone(fixtures);
  for (let i = 0; i < orders.length; i += 200) {
    const batch = orders.slice(i, i + 200);
    const [rows] = await pool.execute('', batch.map(row => row.id));
    for (const row of rows) {
      const order = orders[Number(row.order_id.slice(5))];
      order.items = [{ ...JSON.parse(row.data_json), id: row.id }];
    }
  }
  return orders;
}
async function optimized() {
  const orders: any[] = structuredClone(fixtures);
  await hydrateOrderItems(pool as any, orders);
  return orders;
}
function validate(orders: any[]) {
  assert.equal(orders.length, count);
  assert(orders.every(order => order.items?.[0]?.quantity === 1));
}
async function measure(name: string, read: () => Promise<any[]>, sessions: number) {
  queries = 0;
  const started = performance.now();
  const times = await Promise.all(Array.from({ length: sessions }, async () => {
    const start = performance.now();
    const orders = await read();
    const elapsed = performance.now() - start;
    validate(orders);
    return elapsed;
  }));
  times.sort((a, b) => a - b);
  const percentile = (p: number) => Math.round(times[Math.ceil(p * times.length) - 1] * 10) / 10;
  console.log(JSON.stringify({ name, orders: count, sessions, simulatedSqlDelayMs: 2,
    queries, elapsedMs: Math.round(performance.now() - started), p50Ms: percentile(.5), p95Ms: percentile(.95) }));
}
for (const sessions of [1, 10, 15]) {
  await measure('serial-200-batch baseline', baseline, sessions);
  const cache = new TtlSingleFlightCache<any[]>(1000);
  await measure('bounded-400-batch and shared read', async () => {
    const { value } = await cache.getOrLoad('scope', optimized);
    return structuredClone(value);
  }, sessions);
}

// Model a request that reads only the lock and staff collections. The order
// collection remains present in the snapshot and must stay isolated.
const snapshot = {
  orders: fixtures.map(order => ({ ...order, items: [{ quantity: 1, description: 'Fixture item' }] })),
  members: [{ id: 'staff-1' }],
  adminGlobalAccessLock: { until: 0 }
};
for (const sessions of [1, 10, 15]) {
  for (const mode of ['full-clone', 'lazy-collections'] as const) {
    const start = performance.now();
    for (let i = 0; i < sessions; i++) {
      const view = mode === 'full-clone' ? structuredClone(snapshot) : createIsolatedSnapshotView(snapshot);
      assert.equal(view.members[0].id, 'staff-1');
      assert.equal(view.adminGlobalAccessLock.until, 0);
    }
    console.log(JSON.stringify({ name: 'snapshot-metadata-read', mode, orders: count, sessions,
      elapsedMs: Math.round((performance.now() - start) * 10) / 10 }));
  }
}
