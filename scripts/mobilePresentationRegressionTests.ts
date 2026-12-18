import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InternalProformaInvoiceGenerator } from '../src/components/dashboard/InternalProformaInvoiceGenerator';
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

// Phone-only matrix sizing must leave the dialog and card as the scroll boundaries.
const styles = readFileSync(new URL('../src/theme-ui-fixes.css', import.meta.url), 'utf8');
const salesRepPage = readFileSync(new URL('../src/pages/SalesRepDashboardPage.tsx', import.meta.url), 'utf8');
const enquiryPage = readFileSync(new URL('../src/pages/admin/AdminEnquiriesPage.tsx', import.meta.url), 'utf8');
const enquiryStyles = readFileSync(new URL('../src/operational-review.css', import.meta.url), 'utf8');
assert.match(salesRepPage, /min-w-0 flex-1 truncate md:whitespace-normal md:line-clamp-2 md:leading-tight/);
assert.match(salesRepPage, /rounded-2xl p-3 sm:p-6 shadow-md border lg:pr-20/);
assert.match(enquiryPage, /sortOrdersUniversally\(pageEnquiries, sortOption\)/);
assert.match(styles, /\[data-mobile-enquiry-card\] \{ display: none; \}\s*@media \(max-width: 1023px\) \{\s*\[data-desktop-enquiry-card\] \{ display: none !important; \}\s*\[data-mobile-enquiry-card\] \{\s*display: block;/);
assert.match(enquiryStyles, /@media \(max-width: 1023px\) \{\s*\[data-enquiry-list\] \{ gap: 10px; \}/);
const phoneRules = styles.slice(styles.lastIndexOf('/* Phone order views'));
assert.match(phoneRules, /@media \(max-width: 1023px\)/);
assert.match(phoneRules, /\[data-mobile-order-dialog-body\][\s\S]*?overflow-x: hidden !important/);
assert.match(phoneRules, /\[data-universal-item-matrix-frame\][\s\S]*?padding-inline: \.375rem/);
assert.match(phoneRules, /\[data-universal-item-matrix-scroll="true"\][\s\S]*?overscroll-behavior-x: contain/);
assert.match(phoneRules, /\[data-mobile-approval-terminal="true"\][\s\S]*?background: #a63842/);
assert.match(phoneRules, /table\[data-pi-editable-lines="true"\][\s\S]*?table-layout: auto !important/);
const pi = renderToStaticMarkup(React.createElement(InternalProformaInvoiceGenerator, {
  layout: 'accounting', referenceId: 'OD-1', party: 'Test',
  items: [{ id: 'a', description: 'Short', productName: 'Short' }, { id: 'b', productName: 'Long description' }],
  onGenerated: () => {}
}));
assert.equal((pi.match(/data-pi-description-sizer/g) || []).length, 2);
assert.match(pi, /data-pi-editable-lines="true"/);
assert.match(pi, /aria-label="Description"/);

// The final phone rules must not affect tablet/desktop layouts or table cells.
const mobileViewportRules = styles.slice(styles.lastIndexOf('/* On phones, size the page'));
assert.match(mobileViewportRules, /@media \(max-width: 767px\)/);
assert.match(mobileViewportRules, /html:has\(#admin-layout\)[\s\S]*?overflow: hidden/);
assert.match(mobileViewportRules, /main:has\(\[data-order-row-list\]\)[\s\S]*?padding-bottom: \.5rem/);
assert.match(mobileViewportRules, /width: calc\(100% - 2mm\)/);
assert.match(mobileViewportRules, /outline: 1px solid var\(--theme-surface-border-4/);
assert.doesNotMatch(mobileViewportRules, /\b(?:table|thead|tbody|tr|th|td)\s*\{/);
assert.match(mobileViewportRules, /\[data-universal-item-matrix-scroll="true"\]:focus-visible/);
console.log('Mobile presentation regression tests passed');
