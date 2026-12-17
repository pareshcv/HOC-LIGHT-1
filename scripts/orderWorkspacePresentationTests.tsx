import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { withLinkedCustomerCity } from '../server/orderCustomerIdentity';
import { OrderHistoryItemMatrix, getOrderHistoryMatrixRows } from '../src/components/dashboard/OrderHistoryItemMatrix';
import { AccountingOrderRow } from '../src/components/dashboard/AccountingOrderRow';

const order: any = {
  id: 'OD-1', customerId: 'C-1', customerCity: 'Surat', city: 'Surat',
  factoryDivision: 'MIXED', mixedPartStatuses: { A: { factoryStage: 'material_skd' }, B: { factoryStage: 'in_production' } },
  items: [
    { id: '1', productName: 'Housing', modelNumber: 'H1', quantity: 10, workflowDivision: 'RAW_MATERIAL', readyStockQty: 0, issuedQuantity: 7, quotedPrice: 12 },
    { id: '2', productName: 'PCB', modelNumber: 'P1', quantity: 20, workflowDivision: 'PRODUCTION_LINE', readyStockQty: 4, issuedQuantity: 8, quotedPrice: 23 }
  ]
};
const resolved = withLinkedCustomerCity(order, [{ id: 'C-1', city: 'Vijayawada' }, { id: 'C-2', city: 'Surat' }]);
assert.equal(resolved.customerCity, 'Vijayawada');
assert.equal(order.customerCity, 'Surat', 'Read projection must not change the stored order');
assert.equal(withLinkedCustomerCity(order, [{ id: 'C-2', city: 'Elsewhere' }]).customerCity, 'Surat');
assert.equal(withLinkedCustomerCity({ id: 'legacy' }, []).customerCity, undefined);
const rows = getOrderHistoryMatrixRows(resolved);
assert.deepEqual(rows.map(row => row.part?.mixedPartCode), ['A', 'B']);
const matrix = (showPrice: boolean) => renderToStaticMarkup(<OrderHistoryItemMatrix order={resolved}
  visibleMatrixRows={rows} isSkd={false} canViewQuotedPrice={showPrice} />);
for (const title of ['Ordered Qty', 'Quoted Price', 'Total Finished Qty / Ready Stock', 'Material Issued by Storekeeper', 'Total Acceptable Quantity']) assert.ok(matrix(true).includes(title), title);
assert.doesNotMatch(matrix(false), /Quoted Price|₹12|₹23/);
assert.match(matrix(true), /₹12/);
assert.match(matrix(true), /₹23/);
const row = renderToStaticMarkup(<AccountingOrderRow summary={<strong>Order</strong>} order={resolved}>Notes</AccountingOrderRow>);
assert.match(row, /aria-expanded="false"/);
assert.match(row, /data-accounting-card-details="true" hidden=""/);
assert.doesNotMatch(row, /Quoted Price/, 'Collapsed rows do not render the full matrix');
console.log('Customer identity, shared matrix and accounting row checks passed.');
