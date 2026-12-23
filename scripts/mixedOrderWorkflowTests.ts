import assert from 'node:assert/strict';
import { isReadyForMixedPacking, canDispatchMixedOrder, getMixedBillingReadiness, isMixedPipelineScopeOrder, getMixedLineParentId, getMixedLinePartCode, isMixedLineParent, projectMixedOrderWorkflow, selectMixedOrderMasters, matchesOrderAssignee } from '../src/utils/mixedOrderWorkflow';
import {
  isAccountingBillingPending,
  isAccountingOrderPiPending,
  isAccountingStockJournalPending, isAccountingMixedStockQueuePart
} from '../src/utils/accountingOrderQueuePredicates';
import { stripMatchingSupplyTypePrefix } from '../src/utils/universalOrderItemUtils';
import { getDisplayOrderReference, matchesDisplayOrderReference } from '../src/utils/orderRouteBadge';
import { buildOrderEditReviewRows, getOrderEditReviewRecipients, normalizeOrderReviewSpecification } from '../src/utils/orderEditReview';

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
assert.equal(parent.mixedPartBilling.B, false);
assert.equal(parent.mixedBillingReady, false, 'final billing waits for both parts to reach dispatch');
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
assert.equal(isAccountingMixedStockQueuePart(partB), true, 'Accounting receives the issued production child');
assert.equal(isAccountingMixedStockQueuePart(partA), false, 'Accounting excludes the raw child');
assert.equal(isAccountingMixedStockQueuePart(parent), false, 'Accounting excludes the master from the JV queue');
assert.equal(isAccountingBillingPending(partB), false, 'part rows cannot create duplicate billing queue entries');
assert.equal(isAccountingOrderPiPending(partB), false, 'part rows cannot create duplicate PI queue entries');
assert.equal(stripMatchingSupplyTypePrefix('Finish Driver 8-12W 300MA LPF', 'Driver'), 'Finish Driver 8-12W 300MA LPF', 'History keeps Finish Driver when Driver is the actual supply type');
assert.equal(stripMatchingSupplyTypePrefix('Bare Driver 8-12W 300MA LPF', 'Driver'), 'Bare Driver 8-12W 300MA LPF', 'History keeps Bare Driver when Driver is the actual supply type');

partB.mixedPackingReady = true;
projectMixedOrderWorkflow([parent, partA, partB]);
assert.equal(parent.mixedPackingReady, true);
assert.equal(canDispatchMixedOrder(parent, partA, partB), true, 'shared dispatch opens after both packing confirmations even when accounting is pending');
assert.equal(parent.mixedBillingReady, true);
assert.equal(isAccountingStockJournalPending(partB), true, 'pending Stock JV remains in Accounting after operational dispatch becomes available');

const legacyParent: any = {
  id: 'OD-LEGACY-611', factoryDivision: 'PRODUCTION_LINE', orderStatus: 'processing',
  items: [{ id: 'legacy-a', quantity: 10 }, { id: 'legacy-b', quantity: 10 }]
};
const legacyPartA: any = {
  id: 'OD-LEGACY-611__PART_A', factoryDivision: 'RAW_MATERIAL', factoryStage: 'dispatch',
  items: [{ id: 'legacy-child-a', quantity: 10, issuedQuantity: 10 }]
};
const legacyPartB: any = {
  id: 'OD-LEGACY-611__PART_B', factoryDivision: 'PRODUCTION_LINE', factoryStage: 'dispatch',
  stockJournalStatus: 'PENDING', materialIssuedQty: 10,
  items: [{ id: 'legacy-child-b', quantity: 10, issuedQuantity: 10 }]
};
assert.equal(getMixedLinePartCode(legacyPartA), 'A', 'legacy child suffix identifies Part A when explicit metadata was not saved');
assert.equal(getMixedLineParentId(legacyPartB), 'OD-LEGACY-611', 'legacy child suffix resolves its master order id');
projectMixedOrderWorkflow([legacyParent, legacyPartA, legacyPartB]);
assert.equal(isMixedLineParent(legacyParent), true, 'legacy parent is recovered from Part A/Part B child IDs');
assert.equal(legacyParent.factoryDivision, 'MIXED', 'legacy master history receives the Mixed Line route');
assert.equal(legacyParent.mixedPartOrderIds.A, legacyPartA.id);
assert.equal(legacyParent.mixedPartOrderIds.B, legacyPartB.id);
assert.equal(isAccountingStockJournalPending(legacyPartB), true, 'legacy Part B remains eligible for Accounting Stock Journal');
assert.equal(isAccountingStockJournalPending(legacyPartA), false, 'legacy Part A remains excluded from finished Stock Journal');

assert.equal(getMixedBillingReadiness(legacyPartA, legacyPartB).ready, true, 'dispatch-stage parts can be billed without legacy packing flags');
assert.equal(canDispatchMixedOrder(legacyParent, legacyPartA, legacyPartB), true);
assert.equal(getMixedBillingReadiness(legacyPartA, { factoryStage: 'qc_inspection' }).message, 'Part B is still required before final billing.');
assert.equal(getMixedBillingReadiness({ factoryStage: 'material_skd' }, legacyPartB).message, 'Part A is still required before final billing.');
assert.equal(isMixedPipelineScopeOrder(legacyPartA, 'store'), true);
assert.equal(isMixedPipelineScopeOrder(legacyPartB, 'production'), true);
assert.equal(isMixedPipelineScopeOrder(legacyParent, 'store'), false);
const cancelledFamily = structuredClone([legacyParent, legacyPartA, legacyPartB]);
cancelledFamily[0].orderStatus = 'cancelled';
cancelledFamily[0].cancellationStatus = 'APPROVED';
projectMixedOrderWorkflow(cancelledFamily);
assert.equal(cancelledFamily[1].factoryStage, 'cancelled');
assert.equal(cancelledFamily[2].factoryStage, 'cancelled');
assert.equal(getMixedBillingReadiness(cancelledFamily[1], cancelledFamily[2]).ready, false);
assert.equal(canDispatchMixedOrder(cancelledFamily[0], cancelledFamily[1], cancelledFamily[2]), false);

const reviewBefore = { id: 'review', factoryDivision: 'MIXED', items: [{ id: 'a', quantity: 1 }, { id: 'b', quantity: 2 }] };
const reviewAfter = { ...reviewBefore, items: [{ id: 'a', quantity: 3 }, { id: 'b', quantity: 2 }] };
const reviewParts = [
  { mixedPartCode: 'A', responsibleMemberId: 'member-1', items: [{ mixedSourceItemId: 'a' }] },
  { mixedPartCode: 'B', responsibleMemberId: 'member-2', items: [{ mixedSourceItemId: 'b' }] }
];
const reviewMembers = [
  { id: '1', role: 'STORE_KEEPER_WAREHOUSE' }, { id: '2', role: 'PRODUCTION_TEAM' },
  { id: '3', role: 'FACTORY_MANAGER' }
];
assert.equal(buildOrderEditReviewRows(reviewBefore, reviewAfter, false, reviewParts)[0].division, 'RAW_MATERIAL');
assert.deepEqual(getOrderEditReviewRecipients(reviewMembers, reviewBefore, reviewAfter, reviewParts).map(member => member.id).sort(), ['1', '3']);

const repeatedSpec = 'Finish · 205 3W G.BK 3K · Custom · Finish · 205 3W G.BK 3K';
assert.equal(normalizeOrderReviewSpecification(repeatedSpec, 'Finish'), '205 3W G.BK 3K');
const repeatedBefore = { items: [{ id: 'row', supplyType: 'Finish', orderLine: repeatedSpec, quantity: 5, unit: 'Pcs' }] };
const repeatedAfter = { items: [{ ...repeatedBefore.items[0], quantity: 10 }] };
const repeatedRows = buildOrderEditReviewRows(repeatedBefore, repeatedAfter);
assert.equal(repeatedRows.length, 1);
assert.equal(repeatedRows[0].oldLine?.specification, '205 3W G.BK 3K');
assert.equal(repeatedRows[0].newLine?.specification, '205 3W G.BK 3K');
assert.equal(repeatedRows[0].oldLine?.quantity, '5');
assert.equal(repeatedRows[0].newLine?.quantity, '10');
assert.equal(normalizeOrderReviewSpecification('Finish Driver · 12W', 'Driver'), 'Finish Driver · 12W');

console.log('Mixed Line workflow regression checks passed.');

assert.equal(isReadyForMixedPacking({ factoryStage: 'qc_inspection' }), false);
assert.equal(isReadyForMixedPacking({ factoryStage: 'packing' }), true);
assert.equal(isReadyForMixedPacking({ factoryStage: 'material_issued' }), false);
assert.equal(partA.mixedCounterpartReadyForPacking, true);
assert.equal(parent.mixedPartStatuses?.A?.factoryStage, partA.factoryStage);
assert.equal(parent.mixedPartStatuses?.B?.factoryStage, partB.factoryStage);

const waitingB = { ...partB, factoryStage: 'qc_inspection', mixedPackingReady: false, billingStatus: 'BILLING_PENDING' };
const waitingParent = structuredClone(parent);
projectMixedOrderWorkflow([waitingParent, structuredClone(partA), waitingB]);
assert.equal(waitingParent.mixedBillingReady, false, 'billing remains locked until Part B clears QC');

assert.deepEqual(selectMixedOrderMasters([partA, partB, parent, parent]).map(order => order.id), ['MIX-1'], 'planning counts a mixed master only once');
assert.deepEqual(selectMixedOrderMasters([legacyPartA]).map(order => order.id), ['OD-LEGACY-611__PART_A'], 'orphan tasks remain visible');
assert.equal(parent.mixedPartStatuses.A.factoryStage, partA.factoryStage);
assert.equal(parent.mixedPartStatuses.B.factoryStage, partB.factoryStage);

assert.equal(matchesOrderAssignee('member-123', { id: '123', memberId: 'EMP-1' }), true);
assert.equal(matchesOrderAssignee('EMP-1', { id: '123', memberId: 'EMP-1' }), true);
assert.equal(matchesOrderAssignee('member-456', { id: '123', memberId: 'EMP-1' }), false);
assert.equal(matchesOrderAssignee('123', { id: '456' }, { userId: '456' }), false);

import { withApprovedInquiryPi } from '../src/utils/inquiryPiHistory';
import { sanitizeCustomerOrderNestedFinancials } from '../server/customerOrderSanitizer';
import { getApprovedPi } from '../src/utils/accountingProvenance';

const inquiryOrder = {
  id: 'order-1', piStatus: 'PI_PENDING',
  sourceInquiryPiHistory: [
    { id: 'approved', status: 'VERIFIED', fileUrl: '/approved.pdf', issuedAt: '2026-12-01', verifiedAt: '2026-12-02', paymentBreakdown: { paymentMode: 'cash' } },
    { id: 'draft', status: 'GENERATED', fileUrl: '/draft.pdf', issuedAt: '2026-12-03' }
  ]
};
const carried = withApprovedInquiryPi(inquiryOrder);
assert.equal(carried.piStatus, 'PI_APPROVED');
assert.equal(getApprovedPi(carried)?.piFileUrl, '/approved.pdf');
assert.equal((carried as any).currentApprovedPi.paymentBreakdown.paymentMode, 'cash');
assert.equal(withApprovedInquiryPi({ ...inquiryOrder, piStatus: 'PI_VERIFICATION_PENDING' }).piStatus, 'PI_VERIFICATION_PENDING');
const newer = { ...inquiryOrder, currentApprovedPi: { piFileUrl: '/newer.pdf' } };
assert.equal(withApprovedInquiryPi(newer).currentApprovedPi.piFileUrl, '/newer.pdf');

const privateOrder = {
  items: [{ modelNumber: 'A', quotedPrice: '123' }],
  currentApprovedPi: { piFileUrl: '/private.pdf', snapshot: { lines: [{ unitPrice: 123 }] } },
  orderAuditTrail: [
    { stage: 'PRICE_UPDATED', description: 'Quoted price changed from 123 to 456' },
    { stage: 'MATERIAL_ISSUED', description: 'Material issued' }
  ]
};
const operational = sanitizeCustomerOrderNestedFinancials(privateOrder);
assert.equal('quotedPrice' in operational.items[0], false);
assert.equal('currentApprovedPi' in operational, false);
assert.equal(operational.orderAuditTrail.length, 1);
assert.equal(sanitizeCustomerOrderNestedFinancials(privateOrder, { includeQuotedPrice: true }).items[0].quotedPrice, '123');


const regularSkd = { id: 'OD-SKD-1', factoryDivision: 'RAW_MATERIAL', orderSource: 'DIRECT_SKD' };
const regularProduction = { id: 'OD-PROD-1', factoryDivision: 'PRODUCTION_LINE', orderSource: 'PRODUCTION' };
const mixedA = { id: 'OD-MIX-1__PART_A', masterOrderId: 'OD-MIX-1', mixedParentOrderId: 'OD-MIX-1', mixedPartCode: 'A', factoryDivision: 'RAW_MATERIAL' };
const mixedB = { id: 'OD-MIX-1__PART_B', masterOrderId: 'OD-MIX-1', mixedParentOrderId: 'OD-MIX-1', mixedPartCode: 'B', factoryDivision: 'PRODUCTION_LINE' };
assert.equal(getDisplayOrderReference(regularSkd), 'OD-SKD-1', 'regular SKD must not receive a mixed suffix');
assert.equal(getDisplayOrderReference(regularProduction), 'OD-PROD-1', 'regular Production must not receive a mixed suffix');
assert.equal(getDisplayOrderReference(mixedA), 'OD-MIX-1-A');
assert.equal(getDisplayOrderReference(mixedB), 'OD-MIX-1-B');
assert.equal(getDisplayOrderReference({ ...mixedA, id: 'OD-MIX-1-A' }), 'OD-MIX-1-A', 'existing part suffix must not duplicate');
assert.equal(getDisplayOrderReference({ ...mixedB, id: 'OD-MIX-1-B' }), 'OD-MIX-1-B', 'existing part suffix must not duplicate');
assert.equal(matchesDisplayOrderReference(mixedA, 'OD-MIX-1'), true);
assert.equal(matchesDisplayOrderReference(mixedA, 'OD-MIX-1-A'), true);
assert.equal(matchesDisplayOrderReference(mixedB, 'OD-MIX-1-B'), true);
assert.equal(matchesDisplayOrderReference(regularSkd, 'OD-SKD-1-A'), false, 'a part suffix must not match a regular SKD order');

const mixedMaster = { id: 'OD-MIX-1', factoryDivision: 'MIXED', mixedPartOrderIds: { A: 'OD-MIX-1__PART_A', B: 'OD-MIX-1__PART_B' } };
assert.equal(matchesDisplayOrderReference(mixedMaster, 'OD-MIX-1-A'), true, 'Part A search resolves to its mixed master');
assert.equal(matchesDisplayOrderReference(mixedMaster, 'OD-MIX-1-B'), true, 'Part B search resolves to its mixed master');
