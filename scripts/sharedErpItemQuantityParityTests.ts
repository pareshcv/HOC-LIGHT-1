import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as sharedItems from '../shared/erp/universalOrderItemUtils';
import * as newItems from '../src/utils/universalOrderItemUtils';
import * as oldItems from '../src-legacy/utils/universalOrderItemUtils';
import * as sharedQuantities from '../shared/erp/orderQuantityUtils';
import * as newQuantities from '../src/utils/orderQuantityUtils';
import * as oldQuantities from '../src-legacy/utils/orderQuantityUtils';
import * as sharedRevision from '../shared/erp/orderQuantityRevision';
import * as newRevision from '../src/utils/orderQuantityRevision';
import * as oldRevision from '../src-legacy/utils/orderQuantityRevision';
import * as sharedRevisionAccess from '../shared/erp/orderQuantityRevisionAccess';
import * as newRevisionAccess from '../src/utils/orderQuantityRevisionAccess';
import * as oldRevisionAccess from '../src-legacy/utils/orderQuantityRevisionAccess';
import * as sharedMixedEdits from '../shared/erp/mixedOrderEdits';
import * as newMixedEdits from '../src/utils/mixedOrderEdits';
import * as oldMixedEdits from '../src-legacy/utils/mixedOrderEdits';
import * as sharedMixedWorkflow from '../shared/erp/mixedOrderWorkflow';
import * as newMixedWorkflow from '../src/utils/mixedOrderWorkflow';
import * as oldMixedWorkflow from '../src-legacy/utils/mixedOrderWorkflow';
import * as sharedCrmStatus from '../shared/erp/crmOrderStatusUtils';
import * as newCrmStatus from '../src/utils/crmOrderStatusUtils';
import * as oldCrmStatus from '../src-legacy/utils/crmOrderStatusUtils';
import * as sharedOrderEditReview from '../shared/erp/orderEditReview';
import * as newOrderEditReview from '../src/utils/orderEditReview';
import * as oldOrderEditReview from '../src-legacy/utils/orderEditReview';
import * as sharedInquiryPi from '../shared/erp/inquiryPiHistory';
import * as newInquiryPi from '../src/utils/inquiryPiHistory';
import * as oldInquiryPi from '../src-legacy/utils/inquiryPiHistory';
import * as sharedAccountingQueue from '../shared/erp/accountingOrderQueuePredicates';
import * as newAccountingQueue from '../src/utils/accountingOrderQueuePredicates';
import * as oldAccountingQueue from '../src-legacy/utils/accountingOrderQueuePredicates';
import * as sharedPiProvenance from '../shared/erp/accountingProvenance';
import * as newPiProvenance from '../src/utils/accountingProvenance';
import * as oldPiProvenance from '../src-legacy/utils/accountingProvenance';
import * as sharedRefresh from '../shared/erp/appDataRefresh';
import * as newRefresh from '../src/utils/appDataRefresh';
import * as oldRefresh from '../src-legacy/utils/appDataRefresh';
import * as sharedMedia from '../shared/erp/privateMedia';
import * as newMedia from '../src/utils/privateMedia';
import * as oldMedia from '../src-legacy/utils/privateMedia';
import * as sharedOrderVersions from '../shared/erp/orderVersionSync';
import * as newOrderVersions from '../src/utils/orderVersionSync';
import * as oldOrderVersions from '../src-legacy/utils/orderVersionSync';
import * as sharedDashboardCache from '../shared/erp/dashboardApiCache';
import * as newDashboardCache from '../src/utils/dashboardApiCache';
import * as oldDashboardCache from '../src-legacy/utils/dashboardApiCache';
import * as sharedSnapshotState from '../shared/erp/dashboardSnapshotState';
import * as newSnapshotState from '../src/utils/dashboardSnapshotState';
import * as oldSnapshotState from '../src-legacy/utils/dashboardSnapshotState';
import * as sharedSafeStorage from '../shared/erp/safeStorage';
import * as newSafeStorage from '../src/utils/safeStorage';
import * as oldSafeStorage from '../src-legacy/utils/safeStorage';
import * as sharedSecureFetch from '../shared/security/secureFetchInterceptor';
import * as newSecureFetch from '../src/security/secureFetchInterceptor';
import * as oldSecureFetch from '../src-legacy/security/secureFetchInterceptor';
import * as sharedSalesPending from '../shared/erp/salesPendingActions';
import * as newSalesPending from '../src/utils/salesPendingActions';
import * as oldSalesPending from '../src-legacy/utils/salesPendingActions';
import * as sharedOrderPhotos from '../shared/erp/orderStagePhotos';
import * as newOrderPhotos from '../src/utils/orderStagePhotos';
import * as oldOrderPhotos from '../src-legacy/utils/orderStagePhotos';
import * as sharedPartySearch from '../shared/erp/partySearch';
import * as newPartySearch from '../src/utils/partySearch';
import * as oldPartySearch from '../src-legacy/utils/partySearch';
import * as sharedInquiryLines from '../shared/erp/inquiryOrderLines';
import * as newInquiryLines from '../src/utils/inquiryOrderLines';
import * as oldInquiryLines from '../src-legacy/utils/inquiryOrderLines';
import * as sharedOrderHistory from '../shared/erp/orderHistoryTimeline';
import * as newOrderHistory from '../src/utils/orderHistoryTimeline';
import * as oldOrderHistory from '../src-legacy/utils/orderHistoryTimeline';
import * as sharedInstructionDisplay from '../shared/erp/orderInstructionDisplay';
import * as newInstructionDisplay from '../src/utils/orderInstructionDisplay';
import * as oldInstructionDisplay from '../src-legacy/utils/orderInstructionDisplay';
import * as sharedDisplayStatus from '../shared/erp/displayStatus';
import * as newDisplayStatus from '../src/utils/displayStatus';
import * as oldDisplayStatus from '../src-legacy/utils/displayStatus';

for (const [name, fn] of Object.entries(sharedItems)) {
  assert.equal(newItems[name as keyof typeof newItems], fn, `New/Gemini order-item export ${name} must use shared implementation`);
  assert.equal(oldItems[name as keyof typeof oldItems], fn, `Old order-item export ${name} must use shared implementation`);
}
for (const [name, fn] of Object.entries(sharedQuantities)) {
  assert.equal(newQuantities[name as keyof typeof newQuantities], fn, `New/Gemini quantity export ${name} must use shared implementation`);
  assert.equal(oldQuantities[name as keyof typeof oldQuantities], fn, `Old quantity export ${name} must use shared implementation`);
}

for (const [name, fn] of Object.entries(sharedRevisionAccess)) {
  assert.equal(newRevisionAccess[name as keyof typeof newRevisionAccess], fn,
    `New/Gemini quantity-revision access export ${name} must use shared implementation`);
  assert.equal(oldRevisionAccess[name as keyof typeof oldRevisionAccess], fn,
    `Old quantity-revision access export ${name} must use shared implementation`);
}
for (const [name, fn] of Object.entries(sharedRevision)) {
  assert.equal(newRevision[name as keyof typeof newRevision], fn, `New/Gemini revision export ${name} must use shared implementation`);
  assert.equal(oldRevision[name as keyof typeof oldRevision], fn, `Old revision export ${name} must use shared implementation`);
}
assert.deepEqual(sharedRevision.revisionIssueQuantities(
  { lines: [{ id: 'line-a' }, { id: 'line-b' }] } as any,
  { 'line-a': '3', 'line-b': '0', 'unrelated-line': '99' }
), { 'line-a': 3, 'line-b': 0 }, 'Revision issue submissions must be limited to the selected batch line IDs');
const issueBatch = { lines: [{ id: 'line-a', quantity: 8, issued: 3 }, { id: 'line-b', quantity: 4, issued: 4 }] } as any;
assert.equal(sharedRevision.findInvalidRevisionIssueLine(issueBatch, { 'line-a': '5', 'line-b': '0' }), undefined);
assert.equal(sharedRevision.findInvalidRevisionIssueLine(issueBatch, { 'line-a': '6' })?.id, 'line-a');
assert.equal(sharedRevision.findInvalidRevisionIssueLine(issueBatch, { 'line-a': '-1' })?.id, 'line-a');
assert.equal(sharedRevision.findInvalidRevisionIssueLine(issueBatch, { 'line-a': 'abc' })?.id, 'line-a');

for (const [name, fn] of Object.entries(sharedMixedEdits)) {
  assert.equal(newMixedEdits[name as keyof typeof newMixedEdits], fn, `New/Gemini mixed-edit export ${name} must use shared implementation`);
  assert.equal(oldMixedEdits[name as keyof typeof oldMixedEdits], fn, `Old mixed-edit export ${name} must use shared implementation`);
}
for (const [name, fn] of Object.entries(sharedMixedWorkflow)) {
  assert.equal(newMixedWorkflow[name as keyof typeof newMixedWorkflow], fn, `New/Gemini mixed-workflow export ${name} must use shared implementation`);
  assert.equal(oldMixedWorkflow[name as keyof typeof oldMixedWorkflow], fn, `Old mixed-workflow export ${name} must use shared implementation`);
}

for (const [name, fn] of Object.entries(sharedCrmStatus)) {
  assert.equal(newCrmStatus[name as keyof typeof newCrmStatus], fn, `New/Gemini CRM status export ${name} must use shared implementation`);
  assert.equal(oldCrmStatus[name as keyof typeof oldCrmStatus], fn, `Old CRM status export ${name} must use shared implementation`);
}
const dispatchedWithFinalBill = {
  orderStatus: 'pending', factoryStage: 'dispatch', dispatchSubmittedAt: '2026-12-20',
  invoiceNumber: 'INV-2001', finalInvoiceAmount: 2500, billingStatus: 'BILLING_PENDING'
};
assert.match(sharedCrmStatus.getOrderStatusPresentation(dispatchedWithFinalBill).label, /ACCOUNTING CLEAR/);
assert.equal(sharedCrmStatus.classifyFactoryOrderTab(dispatchedWithFinalBill), 'completed');
const dispatchedWithoutBill = { ...dispatchedWithFinalBill, invoiceNumber: '', finalInvoiceAmount: 0 };
assert.match(sharedCrmStatus.getOrderStatusPresentation(dispatchedWithoutBill).label, /BILLING PENDING/);

for (const [name, fn] of Object.entries(sharedOrderEditReview)) {
  assert.equal(newOrderEditReview[name as keyof typeof newOrderEditReview], fn, `New/Gemini order-edit review export ${name} must use shared implementation`);
  assert.equal(oldOrderEditReview[name as keyof typeof oldOrderEditReview], fn, `Old order-edit review export ${name} must use shared implementation`);
}

for (const [name, fn] of Object.entries(sharedInquiryPi)) {
  assert.equal(newInquiryPi[name as keyof typeof newInquiryPi], fn, `New/Gemini inquiry PI export ${name} must use shared implementation`);
  assert.equal(oldInquiryPi[name as keyof typeof oldInquiryPi], fn, `Old inquiry PI export ${name} must use shared implementation`);
}
const approvedPi = sharedInquiryPi.getLatestApprovedInquiryPi([
  { id: 'old', fileUrl: '/old.pdf', fileName: 'Old', issuedAt: '2026-12-01', status: 'VERIFIED' },
  { id: 'newer-pending', fileUrl: '/pending.pdf', fileName: 'Pending', issuedAt: '2026-12-19', status: 'GENERATED' },
  { id: 'latest-approved', fileUrl: '/approved.pdf', fileName: 'Approved', issuedAt: '2026-12-10', verifiedAt: '2026-12-20', status: 'ACCEPTED' }
] as any);
assert.equal(approvedPi?.id, 'latest-approved', 'Only the latest approved inquiry PI may be carried into the timeline');

const pendingInquiryRevision = {
  id: 'inq-revision-order', inquiryPiRequired: true, inquiryPiStatus: 'VERIFIED',
  inquiryPiHistory: [
    { id: 'inq-v1', fileUrl: '/v1.pdf', fileName: 'v1', issuedAt: '2026-12-01', status: 'VERIFIED' },
    { id: 'inq-v2', fileUrl: '/v2.pdf', fileName: 'v2', issuedAt: '2026-12-20', status: 'GENERATED' }
  ]
};
assert.equal(sharedInquiryPi.isInquiryPiAwaitingApproval(pendingInquiryRevision), true,
  'A newer generated Inquiry PI must override a stale top-level VERIFIED status');
assert.equal(sharedInquiryPi.isInquiryPiAwaitingApproval({
  ...pendingInquiryRevision,
  inquiryPiStatus: 'VERIFIED',
  inquiryPiHistory: [...pendingInquiryRevision.inquiryPiHistory.slice(0, 1),
    { id: 'inq-v3', fileUrl: '/v3.pdf', fileName: 'v3', issuedAt: '2026-12-21', status: 'REJECTED' }]
}), true, 'A rejected latest Inquiry PI remains locked until Accounting reissues and Sales approves it');
assert.equal(sharedInquiryPi.isInquiryPiAwaitingApproval({
  inquiryPiRequired: true, inquiryPiStatus: 'VERIFIED',
  inquiryPiHistory: [{ id: 'inq-approved', fileUrl: '/approved.pdf', fileName: 'approved', issuedAt: '2026-12-22', status: 'ACCEPTED' }]
}), false, 'The latest accepted Inquiry PI unlocks the inquiry pipeline');

const orderPiRevision = (verified: boolean, isCurrentApproved: boolean) => ({
  id: verified ? 'approved-rev' : 'pending-rev', revisionNumber: 2, piFileUrl: '/latest-order-pi.pdf',
  verified, verifiedAt: verified ? '2026-12-22T10:00:00Z' : undefined, isCurrentApproved
});
assert.equal(sharedCrmStatus.isOrderPiAwaitingApproval({
  piRequired: true, piStatus: 'PI_APPROVED', piRevisions: [orderPiRevision(false, false)]
}), true, 'A stale top-level PI_APPROVED cannot approve a newer unverified order PI revision');
assert.equal(sharedCrmStatus.isOrderPiAwaitingApproval({
  piRequired: true, piStatus: 'PI_VERIFICATION_PENDING', piRevisions: [orderPiRevision(false, false)]
}), true, 'An Accounting reissued PI remains pending until the latest revision is approved');
assert.equal(sharedCrmStatus.isOrderPiAwaitingApproval({
  piRequired: false, piStatus: 'PI_APPROVED', piRevisions: [orderPiRevision(false, false)]
}), true, 'A latest unapproved PI revision remains authoritative even if a legacy piRequired flag is absent');
assert.equal(sharedCrmStatus.isOrderPiAwaitingApproval({
  piRequired: true, piStatus: 'PI_APPROVED', piRevisions: [orderPiRevision(true, true)]
}), false, 'Only the latest verified current PI revision clears the approval gate');
assert.equal(sharedCrmStatus.hasBlockingOrderTasks({ tasks: [{ id: 'task-1', status: 'PENDING' }] }), true,
  'An explicitly pending order task blocks completion');
assert.equal(sharedCrmStatus.hasBlockingOrderTasks({ approvalPendingStatus: 'PENDING_PARTIAL' }), true,
  'A pending order approval blocks completion');
assert.equal(sharedCrmStatus.hasBlockingOrderTasks({ stockJournalStatus: 'PENDING' }), true,
  'A pending stock journal blocks completion');
assert.equal(sharedCrmStatus.hasBlockingOrderTasks({ billingStatus: 'BILLING_IN_PROGRESS' }), true,
  'An in-progress billing task blocks completion');
assert.equal(sharedCrmStatus.classifyFactoryOrderTab({
  id: 'completed-with-rejected-pi', orderStatus: 'completed', factoryStage: 'completed',
  piRequired: true, piStatus: 'PI_REVISION_REQUIRED', piRevisions: [orderPiRevision(false, false)]
}), 'running', 'A rejected PI revision awaiting Accounting reissue keeps a completed-looking order Running');
assert.equal(sharedCrmStatus.classifyFactoryOrderTab({
  id: 'completed-with-task', orderStatus: 'completed', factoryStage: 'completed',
  tasks: [{ id: 'task-2', status: 'PENDING' }]
}), 'running', 'A completed-looking order with any pending task remains Running');

for (const [name, fn] of Object.entries(sharedAccountingQueue)) {
  assert.equal(newAccountingQueue[name as keyof typeof newAccountingQueue], fn, `New/Gemini Accounting queue export ${name} must use shared implementation`);
  assert.equal(oldAccountingQueue[name as keyof typeof oldAccountingQueue], fn, `Old Accounting queue export ${name} must use shared implementation`);
}
const mixedPartA = { id: 'mixed-a', mixedParentOrderId: 'master', mixedPartCode: 'A', factoryStage: 'dispatch', orderStatus: 'dispatched', billingStatus: 'BILLING_PENDING', invoiceNumber: 'INV-A' };
assert.equal(sharedAccountingQueue.isAccountingBillingPending(mixedPartA), false, 'Mixed Part A must not own the parent billing queue');
assert.equal(sharedAccountingQueue.isAccountingDispatch(mixedPartA), false, 'Mixed Part A must not be counted as an independent dispatch');
const mixedPartB = { ...mixedPartA, id: 'mixed-b', mixedPartCode: 'B', stockJournalStatus: 'PENDING' };
assert.equal(sharedAccountingQueue.isAccountingMixedStockQueuePart(mixedPartB), true, 'Only Mixed Part B owns the stock journal queue');
const rejected = { factoryStage: 'dispatch', orderStatus: 'rejected', billingStatus: 'BILLING_PENDING' };
assert.equal(sharedAccountingQueue.isAccountingBillingPending(rejected), false, 'Rejected orders must not enter Accounting billing queue');
assert.equal(sharedAccountingQueue.isAccountingDispatch(rejected), false, 'Rejected orders must not enter Accounting dispatch queue');
const partialInvoice = { factoryStage: 'dispatch', orderStatus: 'dispatched', billingStatus: 'BILLING_PENDING', invoiceNumber: 'INV-PART', totalDeliverableQty: 10, deliveryParts: [{ status: 'billed', quantity: 4 }] };
assert.equal(sharedAccountingQueue.isAccountingDispatchWithBill(partialInvoice), false, 'Partial invoices must remain outstanding until the master order is fully billed');
assert.equal(sharedAccountingQueue.isAccountingDispatchWithoutBill(partialInvoice), true);

for (const [name, fn] of Object.entries(sharedRefresh)) {
  assert.equal(newRefresh[name as keyof typeof newRefresh], fn, `New/Gemini refresh export ${name} must use shared implementation`);
  assert.equal(oldRefresh[name as keyof typeof oldRefresh], fn, `Old refresh export ${name} must use shared implementation`);
}
for (const [name, fn] of Object.entries(sharedMedia)) {
  assert.equal(newMedia[name as keyof typeof newMedia], fn, `New/Gemini media export ${name} must use shared implementation`);
  assert.equal(oldMedia[name as keyof typeof oldMedia], fn, `Old media export ${name} must use shared implementation`);
}
for (const [name, fn] of Object.entries(sharedOrderVersions)) {
  assert.equal(newOrderVersions[name as keyof typeof newOrderVersions], fn, `New/Gemini order-version export ${name} must use shared implementation`);
  assert.equal(oldOrderVersions[name as keyof typeof oldOrderVersions], fn, `Old order-version export ${name} must use shared implementation`);
}
for (const [name, fn] of Object.entries(sharedDashboardCache)) {
  assert.equal(newDashboardCache[name as keyof typeof newDashboardCache], fn, `New/Gemini dashboard-cache export ${name} must use shared implementation`);
  assert.equal(oldDashboardCache[name as keyof typeof oldDashboardCache], fn, `Old dashboard-cache export ${name} must use shared implementation`);
}
for (const [name, fn] of Object.entries(sharedSnapshotState)) {
  assert.equal(newSnapshotState[name as keyof typeof newSnapshotState], fn, `New/Gemini snapshot-state export ${name} must use shared implementation`);
  assert.equal(oldSnapshotState[name as keyof typeof oldSnapshotState], fn, `Old snapshot-state export ${name} must use shared implementation`);
}

for (const [name, fn] of Object.entries(sharedSafeStorage)) {
  assert.equal(newSafeStorage[name as keyof typeof newSafeStorage], fn, `New/Gemini safe-storage export ${name} must use shared implementation`);
  assert.equal(oldSafeStorage[name as keyof typeof oldSafeStorage], fn, `Old safe-storage export ${name} must use shared implementation`);
}
for (const [name, fn] of Object.entries(sharedSecureFetch)) {
  assert.equal(newSecureFetch[name as keyof typeof newSecureFetch], fn, `New/Gemini secure-fetch export ${name} must use shared implementation`);
  assert.equal(oldSecureFetch[name as keyof typeof oldSecureFetch], fn, `Old secure-fetch export ${name} must use shared implementation`);
}

const legacyNotificationSource = readFileSync(new URL('../src-legacy/components/dashboard/NotificationCenter.tsx', import.meta.url), 'utf8');
const modernNotificationSource = readFileSync(new URL('../src/components/dashboard/NotificationCenter.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyNotificationSource], ['New/Gemini', modernNotificationSource]] as const) {
  assert.match(source, /loadedNoticeIdentityRef/ , `${label} notifications must isolate cached notices by signed-in identity`);
  assert.match(source, /sameNoticeIdentity \? previous : \[\]/, `${label} notifications must not carry a prior user's notices into a new session`);
  assert.match(source, /publishSalesCardNotices\(\[\.\.\.blockingAlerts\.map/, `${label} must feed durable blocking alerts into dashboard pending-action cards`);
}
const legacyOrderEditor = readFileSync(new URL('../src-legacy/components/dashboard/OrderEditItemsEditor.tsx', import.meta.url), 'utf8');
const modernOrderEditor = readFileSync(new URL('../src/components/dashboard/OrderEditItemsEditor.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyOrderEditor], ['New/Gemini', modernOrderEditor]] as const) {
  assert.match(source, /const stored = \[item\.supplyType, item\.supply_type, item\.supplyPrefix, item\.itemType\]/,
    `${label} order editor must preserve explicitly stored supply labels`);
  assert.match(source, /existing line/,
    `${label} order editor must retain existing custom supply types in the editor options`);
}
const legacyOrderMatrix = readFileSync(new URL('../src-legacy/components/dashboard/OrderCardItemMatrix.tsx', import.meta.url), 'utf8');
const modernOrderMatrix = readFileSync(new URL('../src/components/dashboard/OrderCardItemMatrix.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyOrderMatrix], ['New/Gemini', modernOrderMatrix]] as const) {
  assert.match(source, /getOrderItemSupplyLabel/,
    `${label} order matrix must preserve the stored supply label`);
  assert.match(source, /formatGroupedOrderQuantities/,
    `${label} order matrix must not combine quantities with different units`);
}
const legacyMatrixScroll = readFileSync(new URL('../src-legacy/components/common/MatrixScrollContainer.tsx', import.meta.url), 'utf8');
const modernMatrixScroll = readFileSync(new URL('../src/components/common/MatrixScrollContainer.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyMatrixScroll], ['New/Gemini', modernMatrixScroll]] as const) {
  assert.match(source, /data-universal-item-matrix-scroll/,
    `${label} matrix scroller must expose accessible matrix semantics`);
  assert.match(source, /itemMatrix\) return/,
    `${label} matrix scroller must avoid stealing shift-wheel gestures from item matrices`);
}
const legacyMetricMatrix = readFileSync(new URL('../src-legacy/components/dashboard/OrderItemMatrixTable.tsx', import.meta.url), 'utf8');
const modernMetricMatrix = readFileSync(new URL('../src/components/dashboard/OrderItemMatrixTable.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyMetricMatrix], ['New/Gemini', modernMetricMatrix]] as const) {
  assert.match(source, /formatGroupedOrderQuantities/,
    `${label} metric matrix totals must keep unlike quantity units separate`);
  assert.match(source, /formatQuantityUnit\(isRej \? 0 : readyQty, it\.unit/,
    `${label} ready quantity cells must display the source line's unit`);
}
const legacyRouteBadges = readFileSync(new URL('../src-legacy/components/dashboard/OrderRouteBadge.tsx', import.meta.url), 'utf8');
const modernRouteBadges = readFileSync(new URL('../src/components/dashboard/OrderRouteBadge.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyRouteBadges], ['New/Gemini', modernRouteBadges]] as const) {
  assert.match(source, /getOrderItemSupplyLabel/,
    `${label} supply badges must use the canonical stored supply label`);
  assert.match(source, /'Finish', 'Housing', 'SKD', 'Strip'/,
    `${label} supply badge ordering must retain SKD as its own supply type`);
}
const legacyConvertInquiry = readFileSync(new URL('../src-legacy/components/ConvertInquiryModal.tsx', import.meta.url), 'utf8');
const modernConvertInquiry = readFileSync(new URL('../src/components/ConvertInquiryModal.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyConvertInquiry], ['New/Gemini', modernConvertInquiry]] as const) {
  assert.match(source, /getInquiryConversionLines/,
    `${label} inquiry conversion must use canonical structured source selection`);
  assert.match(source, /getStoredInquirySupplyType/,
    `${label} inquiry conversion must preserve stored supply types`);
}
const legacyCustomOrder = readFileSync(new URL('../src-legacy/components/CustomOrderFloatingModal.tsx', import.meta.url), 'utf8');
const modernCustomOrder = readFileSync(new URL('../src/components/CustomOrderFloatingModal.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyCustomOrder], ['New/Gemini', modernCustomOrder]] as const) {
  assert.match(source, /matchesCustomerSearch/,
    `${label} custom order customer selection must use canonical search matching`);
  assert.match(source, /makeCustomOrderLine/,
    `${label} custom order submissions must use canonical line normalization`);
}
for (const path of ['ShareBrochureModal.tsx', 'ShareProductModal.tsx']) {
  const legacySource = readFileSync(new URL('../src-legacy/components/' + path, import.meta.url), 'utf8');
  const modernSource = readFileSync(new URL('../src/components/' + path, import.meta.url), 'utf8');
  assert.match(legacySource, /matchesCustomerSearch/ , `Legacy ${path} must use shared customer search`);
  assert.match(modernSource, /matchesCustomerSearch/ , `New/Gemini ${path} must use shared customer search`);
}
const legacyEnquiryItems = readFileSync(new URL('../src-legacy/components/dashboard/EnquiryItemTable.tsx', import.meta.url), 'utf8');
const modernEnquiryItems = readFileSync(new URL('../src/components/dashboard/EnquiryItemTable.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyEnquiryItems], ['New/Gemini', modernEnquiryItems]] as const) {
  assert.match(source, /formatOrderItemLine/,
    `${label} inquiry item table must use the canonical item specification formatter`);
  assert.match(source, /deduplicateItemDisplayText/,
    `${label} inquiry item table must avoid repeated supply/specification fragments`);
}

for (const [name, fn] of Object.entries(sharedSalesPending)) {
  assert.equal(newSalesPending[name as keyof typeof newSalesPending], fn, `New/Gemini pending-action export ${name} must use shared implementation`);
  assert.equal(oldSalesPending[name as keyof typeof oldSalesPending], fn, `Old pending-action export ${name} must use shared implementation`);
}
assert.equal(sharedSalesPending.shouldShowPendingActionCount('SALES_REPRESENTATIVE'), true);
assert.equal(sharedSalesPending.shouldShowPendingActionCount('SALES_HEAD'), true);
assert.equal(sharedSalesPending.shouldShowPendingActionCount('ACCOUNTING'), true);
assert.equal(sharedSalesPending.shouldShowPendingActionCount('FACTORY_MANAGER'), false);
assert.equal(sharedSalesPending.shouldShowPendingActionCount('STORE_KEEPER'), false);

for (const [name, fn] of Object.entries(sharedOrderPhotos)) {
  assert.equal(newOrderPhotos[name as keyof typeof newOrderPhotos], fn, `New/Gemini order-photo export ${name} must use shared implementation`);
  assert.equal(oldOrderPhotos[name as keyof typeof oldOrderPhotos], fn, `Old order-photo export ${name} must use shared implementation`);
}
const photoHistoryOrder = {
  id: 'ORD-PHOTO-1',
  mixedChildren: [
    { id: 'ORD-PHOTO-1-A', mixedPartCode: 'A', factoryPhotos: [{ photoUrl: '/media/material-a.webp', stage: 'MATERIAL' }] },
    { id: 'ORD-PHOTO-1-B', mixedPartCode: 'B', factoryPhotos: [{ photoUrl: '/media/qc-b.webp', stage: 'QC' }] }
  ],
  factoryPhotos: [{ photoUrl: '/media/material-a.webp', stage: 'MATERIAL' }],
  orderAuditTrail: [{ stage: 'QC_INSPECTION', metadata: { photoUrls: ['/media/qc-audit.webp'] }, actorName: 'Factory' }],
  stagePhotoPreview: [{ url: '/media/packing-preview.webp', stageKey: 'PACKING', thumbnailUrl: '/media/thumb.webp' }]
};
const allOrderPhotos = sharedOrderPhotos.extractAllOrderPhotos(photoHistoryOrder);
assert.ok(allOrderPhotos.some(photo => photo.url === '/media/qc-audit.webp' && photo.stageKey === 'QC'),
  'Photo extraction must include metadata-backed audit trail images');
assert.ok(allOrderPhotos.some(photo => photo.url === '/media/packing-preview.webp' && photo.thumbnailUrl === '/media/thumb.webp'),
  'Photo extraction must include paginated stage photo previews and thumbnails');
const mixedTimelinePhotos = sharedOrderPhotos.extractTimelineOrderPhotos(photoHistoryOrder);
assert.equal(mixedTimelinePhotos.length, 4, 'Mixed timeline must retain unique child, audit and preview images while deduplicating the master copy');
assert.ok(mixedTimelinePhotos.some(photo => photo.partCode === 'A'));
assert.ok(mixedTimelinePhotos.some(photo => photo.partCode === 'B'));

for (const [name, fn] of Object.entries(sharedPartySearch)) {
  assert.equal(newPartySearch[name as keyof typeof newPartySearch], fn, `New/Gemini party-search export ${name} must use shared implementation`);
  assert.equal(oldPartySearch[name as keyof typeof oldPartySearch], fn, `Old party-search export ${name} must use shared implementation`);
}
assert.equal(sharedPartySearch.matchesPartySearch('9714748496', ' +91 97147-48496 '), true);
assert.equal(sharedPartySearch.matchesPartySearch('Shree-Mani', 'SHREE MANI ELECTRICALS'), true);
assert.equal(sharedPartySearch.matchesPartySearch('not-found', 'SHREE MANI ELECTRICALS'), false);
const legacyMonthSelect = readFileSync(new URL('../src-legacy/components/dashboard/MonthSelect.tsx', import.meta.url), 'utf8');
const modernMonthSelect = readFileSync(new URL('../src/components/dashboard/MonthSelect.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyMonthSelect], ['New/Gemini', modernMonthSelect]] as const) {
  assert.match(source, /announceDropdownOpen\(button\)/,
    `${label} month selector must notify other open dropdowns`);
  assert.match(source, /DROPDOWN_OPEN_EVENT/,
    `${label} month selector must close when another dropdown opens`);
  assert.match(source, /event\.key === 'Escape'/,
    `${label} month selector must support Escape dismissal`);
}
const legacySelectPopup = readFileSync(new URL('../src-legacy/components/common/SelectPopupHandler.tsx', import.meta.url), 'utf8');
const modernSelectPopup = readFileSync(new URL('../src/components/common/SelectPopupHandler.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacySelectPopup], ['New/Gemini', modernSelectPopup]] as const) {
  assert.match(source, /DROPDOWN_OPEN_EVENT/,
    `${label} select popup must participate in shared dropdown dismissal`);
  assert.match(source, /details:has\(> \[role="menu"\]\)/,
    `${label} select popup must coordinate with native command menus`);
  assert.match(source, /menus\(\)\.forEach\(menu => \{ if \(menu !== target\) menu\.open = false; \}\)/,
    `${label} opening a native menu must close other open native menus`);
}
const legacySuggestionInput = readFileSync(new URL('../src-legacy/components/common/OrderItemSuggestionInput.tsx', import.meta.url), 'utf8');
const modernSuggestionInput = readFileSync(new URL('../src/components/common/OrderItemSuggestionInput.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacySuggestionInput], ['New/Gemini', modernSuggestionInput]] as const) {
  assert.match(source, /DROPDOWN_OPEN_EVENT/,
    `${label} order item suggestion must coordinate open dropdown ownership`);
  assert.match(source, /announceDropdownOpen\(containerRef\.current\)/,
    `${label} order item suggestion must notify other open dropdowns`);
  assert.match(source, /setUnitMenuOpen\(false\); setTaxMenuOpen/,
    `${label} order item suggestion must close the other auxiliary menu before opening one`);
}
const legacyUniversalSearch = readFileSync(new URL('../src-legacy/pages/UniversalOrderSearchPage.tsx', import.meta.url), 'utf8');
const modernUniversalSearch = readFileSync(new URL('../src/pages/UniversalOrderSearchPage.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyUniversalSearch], ['New/Gemini', modernUniversalSearch]] as const) {
  assert.match(source, /matchesPartySearch\(/,
    `${label} Universal Order Search must use the canonical normalized party/order search`);
  assert.match(source, /customerEmail|customerPhone/,
    `${label} Universal Order Search must include customer contact details in search`);
}
const legacyRunningOrdersSource = readFileSync(new URL('../src-legacy/components/dashboard/CompanyRunningOrdersTab.tsx', import.meta.url), 'utf8');
assert.match(legacyRunningOrdersSource, /matchesPartySearch\(query, value\)/,
  'Legacy running orders must use the same normalized party search as New/Gemini');
const legacyAdminEnquiries = readFileSync(new URL('../src-legacy/pages/admin/AdminEnquiriesPage.tsx', import.meta.url), 'utf8');
const modernAdminEnquiries = readFileSync(new URL('../src/pages/admin/AdminEnquiriesPage.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyAdminEnquiries], ['New/Gemini', modernAdminEnquiries]] as const) {
  assert.match(source, /pageRequestSequence/,
    `${label} admin inquiries must reject stale search-page responses`);
  assert.match(source, /new URLSearchParams\(\{ limit: '50', status: filterStatus \}\)/,
    `${label} admin inquiries must send status filtering to the server`);
  assert.match(source, /server owns search\/status filtering/,
    `${label} admin inquiry result rows and counts must use the same server-filtered page`);
  assert.match(source, /pageError/,
    `${label} admin inquiries must surface failed page loads`);
}
for (const page of ['FactoryManagerDashboardPage.tsx', 'ProductionManagerDashboardPage.tsx', 'StoreKeeperDashboardPage.tsx']) {
  const legacyPage = readFileSync(new URL('../src-legacy/pages/' + page, import.meta.url), 'utf8');
  const modernPage = readFileSync(new URL('../src/pages/' + page, import.meta.url), 'utf8');
  assert.match(legacyPage, /window=initial&limit=20/,
    `Legacy ${page} must cap its initial queue read`);
  assert.match(modernPage, /window=initial&limit=20/,
    `New/Gemini ${page} must cap its initial queue read`);
}
for (const page of ['ProductionManagerDashboardPage.tsx', 'StoreKeeperDashboardPage.tsx']) {
  const legacyPage = readFileSync(new URL('../src-legacy/pages/' + page, import.meta.url), 'utf8');
  const modernPage = readFileSync(new URL('../src/pages/' + page, import.meta.url), 'utf8');
  assert.match(legacyPage, /isOperationalBillingPendingOrder/,
    `Legacy ${page} must display the shared parent-billing clearance state`);
  assert.match(modernPage, /isOperationalBillingPendingOrder/,
    `New/Gemini ${page} must display the shared parent-billing clearance state`);
}
const legacySalesRepPage = readFileSync(new URL('../src-legacy/pages/SalesRepDashboardPage.tsx', import.meta.url), 'utf8');
const modernSalesRepPage = readFileSync(new URL('../src/pages/SalesRepDashboardPage.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacySalesRepPage], ['New/Gemini', modernSalesRepPage]] as const) {
  assert.match(source, /orderPendingActions/,
    `${label} Sales Rep dashboard must show order PI and notice pending actions`);
  assert.match(source, /inquiryPendingActions/,
    `${label} Sales Rep dashboard must show inquiry contact, PI, and follow-up actions`);
  assert.match(source, /orderPendingActions\(/,
    `${label} Sales Rep order cards must derive their pending action list`);
}
assert.match(legacySalesRepPage, /updateInquiryStatus\(entry\.inquiry\.id, 'contacted'\)/,
  'Legacy pending contact actions must reuse the existing inquiry stage transition');
assert.match(legacySalesRepPage, /setViewingPiOrder\(entry\.order\)/,
  'Legacy order PI actions must open the existing PI review flow');
assert.match(legacySalesRepPage, /setViewingPiInquiry\(entry\.inquiry\)/,
  'Legacy inquiry PI actions must open the existing PI review flow');
assert.match(legacySalesRepPage, /setReminderInquiry\(entry\.inquiry\)/,
  'Legacy follow-up actions must open the existing reminder workflow');
assert.match(legacySalesRepPage, /hoc-open-notification-shade/,
  'Legacy notification actions must open the existing notification shade');
for (const page of ['FactoryManagerDashboardPage.tsx', 'ProductionManagerDashboardPage.tsx', 'StoreKeeperDashboardPage.tsx']) {
  for (const root of ['src/pages/', 'src-legacy/pages/']) {
    const source = readFileSync(new URL('../' + root + page, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /orderPendingActions|inquiryPendingActions|Pending Action/,
      `${root}${page} must not show the Sales Pending Action panel`);
  }
}
const legacyOrderApproval = readFileSync(new URL('../src-legacy/components/admin/AdminOrderRequestsTab.tsx', import.meta.url), 'utf8');
const modernOrderApproval = readFileSync(new URL('../src/components/admin/AdminOrderRequestsTab.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyOrderApproval], ['New/Gemini', modernOrderApproval]] as const) {
  assert.match(source, /fetchAdminOrderApprovalCenter<OrderRecord, OrderRequestRecord, OrderApprovalRequest>/,
    `${label} order approvals must use the canonical approval-center loader`);
  assert.match(source, /loadController\.current\?\.abort\(\)/,
    `${label} order approvals must cancel stale reads when the dashboard unmounts`);
}
const sharedOrderApprovalLoader = readFileSync(new URL('../shared/erp/adminOrderApprovalCenter.ts', import.meta.url), 'utf8');
assert.match(sharedOrderApprovalLoader, /\/api\/admin\/order-approval-center/,
  'The shared loader must call the dedicated approval-center read API');
assert.match(sharedOrderApprovalLoader, /fetchReadWithRetry/,
  'The shared loader must retry transient read failures consistently');
const legacyOrderPhotoGrid = readFileSync(new URL('../src-legacy/components/dashboard/OrderStagePhotosGrid.tsx', import.meta.url), 'utf8');
const modernOrderPhotoGrid = readFileSync(new URL('../src/components/dashboard/OrderStagePhotosGrid.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyOrderPhotoGrid], ['New/Gemini', modernOrderPhotoGrid]] as const) {
  assert.match(source, /extractTimelineOrderPhotos/,
    `${label} order photo gallery must support the shared Mixed Line photo timeline`);
  assert.match(source, /includeMixedParts/,
    `${label} order photo gallery must allow combined Mixed Line photo history`);
}
const legacyOrderHistoryPage = readFileSync(new URL('../src-legacy/pages/OrderDetailHistoryPage.tsx', import.meta.url), 'utf8');
const modernOrderHistoryPage = readFileSync(new URL('../src/pages/OrderDetailHistoryPage.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyOrderHistoryPage], ['New/Gemini', modernOrderHistoryPage]] as const) {
  assert.match(source, /collectOrderAuditEvents/,
    `${label} order history must use the canonical mixed-part audit collector`);
  assert.match(source, /getDisplayOrderInstructions/,
    `${label} order history must include the canonical full instruction history`);
  assert.match(source, /isAccountingBillingCompletedOrder/,
    `${label} order history must use the canonical billing completion rule`);
}
assert.match(legacyOrderHistoryPage, /matrixPartFilter/,
  'Legacy order history must allow filtering the mixed-line item matrix by Part A or Part B');
assert.match(legacyOrderHistoryPage, /const visibleMatrixRows = matrixRows\.map\([\s\S]*?\.filter\(row => matrixPartFilter === 'all' \|\| row\.part\?\.mixedPartCode === matrixPartFilter\)/,
  'Legacy order history must filter mixed-line rows before passing them to the shared matrix');
assert.match(legacyOrderHistoryPage, /<OrderHistoryItemMatrix[\s\S]*?visibleMatrixRows=\{visibleMatrixRows\}/,
  'Legacy order history must pass only the selected mixed-line rows to the canonical matrix');
const sharedOrderHistoryMatrix = readFileSync(new URL('../src/components/dashboard/OrderHistoryItemMatrix.tsx', import.meta.url), 'utf8');
assert.match(sharedOrderHistoryMatrix, /visibleMatrixRows\.map/,
  'The canonical order history matrix must render only the rows selected by its caller');
const legacyAccountingPage = readFileSync(new URL('../src-legacy/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
const modernAccountingPage = readFileSync(new URL('../src/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyAccountingPage], ['New/Gemini', modernAccountingPage]] as const) {
  assert.equal((source.match(/memberUser\?\.canUploadExternalPi === true/g) || []).length, 2,
    `${label} Accounting dashboard must gate both inquiry and order external PI uploads by the explicit member permission`);
  assert.match(source, /<RichWhatsAppPasteBox[\s\S]{0,120}compact/,
    `${label} Accounting dashboard must support compact Excel PI upload when authorized`);
}
assert.match(legacyAccountingPage, /fetchOrdersWithRetry = \(url: string, signal\?: AbortSignal\): Promise<Response> =>\s*fetchReadWithRetry/,
  'Legacy Accounting must use the shared transient read retry implementation');
assert.match(modernAccountingPage, /fetchOrdersWithRetry = \(url: string, signal\?: AbortSignal\): Promise<Response> =>\s*fetchReadWithRetry/,
  'New/Gemini Accounting must use the shared transient read retry implementation');
const legacyMemberManagement = readFileSync(new URL('../src-legacy/components/admin/AdminMemberManagementTab.tsx', import.meta.url), 'utf8');
const modernMemberManagement = readFileSync(new URL('../src/components/admin/AdminMemberManagementTab.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyMemberManagement], ['New/Gemini', modernMemberManagement]] as const) {
  assert.match(source, /canUploadExternalPi: false/,
    `${label} member creation must default external PI upload permission to disabled`);
  assert.match(source, /canUploadExternalPi: formData\.role === 'ACCOUNTING' && formData\.canUploadExternalPi/,
    `${label} member save must restrict external PI upload permission to Accounting role`);
  assert.equal((source.match(/Allow external PI upload and paste/g) || []).length, 2,
    `${label} member management must expose the external PI permission in create and edit forms`);
}
const legacyPiGenerator = readFileSync(new URL('../src-legacy/components/dashboard/InternalProformaInvoiceGenerator.tsx', import.meta.url), 'utf8');
const modernPiGenerator = readFileSync(new URL('../src/components/dashboard/InternalProformaInvoiceGenerator.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyPiGenerator], ['New/Gemini', modernPiGenerator]] as const) {
  assert.match(source, /referenceId\s*\}\)/,
    `${label} PI upload must retain its order/inquiry reference ID`);
  assert.match(source, /latestDraftSignature\.current !== draftSignature/,
    `${label} PI generator must not attach an image after the draft changes during rendering/upload`);
  assert.match(source, /generatedPiReceipt/,
    `${label} PI generator must preserve the server-generated receipt metadata`);
}
assert.match(legacyPiGenerator, /accountingCalculations \|\| paymentMode === 'bank'/,
  'Legacy Accounting PI must use the same inclusive/exclusive tax calculation rules as New/Gemini');
const legacyAccountingPageForPi = readFileSync(new URL('../src-legacy/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
assert.equal((legacyAccountingPageForPi.match(/accountingCalculations/g) || []).length, 2,
  'Legacy inquiry and order PI generators must both use the canonical Accounting calculation mode');
assert.equal((legacyAccountingPageForPi.match(/onDraftChange=\{\(\) => \{/g) || []).length, 2,
  'Legacy inquiry and order PI generators must clear stale generated attachments after draft edits');

for (const [name, fn] of Object.entries(sharedInquiryLines)) {
  assert.equal(newInquiryLines[name as keyof typeof newInquiryLines], fn, `New/Gemini inquiry-line export ${name} must use shared implementation`);
  assert.equal(oldInquiryLines[name as keyof typeof oldInquiryLines], fn, `Old inquiry-line export ${name} must use shared implementation`);
}
const inquiryLines = sharedInquiryLines.getInquiryConversionLines({
  items: [{ id: 'custom-line', supplyType: 'Extra Item', productName: 'Driver 209', quantity: 4, unit: 'pcs' }]
});
assert.equal(inquiryLines.length, 1, 'Inquiry conversion must use the structured items fallback when inquiryItems are absent');
assert.equal(inquiryLines[0].supplyType, 'Extra Item', 'Inquiry conversion must preserve configured supply labels');
const customLine = sharedInquiryLines.makeCustomOrderLine({
  description: 'Driver 209 12W',
  supplyType: 'Finish',
  quantity: 5,
  unit: 'pcs',
  taxPercentage: 18,
  quotedPrice: '125'
});
assert.equal(customLine.unit, 'Pcs');
assert.equal(customLine.taxPercentage, 18);
assert.equal(customLine.quotedPrice, '125');
assert.equal(customLine.status, 'active');

for (const [name, fn] of Object.entries(sharedPiProvenance)) {
  assert.equal(newPiProvenance[name as keyof typeof newPiProvenance], fn, `New/Gemini PI provenance export ${name} must use shared implementation`);
  assert.equal(oldPiProvenance[name as keyof typeof oldPiProvenance], fn, `Old PI provenance export ${name} must use shared implementation`);
}
const approvedPiOrder = {
  piRevisions: [
    { id: 'approved-1', revisionNumber: 1, verified: true, isCurrentApproved: true, paymentBreakdown: { billingComparableTotal: 100, cashAmount: 40, bankAmount: 60 } },
    { id: 'pending-2', revisionNumber: 2, verified: false, isCurrentApproved: false, paymentBreakdown: { billingComparableTotal: 999, cashAmount: 999, bankAmount: 0 } }
  ]
};
assert.equal(sharedPiProvenance.getApprovedPi(approvedPiOrder)?.id, 'approved-1',
  'A pending PI revision must never replace the currently approved revision');
assert.equal(sharedPiProvenance.getApprovedPiPaymentBreakdown(approvedPiOrder)?.billingComparableTotal, 100,
  'Accounting payment terms must be read from the approved PI revision only');

for (const [name, fn] of Object.entries(sharedOrderHistory)) {
  assert.equal(newOrderHistory[name as keyof typeof newOrderHistory], fn, `New/Gemini order-history export ${name} must use shared implementation`);
  assert.equal(oldOrderHistory[name as keyof typeof oldOrderHistory], fn, `Old order-history export ${name} must use shared implementation`);
}
for (const [name, fn] of Object.entries(sharedInstructionDisplay)) {
  assert.equal(newInstructionDisplay[name as keyof typeof newInstructionDisplay], fn, `New/Gemini instruction-display export ${name} must use shared implementation`);
  assert.equal(oldInstructionDisplay[name as keyof typeof oldInstructionDisplay], fn, `Old instruction-display export ${name} must use shared implementation`);
}
for (const [name, fn] of Object.entries(sharedDisplayStatus)) {
  assert.equal(newDisplayStatus[name as keyof typeof newDisplayStatus], fn, `New/Gemini display-status export ${name} must use shared implementation`);
  assert.equal(oldDisplayStatus[name as keyof typeof oldDisplayStatus], fn, `Old display-status export ${name} must use shared implementation`);
}
const mixedHistory = sharedOrderHistory.collectOrderAuditEvents({
  orderAuditTrail: [{ id: 'placed-1', stage: 'ORDER_PLACED', title: 'Direct factory order placed', timestamp: '2026-12-20T10:00:00Z' }],
  mixedChildren: [
    { mixedPartCode: 'A', orderAuditTrail: [
      { id: 'placed-copy-a', stage: 'ORDER_PLACED', title: 'Direct factory order placed', timestamp: '2026-12-20T10:00:00Z' },
      { id: 'part-a-prod', stage: 'PRODUCTION_STARTED', title: 'Production started', timestamp: '2026-12-20T11:00:00Z' }
    ] },
    { mixedPartCode: 'B', orderAuditTrail: [
      { id: 'placed-copy-b', stage: 'ORDER_PLACED', title: 'Direct factory order placed', timestamp: '2026-12-20T10:00:00Z' },
      { id: 'part-b-qc', stage: 'QC_PASSED', title: 'QC passed', timestamp: '2026-12-20T12:00:00Z' }
    ] }
  ]
} as any);
assert.equal(mixedHistory.length, 3, 'Mixed order timeline must deduplicate inherited parent placement events');
assert.equal(sharedOrderHistory.filterOrderHistoryTimeline(mixedHistory, 'A').length, 2,
  'Part A history must include shared master events and Part A events only');
assert.equal(sharedOrderHistory.filterOrderHistoryTimeline(mixedHistory, 'B').length, 2,
  'Part B history must include shared master events and Part B events only');
assert.equal(sharedDisplayStatus.displayStatus('BILLING_PENDING'), 'Billing pending');
const displayInstructions = sharedInstructionDisplay.getDisplayOrderInstructions({
  instructionHistory: [{ id: 'instruction-master', stage: 'ORDER_CREATION', instruction: 'Keep driver separate', createdBy: 'Admin', createdAt: '2026-12-20T10:00:00Z' }],
  factoryInstructions: 'Protect the finished surface',
  mixedChildren: [{ id: 'child-a', mixedPartCode: 'A', instructionHistory: [
    { id: 'instruction-a', stage: 'FACTORY_ROUTING', instruction: 'Part A to SKD', createdBy: 'Factory', createdAt: '2026-12-20T11:00:00Z' }
  ] }]
});
assert.ok(displayInstructions.some(entry => entry.instruction === 'Keep driver separate'));
assert.ok(displayInstructions.some(entry => entry.instruction === 'Part A to SKD' && /Part A/.test(entry.stageLabel)));
assert.ok(displayInstructions.some(entry => entry.instruction === 'Protect the finished surface'),
  'Legacy alternate instruction fields must remain visible in the shared order history');


// Keep distinct configuration words such as Finish and Driver in either order,
// while removing only repeated display fragments.
assert.equal(
  sharedItems.deduplicateItemDisplayText('Finish · Finish Driver · Driver Finish · Driver Finish', 'Finish'),
  'Finish Driver · Driver Finish'
);
assert.equal(sharedItems.stripMatchingDisplayBadge('Finish Driver 209 12W BK G.BK 3K', 'Finish'), 'Driver 209 12W BK G.BK 3K');
const formatted = sharedItems.formatOrderItemLine({
  supplyType: 'Finish',
  description: 'Finish Driver 209 12W BK G.BK 3K',
  quantity: 1,
  unit: 'PCS'
});
assert.match(formatted, /^Finish\b/);
assert.match(formatted, /Driver 209 12W BK G\.BK 3K/);

const actualFacts = sharedQuantities.calculateItemQuantities({
  quantity: 10, readyStockQty: 3, issuedQuantity: 2, producedQuantity: 8, toManufactureQty: 7
});
assert.equal(actualFacts.readyQty, 3);
assert.equal(actualFacts.issuedQty, 2);
assert.equal(actualFacts.deliverableQty, 5);
const producedFinish = sharedQuantities.calculateItemBillingDeliverableQty({
  quantity: 100, readyStockQty: 10, issuedQuantity: 60, producedQuantity: 40, requiresProduction: true
});
assert.equal(producedFinish, 50,
  'Finish billing quantity must be 10 ready plus 40 actually produced, not 10 ready plus 60 raw-material issued.');
const fullyProducedFinish = sharedQuantities.calculateItemBillingDeliverableQty({
  quantity: 100, readyStockQty: 10, issuedQuantity: 60, producedQuantity: 60, requiresProduction: true
});
assert.equal(fullyProducedFinish, 70,
  'Only confirmed produced output plus ready stock is billable; an unissued request balance is excluded.');
const notYetProducedFinish = sharedQuantities.calculateItemBillingDeliverableQty({
  quantity: 100, readyStockQty: 10, issuedQuantity: 60, producedQuantity: 0, requiresProduction: true
});
assert.equal(notYetProducedFinish, 10,
  'An explicit zero production quantity must not be replaced with the issued raw-material quantity.');
const stockIssueFacts = sharedQuantities.calculateItemQuantities({
  quantity: 100, readyStockQty: 10, issuedQuantity: 60, producedQuantity: 40, requiresProduction: true
});
assert.equal(stockIssueFacts.deliverableQty, 70,
  'Stock Journal and material-issue views must continue to show 10 ready plus 60 actually issued; billing uses the separate actual-output helper.');
assert.equal(sharedQuantities.calculateOrderDeliverableQty({ items: [{
  quantity: 100, readyStockQty: 10, issuedQuantity: 60, producedQuantity: 40, requiresProduction: true
}] }), 50, 'Accounting billing queue must use 10 ready plus 40 actually manufactured.');
assert.equal(sharedQuantities.calculateOrderDeliverableQty({ items: [{
  quantity: 100, readyStockQty: 10, issuedQuantity: 60, producedQuantity: 40, requiresProduction: false
}] }), 70, 'Ready-material supply continues to use 10 ready plus 60 confirmed Storekeeper issue.');
assert.equal(sharedQuantities.calculateOrderDeliverableQty({ factoryDivision: 'RAW_MATERIAL', items: [{
  quantity: 100, issuedQuantity: 60, producedQuantity: 40, requiresProduction: true
}] }), 60, 'Direct SKD uses confirmed issue quantity and is not treated as Finish production.');
const accountingBillingSource = readFileSync(new URL('../src/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
assert.match(accountingBillingSource, /quantityResolver=\{item => \(\{[\s\S]{0,220}calculateItemBillingDeliverableQty\(item, isSkd\)/,
  'Accounting billing matrix must display the same actual-produced Finish quantity as the billing total.');
assert.match(accountingBillingSource, /item\.producedQuantity \?\? item\.issuedQuantity \?\? item\.actualIssuedQty/,
  'Accounting production summary must display produced output before raw material issued.');
const explicitZero = sharedQuantities.calculateItemQuantities({
  quantity: 10, issuedQuantity: 0, producedQuantity: 8, toManufactureQty: 10
});
assert.equal(explicitZero.issuedQty, 0, 'Explicit persisted zero must override stale produced quantity');
assert.equal(explicitZero.deliverableQty, 0);
const rejectedQuantity = sharedQuantities.calculateItemQuantities({ quantity: 10, issuedQuantity: 10, isRejected: true });
assert.equal(rejectedQuantity.deliverableQty, 0);
assert.equal(rejectedQuantity.isRej, true);
const skd = sharedQuantities.calculateItemQuantities({ quantity: 10, readyStockQty: 6, issuedQuantity: 4 }, true);
assert.equal(skd.readyQty, 0);
assert.equal(skd.deliverableQty, 4);
const pipelineBeforeIssue = sharedQuantities.calculatePipelineItemQuantities({
  quantity: 10, toManufactureQty: 7, issuedQuantity: 2, readyStockQty: 1
}, false, false);
assert.equal(pipelineBeforeIssue.issuedQty, 7, 'Pipeline planned quantity is shown until a material issue is recorded');
const pipelineAfterIssue = sharedQuantities.calculatePipelineItemQuantities({
  quantity: 10, toManufactureQty: 7, issuedQuantity: 2, readyStockQty: 1
}, false, true);
assert.equal(pipelineAfterIssue.issuedQty, 2, 'Pipeline switches to actual issue quantity after issue is recorded');

assert.equal(sharedQuantities.calculateOrderDeliverableQty({
  items: [{ quantity: 10, readyStockQty: 3, issuedQuantity: 2 }, { quantity: 5, readyStockQty: 1, issuedQuantity: 1 }]
}), 7);
assert.equal(sharedQuantities.calculateOrderAcceptedQty({
  items: [{ quantity: 10, readyStockQty: 3, issuedQuantity: 2 }]
}), 5);
const grouped = sharedQuantities.formatGroupedOrderQuantities(
  [{ quantity: 3, unit: 'Pcs' }, { quantity: 2, unit: 'Pcs' }, { quantity: 4, unit: 'Set' }],
  row => row.quantity,
  row => row.unit
);
assert.match(grouped, /5\s*Pcs/i);
assert.match(grouped, /4\s*Set/i);


const legacyRevisionPanel = readFileSync(new URL('../src-legacy/components/dashboard/OrderQuantityRevisionPanel.tsx', import.meta.url), 'utf8');
const modernRevisionPanel = readFileSync(new URL('../src/components/dashboard/OrderQuantityRevisionPanel.tsx', import.meta.url), 'utf8');
for (const [label, source] of [['Old', legacyRevisionPanel], ['New/Gemini', modernRevisionPanel]] as const) {
  assert.match(source, /getQuantityRevisionVisibility\(revision, audience\)/,
    `${label} revision panel must use canonical action visibility rules`);
  assert.match(source, /canActOnQuantityRevisionBatch\(revision, b, audience, order\.mixedPartCode\)/,
    `${label} revision panel must use canonical stage-action permissions`);
  assert.doesNotMatch(source, /function LegacyRequestReview\(/,
    `${label} must not expose a revision-update button for an untouched legacy order`);
  assert.match(source, /closeShortage/,
    `${label} Storekeeper issue panel must support an explicit shortage closure`);
  assert.match(source, /Close the remaining unissued balance as unavailable stock/,
    `${label} must explain that unissued shortage is not manufactured or billable`);
}


const serverRevisionSource = readFileSync(new URL('../server/crmServer.ts', import.meta.url), 'utf8');
const sharedRevisionSource = readFileSync(new URL('../shared/erp/orderQuantityRevision.ts', import.meta.url), 'utf8');
assert.match(serverRevisionSource, /canPerformQuantityRevisionAction\(role, action, skd, step, current\.mixedPartCode\)/,
  'The server quantity-revision endpoint must enforce the same canonical role/action rules.');
assert.match(serverRevisionSource, /const assignment = role === 'STORE_KEEPER_WAREHOUSE'[\s\S]{0,180}current\.materialStoreKeeperId/,
  'Assigned Storekeeper ownership must be checked for request, issue, return and SKD stage actions.');
assert.doesNotMatch(serverRevisionSource, /initializeLegacy/,
  'The server must not synthesize a quantity revision for an untouched legacy order.');
assert.match(serverRevisionSource, /applyMaterialReturnToRevision\(rev, proposal\.quantities, actor, at, proposal\.reason\)/,
  'Confirmed returns must update the shared revision-batch production balance before persistence.');
assert.match(serverRevisionSource, /getQuantityChangeBlockReason\(quantityBefore, updates\.items!\)/,
  'Single-order edit APIs must reject quantity changes after full production and below the produced floor.');
assert.match(serverRevisionSource, /getQuantityChangeBlockReason\(prior, part\.items \|\| \[\]\)/,
  'Mixed Line child edits must enforce the same produced-quantity lock.');
assert.match(serverRevisionSource, /order\.stockJournalReviewRequired = true[\s\S]{0,700}record\.orderRevisionReviewRequired = true/,
  'Additional Storekeeper issues after an Accounting JV must trigger a cumulative Stock Journal revision and supersede the prior voucher.');
assert.match(serverRevisionSource, /String\(queueRow\.status \|\| ''\)\.toUpperCase\(\) === 'PENDING'/,
  'Posting a revised Stock Journal must not re-mark historical superseded Stock General queue rows as current.');
assert.match(serverRevisionSource, /correction\.postedAt = at/,
  'A posted material-return correction must be closed in revision history and must not remain pending forever.');
assert.match(serverRevisionSource, /Boolean\(req\.body\.closeShortage\)[\s\S]{0,120}String\(req\.body\.notes \|\| ''\)/,
  'The server must receive the explicit Storekeeper shortage decision and its reason.');
assert.match(serverRevisionSource, /request\.status = batch\.shortageConfirmed \? 'SHORTAGE'/,
  'A confirmed unavailable balance must close the request as SHORTAGE, not remain in the pending issue queue.');
assert.match(serverRevisionSource, /mReq\.status\)\.toUpperCase\(\) === 'SHORTAGE'[\s\S]{0,500}mReq\.balanceQuantity = 0/,
  'Production acceptance must preserve a confirmed shortage instead of reopening its unissued request balance.');
assert.match(sharedRevisionSource, /line\.shortageConfirmed = Math\.max\(0, line\.quantity - line\.issued\)[\s\S]{0,1200}revision\.needsRequest = false/,
  'Closing a shortage must release only the unissued request balance while preserving the issued quantity.');
assert.match(sharedRevisionSource, /current\.required > previous\.required/,
  'A later order increase must reopen a previously closed material shortage.');

assert.match(sharedRevisionSource, /line\.issued - Number\(line\.produced \|\| 0\)/,
  'Production completion must add only the remaining unproduced batch quantity.');
assert.match(sharedRevisionSource, /entry\.issued - Number\(entry\.produced \|\| 0\)/,
  'A return must be limited to the active batch unproduced balance.');

const staleDirectSkd = { id: 'legacy-skd', factoryDivision: 'SKD LINE', productionStatus: 'PENDING', qcStatus: 'PENDING' };
assert.equal(sharedCrmStatus.hasBlockingOrderTasks(staleDirectSkd), false,
  'Direct SKD must ignore stale production and QC states when no production workflow is active');
assert.equal(sharedCrmStatus.hasBlockingOrderTasks({ ...staleDirectSkd, finishedStockChangeRequest: { status: 'PENDING' } }), true,
  'A real pending finished-stock change must still block Direct SKD completion');
assert.equal(sharedCrmStatus.hasBlockingOrderTasks({ ...staleDirectSkd, stockJournalStatus: 'PENDING' }), true,
  'A real Stock JV must still block Direct SKD completion');
assert.equal(sharedCrmStatus.hasBlockingOrderTasks({ ...staleDirectSkd, billingStatus: 'BILLING_PENDING' }), true,
  'A real unpaid billing state must still block Direct SKD completion');
assert.equal(sharedCrmStatus.hasBlockingOrderTasks({ ...staleDirectSkd, billingStatus: 'BILLING_COMPLETED', forcedSave: true, splitRoundingDifference: 0.2 }), false,
  'A forced-save rounding difference must not block a completed billing state');
const mixedBlockers = sharedCrmStatus.getOrderBlockingTaskDetails({
  id: 'mixed-master', factoryDivision: 'MIXED LINE',
  mixedPartStatuses: { A: { factoryDivision: 'SKD LINE', productionStatus: 'PENDING' },
    B: { factoryDivision: 'PRODUCTION LINE', productionStatus: 'PENDING', qcStatus: 'PENDING' } },
  stockJournalStatus: 'PENDING'
});
assert.ok(mixedBlockers.some((item: any) => item.code === 'PRODUCTION_PENDING' && item.partCode === 'B'),
  'Mixed Line Production blockers must be attributed to Part B');
assert.ok(mixedBlockers.some((item: any) => item.code === 'QC_PENDING' && item.partCode === 'B'),
  'Mixed Line QC blockers must be attributed to Part B');
assert.ok(mixedBlockers.some((item: any) => item.code === 'STOCK_JV_PENDING' && item.partCode === 'B'),
  'Mixed Line Stock JV blockers must be attributed to Part B');
assert.ok(!mixedBlockers.some((item: any) => item.code === 'PRODUCTION_PENDING' && item.partCode === 'A'),
  'Mixed Line Part A must not inherit Part B production blockers');
for (const taskField of ['tasks', 'pendingTasks', 'workflowTasks']) {
  const details = sharedCrmStatus.getOrderBlockingTaskDetails({ [taskField]: [{ name: 'legacy row', status: 'PENDING' }] });
  assert.ok(details.some((item: any) => item.code === 'TASK_ROW_PENDING' && item.isLegacyDiagnostic === true),
    `${taskField} must remain visible as an Admin diagnostic blocker`);
}
const safeBlockers = sharedCrmStatus.getOrderBlockingTaskDetails({ billingStatus: 'BILLING_PENDING', stockJournalStatus: 'PENDING' });
assert.ok(safeBlockers.every((item: any) => !Object.keys(item).some(key => /price|amount|total|₹/i.test(key))),
  'Structured blocker details must never expose financial fields');

// PR #673 audit regressions: production evidence from seven completed RAW_MATERIAL/DIRECT_SKD orders.
import { getDeliveryTiming as getNewDeliveryTiming } from '../src/utils/deliveryPerformance';
import { getDeliveryTiming as getOldDeliveryTiming } from '../src-legacy/utils/deliveryPerformance';
const affectedSkdIds = [
  '#OD1053291026_143', '#OD1248301026_169', '#OD1333251026_085',
  '#OD1339211126_308', '#OD1457291026_150', '#OD1627261126_380', '#OD1809241126_357'
];
for (const id of affectedSkdIds) {
  for (const piStatus of ['PI_NOT_REQUIRED', 'PI_APPROVED']) {
    const fixture = {
      id, status: 'COMPLETED', orderStatus: 'COMPLETED', factoryStage: 'completed',
      jsonOrderStatus: 'completed', factoryDivision: 'RAW_MATERIAL', orderSource: 'DIRECT_SKD',
      mixedPartCode: null, mixedParentOrderId: null, factoryAcceptanceStatus: 'FULL_ACCEPTED',
      productionStatus: 'PENDING', qcStatus: null, stockJournalStatus: 'NOT_APPLICABLE',
      billingStatus: 'BILLING_COMPLETED', invoiceNumber: 'INV-TEST', finalInvoiceAmount: 1,
      approvalPendingStatus: 'NONE', pendingApproval: null, modificationRequests: [],
      tasks: null, pendingTasks: null, workflowTasks: null, quantityRevision: null,
      piRequired: piStatus === 'PI_APPROVED', piStatus, piRevisionCount: piStatus === 'PI_APPROVED' ? 1 : 0,
      piFileUrl: null, completedAt: null, dispatchSubmittedAt: null, dispatchCompletedAt: null,
      deliveredAt: null, dueDate: '2026-10-10', date: '10/10/2026', deliveryTimeline: '0',
      producedQty: 0, totalDeliverableQty: 0
    } as any;
    assert.deepEqual(sharedCrmStatus.getOrderBlockingTaskDetails(fixture), [],
      `${id} completed RAW_MATERIAL/DIRECT_SKD must not be blocked by stale Production PENDING (${piStatus})`);
    assert.equal(getNewDeliveryTiming(fixture)?.label, 'Timing unavailable',
      `${id} missing actual completion date must remain unavailable`);
    assert.deepEqual(getOldDeliveryTiming(fixture), getNewDeliveryTiming(fixture),
      'Old View must re-export the exact shared delivery timing implementation');
  }
}
const leakingTask = sharedCrmStatus.getOrderBlockingTaskDetails({ tasks: [{ status: '₹500 PENDING' }] });
assert.equal(leakingTask[0]?.actionHint.includes('500'), false);
assert.equal(leakingTask[0]?.actionHint.includes('₹'), false);
assert.match(leakingTask[0]?.actionHint || '', /LEGACY_PENDING/);
const unknownLegacyDivision = sharedCrmStatus.getOrderBlockingTaskDetails({
  factoryDivision: '', supplyType: '', orderType: '', orderSource: 'LEGACY',
  productionStatus: 'PENDING', qcStatus: 'PENDING', producedQty: 0
});
assert.deepEqual(unknownLegacyDivision, [], 'Unknown legacy division without manufacturing evidence must not inherit stale Production/QC blockers');
assert.ok(sharedCrmStatus.getOrderBlockingTaskDetails({
  factoryDivision: 'PRODUCTION_LINE', productionStatus: 'PENDING'
}).some(item => item.code === 'PRODUCTION_PENDING'), 'Genuine Production Line work must remain blocking');
const finishedStockOnly = sharedCrmStatus.getOrderBlockingTaskDetails({
  factoryDivision: 'RAW_MATERIAL', orderSource: 'DIRECT_SKD', productionStatus: 'PENDING',
  finishedStockChangeRequest: { status: 'PENDING' }, producedQty: 0
});
assert.deepEqual(finishedStockOnly.map(item => item.code), ['FINISHED_STOCK_CHANGE_PENDING']);
assert.equal(finishedStockOnly[0].ownerRole, 'ACCOUNTING');
const ownerFixture = (extra: any) => sharedCrmStatus.getOrderBlockingTaskDetails(extra);
assert.equal(ownerFixture({ approvalPendingStatus: 'PENDING' })[0]?.ownerRole, 'ADMIN');
assert.equal(ownerFixture({ modificationRequests: [{ status: 'PENDING' }] })[0]?.ownerRole, 'ADMIN');
assert.equal(ownerFixture({ finishedStockChangeRequest: { status: 'PENDING' } })[0]?.ownerRole, 'ACCOUNTING');
assert.equal(ownerFixture({ quantityRevision: { manualReview: 'review' } })[0]?.ownerRole, 'ADMIN');
assert.equal(ownerFixture({ quantityRevision: { legacyRequestReview: true } })[0]?.ownerRole, 'ADMIN');
assert.equal(ownerFixture({ quantityRevision: { journalCorrections: [{ postedAt: null }] } })[0]?.ownerRole, 'ACCOUNTING');
assert.equal(ownerFixture({ quantityRevision: { skd: true, surplusConfirmed: true,
  lines: [{ required: 5, produced: 10, qcPassed: 10, surplusReceived: 0 }] } })[0]?.ownerRole, 'ACCOUNTING');
assert.equal(ownerFixture({ quantityRevision: { skd: false, surplusConfirmed: false,
  lines: [{ required: 5, produced: 10, qcPassed: 10, surplusReceived: 0 }] } })[0]?.ownerRole, 'PRODUCTION');
assert.equal(ownerFixture({ quantityRevision: { skd: false, returnProposal: { id: 'r1' } } })[0]?.ownerRole, 'STOREKEEPER');
assert.equal(ownerFixture({ quantityRevision: { skd: true, batches: [{ step: 'ISSUE' }] } })[0]?.ownerRole, 'STOREKEEPER');
assert.equal(ownerFixture({ quantityRevision: { skd: false, batches: [{ step: 'PRODUCTION' }] }, mixedPartCode: 'B' })[0]?.ownerRole, 'PRODUCTION');
assert.equal(ownerFixture({ quantityRevision: { skd: true, batches: [{ step: 'PACKING' }] } })[0]?.ownerRole, 'STOREKEEPER');
assert.equal(ownerFixture({ quantityRevision: { skd: false, needsRequest: true } })[0]?.ownerRole, 'PRODUCTION');
const unknownStepHint = ownerFixture({ quantityRevision: { batches: [{ step: '₹500 PENDING' }] } })[0]?.actionHint || '';
assert.match(unknownStepHint, /mixed or legacy quantity revision/);
assert.equal(unknownStepHint.includes('500'), false);
assert.equal(unknownStepHint.includes('₹'), false);
const splitBilling = sharedCrmStatus.getOrderBlockingTaskDetails({
  billingStatus: 'BILLING_IN_PROGRESS', invoiceNumber: 'SPLIT-TEST',
  deliveryParts: [{ status: 'billed', quantity: 1 }, { status: 'pending', quantity: 1 }]
});
assert.ok(splitBilling.some(item => item.code === 'BILLING_PENDING'));
assert.equal(sharedCrmStatus.getOrderBlockingTaskDetails({
  factoryDivision: 'RAW_MATERIAL', orderSource: 'DIRECT_SKD',
  billingStatus: 'BILLING_COMPLETED', forcedSave: true, splitRoundingDifference: 0.2,
  productionStatus: 'PENDING', producedQty: 0
}).length, 0);
console.log('Shared ERP order-item and quantity parity checks passed for Old, New and Gemini views.');


// Mixed Line completion regression: Part A is dispatched and Part B is completed,
// while legacy production/QC PENDING flags remain stale on both child and master.
const mixed734Master: any = {
  id: '#OD1134221226_734', factoryDivision: 'MIXED', factoryStage: 'dispatch',
  orderStatus: 'pending', productionStatus: 'PENDING', qcStatus: 'PENDING',
  stockJournalStatus: 'NOT_APPLICABLE', billingStatus: 'BILLING_COMPLETED',
  piStatus: 'PI_NOT_REQUIRED',
  mixedPartOrderIds: { A: '#OD1134221226_734-A', B: '#OD1134221226_734-B' },
  items: []
};
const mixed734A: any = {
  id: '#OD1134221226_734-A', mixedParentOrderId: mixed734Master.id, mixedPartCode: 'A',
  factoryDivision: 'RAW_MATERIAL', factoryStage: 'dispatched', orderStatus: 'dispatched',
  status: 'COMPLETED', isDispatched: true, dispatchSubmittedAt: '2026-12-22T11:34:00Z',
  stockJournalStatus: 'NOT_APPLICABLE', items: []
};
const mixed734B: any = {
  id: '#OD1134221226_734-B', mixedParentOrderId: mixed734Master.id, mixedPartCode: 'B',
  factoryDivision: 'PRODUCTION_LINE', factoryStage: 'completed', orderStatus: 'completed',
  status: 'COMPLETED', productionStatus: 'PENDING', qcStatus: 'PENDING',
  completedAt: '2026-12-29T10:00:00Z', stockJournalStatus: 'NOT_APPLICABLE', items: []
};
const mixed734Projected = sharedMixedWorkflow.projectMixedOrderWorkflow([
  mixed734Master, mixed734A, mixed734B
]);
const projected734 = mixed734Projected[0] as any;
assert.equal(projected734.factoryStage, 'completed',
  'A dispatched plus B completed must project the mixed master as operationally completed');
assert.equal(projected734.productionStatus, 'COMPLETED',
  'Completed Part B must normalize stale master Production PENDING in the read projection');
assert.equal(projected734.qcStatus, 'COMPLETED',
  'Completed Part B must normalize stale master QC PENDING in the read projection');
assert.equal(sharedMixedWorkflow.isMixedPartCompleted(projected734.mixedPartStatuses.B, 'B'), true);
assert.equal(sharedMixedWorkflow.isMixedPartCompleted({
  factoryStage: 'completed', qcStatus: 'REJECTED', isHold: true
} as any, 'B'), false, 'QC rejection/hold must never be treated as successful Part B completion');
assert.deepEqual(sharedCrmStatus.getOrderBlockingTaskDetails(projected734), [],
  'A/B completed Mixed Line must not inherit stale Production/QC blockers');
assert.equal(sharedCrmStatus.getOrderStatusPresentation(projected734).key, 'completed');
assert.equal(sharedCrmStatus.getOrderStatusPresentation(projected734).label, 'COMPLETED');
assert.equal(sharedCrmStatus.classifyFactoryOrderTab(projected734), 'completed',
  'Completed Mixed Line master must leave the Running collection when no real blocker remains');

// Child Part B may be completed even when its own productionStatus and QC flags
// and the parent's corresponding flags still say PENDING (projection omitted).
const completedBWithoutProjection: any = {
  factoryDivision: 'MIXED', productionStatus: 'PENDING', qcStatus: 'PENDING',
  mixedPartStatuses: { B: { factoryStage: 'completed', orderStatus: 'completed',
    status: 'COMPLETED', productionStatus: 'PENDING', qcStatus: 'PENDING' } }
};
assert.deepEqual(sharedCrmStatus.getOrderBlockingTaskDetails(completedBWithoutProjection), [],
  'Part B terminal state must override stale child and master Production/QC PENDING flags');

// Negative: an incomplete Part B remains blocked even when Part A is dispatched.
const mixed734ProductionPending: any = {
  ...projected734, factoryStage: 'completed', productionStatus: 'COMPLETED', qcStatus: 'COMPLETED',
  mixedPartStatuses: { ...projected734.mixedPartStatuses,
    B: { ...projected734.mixedPartStatuses.B, factoryStage: 'production',
      orderStatus: 'pending', status: 'IN_PROGRESS', productionStatus: 'PENDING', qcStatus: 'PENDING',
      completedAt: undefined, deliveredAt: undefined, isCompleted: false, isDelivered: false } }
};
const partBPendingDetails = sharedCrmStatus.getOrderBlockingTaskDetails(mixed734ProductionPending);
assert.ok(partBPendingDetails.some((item: any) => item.code === 'PRODUCTION_PENDING' && item.partCode === 'B'));
assert.ok(partBPendingDetails.some((item: any) => item.code === 'QC_PENDING' && item.partCode === 'B'));
assert.equal(sharedCrmStatus.classifyFactoryOrderTab(mixed734ProductionPending), 'running');

// Negative: non-production blockers survive after both physical parts are complete.
for (const realBlocker of [
  { stockJournalStatus: 'PENDING', expected: 'STOCK_JV_PENDING' },
  { billingStatus: 'BILLING_PENDING', expected: 'BILLING_PENDING' },
  { piRequired: true, piStatus: 'PI_VERIFICATION_PENDING', expected: 'PI_APPROVAL_PENDING' }
] as any[]) {
  const blocked = { ...projected734, ...realBlocker };
  const details = sharedCrmStatus.getOrderBlockingTaskDetails(blocked);
  assert.ok(details.some((item: any) => item.code === realBlocker.expected),
    `Completed Mixed Line must retain genuine ${realBlocker.expected} blockers`);
  assert.equal(sharedCrmStatus.classifyFactoryOrderTab(blocked), 'running');
}

// Missing Part B projection is legacy data: retain the parent's genuine pending state.
const mixedLegacyMissingB: any = {
  factoryDivision: 'MIXED', productionStatus: 'PENDING', qcStatus: 'PENDING',
  mixedPartStatuses: { A: { factoryStage: 'dispatched' } }
};
const missingBDetails = sharedCrmStatus.getOrderBlockingTaskDetails(mixedLegacyMissingB);
assert.ok(missingBDetails.some((item: any) => item.code === 'PRODUCTION_PENDING' && item.partCode === 'B'));
assert.ok(missingBDetails.some((item: any) => item.code === 'QC_PENDING' && item.partCode === 'B'));

// Forward workflow remains QC-gated: production completion marks Production complete
// but leaves QC pending; only a successful QC MATCH clears the QC gate.
const productionServerSource = readFileSync(new URL('../server/crmServer.ts', import.meta.url), 'utf8');
assert.match(productionServerSource, /order\.productionStatus = 'COMPLETED';\s*order\.factoryStage = 'qc_inspection'[\s\S]*?order\.qcStatus = 'PENDING'/,
  'Production COMPLETE must route through required QC rather than bypassing it');
assert.match(productionServerSource, /if \(status === 'MATCH'\)[\s\S]*?order\.qcStatus = 'PASSED'/,
  'Only successful QC MATCH may clear the pending QC state');
assert.match(productionServerSource, /if \(status === 'MATCH'\)[\s\S]*?order\.productionStatus = 'COMPLETED';\s*order\.qcStatus = 'PASSED'/,
  'Successful QC MATCH must repair stale Production PENDING without bypassing QC');
assert.match(productionServerSource, /if \(!completed \|\| isOrderPiAwaitingApproval\(o\) \|\| hasBlockingOrderTasks\(o\)\) return true/,
  'Company Running Orders must retain real blockers and exclude a fully completed, unblocked Mixed Line master');
assert.match(productionServerSource, /else \{[\s\S]*?order\.qcStatus = 'REJECTED'/,
  'QC mismatch must remain rejected/held');
assert.match(productionServerSource, /projectMixedOrderWorkflow\(structuredClone\(sourceOrders\)\)/,
  'Company Running Orders must classify against the same projected Mixed Line master');
