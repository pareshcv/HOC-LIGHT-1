import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccountingPiItemMatrix, getAccountingPiRows } from '../src/components/dashboard/AccountingPiItemMatrix';
import { AccountingOrderRow } from '../src/components/dashboard/AccountingOrderRow';
import { CompactOrderHeading } from '../src/components/dashboard/CompactOrderHeading';
import { OrderHistoryItemMatrix, getOrderHistoryMatrixRows } from '../src/components/dashboard/OrderHistoryItemMatrix';
import { PipelineDistributionCards } from '../src/components/dashboard/PipelineDistributionCards';

const order: any = { id: 'OD-1', parcelPhotoUrl: '/parcel.jpg', factoryPhotos: [{ photoUrl: '/pack.jpg' }],
  items: [{ id: '1', productName: 'Panel', modelNumber: '102', quantity: 50, quotedPrice: '30.5',
    readyStockQty: 10, issuedQuantity: 40 }, { id: '2', productName: 'Rejected', quantity: 2, isRejected: true }] };
const inquiry: any = { id: 'EN-1', inquiryItems: [{ id: 'i1', productName: 'Driver', quantity: 4, quotedPrice: '25' }] };
assert.equal(getAccountingPiRows(order).length, 1);
assert.equal(getAccountingPiRows(order)[0].price, '30.5');
assert.equal(getAccountingPiRows(undefined, inquiry)[0].quantity, 4);
assert.equal(getAccountingPiRows(undefined, inquiry, { lines: [{ description: 'Revised', quantity: 8, unitRate: 28 }] })[0].price, 28);
const pi = renderToStaticMarkup(<AccountingPiItemMatrix order={order} />);
for (const heading of ['Item Description', 'Quantity', 'Quoted Price']) assert.ok(pi.includes(heading));
assert.doesNotMatch(pi, /Ready STK|Material Issued|Total QTY/);
const billing = renderToStaticMarkup(<OrderHistoryItemMatrix order={order} visibleMatrixRows={getOrderHistoryMatrixRows(order)} isSkd={false} canViewQuotedPrice />);
for (const heading of ['Ready STK', 'Material Issued', 'Total QTY']) assert.ok(billing.includes(heading));
const row = renderToStaticMarkup(<AccountingOrderRow order={order} pi summary={<CompactOrderHeading name="Panel" reference="OD-1" />}
  controls={<button>Generate PI</button>}>Notes</AccountingOrderRow>);
assert.ok(row.indexOf('Generate PI') < row.indexOf('data-accounting-card-details'));
assert.doesNotMatch(row, /parcel.jpg|pack.jpg|Operations &amp; Delivery Photos/);
const stages = renderToStaticMarkup(<PipelineDistributionCards accountingStageStyle mobileFixed
  cards={[{ id: 'stock', label: 'Stock Journal', compactLabel: 'Stock', count: 2 },
    { id: 'dispatch', label: 'Delivery & Dispatch', compactLabel: 'Dispatch', count: 3 }]}
  onSelectCard={() => {}} />);
assert.match(stages, /data-accounting-stage-grid/);
assert.match(stages, />Stock Journal</);
assert.match(stages, />Delivery &amp; Dispatch</);
assert.doesNotMatch(stages, />Stock<|>Dispatch</);
console.log('Accounting PI columns, billing metrics and visible action checks passed.');
