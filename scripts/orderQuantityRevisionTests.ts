import assert from 'node:assert/strict';
import { reconcileOrderQuantity, createRevisionBatch, issueRevisionBatch, advanceRevisionBatch,
  revisionBillingBlocked, getRevisionSummary, isQuantityRevisionBillable, returnableMaterial, pendingFinishedReceipt, confirmFinishedReceipt, confirmCustomerDispatch, refreshRevisionPhysicalFacts, applyMaterialReturnToRevision, getQuantityChangeBlockReason, customerAllocationTotal } from '../src/utils/orderQuantityRevision';
import { calculateItemQuantities, calculatePipelineItemQuantities } from '../src/utils/orderQuantityUtils';
import { canPerformQuantityRevisionAction, getQuantityRevisionVisibility } from '../shared/erp/orderQuantityRevisionAccess';

const legacyRevisionWithoutArrays: any = {
  revision: 1, originalStage: 'completed', updatedAt: '2026-12-17T00:00:00.000Z',
  needsRequest: false, returnRequired: false, skd: false
};
assert.doesNotThrow(() => getRevisionSummary(legacyRevisionWithoutArrays), 'Legacy revision summaries tolerate absent lines and batches');
assert.doesNotThrow(() => revisionBillingBlocked(legacyRevisionWithoutArrays), 'Legacy revision billing checks tolerate absent batches');
assert.equal(isQuantityRevisionBillable({ quantityRevision: legacyRevisionWithoutArrays }), false,
  'A revision with no physical line ledger must never be considered billable');
assert.equal(getQuantityRevisionVisibility(legacyRevisionWithoutArrays, 'accounting').visible, false,
  'Legacy records without a real blocker do not create a phantom action panel');

const at = '2026-12-17T00:00:00.000Z';
{
  const before = { factoryStage: 'material_requested', materialStatus: 'REQUESTED', items: [
    { id: 'a', quantity: 200, readyStockQty: 0, issuedQuantity: 0, requiresProduction: true },
    { id: 'b', quantity: 50, readyStockQty: 0, issuedQuantity: 0, requiresProduction: true },
    { id: 'c', quantity: 8, readyStockQty: 0, issuedQuantity: 0, requiresProduction: true }
  ] };
  const after = structuredClone(before);
  after.items[0].quantity = 215; after.items[1].quantity = 35;
  const r = reconcileOrderQuantity(after, before, at)!;
  assert.equal(r.legacyRequestReview, true);
  assert.equal(revisionBillingBlocked(r), true);
  const batch = createRevisionBatch(r, 'updated', 'Production', at)!;
  assert.deepEqual(batch.lines.map(l => l.quantity), [215, 35, 8]);
  assert.equal(r.legacyRequestReview, false);
}
{
  const before = { factoryStage: 'material_requested', materialStatus: 'REQUESTED', items: [
    { id: 'a', quantity: 3, readyStockQty: 2, issuedQuantity: 0, requiresProduction: true }
  ] };
  const after = structuredClone(before); after.items[0].quantity = 2;
  const r = reconcileOrderQuantity(after, before, at)!;
  assert.equal(r.needsRequest, true);
  assert.equal(createRevisionBatch(r, 'cancel', 'Production', at), undefined);
  assert.equal(revisionBillingBlocked(r), false);
  const item = { quantity: 2, readyStockQty: 2, issuedQuantity: 1, customerAllocatedQuantity: 2 };
  assert.equal(calculateItemQuantities(item).deliverableQty, 2);
  assert.equal(calculatePipelineItemQuantities(item, false, true).deliverableQty, 2);
  const existing = reconcileOrderQuantity(after, after, at, true)!;
  assert.equal(existing.legacyRequestReview, true);
  assert.equal(existing.lines[0].required, 0);
  assert.equal(createRevisionBatch(existing, 'legacy-cancel', 'Production', at), undefined);
  assert.equal(revisionBillingBlocked(existing), false);
}
function fixture(stage: string, issued: number, skd = false) {
  return { id: 'order-1', factoryStage: stage, factoryDivision: skd ? 'RAW_MATERIAL' : 'PRODUCTION_LINE',
    materialIssuedQty: issued, items: [{ id: 'row-1', modelNumber: '205', quantity: 100, unit: 'Pcs',
      issuedQuantity: issued, requiresProduction: !skd, readyStockQty: 0 }] };
}
function revise(before: ReturnType<typeof fixture>, quantity: number) {
  const after = structuredClone(before);
  after.items[0].quantity = quantity;
  const revision = reconcileOrderQuantity(after, before, at)!;
  assert.ok(revision);
  return { after, revision };
}
{
  const { revision: r } = revise(fixture('material_requested', 0), 150);
  assert.equal(r.needsRequest, true);
  const b = createRevisionBatch(r, 'b1', 'Production', at)!;
  assert.equal(b.lines[0].quantity, 150);
  assert.equal(b.managedByPipeline, true);
  assert.ok(issueRevisionBatch(r, b.id, { 'row-1': 151 }, 'Store', at, false, ['photo']));
  assert.equal(r.lines[0].issued, 0);
  assert.equal(issueRevisionBatch(r, b.id, { 'row-1': 60 }, 'Store', at, false, ['photo']), undefined);
  assert.equal(getRevisionSummary(r).pending, 90);
  assert.equal(issueRevisionBatch(r, b.id, { 'row-1': 90 }, 'Store', at, false, ['photo']), undefined);
  assert.ok(issueRevisionBatch(r, b.id, { 'row-1': 90 }, 'Store', at, false, ['photo']));
  assert.equal(revisionBillingBlocked(r), false);
}
{
  const { revision: r } = revise(fixture('dispatch', 100), 150);
  const b = createRevisionBatch(r, 'b2', 'Production', at)!;
  assert.equal(b.lines[0].quantity, 50);
  assert.equal(b.managedByPipeline, false);
  assert.equal(issueRevisionBatch(r, b.id, { 'row-1': 50 }, 'Store', at, false, ['photo']), undefined);
  for (const step of ['PRODUCTION', 'QC', 'PACKING', 'DISPATCH'] as const) {
    assert.equal(revisionBillingBlocked(r), true);
    if (step === 'PACKING') assert.ok(advanceRevisionBatch(r, b.id, step, 'Staff', at, false, []));
    assert.equal(advanceRevisionBatch(r, b.id, step, 'Staff', at, false, ['photo']), undefined);
  }
  assert.equal(r.lines[0].issued, 150);
  assert.equal(revisionBillingBlocked(r), false);
  assert.equal(isQuantityRevisionBillable({ factoryStage: 'dispatch', quantityRevision: r }), false);
  confirmCustomerDispatch(r);
  assert.equal(isQuantityRevisionBillable({ factoryStage: 'dispatch', quantityRevision: r }), true);
  const blockedMixedPart = structuredClone(r);
  blockedMixedPart.needsRequest = true;
  assert.equal(isQuantityRevisionBillable({
    factoryStage: 'completed',
    quantityRevision: r,
    quantityRevisionParts: [{ id: 'PART-A', mixedPartCode: 'A', quantityRevision: blockedMixedPart }]
  }), false, 'A pending Mixed Line part revision must block master billability');
  assert.equal(isQuantityRevisionBillable({
    factoryStage: 'completed',
    quantityRevision: r,
    quantityRevisionParts: []
  }), true, 'A fully reconciled master revision remains billable without pending parts');
}
{
  const { revision: r } = revise(fixture('dispatch', 100, true), 150);
  const b = createRevisionBatch(r, 'skd', 'Store', at)!;
  assert.equal(issueRevisionBatch(r, b.id, { 'row-1': 50 }, 'Store', at, true, ['photo']), undefined);
  assert.equal(b.step, 'PACKING');
}
{
  const { revision: r } = revise(fixture('material_issued', 100), 80);
  assert.equal(r.returnRequired, true);
  assert.equal(createRevisionBatch(r, 'no', 'Store', at), undefined);
  assert.equal(revisionBillingBlocked(r), true);
}
{
  const first = revise(fixture('material_requested', 0), 120);
  const b = createRevisionBatch(first.revision, 'old', 'Production', at)!;
  assert.equal(issueRevisionBatch(first.revision, b.id, { 'row-1': 60 }, 'Store', at, false, ['photo']), undefined);
  first.after.quantityRevision = first.revision;
  first.after.items[0].issuedQuantity = 60;
  const next = structuredClone(first.after); next.items[0].quantity = 150;
  const r = reconcileOrderQuantity(next, first.after, at)!;
  const replacement = createRevisionBatch(r, 'new', 'Production', at)!;
  assert.equal(replacement.lines[0].quantity, 90);
  assert.equal(r.batches[0].lines[0].issued, 60);
  assert.equal(r.batches[0].step, 'DONE');
}
{
  const before = fixture('qc_inspection', 100);
  before.items[0].producedQuantity = 100;
  const { revision: r } = revise(before, 80);
  assert.equal(r.manualReview, undefined);
  assert.equal(r.lines[0].produced, 100);
  assert.equal(returnableMaterial(r.lines[0]), 0);
  assert.equal(pendingFinishedReceipt(r.lines[0]), 0);
  r.lines[0].qcPassed = 100;
  assert.equal(pendingFinishedReceipt(r.lines[0]), 20);
  assert.ok(confirmFinishedReceipt(r, { 'row-1': 20 }, 'receipt', 'Accounting', at, 'JV-1'));
  r.surplusConfirmed = true;
  assert.ok(confirmFinishedReceipt(r, { 'row-1': 21 }, 'receipt', 'Accounting', at, 'JV-1'));
  assert.equal(confirmFinishedReceipt(r, { 'row-1': 20 }, 'receipt', 'Accounting', at, 'JV-1'), undefined);
  assert.equal(pendingFinishedReceipt(r.lines[0]), 0);
  confirmCustomerDispatch(r);
  assert.equal(isQuantityRevisionBillable({ quantityRevision: r }), true);
}
{
  const { revision: r } = revise(fixture('in_production', 100), 80);
  assert.equal(returnableMaterial(r.lines[0]), 20);
  assert.equal(pendingFinishedReceipt(r.lines[0]), 0);
  assert.equal(revisionBillingBlocked(r), true);
}
{
  const before = fixture('completed', 100);
  const { revision: r } = revise(before, 80);
  assert.ok(r.manualReview, 'dispatched goods require a separate return/credit');
}

{
  const untouched = { factoryStage: 'material_requested', materialStatus: 'REQUESTED', items: [
    { id: 'original-line', quantity: 40, readyStockQty: 0, issuedQuantity: 0, requiresProduction: true }
  ] };
  assert.equal(reconcileOrderQuantity(untouched, untouched, at), undefined,
    'An untouched original order must not create a quantity revision.');
  assert.equal(getQuantityRevisionVisibility(undefined, 'production').visible, false,
    'An untouched legacy request must not expose Update Material Request.');
  assert.equal(getQuantityRevisionVisibility(undefined, 'store').showRequestButton, false,
    'Storekeeper must not see a revision action until an order quantity revision exists.');
}
{
  const before = { factoryStage: 'material_requested', materialStatus: 'REQUESTED', items: [
    { id: 'line', quantity: 100, readyStockQty: 0, issuedQuantity: 20, requiresProduction: true }
  ] };
  const after = structuredClone(before); after.items[0].quantity = 120;
  const revision = reconcileOrderQuantity(after, before, at)!;
  const production = getQuantityRevisionVisibility(revision, 'production');
  const store = getQuantityRevisionVisibility(revision, 'store');
  assert.equal(production.visible, true);
  assert.equal(production.showRequestButton, true);
  assert.equal(store.showRequestButton, false,
    'Storekeeper must not update a Production Line material request.');
  assert.equal(store.showWaitingMessage, true);
  assert.equal(canPerformQuantityRevisionAction('PRODUCTION_TEAM', 'request', false), true);
  assert.equal(canPerformQuantityRevisionAction('STORE_KEEPER_WAREHOUSE', 'request', false), false);
}
{
  const before = { factoryStage: 'material_skd', factoryDivision: 'RAW_MATERIAL', items: [
    { id: 'skd-line', quantity: 20, readyStockQty: 0, issuedQuantity: 5, requiresProduction: false }
  ] };
  const after = structuredClone(before); after.items[0].quantity = 24;
  const revision = reconcileOrderQuantity(after, before, at)!;
  assert.equal(getQuantityRevisionVisibility(revision, 'store').showRequestButton, true);
  assert.equal(getQuantityRevisionVisibility(revision, 'production').showRequestButton, false);
  assert.equal(canPerformQuantityRevisionAction('STORE_KEEPER_WAREHOUSE', 'request', true), true);
  assert.equal(canPerformQuantityRevisionAction('PRODUCTION_TEAM', 'request', true), false);
  assert.equal(canPerformQuantityRevisionAction('STORE_KEEPER_WAREHOUSE', 'advance', true, 'PACKING'), true);
  assert.equal(canPerformQuantityRevisionAction('PRODUCTION_TEAM', 'advance', true, 'PACKING'), false);
}
{
  const before = fixture('material_issued', 100);
  const { revision } = revise(before, 80);
  assert.equal(getQuantityRevisionVisibility(revision, 'production').showProposeReturn, true);
  assert.equal(getQuantityRevisionVisibility(revision, 'store').showProposeReturn, false);
  revision.returnProposal = { id: 'return-1', quantities: { 'row-1': 20 }, materials: [], reason: 'Excess material', by: 'Production', at };
  assert.equal(getQuantityRevisionVisibility(revision, 'store').showVerifyReturn, true);
  assert.equal(getQuantityRevisionVisibility(revision, 'accounting').showVerifyReturn, false);
  assert.equal(canPerformQuantityRevisionAction('STORE_KEEPER_WAREHOUSE', 'return', false), true);
}
{
  const before = fixture('qc_inspection', 100);
  before.items[0].producedQuantity = 100;
  const { revision } = revise(before, 80);
  revision.lines[0].qcPassed = 100;
  assert.equal(getQuantityRevisionVisibility(revision, 'production').showVerifySurplus, true);
  assert.equal(getQuantityRevisionVisibility(revision, 'store').showVerifySurplus, false);
  revision.surplusConfirmed = true;
  assert.equal(getQuantityRevisionVisibility(revision, 'accounting').showFinishedReceipt, true);
  assert.equal(getQuantityRevisionVisibility(revision, 'production').showFinishedReceipt, false);
  assert.equal(canPerformQuantityRevisionAction('ACCOUNTING', 'post-finished-receipt', false), true);
  assert.equal(canPerformQuantityRevisionAction('STORE_KEEPER_WAREHOUSE', 'post-finished-receipt', false), false);
}
{
  assert.equal(canPerformQuantityRevisionAction('PRODUCTION_TEAM', 'advance', false, 'PRODUCTION'), true);
  assert.equal(canPerformQuantityRevisionAction('STORE_KEEPER_WAREHOUSE', 'advance', false, 'PRODUCTION'), false);
  assert.equal(canPerformQuantityRevisionAction('STORE_KEEPER_WAREHOUSE', 'advance', false, 'DISPATCH', 'A'), true,
    'Mixed Line shared dispatch handoff belongs to Storekeeper.');
  assert.equal(canPerformQuantityRevisionAction('PRODUCTION_TEAM', 'advance', false, 'DISPATCH', 'A'), false);
  assert.equal(canPerformQuantityRevisionAction('ACCOUNTING', 'issue', false), false);
}

{
  // A partial raw-material return during a revision batch's Production stage must
  // reduce only the unproduced batch balance. Returned units must never be counted
  // as finished output when the Production stage is later completed.
  const first = revise(fixture('dispatch', 100), 150);
  const batch = createRevisionBatch(first.revision, 'production-return', 'Production', at)!;
  assert.equal(batch.lines[0].quantity, 50);
  assert.equal(issueRevisionBatch(first.revision, batch.id, { 'row-1': 50 }, 'Store', at, false, ['photo']), undefined);
  assert.equal(batch.step, 'PRODUCTION');
  first.after.quantityRevision = first.revision;
  first.after.items[0].issuedQuantity = 150;
  first.after.items[0].producedQuantity = 120;
  refreshRevisionPhysicalFacts(first.after, 'PRODUCTION');
  assert.equal(first.revision.lines[0].produced, 120);
  assert.equal(batch.lines[0].produced, 20);

  const reduced = structuredClone(first.after);
  reduced.items[0].quantity = 140;
  const revised = reconcileOrderQuantity(reduced, first.after, at)!;
  assert.equal(returnableMaterial(revised.lines[0]), 10);
  assert.equal(applyMaterialReturnToRevision(revised, { 'row-1': 10 }, 'Production', at, 'Order quantity reduced'), undefined);
  const revisedBatch = revised.batches.find(candidate => candidate.id === batch.id)!;
  assert.equal(revised.lines[0].issued, 140);
  assert.equal(revisedBatch.lines[0].issued, 40);
  assert.equal(revisedBatch.lines[0].produced, 20);
  assert.equal(revisedBatch.events.at(-1)?.step, 'MATERIAL_RETURNED');
  assert.equal(advanceRevisionBatch(revised, batch.id, 'PRODUCTION', 'Production', at, false, []), undefined);
  assert.equal(revised.lines[0].produced, 140,
    'Only the remaining 20 units may be added after 10 unproduced units were returned.');
  assert.equal(revisedBatch.lines[0].produced, 40);
}
{
  // Production/QC stage quantity increases request only the delta not already
  // covered by issued or physically produced material.
  for (const stage of ['in_production', 'qc_inspection']) {
    const before = fixture(stage, 100);
    before.items[0].producedQuantity = 60;
    const { revision } = revise(before, 150);
    assert.equal(revision.needsRequest, true);
    assert.equal(revision.lines[0].produced, 60);
    assert.equal(getRevisionSummary(revision).additional, 50);
    const batch = createRevisionBatch(revision, 'delta-' + stage, 'Production', at)!;
    assert.equal(batch.lines[0].quantity, 50);
    assert.equal(issueRevisionBatch(revision, batch.id, { 'row-1': 50 }, 'Store', at, false, ['photo']), undefined);
    assert.equal(revision.lines[0].issued, 150);
  }
}

{
  const skdBefore = fixture('material_issued', 100, true);
  const { revision: skdRevision } = revise(skdBefore, 80);
  assert.equal(skdRevision.lines[0].production, false);
  assert.equal(returnableMaterial(skdRevision.lines[0]), 20);
  assert.equal(getQuantityRevisionVisibility(skdRevision, 'store').showProposeReturn, true,
    'Direct SKD quantity decreases must use the Storekeeper route.');
}
{
  const housingBefore = fixture('material_issued', 100);
  housingBefore.items[0].requiresProduction = false;
  housingBefore.items[0].supplyType = 'Housing';
  const { revision: housingRevision } = revise(housingBefore, 150);
  assert.equal(housingRevision.lines[0].production, false,
    'Housing is ready-material supply, not Production Line manufactured output.');
  assert.equal(getRevisionSummary(housingRevision).additional, 50);
  const batch = createRevisionBatch(housingRevision, 'housing-delta', 'Production', at)!;
  assert.equal(batch.lines[0].quantity, 50);
}

{
  const fullyProduced = fixture('in_production', 100);
  fullyProduced.items[0].producedQuantity = 100;
  assert.equal(getQuantityChangeBlockReason(fullyProduced, [{ ...fullyProduced.items[0], quantity: 150 }]), undefined,
    'A completed production run may be increased; only the additional material delta is requested.');
  assert.equal(getQuantityChangeBlockReason(fullyProduced, [{ ...fullyProduced.items[0], quantity: 80 }]), undefined,
    'A completed production run may be reduced; excess output is routed to QC and Finished Stock, not raw-material return.');

  const partial = fixture('in_production', 100);
  partial.items[0].producedQuantity = 60;
  assert.equal(getQuantityChangeBlockReason(partial, [{ ...partial.items[0], quantity: 80 }]), undefined,
    'A partial production run may reduce only the unproduced balance.');
  assert.equal(getQuantityChangeBlockReason(partial, [{ ...partial.items[0], quantity: 150 }]), undefined,
    'A partial production run may request material for an increased balance.');
  assert.match(getQuantityChangeBlockReason(partial, [{ ...partial.items[0], quantity: 50 }]) || '',
    /cannot be reduced below the 60 units already produced/i);

  const qcComplete = fixture('qc_inspection', 100);
  assert.equal(getQuantityChangeBlockReason(qcComplete, [{ ...qcComplete.items[0], quantity: 120 }]), undefined,
    'A QC-stage order may increase after the first production batch; only the additional shortage is requested.');
  assert.equal(getQuantityChangeBlockReason(qcComplete, [{ ...qcComplete.items[0], quantity: 50 }]), undefined,
    'A fully produced order may be reduced at QC; excess finished units go through QC surplus and Finished Stock receipt, not raw-material return.');

  const completedSurplus = fixture('qc_inspection', 100);
  completedSurplus.items[0].readyStockQty = 20;
  completedSurplus.items[0].producedQuantity = 80;
  const reducedSurplus = structuredClone(completedSurplus);
  reducedSurplus.items[0].quantity = 50;
  const surplusRevision = reconcileOrderQuantity(reducedSurplus, completedSurplus, at)!;
  assert.equal(surplusRevision.lines[0].required, 30);
  assert.equal(surplusRevision.lines[0].produced, 80);
  assert.equal(pendingFinishedReceipt({ ...surplusRevision.lines[0], qcPassed: 80 }), 50,
    '80 produced less 30 required leaves 50 QC-passed finished units for Finished Stock.');
  assert.equal(customerAllocationTotal(surplusRevision), 50,
    'Only the revised customer quantity is allocated to billing/dispatch; surplus remains warehouse stock.');
  const partialIssue = fixture('material_requested', 60);
  partialIssue.items[0].readyStockQty = 10;
  const partialIssueBefore = structuredClone(partialIssue);
  partialIssueBefore.items[0].quantity = 99;
  const partialIssueRevision = reconcileOrderQuantity(partialIssue, partialIssueBefore, at)!;
  assert.equal(partialIssueRevision.lines[0].required, 90);
  assert.equal(partialIssueRevision.lines[0].issued, 60);
  assert.equal(partialIssueRevision.lines[0].ready, 10);
  assert.equal(customerAllocationTotal(partialIssueRevision), 70,
    'The order summary shows 10 ready plus 60 material-backed production capacity, while final billing remains blocked until actual output and dispatch are confirmed.');
  const partialOutputRevision = structuredClone(partialIssueRevision);
  partialOutputRevision.lines[0].produced = 40;
  assert.equal(customerAllocationTotal(partialOutputRevision), 70,
    'The material-backed order allocation remains 70; actual billing quantity is calculated separately from produced output.');
  partialOutputRevision.lines[0].produced = 60;
  assert.equal(customerAllocationTotal(partialOutputRevision), 70,
    'After all 60 issued units are manufactured, the order allocation remains 10 ready plus 60 issued; the unissued 30 stays pending.');
  confirmCustomerDispatch(partialOutputRevision);
  assert.equal(partialOutputRevision.lines[0].dispatched, 70,
    'Dispatch quantity must use actual production output plus ready stock.');
  assert.equal(getRevisionSummary(partialIssueRevision).additional, 30,
    'Only the 30-unit unissued balance remains to request/issue; it is not counted as manufactured or billable.');
  const shortageBefore = fixture('material_requested', 0);
  shortageBefore.items[0].readyStockQty = 10;
  shortageBefore.items[0].quantity = 99;
  const shortageAfter = structuredClone(shortageBefore);
  shortageAfter.items[0].quantity = 100;
  const shortageRevision = reconcileOrderQuantity(shortageAfter, shortageBefore, at)!;
  const shortageBatch = createRevisionBatch(shortageRevision, 'store-shortage', 'Production', at)!;
  assert.equal(shortageBatch.lines[0].quantity, 90);
  assert.equal(issueRevisionBatch(shortageRevision, shortageBatch.id, { 'row-1': 60 }, 'Store', at, false, ['photo'], true,
    'Only 60 pieces are physically available in the warehouse.'), undefined);
  assert.equal(shortageBatch.shortageConfirmed, true);
  assert.equal(shortageBatch.shortageQuantity, 30);
  assert.equal(shortageBatch.step, 'DONE',
    'An explicitly confirmed stock shortage closes the remaining request and allows the pipeline to proceed with actual issue.');
  assert.equal(getRevisionSummary(shortageRevision).pending, 0);
  assert.equal(getRevisionSummary(shortageRevision).additional, 0);
  assert.equal(getRevisionSummary(shortageRevision).shortage, 30);
  shortageRevision.lines[0].produced = 60;
  shortageAfter.items[0].issuedQuantity = 60;
  shortageAfter.items[0].producedQuantity = 60;
  shortageAfter.quantityRevision = shortageRevision;
  confirmCustomerDispatch(shortageRevision);
  assert.equal(shortageRevision.lines[0].dispatched, 70);
  assert.equal(isQuantityRevisionBillable({ quantityRevision: shortageRevision }), true,
    'A shortage-closed order can bill the 10 ready plus 60 actually produced pieces, without billing the 30 unavailable units.');

  const reopenedOrder = structuredClone(shortageAfter);
  reopenedOrder.items[0].quantity = 120;
  const reopenedShortage = reconcileOrderQuantity(reopenedOrder, shortageAfter, at)!;
  assert.equal(reopenedShortage.batches.find(batch => batch.id === shortageBatch.id)?.shortageConfirmed, false,
    'An order increase must reopen a previously closed material shortage.');
  assert.equal(getRevisionSummary(reopenedShortage).additional, 50,
    'After increasing required manufacturing from 90 to 110 with 60 already issued, request the 50-piece net balance again.');
  const multiShortageBefore = fixture('material_requested', 0);
  multiShortageBefore.items[0].quantity = 99;
  multiShortageBefore.items[0].readyStockQty = 10;
  multiShortageBefore.items.push({ ...multiShortageBefore.items[0], id: 'row-2', modelNumber: '206', productName: 'Second line' });
  const multiShortageAfter = structuredClone(multiShortageBefore);
  multiShortageAfter.items.forEach(item => { item.quantity = 100; });
  const multiShortageRevision = reconcileOrderQuantity(multiShortageAfter, multiShortageBefore, at)!;
  const multiShortageBatch = createRevisionBatch(multiShortageRevision, 'multi-store-shortage', 'Production', at)!;
  assert.equal(issueRevisionBatch(multiShortageRevision, multiShortageBatch.id,
    { 'row-1': 60, 'row-2': 60 }, 'Store', at, false, ['photo'], true,
    'Only 60 pieces per line are physically available.'), undefined);
  multiShortageAfter.items.forEach(item => { item.issuedQuantity = 60; item.producedQuantity = 60; });
  multiShortageAfter.quantityRevision = multiShortageRevision;
  const increaseOneLine = structuredClone(multiShortageAfter);
  increaseOneLine.items[0].quantity = 120;
  const lineSpecificReopen = reconcileOrderQuantity(increaseOneLine, multiShortageAfter, at)!;
  const lineSpecificBatch = lineSpecificReopen.batches.find(batch => batch.id === multiShortageBatch.id)!;
  assert.equal(lineSpecificBatch.lines.find(line => line.id === 'row-1')?.shortageConfirmed, 0);
  assert.equal(lineSpecificBatch.lines.find(line => line.id === 'row-2')?.shortageConfirmed, 30,
    'Increasing one order line must not reopen a different line\'s previously confirmed shortage.');
  assert.equal(getRevisionSummary(lineSpecificReopen).shortage, 30);
  assert.equal(getRevisionSummary(lineSpecificReopen).additional, 50);
  const lineSpecificRequest = createRevisionBatch(lineSpecificReopen, 'line-specific-request', 'Production', at)!;
  assert.deepEqual(lineSpecificRequest.lines.map(line => [line.id, line.quantity]), [['row-1', 50]],
    'A later request must include only the increased line and preserve the other line\'s confirmed shortage.');



  const qcIncrease = fixture('qc_inspection', 50);
  qcIncrease.items[0].quantity = 50;
  qcIncrease.items[0].producedQuantity = 50;
  const increasedAfterQc = structuredClone(qcIncrease);
  increasedAfterQc.items[0].quantity = 100;
  const increaseRevision = reconcileOrderQuantity(increasedAfterQc, qcIncrease, at)!;
  assert.equal(increaseRevision.lines[0].required, 100);
  assert.equal(increaseRevision.lines[0].produced, 50);
  assert.equal(getRevisionSummary(increaseRevision).additional, 50,
    'After QC, a 50 to 100 order increase requests only 50 additional units.');

  const housing = fixture('in_production', 100);
  housing.items[0].requiresProduction = false;
  housing.items[0].supplyType = 'Housing';
  housing.items[0].producedQuantity = 100;
  assert.equal(getQuantityChangeBlockReason(housing, [{ ...housing.items[0], quantity: 80 }]), undefined,
    'Ready-material Housing lines do not inherit Finish production locks.');
}

console.log('Order quantity revision tests passed.');
