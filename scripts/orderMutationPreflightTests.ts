import assert from 'node:assert/strict';
import express from 'express';
import { createOrdersSqlMutationPreflight } from '../server/orderMutationPreflight';

async function request(app: express.Express, method: string, path: string, body?: any) {
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>(resolve => server.once('listening', () => resolve()));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
      method, headers: { 'Content-Type': 'application/json', 'x-test-user': 'staff' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
}
async function main() {
  const sqlOrder = { id: 'order-1', masterOrderId: 'order-1', version: 6, factoryStage: 'material_issue', items: [{ id: 'item-1', quantity: 10 }] };
  const db: any = { orders: [{ id: 'order-1', masterOrderId: 'order-1', version: 3, factoryStage: 'pending', items: [] }, { id: 'unrelated', version: 2 }],
    stockGeneral: [{ id: 'stale-stock', masterOrderId: 'order-1' }, { id: 'other-stock', masterOrderId: 'unrelated' }], stockJvRecords: [], materialRequests: [] };
  let loadCalls = 0, sideEffectCalls = 0, mutationCalls = 0;
  const app = express();
  app.use(express.json());
  app.use('/api', (req, _res, next) => { (req as any).user = { role: 'STORE_KEEPER_WAREHOUSE' }; next(); });
  app.use('/api', createOrdersSqlMutationPreflight({
    getDatabase: () => db, isCutoverRequested: () => true, isCutoverEnabled: () => true,
    loadOrder: async id => { loadCalls++; assert.equal(id, 'order-1'); return { available: true, order: structuredClone(sqlOrder) }; },
    loadSideEffectRows: async domain => {
      sideEffectCalls++;
      if (domain === 'stockGeneral') return [{ id: 'fresh-stock', masterOrderId: 'order-1' }, { id: 'other-stock-sql', masterOrderId: 'unrelated' }];
      return [];
    }
  }));
  app.post('/api/orders/:id/store-issue-material', (req, res) => {
    mutationCalls++;
    const order = db.orders.find((row: any) => row.id === req.params.id);
    if (Number(req.body.version) !== Number(order.version)) return res.status(409).json({
      error: 'Order was updated by another user. Please refresh.', currentVersion: order.version, order,
      refreshPath: `/api/orders/${order.id}`
    });
    return res.json({ success: true, version: order.version });
  });
  app.get('/api/orders/:id', (_req, res) => res.json({ success: true }));
  const stale = await request(app, 'POST', '/api/orders/order-1/store-issue-material', { version: 3 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.currentVersion, 6);
  assert.equal(stale.body.order.version, 6);
  assert.equal(stale.body.refreshPath, '/api/orders/order-1');
  assert.equal(db.orders.find((row: any) => row.id === 'unrelated')?.version, 2);
  assert.deepEqual(db.stockGeneral.map((row: any) => row.id), ['other-stock', 'fresh-stock']);
  assert.equal(loadCalls, 1);
  assert.equal(sideEffectCalls, 3);
  assert.equal(mutationCalls, 1);
  const beforeRead = loadCalls;
  assert.equal((await request(app, 'GET', '/api/orders/order-1')).status, 200);
  assert.equal(loadCalls, beforeRead, 'GET requests must not enter mutation preflight');

  const missingDb: any = { orders: [{ id: 'deleted-order', masterOrderId: 'deleted-order', version: 2 }] };
  const missingApp = express();
  missingApp.use(express.json());
  missingApp.use('/api', (req, _res, next) => { (req as any).user = { role: 'ACCOUNTING' }; next(); });
  missingApp.use('/api', createOrdersSqlMutationPreflight({ getDatabase: () => missingDb, isCutoverRequested: () => true, isCutoverEnabled: () => true, loadOrder: async () => ({ available: true, order: null }) }));
  missingApp.post('/api/orders/:id/billing', (_req, res) => res.json({ success: true }));
  assert.equal((await request(missingApp, 'POST', '/api/orders/deleted-order/billing', { version: 2 })).status, 200);
  assert.equal(missingDb.orders.length, 0, 'stale deleted order snapshots must be removed before mutation');

  let handlerReached = false;
  const unavailableApp = express();
  unavailableApp.use(express.json());
  unavailableApp.use('/api', (req, _res, next) => { (req as any).user = { role: 'ACCOUNTING' }; next(); });
  unavailableApp.use('/api', createOrdersSqlMutationPreflight({ getDatabase: () => ({ orders: [] }), isCutoverRequested: () => true, isCutoverEnabled: () => true, loadOrder: async () => ({ available: false, order: null }) }));
  unavailableApp.post('/api/orders/order-1/pi', (_req, res) => { handlerReached = true; res.json({ success: true }); });
  const unavailable = await request(unavailableApp, 'POST', '/api/orders/order-1/pi', { version: 1 });
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.body.error, 'ORDER_SQL_READ_UNAVAILABLE');
  assert.equal(handlerReached, false);
  console.log('Orders SQL mutation preflight regression checks passed.');
}
void main();
