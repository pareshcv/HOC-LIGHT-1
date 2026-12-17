import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InternalProformaInvoiceGenerator } from '../src/components/dashboard/InternalProformaInvoiceGenerator';
import { issueGeneratedPiReceipt, verifyGeneratedPiReceipt } from '../server/generatedPiReceipt';

const actor = { id: 'member-1', role: 'ACCOUNTING' };
const receipt = issueGeneratedPiReceipt('/uploads/pi.webp', 'OD-1', actor, 1000);
assert.equal(verifyGeneratedPiReceipt(receipt, '/uploads/pi.webp', 'OD-1', actor, 1001), true);
assert.equal(verifyGeneratedPiReceipt(receipt, '/uploads/other.webp', 'OD-1', actor, 1001), false);
assert.equal(verifyGeneratedPiReceipt(receipt, '/uploads/pi.webp', 'OD-2', actor, 1001), false);
assert.equal(verifyGeneratedPiReceipt(receipt, '/uploads/pi.webp', 'OD-1', { id: 'member-2' }, 1001), false);
assert.equal(verifyGeneratedPiReceipt(receipt, '/uploads/pi.webp', 'OD-1', actor, 86401001), false);
assert.equal(verifyGeneratedPiReceipt(receipt + 'x', '/uploads/pi.webp', 'OD-1', actor, 1001), false);

const markup = renderToStaticMarkup(<InternalProformaInvoiceGenerator layout="accounting" referenceId="OD-1" party="Test Party"
  items={[{ id: '1', productName: 'PCB 102', supplyType: 'Chip & PCB', quantity: 50, quotedPrice: 6.5 },
    { id: '2', productName: 'Driver 18W', supplyType: 'Driver', quantity: 20 }]} onGenerated={() => {}} />);
assert.match(markup, /overflow-x-auto/);
assert.match(markup, /Line Type/);
assert.match(markup, /Chip &amp; PCB/);
assert.match(markup, /value="6.5"/);
assert.equal((markup.match(/aria-label="Tax percentage"/g) || []).length, 2);
assert.equal((markup.match(/aria-label="Tax mode"/g) || []).length, 2);
assert.doesNotMatch(markup, /Edit tax rates/);
assert.doesNotMatch(markup, /Item 1/);
console.log('Accounting PI matrix and generated receipt checks passed.');
