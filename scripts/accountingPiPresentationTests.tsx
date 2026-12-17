import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { sanitizePiRateDraft } from '../src/utils/piRateInput';
import { InternalProformaInvoiceGenerator } from '../src/components/dashboard/InternalProformaInvoiceGenerator';
import { isAccountingFinishedStockChangePending } from '../src/utils/accountingOrderQueuePredicates';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccountingPiItemMatrix, getAccountingPiRows } from '../src/components/dashboard/AccountingPiItemMatrix';
import { AccountingOrderRow } from '../src/components/dashboard/AccountingOrderRow';
import { CompactOrderHeading } from '../src/components/dashboard/CompactOrderHeading';
import { OrderHistoryItemMatrix, getOrderHistoryMatrixRows } from '../src/components/dashboard/OrderHistoryItemMatrix';

const order: any = { id: 'OD-1', parcelPhotoUrl: '/parcel.jpg', factoryPhotos: [{ photoUrl: '/pack.jpg' }],
  items: [{ id: '1', productName: 'Panel', modelNumber: '102', quantity: 50, quotedPrice: '30.5',
    readyStockQty: 10, issuedQuantity: 40 }, { id: '2', productName: 'Rejected', quantity: 2, isRejected: true }] };
const inquiry: any = { id: 'EN-1', inquiryItems: [{ id: 'i1', productName: 'Driver', quantity: 4, quotedPrice: '25' }] };
assert.equal(getAccountingPiRows(order).length, 1);
assert.equal(getAccountingPiRows(order)[0].price, '30.5');
assert.equal(getAccountingPiRows(undefined, inquiry)[0].quantity, 4);
assert.equal(getAccountingPiRows(undefined, inquiry, { lines: [{ description: 'Revised', quantity: 8, unitRate: 28 }] })[0].price, 28);
const pi = renderToStaticMarkup(<AccountingPiItemMatrix order={order} />);
for (const heading of ['Item description', 'Quantity', 'Price']) assert.ok(pi.includes(heading));
assert.doesNotMatch(pi, /Ready STK|Material Issued|Total QTY/);
const billing = renderToStaticMarkup(<OrderHistoryItemMatrix order={order} visibleMatrixRows={getOrderHistoryMatrixRows(order)} isSkd={false} canViewQuotedPrice />);
for (const heading of ['Total Finished Qty / Ready Stock', 'Material Issued by Storekeeper', 'Total Acceptable Quantity']) assert.ok(billing.includes(heading));
const row = renderToStaticMarkup(<AccountingOrderRow order={order} pi summary={<CompactOrderHeading name="Panel" reference="OD-1" />}
  controls={<button>Generate PI</button>}>Notes</AccountingOrderRow>);
assert.ok(row.indexOf('Generate PI') < row.indexOf('data-accounting-card-details'));
assert.doesNotMatch(row, /parcel.jpg|pack.jpg|Operations &amp; Delivery Photos/);
console.log('Accounting PI columns, billing metrics and visible action checks passed.');

const generator = renderToStaticMarkup(<InternalProformaInvoiceGenerator layout="accounting"
  referenceId="OD-1" party="Test" items={[{ id: '1', productName: 'Panel', quantity: 4, rate: 6.5 }]} onGenerated={() => {}} />);
for (const field of ['Item', 'Quantity', 'Rate', 'Tax mode']) {
  assert.ok(generator.includes('aria-label="' + field + '"'));
}
assert.match(generator, /inputMode="decimal"/);
assert.match(generator, /maxLength="4"/i);
assert.equal(sanitizePiRateDraft('6.8'), '6.8');
assert.equal(sanitizePiRateDraft('9999.99'), '9999.99');
assert.equal(sanitizePiRateDraft('12345.678'), '1234.67');
const styles = readFileSync(new URL('../src/theme-ui-fixes.css', import.meta.url), 'utf8');
assert.doesNotMatch(styles, /@container \(max-width: 620px\)/);
assert.match(styles, /data-accounting-delivery-action="gold"/);
assert.match(styles, /data-order-pipeline-scroll="true"\] \{ padding-block: 12px 4px/);
const revision = { lines: [{ required: 5, produced: 8, qcPassed: 8 }], journalCorrections: [] };
assert.equal(isAccountingFinishedStockChangePending({ quantityRevision: revision }), true);
assert.equal(isAccountingFinishedStockChangePending({ quantityRevision: { ...revision, lines: [{ required: 8, produced: 8, qcPassed: 8 }] } }), false);
assert.equal(isAccountingFinishedStockChangePending({ quantityRevision: revision, orderStatus: 'cancelled' }), false);
console.log('Accounting responsive controls and quantity revision integration checks passed.');
