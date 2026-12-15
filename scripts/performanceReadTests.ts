import { TtlSingleFlightCache } from '../server/ttlSingleFlightCache';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { createRevisionJsonCache } from '../server/revisionJsonCache';
import { BoundedReadQueue } from '../server/boundedReadQueue';
import { hydrateOrderItems } from '../server/mysqlAdapter';

const app = express();
let revision = 1;
let calls = 0;
app.use((req, _res, next) => {
  (req as any).user = { id: req.get('X-Test-User') || 'anonymous' };
  next();
});
app.get('/private', (req, res, next) => {
  if (!req.get('X-Test-User')) return res.status(401).json({ error: 'Unauthorized' });
  next();
}, createRevisionJsonCache({ revision: () => revision, eligible: () => true, maxEntries: 2 }),
(req, res) => {
  calls++;
  res.setHeader('X-Orders-Total-Matches', '7');
  res.json({ user: (req as any).user.id, calls, revision });
});
app.get('/failure', createRevisionJsonCache({ revision: () => revision, eligible: () => true }), (_req, res) => {
  calls++;
  res.status(503).json({ calls });
});
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert(address && typeof address !== 'string');
const base = `http://127.0.0.1:${address.port}`;
try {
  const read = (user?: string) => fetch(base + '/private', { headers: user ? { 'X-Test-User': user } : {} });
  assert.equal((await read()).status, 401);
  const first = await read('A');
  assert.equal((await first.json() as any).calls, 1);
  const hit = await read('A');
  assert.match(hit.headers.get('server-timing') || '', /hit/);
  assert.equal(hit.headers.get('x-orders-total-matches'), '7');
  assert.equal((await hit.json() as any).calls, 1);
  assert.equal((await (await read('B')).json() as any).user, 'B');
  revision++;
  assert.equal((await (await read('A')).json() as any).revision, 2);
  await fetch(base + '/failure');
  await fetch(base + '/failure');
  assert.equal(calls, 5, 'failed responses must not be cached');
} finally {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

const queue = new BoundedReadQueue(2);
let active = 0;
let peak = 0;
await Promise.all(Array.from({ length: 12 }, (_, index) => queue.run(async () => {
  active++; peak = Math.max(peak, active);
  await new Promise(resolve => setTimeout(resolve, 2));
  active--;
  if (index === 3) throw new Error('expected');
}).catch(error => assert.equal(error.message, 'expected'))));
assert.equal(peak, 2);
assert.equal(await queue.run(async () => 'available'), 'available');

let queries = 0;
let sqlActive = 0;
let sqlPeak = 0;
const pool = {
  async execute(_sql: string, ids: string[]) {
    queries++; sqlActive++; sqlPeak = Math.max(sqlPeak, sqlActive);
    await new Promise(resolve => setTimeout(resolve, 2));
    sqlActive--;
    return [ids.map(id => ({ id: 'line-' + id, order_id: id, data_json: JSON.stringify({ linePosition: 0, quantity: 1 }) }))];
  }
};
const legacy = { id: 'legacy', items: [{ quantity: 9 }] };
await hydrateOrderItems(pool as any, [legacy]);
assert.equal(queries, 0);
const orders: any[] = [legacy, ...Array.from({ length: 801 }, (_, i) => ({ id: 'O' + i }))];
await hydrateOrderItems(pool as any, orders);
assert.equal(queries, 3);
assert.equal(sqlPeak, 2);
assert.equal(legacy.items[0].quantity, 9);
assert.equal(orders[801].items[0].id, 'line-O800');
console.log('Revision cache and bounded order hydration tests passed.');

const boundedCache = new TtlSingleFlightCache<number>(1000, () => 1, 2);
let loads = 0;
const load = (key: string) => boundedCache.getOrLoad(key, async () => ++loads);
await Promise.all([load('A'), load('A')]);
assert.equal(loads, 1, 'concurrent reads share a load');
await load('B');
await load('C');
await load('A');
assert.equal(loads, 4, 'old entries are evicted at the capacity limit');
boundedCache.clear();
await load('A');
assert.equal(loads, 5, 'writes can invalidate cached reads');
