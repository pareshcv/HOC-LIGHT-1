import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildOrderApprovalCenter } from '../server/orderApprovalCenter';
import { fetchAdminOrderApprovalCenter } from '../shared/erp/adminOrderApprovalCenter';
import { findApprovalRelatedOrder } from '../shared/erp/orderApprovalMatching';
import { mergeNotificationReadState } from '../server/notificationParity';
import { createCrmEnquiryDraftMiddleware } from '../server/crmEnquiryHandlers';

const pending = { id: 'gate-1', orderId: 'order-1', type: 'CANCEL', status: 'PENDING' };
const approved = { ...pending, status: 'APPROVED', adminDecisionAt: '2026-12-17T10:00:00Z' };
const modification = { id: 'request-1', masterOrderId: 'master-1', status: 'REJECTED' };
const center = buildOrderApprovalCenter([
  { id: 'order-1', masterOrderId: 'master-1', shopName: 'Test shop',
    pendingApproval: pending, approvalHistory: [approved], modificationRequests: [modification] },
  { id: 'unrelated', shopName: 'Other shop' }
], [modification], [pending]);
assert.equal(center.approvals.length, 1);
assert.equal(center.approvals[0].status, 'APPROVED');
const reconciled = buildOrderApprovalCenter([
  { id: 'order-1', orderStatus: 'cancelled', updatedAt: '2026-12-17T10:00:00Z', pendingApproval: pending }
], [], [pending]);
assert.equal(reconciled.approvals[0].status, 'APPROVED');
assert.equal(pending.status, 'PENDING', 'Reading history must not mutate the source');
assert.equal(center.requests.length, 1);
assert.deepEqual(center.orders.map(order => order.id), ['order-1']);
assert.deepEqual(buildOrderApprovalCenter([], [modification], []).requests, [modification]);

const masterReferenceCenter = buildOrderApprovalCenter(
  [{ id: 'master-only', shopName: 'Master-only order' }],
  [],
  [{ id: 'gate-master-only', masterOrderId: 'master-only', type: 'PARTIAL_ACCEPT', status: 'PENDING' }]
);
assert.deepEqual(masterReferenceCenter.orders.map(order => order.id), ['master-only'],
  'Approval API projection must include an order referenced only by masterOrderId');
assert.equal(findApprovalRelatedOrder(masterReferenceCenter.orders, masterReferenceCenter.approvals[0])?.shopName,
  'Master-only order', 'Old and New cards must resolve the order returned for a master-only approval reference');


const masterOnlyOrder = { id: 'master-only', shopName: 'Master shop' };
assert.equal(findApprovalRelatedOrder([masterOnlyOrder], { masterOrderId: 'master-only' }), masterOnlyOrder,
  'Approval lookup must match a master reference against the returned order ID');
const childOrder = { id: 'child-1', masterOrderId: 'master-1', shopName: 'Child shop' };
assert.equal(findApprovalRelatedOrder([childOrder], { orderId: 'master-1' }), childOrder,
  'Approval lookup must match an order reference against its master ID');
assert.equal(findApprovalRelatedOrder([childOrder], { orderId: 'child-1', masterOrderId: 'master-1' }), childOrder,
  'Exact order ID takes precedence while retaining master fallback');

for (const sourcePath of [
  '../src/components/admin/AdminOrderRequestsTab.tsx',
  '../src-legacy/components/admin/AdminOrderRequestsTab.tsx'
]) {
  const source = readFileSync(new URL(sourcePath, import.meta.url), 'utf8');
  assert.match(source, /from ['"]\.\.\/\.\.\/utils\/adminOrderApprovalCenter['"]/,
    'Old and New Admin approval tabs must import the canonical approval-center loader');
  assert.match(source, /fetchAdminOrderApprovalCenter<OrderRecord, OrderRequestRecord, OrderApprovalRequest>\(controller\.signal\)/,
    'Old and New Admin approval tabs must load and validate the same API payload');
  assert.doesNotMatch(source, /fetchReadWithRetry\(['"]\/api\/admin\/order-approval-center/,
    'Views must not fork the approval-center API read path');
  assert.match(source, /loadError && <div role="alert"/,
    'Both Admin views must show a visible error and retry action when approval data cannot load');
  assert.match(source, /loadError && orders\.length === 0 && requests\.length === 0 && approvalRequests\.length === 0 \? null : loading/,
    'An approval API failure must not be presented as a successful empty result');
  assert.match(source, /findApprovalRelatedOrder\(orders, app\)/,
    'All views must use the shared order-to-approval resolver');
  assert.match(source, /findApprovalRelatedOrder\(orders, req\)/,
    'All views must use the shared order-to-modification-request resolver');
  assert.match(source, /findApprovalRelatedOrder\(orders, app\)\?\.id \|\| app\.orderId \|\| app\.masterOrderId/,
    'Approval timeline links must resolve an available order ID');
  assert.match(source, /data-order-cancelled=\{/,
    'Old and New Admin approval cards must expose the shared cancellation status marker');
  assert.match(source, /data-order-rejected=\{/,
    'Old and New Admin approval cards must expose the shared rejection status marker');
  assert.match(source, /data-approval-card-header/,
    'Old and New Admin approval cards must expose the shared header presentation hook');
}

const legacyHeaderSource = readFileSync(new URL('../src-legacy/components/Header.tsx', import.meta.url), 'utf8');
assert.match(legacyHeaderSource, /from ['"]\.\.\/utils\/dropdownCoordination['"]/,
  'Old public header must use the shared dropdown coordination contract');
assert.match(legacyHeaderSource, /window\.addEventListener\(DROPDOWN_OPEN_EVENT, other\)/,
  'Opening another shared dropdown must close the Old header search suggestions');
assert.match(legacyHeaderSource, /document\.addEventListener\('pointerdown', handleClickOutside, true\)/,
  'Old header search must close on pointer interactions consistently across mouse and touch');
assert.match(legacyHeaderSource, /document\.addEventListener\('keydown', escape\)/,
  'Escape must close Old header search suggestions');
assert.match(legacyHeaderSource, /data-header-search data-theme-surface-level="2"/,
  'Old mobile sticky search must be recognized as the active header dropdown owner');
assert.match(legacyHeaderSource, /onFocus=\{event => \{ announceDropdownOpen\(event\.currentTarget\); setIsSearchFocused\(true\); \}\}/,
  'Old desktop and mobile search focus must announce dropdown ownership');
assert.match(legacyHeaderSource, /announceDropdownOpen\(null\); setIsSearchFocused\(false\); setIsMenuDrawerOpen\(true\)/,
  'Opening the Old header menu must dismiss competing dropdowns');

for (const sourcePath of [
  '../src/components/dashboard/NotificationCenter.tsx',
  '../src-legacy/components/dashboard/NotificationCenter.tsx'
]) {
  const source = readFileSync(new URL(sourcePath, import.meta.url), 'utf8');
  assert.match(source, /Yesterday \(\{yesterdayIstStr\}\)/,
    'Notification date labels must render the date without a currency symbol');
  assert.doesNotMatch(source, /Yesterday \(\$\{yesterdayIstStr\}\)/,
    'Notification date labels must not prefix dates with a dollar sign');
  assert.match(source, /Today \(\{todayIstStr\}\)/,
    'Today notification date labels must render the date without a currency symbol');
  assert.doesNotMatch(source, /Today \(\$\{todayIstStr\}\)/,
    'Today notification date labels must not prefix dates with a dollar sign');
}

assert.deepEqual(mergeNotificationReadState(
  { id: 'n', readBy: ['a'], title: 'Notice' },
  { id: 'n', readBy: ['b', 'a'], acknowledgedBy: ['b'], read: true }
), { id: 'n', readBy: ['b', 'a'], title: 'Notice', acknowledgedBy: ['b'], read: true });

const calls: any[] = [];
let finish!: (value: any) => void;
const result = new Promise<any>(resolve => { finish = resolve; });
const middleware = createCrmEnquiryDraftMiddleware({
  enabled: () => true,
  getDatabase: () => ({ enquiries: [], customers: [], salesReps: [] }),
  repository: { listCrmRecords: async (options: any) => {
    calls.push(options);
    return { records: [{ id: 'e-1', inquiryItems: [{ productName: 'Test' }] }], totalMatches: 51,
      hasMore: true, nextCursor: 'cursor-token', statusCounts: {} };
  } } as any
});
middleware(
  { method: 'GET', path: '/crm/enquiries', query: { paged: 'true', limit: '50' },
    user: { role: 'MAIN_ADMIN', userId: 'admin' } } as any,
  { status() { return this; }, json: finish } as any,
  () => { throw new Error('Unexpected route fallthrough'); }
);
const page = await result;
assert.equal(calls.length, 1, 'Only the requested inquiry page is read');
assert.equal(calls[0].slim, false, 'Item details remain available for the expanded row');
assert.equal(page.records[0].inquiryItems[0].productName, 'Test');
assert.equal(page.nextCursor, 'cursor-token');


// The Admin approval loader is one shared read contract for all three views.
const originalFetch = globalThis.fetch;
let approvalCenterUrl = '';
globalThis.fetch = (async (input: RequestInfo | URL) => {
  approvalCenterUrl = String(input);
  return new Response(JSON.stringify({
    orders: [{ id: 'order-1' }],
    requests: [
      { id: 'later-approved', status: 'APPROVED', createdAt: '2026-12-20T10:00:00Z' },
      { id: 'pending-newer', status: 'PENDING', createdAt: '2026-12-21T10:00:00Z' },
      { id: 'pending-older', status: 'PENDING', createdAt: '2026-12-19T10:00:00Z' }
    ],
    approvals: [
      { id: 'approved', status: 'APPROVED', requestedAt: '2026-12-18T10:00:00Z' },
      { id: 'pending', status: 'PENDING', requestedAt: '2026-12-20T10:00:00Z' }
    ]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}) as typeof fetch;
try {
  const loaded = await fetchAdminOrderApprovalCenter<
    { id: string },
    { id: string; status: string; createdAt: string },
    { id: string; status: string; requestedAt: string }
  >();
  assert.equal(approvalCenterUrl, '/api/admin/order-approval-center');
  assert.deepEqual(loaded.orders.map(row => row.id), ['order-1']);
  assert.deepEqual(loaded.requests.map(row => row.id), ['pending-older', 'pending-newer', 'later-approved'],
    'Pending modification requests must appear first and remain oldest-first within status');
  assert.deepEqual(loaded.approvals.map(row => row.id), ['pending', 'approved'],
    'Pending approval gates must appear before resolved gates');
} finally {
  globalThis.fetch = originalFetch;
}

console.log('Order loading and notification parity regressions passed.');
