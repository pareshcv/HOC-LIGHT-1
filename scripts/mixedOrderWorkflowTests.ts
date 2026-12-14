import assert from 'node:assert/strict';
import { canDispatchMixedOrder, projectMixedOrderWorkflow } from '../src/utils/mixedOrderWorkflow';
import {
  isAccountingBillingPending,
  isAccountingOrderPiPending,
  isAccountingStockJournalPending
} from '../src/utils/accountingOrderQueuePredicates';

const parent: any = {
  id: 'MIX-1', mixedPartOrderIds: { A: 'MIX-1__PART_A', B: 'MIX-1__PART_B' },
  factoryDivision: 'MIXED', factoryAcceptanceStatus: 'PENDING',
  piRequired: true, piStatus: 'PI_APPROVED', billingStatus: 'BILLING_PENDING'
};
const partA: any = {
  id: 'MIX-1__PART_A', mixedParentOrderId: 'MIX-1', mixedPartCode: 'A',
  factoryDivision: 'RAW_MATERIAL', factoryStage: 'dispatch', mixedPackingReady: true,
  billingStatus: 'BILLING_PENDING', orderSource: 'DIRECT_SKD'
};
const partB: any = {
  id: 'MIX-1__PART_B', mixedParentOrderId: 'MIX-1', mixedPartCode: 'B',
  factoryDivision: 'PRODUCTION_LINE', factoryStage: 'packing', mixedPackingReady: false,
  billingStatus: 'BILLING_PENDING', materialStatus: 'FULL_ISSUED', stockJournalStatus: 'PENDING'
};

projectMixedOrderWorkflow([parent, partA, partB]);
assert.equal(parent.factoryAcceptanceStatus, 'FULL_ACCEPTED');
assert.equal(partA.factoryAcceptanceStatus, 'FULL_ACCEPTED');
assert.equal(partB.factoryAcceptanceStatus, 'FULL_ACCEPTED');
assert.equal(parent.mixedPartBilling.A, true);
assert.equal(parent.mixedPartBilling.B, true);
assert.equal(parent.mixedBillingReady, true);
assert.equal(parent.stockJournalStatus, 'PENDING');
assert.equal(canDispatchMixedOrder(parent, partA, partB), false, 'shared dispatch waits for the second packing confirmation');
assert.equal(isAccountingStockJournalPending(partB), true, 'Part B remains visible to the Accounting stock journal queue');
assert.equal(isAccountingBillingPending(partB), false, 'part rows cannot create duplicate billing queue entries');
assert.equal(isAccountingOrderPiPending(partB), false, 'part rows cannot create duplicate PI queue entries');

partB.mixedPackingReady = true;
partB.stockJournalStatus = 'POSTED';
parent.billingStatus = 'BILLING_COMPLETED';
parent.invoiceNumber = 'INV-1';
projectMixedOrderWorkflow([parent, partA, partB]);
assert.equal(parent.mixedPackingReady, true);
assert.equal(canDispatchMixedOrder(parent, partA, partB), true, 'dispatch opens only after both packing confirmations, PI, billing and stock JV clearances');

console.log('Mixed Line workflow regression checks passed.');
