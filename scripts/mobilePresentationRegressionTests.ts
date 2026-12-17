import assert from 'node:assert/strict';
import { isCustomerOrderArchive } from '../src/utils/customerOrderArchive';
import { reconcileOrderQuantity, createRevisionBatch, issueRevisionBatch, revisionIssueQuantities } from '../src/utils/orderQuantityRevision';

assert.equal(isCustomerOrderArchive({ orderStatus: 'completed', factoryStage: 'in_production', storeCompleted: true }), false);
assert.equal(isCustomerOrderArchive({ orderStatus: 'dispatched', factoryStage: 'packing', materialAcceptedByFactory: true }), false);
assert.equal(isCustomerOrderArchive({ orderStatus: 'completed', factoryStage: 'completed' }), true);
assert.equal(isCustomerOrderArchive({ orderStatus: 'dispatched', factoryStage: 'dispatched' }), true);
assert.equal(isCustomerOrderArchive({ orderStatus: 'cancelled', factoryStage: 'in_production' }), true);
assert.equal(isCustomerOrderArchive({ cancellationStatus: 'APPROVED', factoryStage: 'packing' }), true);
assert.equal(isCustomerOrderArchive({ orderStatus: 'completed', quantityRevision: { needsRequest: true, lines: [], batches: [] } }), false);

const before = { factoryStage: 'in_production', items: [
  { id: 'a', modelNumber: 'Driver', quantity: 10, issuedQuantity: 10, requiresProduction: true },
  { id: 'b', modelNumber: 'Cable', quantity: 5, issuedQuantity: 5, requiresProduction: true }
] };
const after = structuredClone(before);
after.items[0].quantity = 12;
const at = '2026-12-17T00:00:00.000Z';
const revision = reconcileOrderQuantity(after, before, at)!;
const batch = createRevisionBatch(revision, 'batch', 'Factory', at)!;
assert.deepEqual(batch.lines.map(line => line.id), ['a']);
const quantities = revisionIssueQuantities(batch, { a: '2', b: '0' });
assert.deepEqual(quantities, { a: 2 });
assert.ok(issueRevisionBatch(revision, batch.id, { a: 3 }, 'Store', at, false, ['photo']));
assert.equal(issueRevisionBatch(revision, batch.id, quantities, 'Store', at, false, ['photo']), undefined);
console.log('Mobile presentation regression tests passed');
