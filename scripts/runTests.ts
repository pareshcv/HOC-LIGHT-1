import fs from 'fs';
import path from 'path';
import assert from 'assert/strict';
import express from 'express';
import { activeSessions, revokeStaffSessions, createCrmRouter, globalAccessLockDurationMs, hashPassword, isGlobalAccessLockActive } from '../server/crmServer';
import { INVALID_LOGIN_MESSAGE } from '../src/utils/authMessages';
import { getLoginEnterAction } from '../src/utils/loginKeyboardUtils';
import { safeSettingsValue } from '../src/utils/safeSettingsValue';
import { addDeletedRecordIds, filterDeletedRecords } from '../server/customerDeletionUtils';
import { cloneSnapshotForPersistence, mergeRelationalRecords, mergeRelationalSettings } from '../server/persistenceUtils';
import { collectDeletedOrderIdsFromAuditLogs } from '../server/mysqlAdapter';
import { ORDER_ITEM_SUGGESTION_SEED } from '../server/orderItemSuggestionSeed';
import { normalizeOrderSuggestionType, normalizeOrderSuggestionValue } from '../server/orderItemSuggestionUtils';
import { formatUniversalItemLine, getAlternatingOrderCardClass, isOrderCancelled } from '../src/utils/universalOrderItemUtils';
import { getOrderStatusDistribution, getOrderStatusPresentation } from '../src/utils/crmOrderStatusUtils';
import { isPreviousDeploymentMarker, resolveHostingerDeploymentId, resolveHostingerPersistentUploadsDir } from '../server/uploadStorageUtils';

type Test = { name: string; run: () => void | Promise<void> };
const tests: Test[] = [
  {
    name: 'universal sign-in Enter moves from User ID to Password before submission',
    run: () => {
      assert.equal(getLoginEnterAction('Enter', 'identifier'), 'focus-password');
      assert.equal(getLoginEnterAction('NumpadEnter', 'identifier'), 'focus-password');
      assert.equal(getLoginEnterAction('Enter', 'password'), 'submit');
      assert.equal(getLoginEnterAction('NumpadEnter', 'password'), 'submit');
      assert.equal(getLoginEnterAction('Enter', null), 'ignore');
      assert.equal(getLoginEnterAction('Escape', 'identifier'), 'ignore');
      assert.equal(getLoginEnterAction('Enter', 'identifier', true), 'ignore');
      const authPortal = fs.readFileSync(path.join(process.cwd(), 'src/components/auth/AuthPortal.tsx'), 'utf8');
      assert.match(authPortal, /onKeyDownCapture=\{/);
      assert.match(authPortal, /loginPasswordRef\.current\?\.focus\(\)/);
      assert.match(authPortal, /if \(!cleanPass\) \{\s*setLoginLoading\(false\);\s*loginPasswordRef\.current\?\.focus\(\);\s*return;/);
    }
  },
  {
    name: 'emergency logout revokes staff and admin sessions but preserves customers',
    run: () => {
      const savedSessions = new Map(activeSessions);
      try {
        activeSessions.clear();
        for (const role of ['customer', 'MAIN_ADMIN', 'SALES_REPRESENTATIVE', 'SALES_HEAD', 'FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE', 'ACCOUNTING']) {
          activeSessions.set(role, { token: role, userId: role, role: role as any, name: role, identifier: role, createdAt: Date.now() });
        }
        revokeStaffSessions();
        assert.deepEqual([...activeSessions.keys()], ['customer']);
      } finally {
        activeSessions.clear();
        for (const [token, session] of savedSessions) activeSessions.set(token, session);
      }
    }
  },
  {
    name: 'settings values trim strings and preserve legacy non-string values',
    run: () => {
      const legacy = { value: 'preserve' };
      assert.equal(safeSettingsValue('  /uploads/logo.png  '), '/uploads/logo.png');
      assert.equal(safeSettingsValue(legacy), legacy);
      assert.equal(safeSettingsValue(null), '');
    }
  },
  {
    name: 'bad, inactive, and globally locked login attempts share one generic response',
    run: async () => {
      const now = Date.now();
      const db: any = {
        adminGlobalAccessLock: { startedAt: now, until: now + 60000 },
        members: [
          { id: 'inactive-staff', memberId: 'inactive-staff', role: 'FACTORY_MANAGER', status: 'inactive', passwordHash: hashPassword('correct-password') },
          { id: 'active-staff', memberId: 'active-staff', role: 'ACCOUNTING', status: 'active', passwordHash: hashPassword('correct-password') }
        ], salesReps: [], customers: [], orders: [], settings: {},
        admin: { email: 'admin@example.test', passwordHash: 'unused' },
        enquiries: [], notifications: [], auditLogs: [], otpLogs: [],
        orderRequests: [], materialRequests: [], stockGeneral: []
      };
      db.customers.push({ id: 'customer-lock-test', username: 'customer-lock-test', fullName: 'Customer', shopName: 'Test shop', mobile: '9000012345', email: '', status: 'active', isVerified: true, passwordHash: hashPassword('customer-password') });
      assert.equal(isGlobalAccessLockActive(db, now), true);
      assert.equal(isGlobalAccessLockActive(db, now + 60000), false);
      assert.equal(isGlobalAccessLockActive({}, now), false);

      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, () => {}));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const base = `http://127.0.0.1:${address.port}/api`;
      try {
        const login = await fetch(`${base}/auth/member-login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: 'staff', password: 'wrong' })
        });
        assert.equal(login.status, 401);
        const lockResponse = await login.json();
        assert.deepEqual(lockResponse, { error: INVALID_LOGIN_MESSAGE });

        const heartbeat = await fetch(`${base}/auth/validate-session?role=member&id=staff`);
        assert.equal(heartbeat.status, 200);
        assert.deepEqual(await heartbeat.json(), { valid: false, reason: 'global_access_lock' });

        const protectedRequest = await fetch(`${base}/orders`, { headers: { 'x-auth-token': 'member-token-staff-123' } });
        assert.equal(protectedRequest.status, 204);
        assert.equal(await protectedRequest.text(), '');

        // Customer authentication and existing sessions survive the staff-only timer.
        const customerLogin = await fetch(`${base}/auth/customer/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'customer-lock-test', password: 'customer-password' })
        });
        assert.equal(customerLogin.status, 200);
        const customerToken = (await customerLogin.json()).token;
        const customerHeaders = { Authorization: `Bearer ${customerToken}` };
        const customerHeartbeat = await fetch(`${base}/auth/validate-session?role=customer&id=customer-lock-test`, { headers: customerHeaders });
        assert.equal((await customerHeartbeat.json()).valid, true);
        const customerOrders = await fetch(`${base}/orders`, { headers: customerHeaders });
        assert.equal(customerOrders.status, 200);
        const staffSpoof = await fetch(`${base}/auth/validate-session?role=customer&id=customer-lock-test`, { headers: { Authorization: 'Bearer member-token-active-staff-123' } });
        assert.equal((await staffSpoof.json()).valid, false);
        const adminHeartbeat = await fetch(`${base}/auth/validate-session?role=customer&id=customer-lock-test`, { headers: { Authorization: 'Bearer admin-token-test' } });
        assert.equal((await adminHeartbeat.json()).valid, false);
        // The real login form uses member-login, including on a device with an old staff token.
        for (const identifier of ['customer-lock-test', '9000012345']) {
          const unified = await fetch(`${base}/auth/member-login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer member-token-active-staff-123' },
            body: JSON.stringify({ identifier, password: 'customer-password' })
          });
          assert.equal(unified.status, 200);
          assert.equal((await unified.json()).role, 'CUSTOMER');
        }
        for (const identifier of ['admin', 'active-staff', 'inactive-staff']) {
          const blocked = await fetch(`${base}/auth/member-login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier, password: 'correct-password' })
          });
          assert.equal(blocked.status, 401);
          assert.deepEqual(await blocked.json(), { error: INVALID_LOGIN_MESSAGE });
        }
        db.customers[0].status = 'inactive';
        const manualInactive = await fetch(`${base}/auth/customer/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'customer-lock-test', password: 'customer-password' })
        });
        const unifiedInactive = await fetch(`${base}/auth/member-login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'customer-lock-test', password: 'customer-password' })
        });
        assert.equal(unifiedInactive.status, 401);
        assert.deepEqual(await unifiedInactive.json(), { error: INVALID_LOGIN_MESSAGE });
        assert.equal(manualInactive.status, 401);
        assert.deepEqual(await manualInactive.json(), { error: INVALID_LOGIN_MESSAGE });
        const inactiveSession = await fetch(`${base}/orders`, { headers: customerHeaders });
        assert.equal(inactiveSession.status, 401);

        db.adminGlobalAccessLock.until = Date.now() - 1;
        const attempt = (identifier: string, password: string) => fetch(`${base}/auth/member-login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, password })
        });
        const unknown = await attempt('not-a-user', 'wrong-password');
        const badPassword = await attempt('active-staff', 'wrong-password');
        const inactive = await attempt('inactive-staff', 'correct-password');
        for (const response of [unknown, badPassword, inactive]) {
          assert.equal(response.status, 401);
          assert.deepEqual(await response.json(), { error: INVALID_LOGIN_MESSAGE });
        }

      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    }
  },
  {
    name: 'global lock duration accepts hour values from 0.1 through 100 and converts exactly',
    run: () => {
      assert.equal(globalAccessLockDurationMs(0.1), 6 * 60 * 1000);
      assert.equal(globalAccessLockDurationMs(1), 60 * 60 * 1000);
      assert.equal(globalAccessLockDurationMs(100), 100 * 60 * 60 * 1000);
      assert.equal(globalAccessLockDurationMs(0.09), null);
      assert.equal(globalAccessLockDurationMs(100.01), null);
      assert.equal(globalAccessLockDurationMs(Number.NaN), null);
    }
  },
  {
    name: 'suggestions normalize supply type and values',
    run: () => {
      assert.equal(normalizeOrderSuggestionType('Finished'), 'Finish');
      assert.equal(normalizeOrderSuggestionType('skd'), 'SKD');
      assert.equal(normalizeOrderSuggestionType('HOUSING'), 'Housing');
      assert.equal(normalizeOrderSuggestionType('unknown'), null);
      assert.equal(normalizeOrderSuggestionValue('  101   8W RD WH 3K  '), '101 8w rd wh 3k');
    }
  },
  {
    name: 'suggestion catalogues contain non-empty, unique normalized entries',
    run: () => {
      for (const [type, entries] of Object.entries(ORDER_ITEM_SUGGESTION_SEED)) {
        assert(entries.length > 0, `${type} must contain suggestions`);
        const values = entries.map(normalizeOrderSuggestionValue);
        assert(values.every(Boolean), `${type} cannot contain blank suggestions`);
        assert.equal(new Set(values).size, values.length, `${type} entries must be unique`);
      }
      assert.equal(ORDER_ITEM_SUGGESTION_SEED.Finish.length, 1589);
      assert.equal(ORDER_ITEM_SUGGESTION_SEED.Housing.length, 488);
    }
  },
  {
    name: 'legacy HOC-DIRECT order lines preserve the actual product specification',
    run: () => assert.equal(formatUniversalItemLine({
      productName: '503 20W BK 4K LPF', description: '503 20W BK 4K LPF',
      variant: 'Finish · 503 20W BK 4K LPF', modelNumber: 'HOC-DIRECT',
      supplyType: 'Finish', quantity: 50, unit: 'PCS'
    }), 'Finish 503 20W BK 4K LPF 50PCS')
  },
  {
    name: 'both cancelled spellings and approved cancellation flags are terminal',
    run: () => {
      for (const order of [
        { orderStatus: 'cancelled' }, { orderStatus: 'canceled' },
        { factoryStage: 'CANCELED' }, { cancellationStatus: 'APPROVED' },
        { approvalPendingStatus: 'CANCELLATION_APPROVED' }, { canceled: true }
      ]) assert.equal(isOrderCancelled(order), true, JSON.stringify(order));
      assert.equal(isOrderCancelled({ orderStatus: 'in_production' }), false);
      assert.equal(getOrderStatusPresentation({ orderStatus: 'canceled', isHold: true } as any).label, 'CANCELLED');
    }
  },
  {
    name: 'only an administrator can delete a cancelled order and its durable tombstone is saved',
    run: async () => {
      const db: any = {
        products: [], categories: [], settings: {}, enquiries: [], customers: [], salesReps: [],
        members: [{ id: 'sales-1', memberId: 'sales-1', role: 'SALES_REPRESENTATIVE', status: 'active' }],
        orders: [{ id: 'order-cancel-1', masterOrderId: 'HOC-002', customerShopName: 'Test Shop', orderStatus: 'cancelled', items: [] }],
        notifications: [], auditLogs: [], otpLogs: [], orderRequests: [], materialRequests: [], stockGeneral: []
      };
      let persistedDb: any = null;
      const app = express();
      app.use(express.json());
      app.use('/api', createCrmRouter(() => db, nextDb => { persistedDb = nextDb; }));
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      assert(address && typeof address === 'object');
      const endpoint = `http://127.0.0.1:${address.port}/api/orders/order-cancel-1`;
      try {
        const repDelete = await fetch(endpoint, { method: 'DELETE', headers: { 'x-auth-token': 'member-token-sales-1-test' } });
        assert.equal(repDelete.status, 409);
        assert.equal(db.orders.length, 1, 'sales roles cannot delete cancelled orders');

        const adminDelete = await fetch(endpoint, { method: 'DELETE', headers: { 'x-auth-token': 'admin_master_session' } });
        assert.equal(adminDelete.status, 200);
        assert.equal(db.orders.length, 0, 'the deleted order is removed from the canonical database');
        assert.deepEqual(db.deletedOrderIds, ['order-cancel-1']);
        assert.equal(persistedDb, db, 'the database save callback runs before successful deletion is returned');
      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    }
  },
  {
    name: 'cancelled orders have their own CRM chart slice, not an active stage',
    run: () => {
      const data = getOrderStatusDistribution([
        { orderStatus: 'cancelled', factoryStage: 'material_requested' } as any,
        { orderStatus: 'pending', factoryStage: 'material_requested' } as any
      ]);
      assert.deepEqual(data.map(item => [item.statusKey, item.value]), [
        ['material_requested', 1], ['cancelled', 1]
      ]);
      assert.equal(data.find(item => item.statusKey === 'cancelled')?.color, '#ef4444');
    }
  },
  {
    name: 'order card backgrounds alternate predictably',
    run: () => {
      assert.notEqual(getAlternatingOrderCardClass(0), getAlternatingOrderCardClass(1));
      assert.equal(getAlternatingOrderCardClass(2), getAlternatingOrderCardClass(0));
      assert.match(getAlternatingOrderCardClass(5, true), /cancelled-order-row/);
    }
  },
  {
    name: 'deleted record tombstones prevent stale rows from returning after a merge',
    run: () => {
      const deleted = addDeletedRecordIds(['customer-1'], ['customer-2', 'customer-1']);
      const merged = mergeRelationalRecords(
        [{ id: 'customer-1', source: 'snapshot' }, { id: 'customer-2', source: 'snapshot' }, { id: 'live', source: 'snapshot' }],
        [{ id: 'customer-2', source: 'mysql' }, { id: 'live', source: 'mysql' }], false
      );
      assert.deepEqual(filterDeletedRecords(merged, deleted).map(row => row.id), ['live']);
      assert.deepEqual(deleted, ['customer-1', 'customer-2']);
    }
  },
  {
    name: 'deleted order audit entries yield durable tombstone IDs',
    run: () => {
      const ids = collectDeletedOrderIdsFromAuditLogs([
        { action: 'ADMIN_ACTION', details: 'Deleted Order #factory-order-1 (Test Shop)' }
      ]);
      assert.deepEqual([...ids], ['factory-order-1']);
    }
  },
  {
    name: 'relational edits override stale snapshot values without losing unrelated fields',
    run: () => {
      const merged = mergeRelationalRecords(
        [{ id: 'order-1', status: 'old', note: 'keep me' }],
        [{ id: 'order-1', status: 'latest' }, { id: 'order-2', status: 'SQL only' }], false
      );
      assert.deepEqual(merged, [
        { id: 'order-1', status: 'latest', note: 'keep me' },
        { id: 'order-2', status: 'SQL only' }
      ]);
      assert.deepEqual(mergeRelationalSettings({ title: 'old' }, { title: 'latest', tax: 5 }, false), { title: 'latest', tax: 5 });
    }
  },
  {
    name: 'persistence snapshots are isolated copies',
    run: () => {
      const source = { customer: { name: 'Before' } };
      const snapshot = cloneSnapshotForPersistence(source);
      source.customer.name = 'After';
      assert.equal(snapshot.customer.name, 'Before');
    }
  },
  {
    name: 'Hostinger deployment path resolves durable uploads outside version folders',
    run: () => {
      const cwd = '/home/u615518074/domains/hoclight.in/hbuilds/versions/build-123/nodejs';
      assert.equal(resolveHostingerPersistentUploadsDir(cwd), '/home/u615518074/domains/hoclight.in/hoc_persistent_uploads');
      assert.equal(resolveHostingerDeploymentId(cwd), 'build-123');
      assert.equal(resolveHostingerPersistentUploadsDir('/workspace/hoc-app'), null);
      assert.equal(isPreviousDeploymentMarker({ deploymentId: 'build-122' }, 'build-123'), true);
      assert.equal(isPreviousDeploymentMarker({ deploymentId: 'build-123' }, 'build-123'), false);
    }
  },
  {
    name: 'required static assets exist without requiring runtime or production data folders',
    run: () => {
      const root = process.cwd();
      assert(fs.existsSync(path.join(root, 'public', 'manifest.json')), 'manifest.json must exist');
      assert(fs.existsSync(path.join(root, 'public', 'sw.js')), 'sw.js must exist');
    }
  },
  {
    name: 'product PDF generator exports its public entry point',
    run: async () => {
      const { generateProductPdf } = await import('../server/productPdfGenerator');
      assert.equal(typeof generateProductPdf, 'function');
    }
  }
];

async function runAllTests() {
  console.log('\nHOC Lighting isolated regression suite\n');
  let passed = 0;
  const failures: string[] = [];
  for (const current of tests) {
    try {
      await current.run();
      passed++;
      console.log(`  ✓ ${current.name}`);
    } catch (error: any) {
      failures.push(`${current.name}: ${error?.message || error}`);
      console.error(`  ✗ ${current.name}: ${error?.message || error}`);
    }
  }
  console.log(`\nTEST RESULTS: ${passed} PASSED, ${failures.length} FAILED\n`);
  if (failures.length) {
    failures.forEach(failure => console.error(`  - ${failure}`));
    process.exitCode = 1;
  }
}

void runAllTests().catch(error => {
  console.error('Fatal test runner error:', error);
  process.exitCode = 1;
});
