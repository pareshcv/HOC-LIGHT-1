import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DesktopEnquiryCard } from '../src/components/dashboard/DesktopEnquiryCard';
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

const inquiry = renderToStaticMarkup(<DesktopEnquiryCard enquiry={{
  id: 'EN1', customerName: 'Test Customer', modelNumber: 'PCB 102', quantity: 2,
  status: 'pending', createdAt: '2026-12-18T10:00:00Z'
} as any} name="Test Customer" showContactName={false} index={0} onDelete={() => {}} />);
assert.match(inquiry, /aria-expanded="false"/);
assert.match(inquiry, /data-desktop-enquiry-detail="true" hidden|data-desktop-enquiry-detail="" hidden/);
assert.doesNotMatch(inquiry, /data-theme-order-item-matrix/);
const operationalCss = read('../src/operational-review.css');
assert.match(operationalCss, /@media \(min-width: 1024px\) \{\s*html body #root#root#root \[data-production-desktop-card\]/);
assert.match(operationalCss, /@media \(max-width: 1023px\) \{\s*\[data-enquiry-list\] \{ gap: 10px; \}/);
console.log('Desktop inquiry disclosure and scoped spacing checks passed.');

const enquiryPage = read('../src/pages/admin/AdminEnquiriesPage.tsx');
assert.match(enquiryPage, /sortOrdersUniversally\(pageEnquiries, sortOption\)/);
assert.doesNotMatch(enquiryPage, /pageEnquiries\.filter\(/);
assert.match(enquiryPage, /pageRequestSequence\.current/);
assert.match(enquiryPage, /Showing \$\{filteredEnquiries\.length\} of \$\{pageTotal\} matching inquiries/);
assert.match(enquiryPage, /Enquiries could not be loaded because the network request failed\. Retry the request\./);
assert.match(operationalCss, /\[data-enquiry-list\] \{\s*display: flex;\s*flex-direction: column;\s*gap: 12px;/);
assert.match(operationalCss, /@media \(max-width: 1023px\) \{\s*\[data-enquiry-list\] \{ gap: 10px; \}/);
console.log('WhatsApp enquiry count, server-filtered rows, retries and responsive card spacing checks passed.');

const productionPage = read('../src/pages/ProductionManagerDashboardPage.tsx');
assert.match(productionPage, /data-production-material-requested=\{activeNavTab === 'production_line' && activeStage === 'material_requested' \? 'true' : undefined\}/);
assert.match(operationalCss, /@media \(min-width: 1024px\) \{\s*html body #root#root#root \[data-production-material-requested="true"\]/);
assert.match(operationalCss, /\[data-operational-readonly-status\], \[data-operational-view-action\], \[data-material-request-action\]/);
console.log('Production Material Requested desktop scope and action sizing checks passed.');
assert.match(operationalCss, /\[data-order-heading-controls\]:has\(\[data-operational-readonly-status\]\):has\(\[data-operational-view-action\]\) \{\s*display: flex !important;\s*flex-flow: row nowrap !important;/);
assert.match(operationalCss, /\[data-production-material-requested="true"\] \[data-compact-order-heading\] \{[^}]*height: auto !important;[^}]*max-height: none !important;/);
console.log('Production desktop action wrapping and clipping regression checks passed.');

const storePage = read('../src/pages/StoreKeeperDashboardPage.tsx');
assert.match(storePage, /data-store-desktop-card="true"/);
for (const label of ['Completed', 'Dispatch', 'Material Accepted', 'Waiting for Accept']) assert.ok(storePage.includes(label));
assert.match(operationalCss, /@media \(min-width: 1024px\) \{\s*html body #root#root#root \[data-store-desktop-card\]/);
assert.match(operationalCss, /\[data-workflow-action="store-dispatch"\] \{[^}]*width: 164px !important;[^}]*height: 30px !important;/);
console.log('Storekeeper desktop status labels and action sizing checks passed.');

const salesRepPage = read('../src/pages/SalesRepDashboardPage.tsx');
assert.match(salesRepPage, /title=\{item\.label\}/);
assert.match(salesRepPage, /min-w-0 flex-1 truncate md:whitespace-normal md:line-clamp-2 md:leading-tight/);
assert.match(salesRepPage, /rounded-2xl p-3 sm:p-6 shadow-md border lg:pr-20/);
console.log('Sales Rep desktop navigation labels wrap, and the overview header reserves notification clearance.');
