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
  piRequired: true, piStatus: 'PI_APPROVED', billingStatus: 'BILLING_PENDING',
  items: [
    { id: 'source-a', quantity: 10, workflowDivision: 'RAW_MATERIAL' },
    { id: 'source-b', quantity: 10, workflowDivision: 'PRODUCTION_LINE' }
  ]
};
const partA: any = {
  id: 'MIX-1__PART_A', mixedParentOrderId: 'MIX-1', mixedPartCode: 'A',
  factoryDivision: 'RAW_MATERIAL', factoryStage: 'dispatch', mixedPackingReady: true,
  billingStatus: 'BILLING_PENDING', orderSource: 'DIRECT_SKD',
  items: [{ id: 'mixed-A-a', mixedSourceItemId: 'source-a', quantity: 10, issuedQuantity: 5 }]
};
const partB: any = {
  id: 'MIX-1__PART_B', mixedParentOrderId: 'MIX-1', mixedPartCode: 'B',
  factoryDivision: 'PRODUCTION_LINE', factoryStage: 'packing', mixedPackingReady: false,
  billingStatus: 'BILLING_PENDING', materialStatus: 'FULL_ISSUED', stockJournalStatus: 'PENDING',
  items: [{ id: 'mixed-B-b', mixedSourceItemId: 'source-b', quantity: 10, readyStockQty: 2, issuedQuantity: 5 }]
};

projectMixedOrderWorkflow([parent, partA, partB]);
assert.equal(parent.factoryAcceptanceStatus, 'FULL_ACCEPTED');
assert.equal(partA.factoryAcceptanceStatus, 'FULL_ACCEPTED');
assert.equal(partB.factoryAcceptanceStatus, 'FULL_ACCEPTED');
assert.equal(parent.mixedPartBilling.A, true);
assert.equal(parent.mixedPartBilling.B, true);
assert.equal(parent.mixedBillingReady, true);
assert.equal(parent.stockJournalStatus, 'PENDING');
assert.equal(parent.items[0].mixedPartCode, 'A');
assert.equal(parent.items[0].readyStockQty, 0);
assert.equal(parent.items[0].issuedQuantity, 5, 'Part A billing uses the Store Keeper issued quantity');
assert.equal(parent.items[1].mixedPartCode, 'B');
assert.equal(parent.items[1].readyStockQty, 2, 'Part B keeps its ready finished-stock quantity');
assert.equal(parent.items[1].issuedQuantity, 5, 'Part B billing uses the actual material issue');
assert.equal(parent.totalDeliverableQty, 12, 'the parent billing total combines Part A issue and Part B ready plus issue');
assert.equal(canDispatchMixedOrder(parent, partA, partB), false, 'shared dispatch waits for the second packing confirmation');
assert.equal(isAccountingStockJournalPending(partB), true, 'Part B remains visible to the Accounting stock journal queue');
assert.equal(isAccountingStockJournalPending(partA), false, 'Part A raw SKD never creates a Stock Journal queue row');
assert.equal(isAccountingStockJournalPending(parent), false, 'the Mixed parent cannot duplicate Part B in Stock Journal');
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
