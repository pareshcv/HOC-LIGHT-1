import assert from 'node:assert/strict';
import { buildOrderEditReviewRows, normalizeOrderReviewSpecification } from '../src/utils/orderEditReview';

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

const repeatedLine = {
  id: 'line-repeated',
  supplyType: 'Finish',
  orderLine: 'Finish · 205 3W G.BK 3K · Custom · Finish · 205 3W G.BK 3K',
  quantity: 5,
  unit: 'Pcs'
};
const [repeatedRow] = buildOrderEditReviewRows(
  { items: [repeatedLine] },
  { items: [{ ...repeatedLine, quantity: 10 }] }
);
assert(repeatedRow);
assert.equal(repeatedRow.oldLine?.specification, '205 3W G.BK 3K');
assert.equal(repeatedRow.newLine?.specification, '205 3W G.BK 3K');
assert.equal(repeatedRow.changedFields.join(', '), 'Quantity');

const repeatedSpecification = 'Finish · 205 3W G.BK 3K · Custom · Finish · 205 3W G.BK 3K';
assert.equal(normalizeOrderReviewSpecification(repeatedSpecification, 'Finish'), '205 3W G.BK 3K');
assert.equal(normalizeOrderReviewSpecification('Finish Driver · 12W', 'Driver'), 'Finish Driver · 12W');

console.log('Order edit review line text de-duplication checks passed.');
