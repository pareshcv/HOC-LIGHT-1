import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MobileRevisionIssueMatrix } from '../src/components/dashboard/RevisionIssueMatrix';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../src/theme-ui-fixes.css');
const chart = read('../src/components/dashboard/RunningOrderStatusChart.tsx');
const panel = read('../src/components/dashboard/OrderQuantityRevisionPanel.tsx');
const pcb = read('../src/components/dashboard/MountingPcbLedgerExplorer.tsx');
const lines = [
  { id: '1', label: 'Custom', unit: 'Pcs', ordered: 35, previousOrdered: 35, required: 35, ready: 0, issued: 0, production: true, processedFloor: 0 },
  { id: '2', label: 'Profile', unit: 'Mtr', ordered: 12.5, previousOrdered: 12.5, required: 12.5, ready: 0, issued: 2, production: true, processedFloor: 0 }
];
const matrix = renderToStaticMarkup(<MobileRevisionIssueMatrix lines={lines} balances={{ '1': 35, '2': 10.5 }}
  amounts={{ '1': '35', '2': '10.5' }} mode="PARTIAL" onModeChange={() => {}} onAmountChange={() => {}} />);
assert.match(matrix, /Material issue quantities/);
assert.match(matrix, /Issue quantity for Profile/);
assert.match(matrix, /value="10.5"/);
for (const heading of ['Item description', 'Ordered', 'Required', 'Issued', 'Balance', 'To issue']) assert.ok(matrix.includes(heading));
assert.match(panel, /action.kind === 'issue' && <MobileRevisionIssueMatrix/);
assert.match(panel, /quantities: submittedAmounts/);
assert.match(panel, /revisionIssueQuantities\(batch, amounts\)/);
assert.match(css, /@media \(min-width: 1024px\) \{\s*\/\* Keep each order's identity/);
assert.match(css, /grid-template-columns: minmax\(5rem, 1fr\) minmax\(0, max-content\) max-content max-content/);
assert.match(css, /\[data-quantity-action-dialog="issue"\] \[data-revision-line-cards\] \{ display: none/);
assert.match(css, /\[data-revision-issue-matrix\] \{ display: none/);
assert.match(css, /#mounting-pcb-party-dashboard \[data-pcb-summary-card\] > \[data-pcb-summary-text\]/);
assert.equal((pcb.match(/data-pcb-summary-state="pending"/g) || []).length, 2);
assert.match(chart, /outerRadius=\{desktop \? 105 : '86%'\}/);
assert.match(css, /\[data-running-order-chart-plot\] \{ height: 18rem/);
assert.match(chart, /tab !== 'running'/);
console.log('Desktop order layout, issue matrix, chart and PCB contrast regression checks passed.');
