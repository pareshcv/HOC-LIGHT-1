import assert from 'node:assert/strict';
import { beginOrderWriteAttempt } from '../src/utils/orderWriteIdempotency';

const values = new Map<string, string>();
Object.defineProperty(globalThis, 'sessionStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); }
  }
});

const scope = 'order-write:POST:/api/orders/order-743/route-division';
const productionPayload = { division: 'PRODUCTION_LINE', memberId: 'operator-1' };
const first = beginOrderWriteAttempt(scope, productionPayload);
const concurrentDuplicate = beginOrderWriteAttempt(scope, productionPayload);
assert.equal(concurrentDuplicate.key, first.key, 'unchanged concurrent submissions reuse the same idempotency key');

const switchedDepartment = beginOrderWriteAttempt(scope, { division: 'MIXED', memberId: 'operator-1' });
assert.notEqual(switchedDepartment.key, first.key, 'changing department/payload creates a fresh attempt key');
switchedDepartment.settle(425);
assert.equal(beginOrderWriteAttempt(scope, { division: 'MIXED', memberId: 'operator-1' }).key, switchedDepartment.key,
  'retryable in-flight response retains the same attempt key');

switchedDepartment.settle(401);
const afterAuthReconnect = beginOrderWriteAttempt(scope, { division: 'MIXED', memberId: 'operator-1' });
assert.notEqual(afterAuthReconnect.key, switchedDepartment.key, 'terminal auth response retires the stale key');

afterAuthReconnect.settle(503);
assert.equal(beginOrderWriteAttempt(scope, { division: 'MIXED', memberId: 'operator-1' }).key, afterAuthReconnect.key,
  'ambiguous server errors retain the key for safe retry');
afterAuthReconnect.settle(200);
assert.notEqual(beginOrderWriteAttempt(scope, { division: 'MIXED', memberId: 'operator-1' }).key, afterAuthReconnect.key,
  'successful completion retires the attempt key');


import { readFileSync } from 'node:fs';

const mysqlAdapter = readFileSync(new URL('../server/mysqlAdapter.ts', import.meta.url), 'utf8');
assert.match(mysqlAdapter, /SELECT request_hash, response_status, response_json, updated_at[\s\S]*?FOR UPDATE/,
  'SQL idempotency claims must lock the unique attempt row before deciding ownership');
assert.match(mysqlAdapter, /response_json IS NULL AND updated_at < DATE_SUB\(NOW\(\), INTERVAL 120 SECOND\)/,
  'only an empty response with an expired 120-second processing lease can be reclaimed');
assert.match(mysqlAdapter, /failOrderWriteIdempotency[\s\S]*?INTERVAL 121 SECOND/,
  'failed routing responses must be marked reclaimable rather than permanently replayed');

const crmServer = readFileSync(new URL('../server/crmServer.ts', import.meta.url), 'utf8');
assert.ok(crmServer.indexOf('router.use(authenticateToken)') < crmServer.indexOf("router.use(['/orders', '/admin/orders'], orderWriteIdempotencyMiddleware)"),
  'authentication must run before order idempotency claims');
assert.match(crmServer, /now - lastTouched >= 120_000/,
  'fallback processing records must also recover after the lease expires');
assert.match(crmServer, /orderWriteIdempotencyActive = new Set/,
  'same-process duplicate requests must remain blocked while the route handler is active');
assert.match(crmServer, /loadOrderByIdFromRelational\(id\)/,
  'department routing must refresh the durable order state before applying a retry');
assert.match(crmServer, /alreadyRouted: true/,
  'an already committed destination must be acknowledged without repeating route side effects');
assert.match(crmServer, /isDepartmentRoute && responseStatus >= 500[\s\S]*?markRouteAttemptFailed/,
  'unexpected route server errors must release the failed idempotency attempt for safe retry');
assert.match(crmServer, /isOrdersSqlCutoverEnabled\(\) && !persistedRouteState\.available/,
  'routing must fail closed rather than trust a stale snapshot when SQL state cannot be verified');
assert.match(crmServer, /countOnly[\s\S]*?totalRunningOrders: activeRunningOrders\.length/,
  'company running badge reads must use the lightweight deduplicated count endpoint');

const clientSource = readFileSync(new URL('../src/utils/orderWriteIdempotency.ts', import.meta.url), 'utf8');
assert.match(clientSource, /isDepartmentRoutingWrite[\s\S]*?maxConflictRetries = canRefreshVersion && !isDepartmentRoutingWrite/,
  'department routing must not silently auto-retry an optimistic version conflict');

const factoryDashboard = readFileSync(new URL('../src/pages/FactoryManagerDashboardPage.tsx', import.meta.url), 'utf8');
assert.match(factoryDashboard, /res\.status === 425 && data\.retryable/,
  'routing should translate retryable idempotency conflicts into a user-friendly message');
assert.match(factoryDashboard, /finally \{\s*setRoutingSubmitting\(false\);\s*\}/,
  'routing submit state must always reset after an error');

const adminDashboard = readFileSync(new URL('../src/pages/admin/AdminDashboardPage.tsx', import.meta.url), 'utf8');
assert.match(adminDashboard, /grid-cols-1[\s\S]*?sm:grid-cols-\[minmax\(0,1fr\)_auto\]/,
  'recent order rows must stack safely on narrow screens');
assert.match(adminDashboard, /admin-dashboard-enquiry-row flex min-w-0 flex-col[\s\S]*?sm:flex-row/,
  'recent enquiry rows must stack safely on narrow screens');

const salesDashboard = readFileSync(new URL('../src/pages/SalesRepDashboardPage.tsx', import.meta.url), 'utf8');
assert.match(salesDashboard, /company-running-orders\?countOnly=1/,
  'Sales Rep navigation must use the authenticated company-wide running count');

const geminiCss = readFileSync(new URL('../src/theme/gemini-view.css', import.meta.url), 'utf8');
assert.match(geminiCss, /@media \(max-width: 1023px\) \{[\s\S]*?html\[data-ui-view="gemini"\][\s\S]*?\[data-order-heading-controls\][\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/,
  'the responsive action grid must be scoped to Gemini mobile view');
assert.match(geminiCss, /:nth-child\(3\):last-child[\s\S]*?grid-column: 1 \/ -1/,
  'the third action must occupy the full second row');

console.log('Order write idempotency and routing recovery regression tests passed.');
