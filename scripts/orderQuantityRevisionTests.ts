import assert from 'node:assert/strict';
import { reconcileOrderQuantity, createRevisionBatch, issueRevisionBatch, advanceRevisionBatch,
  revisionBillingBlocked, getRevisionSummary, isQuantityRevisionBillable, returnableMaterial, pendingFinishedReceipt, confirmFinishedReceipt, confirmCustomerDispatch } from '../src/utils/orderQuantityRevision';

const at = '2026-12-17T00:00:00.000Z';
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
console.log('Order quantity revision tests passed.');
