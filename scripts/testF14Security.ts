import assert from 'node:assert/strict';
import express from 'express';
import { resolveActiveSession, SESSION_MAX_AGE } from '../server/sessionAccess';
import { canViewPrivateMedia, isPublicMedia, privateMediaFilename } from '../server/privateMediaAccess';
import { createCrmAccessPolicy } from '../server/crmAccessPolicy';

const now = Date.now();
const roles = ['CUSTOMER','SALES_REPRESENTATIVE','SALES_HEAD','FACTORY_MANAGER','PRODUCTION_TEAM','STORE_KEEPER_WAREHOUSE','ACCOUNTING','MAIN_ADMIN'];
const db: any = {
  admin: {}, settings: {}, customers: [{ id: 'CUSTOMER', status: 'active', assignedSalesRepId: 'SALES_REPRESENTATIVE' }],
  members: roles.filter(r => r !== 'CUSTOMER').map(role => ({ id: role === 'MAIN_ADMIN' ? 'member-admin-1' : role, role, status: 'active' })),
  salesReps: [], orders: [{ id: 'own', customerId: 'CUSTOMER', salesRepId: 'SALES_REPRESENTATIVE', invoicePdfUrl: '/uploads/invoice.pdf',
    piRevisions: [{ piFileUrl: '/api/private-media/uploads/approved.pdf', isCurrentApproved: true, visibleToCustomer: true }] },
    { id: 'other', customerId: 'other', salesRepId: 'other' }],
  enquiries: [], products: [{ mainImage: '/uploads/product.jpg' }]
};
const sessions = new Map(roles.map(role => [role, { token: role, role, userId: role === 'MAIN_ADMIN' ? 'member-admin-1' : role, createdAt: now }]));
for (const role of roles) assert(resolveActiveSession(role, sessions, db, now));
assert.equal(resolveActiveSession('admin-forged', sessions, db, now), null);
assert.equal(resolveActiveSession('CUSTOMER', sessions, db, now + SESSION_MAX_AGE), null);
assert.equal(resolveActiveSession('CUSTOMER', sessions, db, now - 1), null);
db.adminGlobalAccessLock = { until: now + 1000 };
for (const role of roles) assert.equal(Boolean(resolveActiveSession(role, sessions, db, now)), role === 'CUSTOMER');
delete db.adminGlobalAccessLock;
db.members.find((m: any) => m.role === 'ACCOUNTING').status = 'inactive';
assert.equal(resolveActiveSession('ACCOUNTING', sessions, db, now), null);
db.members.find((m: any) => m.role === 'ACCOUNTING').status = 'active';
db.members.find((m: any) => m.role === 'PRODUCTION_TEAM').role = 'ACCOUNTING';
assert.equal(resolveActiveSession('PRODUCTION_TEAM', sessions, db, now), null);
db.members.find((m: any) => m.id === 'PRODUCTION_TEAM').role = 'PRODUCTION_TEAM';
assert.equal(resolveActiveSession('CUSTOMER', sessions, { ...db, customers: [] }, now), null);
assert.equal(resolveActiveSession('ACCOUNTING', sessions, { ...db, members: [] }, now), null);

assert.equal(isPublicMedia('unknown.pdf', db), false);
assert.equal(isPublicMedia('product.jpg', db), true);
db.products.push({ mainImage: '/uploads/invoice.pdf' });
assert.equal(isPublicMedia('invoice.pdf', db), false);
assert.equal(canViewPrivateMedia('invoice.pdf', db, sessions.get('FACTORY_MANAGER')), false);
assert.equal(canViewPrivateMedia('invoice.pdf', db, sessions.get('ACCOUNTING')), true);
assert.equal(canViewPrivateMedia('approved.pdf', db, sessions.get('CUSTOMER')), true);
db.settings.customerFinancialDataEnabled = false;
assert.equal(canViewPrivateMedia('approved.pdf', db, sessions.get('CUSTOMER')), false);
assert.equal(privateMediaFilename('/%2e%2e/secret'), null);
assert.equal(privateMediaFilename('/nested/file.pdf'), null);
assert.equal(privateMediaFilename('/safe.pdf'), 'safe.pdf');

const app = express();
app.use(express.json());
app.use((req, _res, next) => { (req as any).user = resolveActiveSession(String(req.headers['x-auth-token'] || ''), sessions, db); next(); });
app.use(createCrmAccessPolicy(() => db));
app.use((req, res) => res.json({ ok: true, body: req.body }));
const server = app.listen(0, '127.0.0.1');
await new Promise<void>(resolve => server.once('listening', resolve));
const address = server.address() as any;
const request = (path: string, role = '', method = 'GET', body?: any) => fetch(`http://127.0.0.1:${address.port}${path}`, {
  method, headers: { 'x-auth-token': role, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {})
});
try {
  assert.equal((await request('/orders')).status, 401);
  assert.equal((await request('/auth/unlisted')).status, 401);
  for (const role of roles.filter(r => r !== 'MAIN_ADMIN')) {
    assert.equal((await request('/members', role)).status, 403);
    assert.equal((await request('/unlisted-mutation', role, 'POST')).status, 403);
  }
  assert.equal((await request('/orders/own', 'CUSTOMER')).status, 200);
  assert.equal((await request('/orders/other', 'CUSTOMER')).status, 404);
  assert.equal((await request('/orders/other/requests', 'CUSTOMER', 'POST')).status, 404);
  assert.equal((await request('/orders/other', 'SALES_REPRESENTATIVE')).status, 404);
  assert.equal((await request('/crm/inquiry-pis', 'CUSTOMER')).status, 403);
  assert.equal((await request('/orders/own/billing', 'FACTORY_MANAGER', 'POST')).status, 403);
  assert.equal((await request('/orders/own/billing', 'ACCOUNTING', 'POST')).status, 200);
  assert.equal((await request('/orders/own/production-complete', 'ACCOUNTING', 'POST')).status, 403);
  assert.equal((await request('/orders/own/production-complete', 'PRODUCTION_TEAM', 'POST')).status, 200);
  assert.equal((await request('/auth/customer/forgot-password-request', '', 'POST')).status, 503);
  const lead = await request('/crm/enquiries', '', 'POST', { customerId: 'CUSTOMER', status: 'approved', productModel: 'LED' });
  assert.equal(lead.status, 200);
  assert.deepEqual((await lead.json()).body, { productModel: 'LED' });
  const own = await request('/crm/enquiries', 'CUSTOMER', 'POST', { customerId: 'other' });
  assert.equal((await own.json()).body.customerId, 'CUSTOMER');
  sessions.delete('CUSTOMER');
  assert.equal((await request('/orders/own', 'CUSTOMER')).status, 401);
  console.log('F14 security matrix: session lifecycle, all 8 roles, ownership, media, recovery and unknown routes passed.');
} finally { await new Promise<void>(resolve => server.close(() => resolve())); }
