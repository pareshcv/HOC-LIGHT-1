import assert from 'node:assert/strict';
import { buildOrderEditReviewRows } from '../src/utils/orderEditReview';

const oldLine = {
  id: 'line-205',
  supplyType: 'Finish',
  productName: '205 3 Watt CBK 3K',
  description: 'Custom Finish',
  modelNumber: 'Custom',
  variant: 'Finish · 205 3 Watt CBK 3K · Custom Finish',
  quantity: 5,
  unit: 'Pcs'
};
const [row] = buildOrderEditReviewRows(
  { items: [oldLine] },
  { items: [{ ...oldLine, quantity: 10 }] }
);
assert(row);
assert.equal(row.changedFields.join(', '), 'Quantity');
for (const line of [row.oldLine, row.newLine]) {
  assert(line);
  assert.equal(line.specification, '205 3 Watt CBK 3K · Custom Finish');
  assert.equal(line.specification.match(/205 3 Watt CBK 3K/g)?.length, 1);
  assert.equal(line.specification.match(/Custom Finish/g)?.length, 1);
}
console.log('Order edit review line text de-duplication checks passed.');
