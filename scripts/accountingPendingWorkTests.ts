import assert from 'node:assert/strict';
import { selectAccountingInquiryPis } from '../server/accountingInquiryPiQueue';
import { matchesAccountingOrderHistory, splitOrderWorkWindow } from '../server/orderWorkWindow';
import { isAccountingBillingPending, isAccountingFinishedStockChangePending } from '../src/utils/accountingOrderQueuePredicates';

const inquiries = [
  ...Array.from({ length: 73 }, (_, i) => ({ id: 'EN-P' + i, inquiryPiRequired: true, inquiryPiStatus: 'PENDING', createdAt: '2025-01-01' })),
  ...Array.from({ length: 47 }, (_, i) => ({ id: 'EN-H' + i, inquiryPiRequired: true, inquiryPiStatus: 'VERIFIED', createdAt: '2026-01-01' }))
];
const pending = selectAccountingInquiryPis(inquiries, { status: 'pending', limit: 20 });
assert.equal(pending.records.length, 73);
assert.equal(pending.pendingTotal, 73);
assert.equal(pending.hasMore, false);
const history = selectAccountingInquiryPis(inquiries, { status: 'done', limit: 50 });
assert.equal(history.records.length, 20);
assert.equal(history.nextCursor, '20');
const second = selectAccountingInquiryPis(inquiries, { status: 'done', limit: 20, offset: 20 });
assert.equal(second.records.length, 20);
assert.equal(new Set([...history.records, ...second.records].map(row => row.id)).size, 40);

const orders = [
  ...Array.from({ length: 65 }, (_, i) => ({ id: 'P' + i, factoryStage: 'material_requested', orderStatus: 'running' })),
  ...Array.from({ length: 45 }, (_, i) => ({ id: 'H' + i, factoryStage: 'completed', orderStatus: 'completed', billingStatus: 'BILLING_COMPLETED' })),
  { id: 'BILL', factoryStage: 'completed', orderStatus: 'completed', billingStatus: 'BILLING_PENDING' },
  { id: 'CANCEL', factoryStage: 'cancelled', orderStatus: 'cancelled', piRequired: true }
];
assert.equal(splitOrderWorkWindow(orders, false).pending.length, 66,
  'A completed-looking order with any outstanding billing task must remain in the Running work window');
assert.ok(splitOrderWorkWindow(orders, false).pending.some(order => order.id === 'BILL'));
const accounting = splitOrderWorkWindow(orders, true);
assert.equal(accounting.pending.length, 66);
assert.ok(accounting.pending.some(order => order.id === 'BILL'));
assert.ok(accounting.history.some(order => order.id === 'CANCEL'));
const revised = { id: 'OD1200011226_001', factoryStage: 'in_production', orderStatus: 'running',
  piRequired: true, piRevisions: [{ createdAt: '2026-12-03T10:00:00Z' }] };
assert.equal(matchesAccountingOrderHistory(revised, 'pi_revisions', '2026-12'), true);
assert.equal(matchesAccountingOrderHistory(revised, 'pi_revisions', '2026-11'), false);
const blockedRevision = {
  revision: 1, updatedAt: '2026-12-22T00:00:00.000Z', originalStage: 'completed',
  lines: [{ id: 'line-1', label: 'Panel', unit: 'Pcs', required: 12, ready: 0, issued: 0,
    previousOrdered: 10, ordered: 12, production: false, processedFloor: 0 }],
  batches: [], needsRequest: true, returnRequired: false, skd: false
};
assert.equal(isAccountingBillingPending({
  id: 'REV-BILL', factoryStage: 'completed', orderStatus: 'completed',
  billingStatus: 'BILLING_COMPLETED', invoiceNumber: 'INV-REV', quantityRevision: blockedRevision
}), true, 'A master revision blocker must keep a completed-stage order in Billing Pending');
assert.equal(isAccountingFinishedStockChangePending({
  id: 'MIXED-REV-MASTER', factoryDivision: 'MIXED', mixedPartOrderIds: { A: 'PART-A', B: 'PART-B' },
  quantityRevisionParts: [{ id: 'PART-A', mixedParentOrderId: 'MIXED-REV-MASTER', mixedPartCode: 'A', quantityRevision: blockedRevision }]
}), true, 'The mixed master must carry the aggregate revision blocker');
assert.equal(isAccountingFinishedStockChangePending({
  id: 'PART-A', mixedParentOrderId: 'MIXED-REV-MASTER', mixedPartCode: 'A',
  finishedStockChangeRequest: { status: 'PENDING' }
}), false, 'A mixed part must not create a duplicate stock-change queue row');
assert.equal(isAccountingBillingPending({
  id: 'MIXED-REV-BILL', factoryStage: 'completed', orderStatus: 'completed',
  billingStatus: 'BILLING_COMPLETED', invoiceNumber: 'INV-MIX',
  quantityRevisionParts: [{ id: 'part-A', mixedPartCode: 'A', quantityRevision: blockedRevision }]
}), true, 'A mixed-line part revision blocker must keep its master order in Billing Pending');
const billed = { id: 'OD1200011226_002', factoryStage: 'completed', orderStatus: 'completed',
  billingStatus: 'BILLING_COMPLETED', invoiceNumber: 'INV-1' };
assert.equal(matchesAccountingOrderHistory(billed, 'billing_history', '2026-12'), true);
assert.equal(matchesAccountingOrderHistory(billed, 'delivery_with_bill', '2026-12'), true);
assert.equal(matchesAccountingOrderHistory(billed, 'billing_history', '2026-11'), false);
console.log('Complete pending queues and 20-record history pages passed.');
