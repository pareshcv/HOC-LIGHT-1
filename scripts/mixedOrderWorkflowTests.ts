import assert from 'node:assert/strict';
import { canDispatchMixedOrder, projectMixedOrderWorkflow } from '../src/utils/mixedOrderWorkflow';
import {
  isAccountingBillingPending,
  isAccountingOrderPiPending,
  isAccountingStockJournalPending
} from '../src/utils/accountingOrderQueuePredicates';
import { stripMatchingSupplyTypePrefix } from '../src/utils/universalOrderItemUtils';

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
  billingStatus: 'BILLING_PENDING', materialStatus: 'FULL_ISSUED', materialIssuedQty: 5,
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
assert.equal(partA.stockJournalStatus, 'NOT_APPLICABLE', 'raw SKD Part A never has a finished Stock Journal');
assert.equal(partA.stockJournalQuantity, 0, 'raw SKD Part A has no Stock Journal quantity');
assert.equal(partB.stockJournalStatus, 'PENDING', 'an issued Part B is restored to the Stock Journal queue when its JV status is missing');
assert.equal(partB.stockJournalQuantity, 5, 'Part B Stock Journal quantity matches the actual Store Keeper issue');
assert.equal(parent.stockJournalQuantity, 5, 'the parent reflects the Part B issue quantity, not Part A plus Part B');
assert.equal(canDispatchMixedOrder(parent, partA, partB), false, 'shared dispatch waits for the second packing confirmation');
assert.equal(isAccountingStockJournalPending(partB), true, 'Part B remains visible to the Accounting stock journal queue');
assert.equal(isAccountingStockJournalPending(partA), false, 'Part A raw SKD never creates a Stock Journal queue row');
assert.equal(isAccountingStockJournalPending(parent), false, 'the Mixed parent cannot duplicate Part B in Stock Journal');
assert.equal(isAccountingBillingPending(partB), false, 'part rows cannot create duplicate billing queue entries');
assert.equal(isAccountingOrderPiPending(partB), false, 'part rows cannot create duplicate PI queue entries');
assert.equal(stripMatchingSupplyTypePrefix('Finish Driver 8-12W 300MA LPF', 'Driver'), 'Finish Driver 8-12W 300MA LPF', 'History keeps Finish Driver when Driver is the actual supply type');
assert.equal(stripMatchingSupplyTypePrefix('Bare Driver 8-12W 300MA LPF', 'Driver'), 'Bare Driver 8-12W 300MA LPF', 'History keeps Bare Driver when Driver is the actual supply type');

partB.mixedPackingReady = true;
projectMixedOrderWorkflow([parent, partA, partB]);
assert.equal(parent.mixedPackingReady, true);
assert.equal(canDispatchMixedOrder(parent, partA, partB), true, 'shared dispatch opens after both packing confirmations even when accounting is pending');
assert.equal(isAccountingStockJournalPending(partB), true, 'pending Stock JV remains in Accounting after operational dispatch becomes available');

console.log('Mixed Line workflow regression checks passed.');
