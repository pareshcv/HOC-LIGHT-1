import assert from 'node:assert/strict';
import { makeCustomOrderLine, getInquiryConversionLines } from '../src/utils/inquiryOrderLines';
import { formatOrderItemLine, ORDER_SUPPLY_TYPES } from '../src/utils/universalOrderItemUtils';

for (const supplyType of [...ORDER_SUPPLY_TYPES, 'SKD', 'PCB', 'Special Assembly']) {
  const line = makeCustomOrderLine({
    supplyType, description: 'DC Male-Female 3in1 Cable', quantity: 12,
    unit: 'Pcs', quotedPrice: '6.50', taxPercentage: 18
  });
  const saved = { ...line, id: 'line-1', workflowDivision: 'RAW_MATERIAL' };
  const [converted] = getInquiryConversionLines({ inquiryItems: [saved], items: [saved] });
  assert.equal(converted.supplyType, supplyType);
  assert.equal(converted.itemType, supplyType);
  assert.equal(converted.quantity, 12);
  assert.equal(converted.unit, 'Pcs');
  assert.equal(converted.quotedPrice, '6.50');
  assert.equal(converted.taxPercentage, 18);
  assert.equal(converted.id, 'line-1');
  assert.equal(converted.workflowDivision, 'RAW_MATERIAL');
  assert.equal(formatOrderItemLine(converted, { includeSupplyType: false }), 'DC Male-Female 3in1 Cable');
  assert.equal(formatOrderItemLine({ ...saved, variant: `${supplyType} · DC Male-Female 3in1 Cable · DC Male-Female 3in1 Cable` }, { includeSupplyType: false }), 'DC Male-Female 3in1 Cable');
}

const twoLines = [
  { id: 'a', supplyType: 'Housing', productName: '101 Square White', quantity: 3 },
  { id: 'b', supplyType: 'Finish', productName: '101 Square White', quantity: 4, status: 'rejected' }
];
assert.deepEqual(getInquiryConversionLines({ items: twoLines }).map(x => [x.id, x.supplyType, x.quantity, x.isRejected]), [
  ['a', 'Housing', 3, false], ['b', 'Finish', 4, true]
]);
assert.equal(getInquiryConversionLines({ inquiryItems: twoLines, items: twoLines }).length, 2);
assert.equal(formatOrderItemLine({ supplyType: 'Finish', orderLine: 'Finish · 101 Square White · 101 Square White' }), 'Finish 101 Square White');
assert.equal(formatOrderItemLine({ supplyType: 'Driver', orderLine: 'Driver · 12W · 4000K' }), 'Driver 12W · 4000K');
console.log('Inquiry/order line presentation tests passed.');

const specification = '103 12W BK 4K IP-DRIVER';
for (const supplyType of ['Finish', 'Driver']) {
  assert.equal(formatOrderItemLine({ supplyType, description: specification }, { includeSupplyType: false }), specification);
  assert.equal(formatOrderItemLine({ supplyType, orderLine: specification }, { includeSupplyType: false }), specification);
}
assert.equal(formatOrderItemLine({ supplyType: 'Driver', orderLine: 'Finish 103 12W BK 4K IP-DRIVER' }, { includeSupplyType: false }),
  'Finish 103 12W BK 4K IP-DRIVER');
assert.equal(formatOrderItemLine({ supplyType: 'Finish', orderLine: 'Driver 24V 36W' }, { includeSupplyType: false }), 'Driver 24V 36W');

assert.equal(formatOrderItemLine({ supplyType: 'Driver', modelNumber: '103', description: 'Finish 103 12W BK 4K IP-DRIVER' },
  { includeSupplyType: false }), 'Finish 103 12W BK 4K IP-DRIVER');
assert.equal(formatOrderItemLine({ supplyType: 'Finish', orderLine: 'Driver 24V 36W' }, { includeSupplyType: false }), 'Driver 24V 36W');
