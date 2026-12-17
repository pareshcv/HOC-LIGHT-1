import assert from 'node:assert/strict';
import { reconcileMixedOrderEdits, getMixedHistoryRows, projectMixedItemSpecifications, copyMixedOrderHeader } from '../src/utils/mixedOrderEdits';
import { deduplicateTimelineEvents } from '../src/utils/orderTimeline';
import { projectMixedOrderWorkflow } from '../src/utils/mixedOrderWorkflow';
import { isProductionLineOrder, isDirectSkdOrder } from '../src/utils/orderQueuePredicates';

const parent = { id: 'M', factoryDivision: 'MIXED', items: [
  { id: 'one', modelNumber: 'SKD', quantity: 20, workflowDivision: 'RAW_MATERIAL' },
  { id: 'thirteen', modelNumber: 'NEW MODEL', quantity: 15, quotedPrice: '42', workflowDivision: 'PRODUCTION_LINE' }
] };
const children = [
  { id: 'M__PART_A', mixedParentOrderId: 'M', mixedPartCode: 'A', factoryDivision: 'MIXED', items: [{ id: 'a', mixedSourceItemId: 'one', quantity: 20, issuedQuantity: 4 }] },
  { id: 'M__PART_B', mixedParentOrderId: 'M', mixedPartCode: 'B', factoryDivision: 'MIXED', items: [{ id: 'b', mixedSourceItemId: 'thirteen', modelNumber: 'OLD MODEL', quantity: 10, readyStockQty: 3 }] }
];
const rows = getMixedHistoryRows(parent, children);
assert.equal(rows[1].item.modelNumber, 'NEW MODEL');
assert.equal(rows[1].item.quantity, 15);
assert.equal(rows[1].item.quotedPrice, '42');
assert.equal(rows[1].item.readyStockQty, 3);
const result = reconcileMixedOrderEdits(structuredClone(parent), children, parent);
assert.equal(result.error, undefined);
assert.equal(result.children[1].items[0].quantity, 15);
assert.equal(result.children[0].items[0].issuedQuantity, 4);
assert.equal(children[1].items[0].quantity, 10, 'input remains unchanged');
const tooSmall = structuredClone(parent);
tooSmall.items[0].quantity = 2;
const reduced = reconcileMixedOrderEdits(tooSmall, children, parent);
assert.equal(reduced.error, undefined);
assert.equal(reduced.children[0].items[0].issuedQuantity, 4, 'issued history is retained for return reconciliation');
const newLine = structuredClone(parent) as any;
newLine.items.push({ id: 'new', quantity: 5 });
assert.ok(reconcileMixedOrderEdits(newLine, children, parent).error);
newLine.items[2].workflowDivision = 'RAW_MATERIAL';
assert.equal(reconcileMixedOrderEdits(newLine, children, parent).children[0].items.length, 2);
const queue = structuredClone([parent, ...children]) as any[];
projectMixedOrderWorkflow(queue);
assert.equal(isDirectSkdOrder(queue[1]), true);
assert.equal(isProductionLineOrder(queue[2]), true);
assert.equal(queue[1].factoryStage, 'material_skd');
assert.equal(queue[2].factoryStage, 'order_confirmed');
const event = { id: '1', stage: 'ORDER_UPDATED', title: 'Order edited', description: 'Quantity changed', actorName: 'A', timestamp: '2026-12-15T10:00:00.000Z' };
assert.equal(deduplicateTimelineEvents([event, { ...event, id: '2', timestamp: '2026-12-15T10:00:00.300Z' }, { ...event, id: '3', timestamp: '2026-12-15T10:05:00.000Z' }]).length, 2);
assert.equal(deduplicateTimelineEvents([{ ...event, metadata: { eventId: 'a' } }, { ...event, id: '4', metadata: { eventId: 'b' } }]).length, 2);
console.log('Mixed history and timeline regression checks passed.');

// A previously saved master and stale parts must agree in every read model.
const updatedMaster: any = structuredClone(parent);
updatedMaster.salesRepId = 'new-rep';
updatedMaster.items[1].quantity = 30;
delete updatedMaster.items[1].quotedPrice;
updatedMaster.items.push({ id: 'new-a', modelNumber: 'ADDED', quantity: 7, workflowDivision: 'RAW_MATERIAL', issuedQuantity: 99 });
const staleParts: any[] = structuredClone(children);
staleParts[1].items[0].quotedPrice = 99;
staleParts[1].items[0].issuedQuantity = 2;
projectMixedItemSpecifications(updatedMaster, staleParts);
assert.equal(staleParts[1].items[0].modelNumber, 'NEW MODEL');
assert.equal(staleParts[1].items[0].quantity, 30);
assert.equal(staleParts[1].items[0].quotedPrice, undefined);
assert.equal(staleParts[1].items[0].issuedQuantity, 2);
assert.equal(staleParts[1].items[0].readyStockQty, 3);
assert.equal(staleParts[0].items[1].modelNumber, 'ADDED');
assert.equal(staleParts[0].items[1].issuedQuantity, undefined);
assert.equal(staleParts[0].salesRepId, 'new-rep');
assert.equal(staleParts[0].totalOrderedQty, 27);
assert.equal(copyMixedOrderHeader(updatedMaster, staleParts[0]), false);
const projected = projectMixedOrderWorkflow([updatedMaster, ...structuredClone(children)] as any[]);
assert.equal(projected[2].items[0].quantity, 30);
assert.equal(projected[1].items.length, 2);
console.log('Mixed item propagation and ledger preservation checks passed.');
