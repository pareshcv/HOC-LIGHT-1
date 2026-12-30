import { projectMixedOrderWorkflow } from '../src/utils/mixedOrderWorkflow';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collectOrderAuditEvents, filterOrderHistoryTimeline } from '../src/utils/orderHistoryTimeline';
import { getPipelineStageStates, pipelineStroke } from '../src/utils/mixedPipelineProgress';
import { getBillingDisplayState, isAccountingBillingCompletedOrder, isAccountingBillingPendingOrder, isOperationalBillingPendingOrder } from '../src/utils/accountingBillingQueue';
import { sanitizeCustomerOrderNestedFinancials } from '../server/customerOrderSanitizer';
import { getOrderStatusDistribution, getOrderStatusPresentation } from '../src/utils/crmOrderStatusUtils';
import { isAccountingBillingHistory, isAccountingBillingPending } from '../src/utils/accountingOrderQueuePredicates';
import { getDeliveryTiming } from '../src/utils/deliveryPerformance';

const event = (id: string, stage: string, title: string) => ({
  id, stage, title, description: title, timestamp: '2026-12-16T10:00:00Z',
  formattedDate: '', actorName: 'Staff', actorRole: 'FACTORY_MANAGER'
});
const inquiry = event('inquiry', 'INQUIRY_SUBMITTED', 'Original Inquiry Linked');
const placed = event('placed', 'ORDER_PLACED', 'Inquiry Converted to Factory Order');
const pi = event('pi', 'PI_APPROVED', 'PI approved');
const split = event('split', 'MIXED_LINE_ROUTED', 'Order split');
const a = event('a', 'FACTORY_ACCEPTED', 'Factory accepted Part A');
const b = event('b', 'FACTORY_ACCEPTED', 'Factory accepted Part B');
const order = { id: 'M', orderAuditTrail: [inquiry, placed, pi, split], mixedChildren: [
  { mixedPartCode: 'A', orderAuditTrail: [inquiry, placed, pi, a] },
  { mixedPartCode: 'B', orderAuditTrail: [inquiry, placed, pi, b] }
] } as any;
const history = collectOrderAuditEvents(order);
assert.equal(history.length, 6);
assert.equal(history.filter(e => e.stage === 'INQUIRY_SUBMITTED').length, 1);
assert.equal(history.filter(e => e.stage === 'PI_APPROVED').length, 1);
assert.deepEqual(history.slice(-2).map(e => e.historyPart), ['A', 'B']);
assert.equal(filterOrderHistoryTimeline(history, 'shared').length, 4);
assert.equal(filterOrderHistoryTimeline(history, 'A').length, 5);
// Preserve distinct part events even when they have identical timestamps and content.
const same = collectOrderAuditEvents({ id: 'M', orderAuditTrail: [], mixedChildren: [
  { mixedPartCode: 'A', orderAuditTrail: [a] }, { mixedPartCode: 'B', orderAuditTrail: [a] }
] } as any);
assert.equal(same.length, 2);

for (const record of [
  { billingStatus: 'BILLING_COMPLETED', invoiceNumber: 'INV-1' },
  { billingStatus: 'BILLING_COMPLETED', billingReviewRequired: true },
  { accountingQueue: { billingStatus: 'BILLING_COMPLETED', hasInvoiceNumber: true }, factoryStage: 'completed' },
  { invoiceNumber: 'LEGACY-1', factoryStage: 'dispatch' },
  { billingStatus: 'BILLING_PENDING', invoiceNumber: 'FINAL-1', finalInvoiceAmount: 1200 },
  { billingStatus: 'BILLING_PENDING', invoiceNumber: 'FINAL-2', billingReconciliationProgress: { pending: false } },
  { billingStatus: 'BILLING_PENDING', invoiceNumber: 'FINAL-3', orderAuditTrail: [{ stage: 'BILLING_COMPLETED', title: 'Commercial Tax Billing Completed (Bill #FINAL-3)' }] }
]) {
  assert.equal(isAccountingBillingCompletedOrder(record), true);
  assert.equal(isAccountingBillingPendingOrder(record), false);
  assert.equal(isAccountingBillingHistory(record), true);
  assert.equal(isAccountingBillingPending(record), false);
}
for (const status of ['BILLING_PENDING', 'BILLING_IN_PROGRESS']) {
  const record = { billingStatus: status, invoiceNumber: 'PARTIAL-1', billingReviewRequired: false };
  assert.equal(isAccountingBillingCompletedOrder(record), false);
  assert.equal(isAccountingBillingPendingOrder(record), true);
  assert.equal(isAccountingBillingHistory(record), false);
}
assert.equal(isAccountingBillingPendingOrder({ billingStatus: 'BILLING_PENDING', orderStatus: 'cancelled' }), false);
for (const record of [
  { billingStatus: 'BILLING_PENDING', invoiceNumber: 'INV', finalInvoiceAmount: 1200, billingReviewRequired: true },
  { billingStatus: 'BILLING_PENDING', invoiceNumber: 'INV', finalInvoiceAmount: 1200, billingReconciliationProgress: { pending: true } },
  { billingStatus: 'BILLING_IN_PROGRESS', invoiceNumber: 'INV', finalInvoiceAmount: 1200 },
  { billingStatus: 'BILLING_PENDING', invoiceNumber: 'PART-1', finalInvoiceAmount: 1200, totalDeliverableQty: 20,
    deliveryParts: [{ status: 'billed', quantity: 10 }] },
  { billingStatus: 'BILLING_PENDING', invoiceNumber: 'INV', orderAuditTrail: [{ stage: 'BILLING_COMPLETED', title: 'Split Delivery Invoice Recorded' }] }
]) {
  assert.equal(isAccountingBillingCompletedOrder(record), false);
  assert.equal(isAccountingBillingPendingOrder(record), true);
}
assert.equal(isOperationalBillingPendingOrder({ billingStatus: 'BILLING_PENDING', mixedParentBillingStatus: 'BILLING_COMPLETED' }), false);
assert.equal(isOperationalBillingPendingOrder({ billingStatus: 'BILLING_COMPLETED', mixedParentBillingStatus: 'BILLING_PENDING' }), true);
assert.equal(isOperationalBillingPendingOrder({ billingStatus: 'BILLING_PENDING', invoiceNumber: 'FINAL', finalInvoiceAmount: 100 }), false);
// Staff responses retain only the shared status after financial redaction.
for (const [master, expected] of [
  [{ billingStatus: 'BILLING_PENDING', invoiceNumber: 'FINAL', finalInvoiceAmount: 100 }, 'BILLING_COMPLETED'],
  [{ billingStatus: 'BILLING_PENDING', invoiceNumber: 'OLD', finalInvoiceAmount: 100, billingReviewRequired: true }, 'BILLING_PENDING'],
  [{ billingStatus: 'BILLING_IN_PROGRESS', invoiceNumber: 'PART' }, 'BILLING_IN_PROGRESS']
] as const) {
  const safe = { ...sanitizeCustomerOrderNestedFinancials(master), billingDisplayState: getBillingDisplayState(master) };
  assert.equal(safe.billingDisplayState, expected);
  assert.equal('invoiceNumber' in safe && Boolean(safe.invoiceNumber), false);
  assert.equal(isOperationalBillingPendingOrder(safe), expected !== 'BILLING_COMPLETED');
  assert.equal(isAccountingBillingCompletedOrder(safe), expected === 'BILLING_COMPLETED');
  assert.equal(getOrderStatusPresentation({ ...safe, factoryStage: 'billing' } as any).label,
    expected === 'BILLING_COMPLETED' ? 'BILLING CLEARED' : 'BILLING PENDING');
}
assert.match(getOrderStatusPresentation({ dispatchSubmittedAt: '2026-12-16', billingDisplayState: 'BILLING_IN_PROGRESS' } as any).label, /BILLING PENDING/);
assert.equal(getOrderStatusPresentation({ dispatchSubmittedAt: '2026-12-16', billingDisplayState: 'BILLING_COMPLETED' } as any).label, 'DISPATCHED · ACCOUNTING CLEAR');
assert.equal(getOrderStatusDistribution([{ id: 'M', factoryStage: 'billing', billingDisplayState: 'BILLING_COMPLETED' } as any])
  .find(item => item.statusKey === 'billing_completed')?.value, 1);
const mixed = [
  { id: 'M', factoryDivision: 'MIXED', billingStatus: 'BILLING_PENDING', invoiceNumber: 'INV', finalInvoiceAmount: 100,
    mixedPartOrderIds: { A: 'M__PART_A', B: 'M__PART_B' }, items: [] },
  { id: 'M__PART_A' }, { id: 'M__PART_B' }
];
projectMixedOrderWorkflow(mixed);
assert.equal((mixed[1] as any).mixedParentBillingStatus, 'BILLING_COMPLETED');
assert.equal((mixed[2] as any).mixedParentBillingStatus, 'BILLING_COMPLETED');
const stage = (key: string, done: boolean, active = false, accountingPending = false) =>
  ({ key, label: key, done, active, notApplicable: false, accountingPending });
assert.deepEqual(getPipelineStageStates([stage('material', true), stage('production', false, true), stage('qc', false)], false, false),
  { material: 'completed', production: 'active', qc: 'pending' });
assert.equal(getPipelineStageStates([stage('billing', false, true, true), stage('packing', true)], false, true).billing, 'active');
assert.equal(getPipelineStageStates([stage('material', false, true)], true, false).material, 'cancelled');
assert.equal(pipelineStroke('completed'), '#2fb36c');
assert.equal(pipelineStroke('active'), '#f59e0b');
console.log('Operational layout, billing and mixed history regression checks passed.');


// QR/barcode navigation must select a real Storekeeper tab and its matching queue stage
// in both applications; stale IDs silently fell through to the all-orders dataset.
for (const sourcePath of ['../src/pages/StoreKeeperDashboardPage.tsx', '../src-legacy/pages/StoreKeeperDashboardPage.tsx']) {
  const source = readFileSync(new URL(sourcePath, import.meta.url), 'utf8');
  assert.match(source, /const targetStage = isStoreNew\(matched\) \? 'new'[\s\S]*?isStoreIssued\(matched\) \? 'issued'[\s\S]*?isStorePacking\(matched\) \? 'packing'[\s\S]*?isStoreDispatch\(matched\) \? 'dispatch'[\s\S]*?isStoreCompleted\(matched\) \? 'completed' : 'all';/,
    'Storekeeper scan must map matched orders to a supported stage ID');
  assert.match(source, /setActiveNavTab\(targetStage\);\s*setActiveStage\(targetStage\);/,
    'Storekeeper scan must synchronize the navigation tab and active queue stage');
  assert.doesNotMatch(source, /setActiveNavTab\('(new_requests|issued_requests|all_orders)'\)/,
    'Storekeeper scan must not use retired navigation IDs');
}

const salesPiPage = readFileSync(new URL('../src/pages/SalesRepDashboardPage.tsx', import.meta.url), 'utf8');
const crmServer = readFileSync(new URL('../server/crmServer.ts', import.meta.url), 'utf8');
assert.match(salesPiPage, /data-sales-pi-full-page-blocker="pending"/,
  'Dispatched orders awaiting PI approval must show the mandatory full-page Sales blocker');
assert.match(salesPiPage, /View PI[\s\S]*Accept PI[\s\S]*Reject PI/,
  'The Sales blocker must provide View, Accept and Reject actions');
assert.match(salesPiPage, /Share PI with Customer/,
  'After approval the blocker must offer customer PI sharing before continuing');
const legacySalesPiPage = readFileSync(new URL('../src-legacy/pages/SalesRepDashboardPage.tsx', import.meta.url), 'utf8');
assert.match(legacySalesPiPage, /data-sales-pi-full-page-blocker="pending"/,
  'Old View must also enforce the full-page PI approval blocker');
assert.match(legacySalesPiPage, /View PI[\s\S]*Accept PI[\s\S]*Reject PI/,
  'Old View must provide the same PI review actions');
assert.match(crmServer, /\/sales\/pi-approval-blockers/,
  'The PI blocker must load from a server-side, role-scoped order feed');
assert.match(crmServer, /latestRev\.verified = false[\s\S]*latestRev\.isCurrentApproved = false[\s\S]*order\.currentApprovedPi = undefined/,
  'Rejecting an order PI must invalidate the rejected revision before Accounting reissues it');

const newSalesPiSource = readFileSync(new URL('../src/pages/SalesRepDashboardPage.tsx', import.meta.url), 'utf8');
const oldSalesPiSource = readFileSync(new URL('../src-legacy/pages/SalesRepDashboardPage.tsx', import.meta.url), 'utf8');
for (const source of [newSalesPiSource, oldSalesPiSource]) {
  assert.match(source, /piBlockerRequestInFlight\.current/,
    'PI blocker refresh must deduplicate in-flight requests');
  assert.match(source, /document\.visibilityState !== 'hidden'/,
    'PI blocker timer must skip hidden tabs');
  assert.match(source, /handleVisibilityChange = \(\) => \{[\s\S]*document\.visibilityState === 'visible'[\s\S]*addEventListener\('visibilitychange'/,
    'PI blocker must refresh when the tab becomes visible');
  assert.match(source, /const isAdminEditor[\s\S]*if \(!isAdminEditor && \(lockedStages/,
    'Dispatched order direct editing must be blocked for non-Admin users');
}
assert.match(crmServer, /childHasReachedDispatch[\s\S]*mixedParentOrderId[\s\S]*dispatchSubmittedAt/,
  'Mixed PI blocker must inspect linked child dispatch evidence');
assert.match(crmServer, /previousVerifiedBy[\s\S]*previousVerifiedAt[\s\S]*PI_REJECTED/,
  'PI rejection audit must preserve prior approval metadata');
assert.match(crmServer, /requireRoles\('SALES_REPRESENTATIVE', 'SALES_HEAD'\)/,
  'The Sales PI blocker endpoint must exclude ADMIN');
assert.equal(getDeliveryTiming({ orderStatus: 'completed', dueDate: '10/10/2026', completedAt: '09/10/2026' } as any)?.kind, 'early',
  'DD/MM/YYYY dates must parse as Indian calendar dates');
assert.equal(getDeliveryTiming({ orderStatus: 'completed', dueDate: '32/13/2026', completedAt: '09/10/2026' } as any)?.label, 'Timing unavailable',
  'Invalid Indian calendar dates must remain unavailable');
// PR #673 audit regressions: backend authorization, child filtering, edit locks and overlay suppression.
assert.match(crmServer, /router\.post\('\/orders\/:id\/admin-approval-decision', requireRoles\('MAIN_ADMIN', 'ADMIN'\)/);
assert.match(crmServer, /router\.post\('\/orders\/requests\/:reqId\/decision', requireRoles\('MAIN_ADMIN', 'ADMIN'\)/);
assert.match(crmServer, /router\.post\('\/accounting\/stock-jv\/:id\/finished-stock-change\/post', requireRoles\('ACCOUNTING'\)/);
assert.match(crmServer, /const lockedStages = \['packing', 'packed', 'parcel_packed', 'dispatch', 'dispatched', 'completed'\]/);
assert.match(crmServer, /child\.archivedAt \|\| child\.isArchived \|\|\s*isOrderCancelled\(child\) \|\| isOrderRejected\(child\)/);
assert.match(crmServer, /childStages\.some\(value => \['dispatched', 'delivered', 'completed'\]\.includes\(value\)\)/);
const salesHeadSource = readFileSync(new URL('../src/pages/SalesHeadTeamOverview.tsx', import.meta.url), 'utf8');
assert.match(salesHeadSource, /parcel_packed','dispatch','dispatched','completed/);
for (const sourcePath of ['../src/pages/SalesRepDashboardPage.tsx', '../src-legacy/pages/SalesRepDashboardPage.tsx']) {
  const source = readFileSync(new URL(sourcePath, import.meta.url), 'utf8');
  assert.match(source, /lockedStages = \['packing', 'packed', 'parcel_packed', 'dispatch', 'dispatched', 'completed'\]/);
  assert.match(source, /dataset\.salesPiBlockerActive = 'true'/);
  assert.match(source, /delete document\.documentElement\.dataset\.salesPiBlockerActive/);
}
for (const sourcePath of ['../src/components/dashboard/NotificationCenter.tsx', '../src-legacy/components/dashboard/NotificationCenter.tsx']) {
  const source = readFileSync(new URL(sourcePath, import.meta.url), 'utf8');
  assert.match(source, /data-notification-floating-bell="true"/);
  assert.match(source, /!piBlockerActive && !pipContainer/);
  assert.match(source, /MutationObserver\(syncPiBlockerState\)/);
}
const cleanPipelineSource = readFileSync(new URL('../src/components/dashboard/CleanPipelineCard.tsx', import.meta.url), 'utf8');
assert.match(cleanPipelineSource, /<div data-store-action-layout=\{storeActionLayout \|\| undefined\}>\{header\}<\/div>\s*<PendingBlockerSummary/);
assert.doesNotMatch(cleanPipelineSource, /<section[^>]*data-store-action-layout=/);
const legacyTiming = await import('../src-legacy/utils/deliveryPerformance');
assert.equal(legacyTiming.getDeliveryTiming, getDeliveryTiming);
assert.equal(getDeliveryTiming({ orderStatus: 'completed', dueDate: '06/06/2026', completedAt: '05/06/2026' } as any)?.title,
  'Completion date 2026-06-05 · Due 2026-06-06');
assert.equal(getDeliveryTiming({ orderStatus: 'completed', dueDate: '01/03/2024', completedAt: '29/02/2024' } as any)?.kind, 'early');
assert.equal(getDeliveryTiming({ orderStatus: 'completed', dueDate: '01/03/2026', completedAt: '29/02/2026' } as any)?.label, 'Timing unavailable');
assert.equal(getDeliveryTiming({ orderStatus: 'completed', dueDate: '10/10/2026' } as any)?.label, 'Timing unavailable',
  'Missing actual completion dates must not be fabricated');


const blockerFormatter = await import('../shared/erp/pendingBlockerPresentation');
assert.equal(blockerFormatter.formatPendingBlockerLabel({ label: 'Production', ownerLabel: 'Production' }), 'Production');
assert.equal(blockerFormatter.formatPendingBlockerLabel({ label: 'Production', ownerLabel: 'Production', partCode: 'B' }), 'Production · Part B');
assert.equal(blockerFormatter.formatPendingBlockerLabel({ label: 'Stock JV', ownerLabel: 'Accounting' }), 'Stock JV · Accounting');
assert.equal(blockerFormatter.formatPendingBlockerLabel({ label: 'PI Approval', ownerLabel: 'Sales' }), 'PI Approval · Sales');

const blockerComponent = readFileSync(new URL('../src/components/dashboard/CleanPipelineCard.tsx', import.meta.url), 'utf8');
const legacySalesRepBlockers = readFileSync(new URL('../src-legacy/pages/SalesRepDashboardPage.tsx', import.meta.url), 'utf8');
const blockerThemeCss = readFileSync(new URL('../src/pending-blocker-theme.css', import.meta.url), 'utf8');
const appEntry = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
const geminiThemeCss = readFileSync(new URL('../src/theme/gemini-view.css', import.meta.url), 'utf8');
assert.match(blockerComponent, /data-order-pending-blocker-panel/);
assert.match(legacySalesRepBlockers, /data-order-pending-blocker-panel/);
assert.doesNotMatch(blockerComponent, /data-order-pending-blocker-(?:chips|panel)[^>]*className="[^"]*(?:bg-white|bg-amber-50|bg-slate-50|bg-gray-50|text-slate-900|text-black|text-white)/);
assert.doesNotMatch(legacySalesRepBlockers, /data-order-pending-blocker-(?:chips|panel)[^>]*className="[^"]*(?:bg-white|bg-amber-50|bg-slate-50|bg-gray-50|text-slate-900|text-black|text-white)/);
assert.match(blockerThemeCss, /--blocker-panel-bg/);
assert.match(blockerThemeCss, /--blocker-panel-text/);
assert.match(blockerThemeCss, /--blocker-chip-bg/);
assert.match(blockerThemeCss, /--theme-surface-2/);
assert.match(blockerThemeCss, /--theme-surface-body-2/);
assert.match(appEntry, /import\('\.\/pending-blocker-theme\.css'\)/);
assert.doesNotMatch(geminiThemeCss, /data-order-pending-blocker-(?:chips|panel)/,
  'core blocker surface and contrast rules must not be Gemini-only');

const desktopScrollCss = readFileSync(new URL('../src/desktop-dashboard-scroll.css', import.meta.url), 'utf8');
const compactBlockerPresentation = await import('../shared/erp/pendingBlockerPresentation');
assert.equal(compactBlockerPresentation.formatPendingBlockerCompactLabel({ label: 'Billing', ownerLabel: 'Accounting' }), 'Billing (Accounting)');
assert.equal(compactBlockerPresentation.formatPendingBlockerCompactList([
  { label: 'Billing', ownerLabel: 'Accounting' }, { label: 'Stock JV', ownerLabel: 'Accounting' }
]), 'Billing (Accounting) · Stock JV (Accounting)');
assert.equal(compactBlockerPresentation.formatPendingBlockerCompactList([
  { label: 'Billing', ownerLabel: 'Accounting' }, { label: 'Stock JV', ownerLabel: 'Accounting' }, { label: 'PI Approval', ownerLabel: 'Sales' }
]), 'Billing (Accounting) · Stock JV (Accounting) · PI Approval (Sales)');
assert.equal(compactBlockerPresentation.formatPendingBlockerCompactLabel({ label: 'Production', ownerLabel: 'Production', partCode: 'B' }), 'Production (Part B)');
assert.match(blockerComponent, /aria-label="Why this order is still running"/);
assert.match(blockerComponent, /details\.slice\(0, 1\)/, 'summary chip shows only the primary blocker');
assert.match(legacySalesRepBlockers, /blockers\.slice\(0, 1\)/, 'Old View summary chip shows only the primary blocker');
assert.match(blockerComponent, /details\.length > 1/, 'New/Gemini summary chip shows the remaining blocker count');
assert.match(legacySalesRepBlockers, /blockers\.length > 1/, 'Old View summary chip shows the remaining blocker count');
assert.doesNotMatch(blockerComponent, /Why This Order Is Still Running|Waiting on /);
assert.match(legacySalesRepBlockers, /formatPendingBlockerCompactList/);
assert.doesNotMatch(legacySalesRepBlockers, /Why This Order Is Still Running|Waiting on /);
assert.match(desktopScrollCss, /@media \(min-width: 1024px\)/);
assert.match(desktopScrollCss, /body:has\(#admin-layout\)/);
assert.match(desktopScrollCss, /body:has\(#operational-dashboard-layout\)/);
assert.match(desktopScrollCss, /height: 100dvh/);
assert.match(desktopScrollCss, /overflow: hidden/);
assert.match(desktopScrollCss, /overscroll-behavior-y: contain/);
