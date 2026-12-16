import { projectMixedOrderWorkflow } from '../src/utils/mixedOrderWorkflow';
import assert from 'node:assert/strict';
import { collectOrderAuditEvents, filterOrderHistoryTimeline } from '../src/utils/orderHistoryTimeline';
import { getPipelineStageStates, pipelineStroke } from '../src/utils/mixedPipelineProgress';
import { isAccountingBillingCompletedOrder, isAccountingBillingPendingOrder, isOperationalBillingPendingOrder } from '../src/utils/accountingBillingQueue';
import { isAccountingBillingHistory, isAccountingBillingPending } from '../src/utils/accountingOrderQueuePredicates';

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
  { billingStatus: 'BILLING_PENDING', invoiceNumber: 'INV', orderAuditTrail: [{ stage: 'BILLING_COMPLETED', title: 'Split Delivery Invoice Recorded' }] }
]) {
  assert.equal(isAccountingBillingCompletedOrder(record), false);
  assert.equal(isAccountingBillingPendingOrder(record), true);
}
assert.equal(isOperationalBillingPendingOrder({ billingStatus: 'BILLING_PENDING', mixedParentBillingStatus: 'BILLING_COMPLETED' }), false);
assert.equal(isOperationalBillingPendingOrder({ billingStatus: 'BILLING_COMPLETED', mixedParentBillingStatus: 'BILLING_PENDING' }), true);
assert.equal(isOperationalBillingPendingOrder({ billingStatus: 'BILLING_PENDING', invoiceNumber: 'FINAL', finalInvoiceAmount: 100 }), false);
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
