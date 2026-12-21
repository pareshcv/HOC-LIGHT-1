import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InternalProformaInvoiceGenerator } from '../src/components/dashboard/InternalProformaInvoiceGenerator';
import { OrderIdentity } from '../src/components/dashboard/OrderIdentity';
import { OrderInstructionsDisclosure } from '../src/components/dashboard/OrderInstructionsDisclosure';
import { OrderHistoryMetricHeaders, OrderHistoryMetricCells } from '../src/components/dashboard/OrderHistoryMetricColumns';
import { MixedPipelineTrack } from '../src/components/dashboard/MixedPipelineTrack';
import { getDisplayOrderInstructions } from '../src/utils/orderInstructionDisplay';

const order = {
  id: 'OD-1', customerShopName: 'Uniclear LED Lights', customerCity: 'Panchkula', customerMobile: '8295950004',
  orderInstructions: 'Dispatch today', factoryRoutingNotes: 'Dispatch today',
  instructionHistory: [
    { id: 'one', stage: 'ORDER_CREATION', instruction: 'Dispatch today', createdBy: 'Sales', createdAt: '2026-12-16T10:00:00Z' },
    { id: 'two', stage: 'PACKING', instruction: 'Box checked', createdBy: 'Store', createdAt: '2026-12-16T11:00:00Z' },
    { id: 'three', stage: 'DISPATCH', instruction: ' dispatch  today ', createdBy: 'Store', createdAt: '2026-12-16T12:00:00Z' }
  ],
  mixedChildren: [{ id: 'B', mixedPartCode: 'B', qcInstructions: 'QC passed' }]
};
assert.deepEqual(getDisplayOrderInstructions(order).map(x => x.instruction), ['Dispatch today', 'Box checked', 'QC passed']);
const identity = renderToStaticMarkup(<OrderIdentity order={order} />);
assert.match(identity, /Panchkula/);
assert.match(identity, /Mo - 8295950004/);
assert.match(identity, /aria-label="Copy order OD-1"/);
const disclosure = renderToStaticMarkup(<OrderInstructionsDisclosure order={order} />);
assert.match(disclosure, /<details/);
assert.doesNotMatch(disclosure, /<details open/);
assert.equal((disclosure.match(/Dispatch today/g) || []).length, 1);
const pi = renderToStaticMarkup(<InternalProformaInvoiceGenerator layout="accounting" referenceId="OD-1"
  party="Test" items={[{ id: '1', productName: 'PCB', quantity: 10, quotedPrice: 5 }]} onGenerated={() => {}} />);
assert.match(pi, /Charges, old balances and rounding/);
assert.match(pi, /PI preview/);
assert.match(pi, /data-pi-document-canvas/);
assert.doesNotMatch(pi, /Show PI preview|Hide PI preview|aria-expanded/);
const metrics = renderToStaticMarkup(<table><thead><tr><OrderHistoryMetricHeaders showPrice /></tr></thead>
  <tbody><tr><OrderHistoryMetricCells showPrice values={{ order: 10, price: 5, ready: 0, issued: 10, total: 10 }} /></tr></tbody></table>);
assert.equal((metrics.match(/data-theme-metric="orderPrice"/g) || []).length, 2);
const stage = (key: string) => ({ key, label: key, done: true, active: false, notApplicable: false });
const track = renderToStaticMarkup(<MixedPipelineTrack shared={['placed','pi','accepted','billing','packing','dispatch'].map(stage)}
  partA={['material'].map(stage)} partB={['material','jv','production','qc'].map(stage)} cancelled={false} completed />);
assert.match(track, /M280 52 H300 L340 20 H780 L820 52/);
assert.match(track, /M280 52 H300 L340 84/);
assert.match(track, /data-mixed-stage-key="b-qc"/);
const legacyAccountingSource = readFileSync(new URL('../src-legacy/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
assert.match(legacyAccountingSource, /const historyTab = \['pi_revisions', 'billing_history', 'delivery_with_bill'\]\.includes\(tab\) \? `&accountingHistoryTab=\$\{tab\}` : '';/,
  'Legacy Accounting initial history loads must ask the server for the selected history tab');
assert.match(legacyAccountingSource, /if \(\['pi_revisions', 'billing_history', 'delivery_with_bill'\]\.includes\(activeNavTab\)\) params\.set\('accountingHistoryTab', activeNavTab\);/,
  'Legacy Accounting older-history pages must keep the selected history tab while paging');

console.log('Accounting presentation, instruction deduplication and mixed pipeline checks passed.');
