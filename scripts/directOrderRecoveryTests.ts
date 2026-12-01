import assert from 'node:assert/strict';
import { getChangedRecordIds, isDirectFactoryOrderPersistencePath } from '../server/persistenceUtils';
import {
  buildDirectOrderRecoveryDraft,
  DIRECT_ORDER_RECOVERY_TEMPLATES,
  isRecoveryOrderMutationBlocked
} from '../server/directOrderRecovery';

const ids = DIRECT_ORDER_RECOVERY_TEMPLATES.map(row => row.id);
const notifications = ids.flatMap((id, index) => {
  const template = DIRECT_ORDER_RECOVERY_TEMPLATES[index];
  const rep = { recipientRole: 'SALES_REPRESENTATIVE', recipientId: 'rep-1', masterOrderId: id };
  return [
    { ...rep, id: `rep-${id}`, type: 'order', masterOrderId: id, customerShopName: template.shopName, customerName: template.shopName, createdAt: '2026-12-01T07:00:00.000Z' },
    { id: `workflow-${id}`, type: template.piRequired ? 'pi' : 'factory', masterOrderId: id, createdAt: '2026-12-01T07:00:00.000Z' }
  ];
});
const context = {
  notifications,
  salesReps: [{ id: 'rep-1', name: 'Test Rep', mobile: '9999999999' }],
  customers: ['LIME LIGHT-BARDOLI', 'Vespa lighting', 'SHREE LIGHT HOUSE-ADAJAN', 'ANANT LIGHTS', 'NISCO LIGHTING UP LIVES'].map((shopName, index) => ({ id: `customer-${index + 1}`, shopName, fullName: shopName, mobile: `900000000${index}` }))
};
for (const template of DIRECT_ORDER_RECOVERY_TEMPLATES) {
  const draft = buildDirectOrderRecoveryDraft(template.id, context);
  assert.equal(draft.id, template.id);
  assert.equal(draft.customerShopName, template.shopName);
  assert.equal(Boolean(draft.piRequired), template.piRequired);
  assert.equal(Boolean(draft.recoveryIncomplete), template.incomplete);
  assert.equal(draft.items.length, template.items.length);
  const expectedTotals: Record<string, number> = {
    OD1052011226_437: 87,
    OD1131011226_438: 87,
    OD1145011226_439: 50,
    OD1157011226_440: 2283,
    OD1231011226_441: 1001,
    OD1310011226_442: 60
  };
  assert.equal(draft.totalOrderedQty, expectedTotals[template.id]);
  assert.equal(isRecoveryOrderMutationBlocked(draft, 'POST', `/api/orders/${draft.id}/dispatch-done`), true);
  assert.equal(isRecoveryOrderMutationBlocked(draft, 'POST', `/api/orders/${draft.id}/billing`), true);
  assert.equal(isRecoveryOrderMutationBlocked(draft, 'POST', `/api/orders/${draft.id}/edit-pre-factory`), false);
}
const vespa = buildDirectOrderRecoveryDraft('OD1145011226_439', context);
assert.equal(vespa.items[0].productName, '13-18W 300MA IP Driver');
assert.equal(vespa.items[0].quantity, 20);
assert.equal(vespa.items[0].quotedPrice, '95');
assert.equal(vespa.items[1].modelNumber, 'RECOVERY-PENDING');
assert.equal(vespa.items[1].recoveryPlaceholder, true);
assert.equal(vespa.items[1].quantity, 30);
assert.equal(vespa.totalOrderedQty, 50);
assert.equal(vespa.recoveryIncomplete, true);
assert.equal(vespa.factoryInstructions, 'SMALL size');
for (const id of ['OD1052011226_437', 'OD1131011226_438', 'OD1157011226_440', 'OD1310011226_442']) {
  const draft = buildDirectOrderRecoveryDraft(id, context);
  assert.equal(draft.items.length, 1);
  assert.equal(draft.items[0].modelNumber, 'RECOVERY-PENDING');
  assert.equal(draft.items[0].recoveryPlaceholder, true);
}

const anant = buildDirectOrderRecoveryDraft('OD1231011226_441', context);
assert.deepEqual(anant.items.map(item => [item.productName, item.quantity, item.quotedPrice]), [
  ['221 3W CP', 500, '41'],
  ['221 3W M.BK', 500, '39'],
  ['3W COB\\DOB BOX', 1, '2.25']
]);
assert.equal(anant.recoveryIncomplete, true);
assert.equal(anant.totalOrderedQty, 1001);
assert.throws(() => buildDirectOrderRecoveryDraft('OD9999999999_999', context), /not in the approved/);
assert.throws(() => buildDirectOrderRecoveryDraft('OD1145011226_439', { ...context, notifications: [] }), /metadata is missing/);
console.log('Direct order recovery regression checks passed.');

assert.equal(isDirectFactoryOrderPersistencePath('/api/crm/direct-factory-order'), true);
assert.deepEqual(
  getChangedRecordIds([{ id: 'old-order' }], [{ id: 'new-order' }, { id: 'old-order' }]),
  ['new-order'],
  'the request-time orders snapshot must identify a newly submitted order for SQL persistence'
);
