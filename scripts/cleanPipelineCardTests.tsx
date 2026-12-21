import { OrderCardItemMatrix } from '../src/components/dashboard/OrderCardItemMatrix';
import React from 'react';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { CleanPipelineCard } from '../src/components/dashboard/CleanPipelineCard';
const html = renderToStaticMarkup(<CleanPipelineCard name="Noble Electricals" city="Delhi" reference="#EN1"
  stage="Contacted" quantity={30} actions={[{ key: 'inquiry-pi', label: 'Review inquiry PI' }]}
  onAction={() => {}} onEdit={() => {}}><p>Item details</p></CleanPipelineCard>);
assert.match(html, /1 Pending/);
assert.match(html, /aria-expanded="false"/);
assert.match(html, /hidden=""/);
assert.match(html, /30 Pcs/);
assert.match(html, /aria-label="Expand details, 1 pending actions"/);
assert.doesNotMatch(html, />Expand(?:<| )/);
assert.match(html, /data-clean-pipeline-toggle/);
assert.doesNotMatch(html, /ClipboardList/);
assert.match(html, /Review inquiry PI/);
const inquiry = renderToStaticMarkup(<CleanPipelineCard name="Space For You" reference="#EN2" stage="Contacted"
  quantity={5} timestamp="15 Dec 2026, 10:30 am" headerActions={<select aria-label="Change inquiry stage"><option>Contacted</option></select>}
  actions={[]} onAction={() => {}} onEdit={() => {}}><p>Matrix</p></CleanPipelineCard>);
assert.match(inquiry, /15 Dec 2026/);
assert.match(inquiry, /Change inquiry stage/);
assert.match(inquiry, /data-order-heading-controls/);
assert.match(inquiry, /data-universal-action="edit"/);
assert.doesNotMatch(inquiry, /data-order-stage-badge/);
const expandedOrder = renderToStaticMarkup(<OrderCardItemMatrix order={{ items: [{ productName: 'Housing 210', quantity: 16, unit: 'Pcs', supplyType: 'HOUSING' }] }}
  compact showItemsImmediately showTotalQuantity />);
assert.match(expandedOrder, /data-theme-order-item-matrix-body/);
assert.match(expandedOrder, />210</);
assert.match(expandedOrder, />16 Pcs</);
assert.doesNotMatch(expandedOrder, /aria-expanded=\"false\"[^>]*>Items/);
console.log('Clean pipeline card rendering checks passed.');

import { RunningOrderStatusChart } from '../src/components/dashboard/RunningOrderStatusChart';
const chartProps = {
  data: [{ name: 'Confirmed', value: 3, color: '#6366f1', statusKey: 'order_confirmed' }],
  selectedStatus: 'ALL',
  onStatusChange: () => {}
};
assert.equal(renderToStaticMarkup(<RunningOrderStatusChart {...chartProps} tab="completed" />), '');
assert.equal(renderToStaticMarkup(<RunningOrderStatusChart {...chartProps} tab="cancelled_rejected" />), '');
assert.equal(renderToStaticMarkup(<RunningOrderStatusChart {...chartProps} data={[]} tab="running" />), '');
const runningChart = renderToStaticMarkup(<RunningOrderStatusChart {...chartProps} tab="running" />);
assert.match(runningChart, /My Running Order Status/);
assert.match(runningChart, /Confirmed · 3/);
assert.doesNotMatch(runningChart, /Interactive Pie|Click on any chart/);
console.log('Running order chart visibility checks passed.');

const longMatrix = renderToStaticMarkup(<OrderCardItemMatrix compact showItemsImmediately showQuotedPrice
  order={{ items: [{ productName: 'Long model specification 1200MA HPF', quantity: 16, unit: 'Pcs', quotedPrice: 90 }] }} />);
assert.match(longMatrix, /data-universal-item-matrix-scroll="true"/);
assert.match(longMatrix, /whitespace-nowrap/);
assert.match(longMatrix, /₹90/);
console.log('Universal item matrix scroll rendering checks passed.');
assert.match(longMatrix, /data-universal-item-matrix-frame="true"/);
console.log('Rounded item matrix frame rendering check passed.');

const instructionsMatrix = renderToStaticMarkup(<OrderCardItemMatrix order={{
  items: [], instructionHistory: [{ instruction: 'Pack separately' }]
}} />);
assert.match(instructionsMatrix, /data-theme-recorded-instructions="true"/);
assert.match(instructionsMatrix, /data-expanded="false"/);
console.log('Recorded instructions rounded surface check passed.');

const geminiOrderStyles = readFileSync(new URL('../src/theme/gemini-view.css', import.meta.url), 'utf8');
const compactHeadingSource = readFileSync(new URL('../src/components/dashboard/CompactOrderHeading.tsx', import.meta.url), 'utf8');
assert.match(compactHeadingSource, /dataset\.uiView === 'gemini'[\s\S]*?removeProperty\('--party-fit-size'\)[\s\S]*?return;/,
  'Gemini order headings must bypass the width observer that dynamically shrinks party and city text');
assert.match(geminiOrderStyles, /html\[data-ui-view="gemini"\]\[data-theme-preset\] body #root#root#root \[data-order-heading-identity\] > h3 \{[^}]*font-size: 1\.1rem !important;[^}]*text-overflow: ellipsis !important;/s,
  'All Gemini dashboards must use one fixed party-name size and clip overflow instead of resizing on expansion');
assert.match(geminiOrderStyles, /html\[data-ui-view="gemini"\]\[data-theme-preset\] body #root#root#root \[data-order-heading-identity\] > \[data-order-heading-city\] \{[^}]*font-size: 0\.75rem !important;/s,
  'All Gemini dashboards must use one fixed city label size');
assert.match(geminiOrderStyles, /html\[data-ui-view="gemini"\]\[data-theme-preset\] body #root#root#root \[data-theme-universal-order-list\] \[data-theme-recorded-instructions\] \{[^}]*margin-inline: 0\.75rem !important;/s,
  'Gemini Universal Search Recorded Instructions surface must use the Item Matrix inset, not the matrix itself');
assert.match(geminiOrderStyles, /html\[data-ui-view="gemini"\] body #root#root#root \[data-inline-order-row\] \[data-compact-order-heading\][\s\S]*?font-size: 16px !important;[\s\S]*?zoom: 1 !important;/,
  'Gemini inline order headers must use a fixed base scale in both collapsed and expanded states');
assert.match(geminiOrderStyles, /\[data-order-heading-meta\] button \{\s*font-size: 0\.8125rem !important;/,
  'Gemini order references must keep a fixed font size when the card expands');
assert.match(geminiOrderStyles, /\[data-order-heading-meta\] time \{\s*font-size: 0\.75rem !important;/,
  'Gemini order timestamps must keep a fixed font size when the card expands');
assert.match(geminiOrderStyles, /\[data-order-heading-controls\] :is\(button, a\)[\s\S]*?height: var\(--gemini-btn-h-mobile\) !important;[\s\S]*?font-size: 0\.76rem !important;/,
  'Gemini mobile order action buttons must keep fixed dimensions and caption size');
assert.match(geminiOrderStyles, /\[data-order-heading-actions\] > :is\(button, a\) \{\s*font-size: 1\.1rem !important;[\s\S]*?transform: none !important;/,
  'Gemini expand/history toggle must retain the same typography in collapsed and expanded states');


import { OrderItemMatrixTable } from '../src/components/dashboard/OrderItemMatrixTable';
const sharedMatrix = renderToStaticMarkup(<OrderItemMatrixTable items={[{ quantity: 5, modelNumber: '210' }]} />);
for (const label of ['Order QTY', 'Ready STK', 'Produce QTY', 'Bill QTY']) assert.ok(sharedMatrix.includes(label));
assert.doesNotMatch(sharedMatrix, /Actual Produce Quantity|Total Bill Quantity/);
console.log('Compact shared matrix heading checks passed.');

import { getLoginLandingView } from '../src/utils/loginLanding';
import { calculateItemQuantities } from '../src/utils/orderQuantityUtils';
for (const [role, destination] of Object.entries({
  MAIN_ADMIN: 'admin-panel', SALES_HEAD: 'sales-head-dashboard',
  SALES_REPRESENTATIVE: 'rep-dashboard', sales_rep: 'rep-dashboard',
  CUSTOMER: 'home', ACCOUNTING: 'accounting-dashboard',
  FACTORY_MANAGER: 'factory-manager', PRODUCTION_TEAM: 'production-manager',
  STORE_KEEPER_WAREHOUSE: 'store-keeper', PCB_JOB_WORK_PARTY: 'mounting-pcb-party-dashboard'
})) assert.equal(getLoginLandingView(role), destination);
const quantities = calculateItemQuantities({ quantity: 80, readyStockQty: 30, issuedQuantity: 50 });
assert.deepEqual([quantities.ordQty, quantities.readyQty, quantities.issuedQty, quantities.deliverableQty], [80, 30, 50, 80]);
console.log('Login landing and distinct order quantity checks passed.');

import { OrderHistoryMetricHeaders, OrderHistoryMetricCells } from '../src/components/dashboard/OrderHistoryMetricColumns';
import { getStaffStartupLanding } from '../src/utils/loginLanding';
for (const showPrice of [true, false]) {
  const values = { order: 50, price: 40, ready: 0, issued: 50, total: 50 };
  const header = renderToStaticMarkup(<table><thead><tr><OrderHistoryMetricHeaders showPrice={showPrice} /></tr></thead></table>);
  const body = renderToStaticMarkup(<table><tbody><tr><OrderHistoryMetricCells showPrice={showPrice} values={values} /></tr></tbody></table>);
  const footer = renderToStaticMarkup(<table><tfoot><tr><OrderHistoryMetricCells showPrice={showPrice} values={values} totalRow /></tr></tfoot></table>);
  const keys = (markup: string) => [...markup.matchAll(/data-history-metric="([^"]+)"/g)].map(match => match[1]);
  const expected = showPrice ? ['order', 'price', 'ready', 'issued', 'total'] : ['order', 'ready', 'issued', 'total'];
  for (const markup of [header, body, footer]) assert.deepEqual(keys(markup), expected);
  if (showPrice) assert.match(footer, /<td[^>]*data-history-metric="price"[^>]*><\/td>/);
  assert.match(footer, /data-history-metric="ready"[^>]*>0 pcs<\/td>/);
  assert.match(footer, /data-history-metric="issued"[^>]*>50 pcs<\/td>/);
}
const metreCells = renderToStaticMarkup(<table><tbody><tr><OrderHistoryMetricCells showPrice={false}
  values={{ order: 24, ready: 24, issued: 0, total: 24, unit: 'Mtr' }} /></tr></tbody></table>);
for (const key of ['order', 'ready', 'issued', 'total']) {
  assert.match(metreCells, new RegExp('data-history-metric="' + key + '"[^>]*>\\d+ Mtr</td>'));
}
import { formatGroupedOrderQuantities } from '../src/utils/orderQuantityUtils';
assert.equal(formatGroupedOrderQuantities([{ qty: 2, unit: 'Mtr' }, { qty: 3, unit: 'meters' }, { qty: 4, unit: 'Pair' }],
  row => row.qty, row => row.unit), '5 Mtr · 4 Pair');
for (const initialView of ['home', 'products', 'product-detail', 'auth']) {
  for (const memberRole of ['SALES_HEAD', 'SALES_REPRESENTATIVE', 'FACTORY_MANAGER', 'ACCOUNTING']) {
    assert.equal(getStaffStartupLanding({ initialView, memberRole, adminAuthenticated: false, repAuthenticated: false }), getLoginLandingView(memberRole));
  }
  assert.equal(getStaffStartupLanding({ initialView, adminAuthenticated: true, repAuthenticated: false }), 'admin-panel');
  assert.equal(getStaffStartupLanding({ initialView, adminAuthenticated: false, repAuthenticated: true }), 'rep-dashboard');
  assert.equal(getStaffStartupLanding({ initialView, adminAuthenticated: false, repAuthenticated: false }), null);
}
assert.equal(getStaffStartupLanding({ initialView: 'order-detail', adminAuthenticated: true, repAuthenticated: false }), null);
console.log('History column alignment and saved staff landing checks passed.');

import { CompactOrderHeading, CompactCardDetails } from '../src/components/dashboard/CompactOrderHeading';
const compactSummary = renderToStaticMarkup(<CompactOrderHeading name="Maurix Light" city="Surat" reference="OD123" timestamp="16 Dec · 12:26 pm" badges={<span>SKD LINE</span>} />);
assert.equal((compactSummary.match(/>Maurix Light<\/h3>/g) || []).length, 1);
assert.match(compactSummary, /Copy OD123/);
assert.match(compactSummary, /#OD123/);
const compactDetails = renderToStaticMarkup(<CompactCardDetails label="Items · 1 line"><p>Item specification</p></CompactCardDetails>);
assert.match(compactDetails, /<details/);
assert.doesNotMatch(compactDetails, /<details[^>]*open/);
assert.match(compactDetails, /Item specification/);
console.log('Compact operational card rendering checks passed.');

import { InlineOrderRow, PipelineSplitPane } from '../src/components/dashboard/CleanPipelineCard';
const inlineList = renderToStaticMarkup(<PipelineSplitPane>
  <InlineOrderRow summary={<strong>First order</strong>} controls={<button>Action</button>}><p>First details</p></InlineOrderRow>
  <InlineOrderRow summary={<strong>Second order</strong>}><p>Second details</p></InlineOrderRow>
</PipelineSplitPane>);
assert.match(inlineList, /data-order-row-list/);
assert.equal((inlineList.match(/data-inline-order-row/g) || []).length, 2);
assert.equal((inlineList.match(/aria-expanded="false"/g) || []).length, 2);
assert.doesNotMatch(inlineList, /<aside/);
assert.match(inlineList, /data-inline-order-summary/);
console.log('Inline order list rendering checks passed.');

import { toggleOrderSelection } from '../src/components/dashboard/CleanPipelineCard';
import { displayStatus, displayStatusInText } from '../src/utils/displayStatus';
import { THEME_PRESETS, contrastRatio } from '../src/theme/themeConfig';
const unified = renderToStaticMarkup(<PipelineSplitPane>
  <InlineOrderRow summary={<CompactOrderHeading name="Party" city="Surat" reference="OD123"
    timestamp="16 Dec" quantity="16 Pcs" stage={<span>Dispatched</span>} badges={<span>SKD LINE</span>} />}
    controls={<button>Edit</button>}><p>Details</p></InlineOrderRow>
</PipelineSplitPane>);
for (const slot of ['data-order-heading-party', 'data-order-heading-meta', 'data-order-heading-actions',
  'data-order-heading-status', 'data-order-heading-quantity', 'data-order-heading-controls']) assert.ok(unified.includes(slot));
assert.equal(toggleOrderSelection(null, 'a'), 'a');
assert.equal(toggleOrderSelection('a', 'b'), 'b');
assert.equal(toggleOrderSelection('b', 'b'), null);
assert.equal(displayStatus('PI_NOT_REQUIRED'), 'PI not required');
assert.equal(displayStatus('BILLING_PENDING'), 'Billing pending');
assert.equal(displayStatusInText('Stage: STOCK_JV_POSTED'), 'Stage: Stock JV posted');
for (const theme of THEME_PRESETS) {
  for (const surface of theme.surfaces) assert.ok(contrastRatio(surface.background, surface.textColor) >= 4.5,
    `${theme.presetId}: unreadable surface`);
}
assert.ok(THEME_PRESETS.some(theme => theme.presetId === 'black-gold-master'));
console.log('Unified header, selection, status labels and preset surface contrast checks passed.');

// Long identities remain complete in the shared header and references are copy controls.
const longIdentity = renderToStaticMarkup(<CompactOrderHeading
  name="NEW MAHASHAKTI ELECTRICALS" city="ULHASNAGAR"
  reference="OD1340151226_638" timestamp="15 Dec 2026" quantity="215 Units" />);
assert.match(longIdentity, />NEW MAHASHAKTI ELECTRICALS<\/h3>/);
assert.match(longIdentity, />ULHASNAGAR<\/span>/);
assert.match(longIdentity, /aria-label="Copy OD1340151226_638"/);
assert.match(longIdentity, />#OD1340151226_638<\/button>/);
console.log('Full party, city and copyable reference checks passed.');
assert.match(longIdentity, /data-order-heading-reference-line/);
assert.match(longIdentity, /data-order-heading-meta/);

import { UniversalActionButton } from '../src/components/common/UniversalActionButton';
const contactHeader = renderToStaticMarkup(<InlineOrderRow
  summary={<CompactOrderHeading name="Trident lights" city="Surat" reference="OD1239161226_650"
    timestamp="16 Dec 2026, 12:39 pm" quantity="138 Pcs" badges={<span>SKD LINE</span>}
    stage={<span>Material / SKD</span>} />}
  controls={<><UniversalActionButton action="edit" label="Edit" />
    <UniversalActionButton action="whatsapp" label="WhatsApp" />
    <UniversalActionButton action="call" label="Call" />
    <button data-clean-timeline>Timeline</button></>}><p>Details</p></InlineOrderRow>);
assert.match(contactHeader, /data-equal-order-actions="true"/);
const headerSlots = ['data-order-heading-party', 'data-order-heading-meta', 'data-order-heading-indicators', 'data-order-heading-actions'];
assert.ok(headerSlots.every((slot, index) => contactHeader.indexOf(slot) >= 0 &&
  (index === 0 || contactHeader.indexOf(slot) > contactHeader.indexOf(headerSlots[index - 1]))));
console.log('Four-line order header and equal contact actions checks passed.');

import { getMobileOrderStageLabel } from '../src/utils/mobileOrderStageLabel';
for (const [full, short] of [
  ['MATERIAL / SKD', 'MAT / SKD'], ['DISPATCHED', 'DISP'],
  ['MATERIAL REQUESTED', 'MAT REQST'], ['ACCEPTED', 'ACCEPT'],
  ['QC INSPECTION', 'QC'], ['IN PRODUCTION', 'PROD'], ['PACKING', 'PACK']
]) assert.equal(getMobileOrderStageLabel(full), short);
assert.equal(getMobileOrderStageLabel('DISPATCHED · PI / STOCK JV / BILLING PENDING'), 'DISP · PI / JV / BILL PEND');
assert.equal(getMobileOrderStageLabel('Unrecognized stage'), 'Unrecognized stage');
const responsiveStage = renderToStaticMarkup(<CompactOrderHeading name="New Mahashakti Electricals"
  city="Ulhasnagar" reference="OD1340151226_638" quantity="215 Units"
  stage={<span data-order-stage-badge>DISPATCHED</span>} />);
assert.match(responsiveStage, /data-stage-full="true">DISPATCHED/);
assert.match(responsiveStage, /data-stage-short="true" aria-hidden="true">DISP/);
assert.match(responsiveStage, /aria-label="DISPATCHED"/);
assert.match(responsiveStage, /data-order-heading-indicator-badges/);
console.log('Mobile stage abbreviations and full accessible labels checks passed.');

for (const count of [0, 1, 2, 3]) {
  const actions = Array.from({ length: count }, (_, index) => ({
    key: 'notification' as const, noticeId: String(index), label: 'Review update ' + index
  }));
  const card = renderToStaticMarkup(<CleanPipelineCard name="Party" city="City" reference="OD1"
    stage="ACCEPTED" quantity={1} actions={actions} onAction={() => {}}><p>Details</p></CleanPipelineCard>);
  assert.match(card, new RegExp('>' + count + ' Pending<'));
  assert.match(card, /data-clean-pipeline-toggle="true"|data-clean-pipeline-toggle=""/);
  assert.match(card, /aria-expanded="false"/);
}
console.log('Pending count control checks passed.');


import { getDeliveryTiming } from '../src/utils/deliveryPerformance';
const completed = { orderStatus: 'completed', factoryStage: 'completed', dueDate: '2026-12-16' } as any;
assert.equal(getDeliveryTiming({ ...completed, dispatchSubmittedAt: '2026-12-13T12:00:00Z' })?.label, '3 Days Early');
assert.equal(getDeliveryTiming({ ...completed, dispatchSubmittedAt: '2026-12-16T19:00:00Z' })?.label, '1 Day Late');
assert.equal(getDeliveryTiming({ ...completed, deliveredAt: '2026-12-20' })?.label, '4 Days Late');
assert.equal(getDeliveryTiming({ ...completed, completedAt: '2026-12-16T06:00:00Z' })?.label, 'On Time');
assert.equal(getDeliveryTiming({ ...completed, completedAt: '2026-12-15' })?.label, '1 Day Early');
assert.equal(getDeliveryTiming({ ...completed, dueDate: '', createdAt: '2026-12-12', deliveryTimeline: 0, completedAt: '2026-12-13' })?.label, '1 Day Late');
assert.equal(getDeliveryTiming({ ...completed, completedAt: undefined })?.kind, 'unknown');
assert.equal(getDeliveryTiming({ ...completed, orderStatus: 'cancelled' }), null);
assert.equal(getDeliveryTiming({ ...completed, orderStatus: 'processing', factoryStage: 'dispatch' }), null);
assert.equal(getDeliveryTiming({ ...completed, dueDate: '2026-02-30', completedAt: '2026-03-01' })?.kind, 'unknown');
const timingCard = renderToStaticMarkup(<CompactOrderHeading name="Party" reference="OD1"
  stage={<span data-order-stage-badge>COMPLETED</span>} badges={<span>SKD LINE</span>}
  deliveryOrder={{ ...completed, completedAt: '2026-12-18' }} />);
assert.match(timingCard, /data-delivery-timing="late"/);
assert.match(timingCard, /2 Days Late/);
assert.ok(timingCard.indexOf('COMPLETED') < timingCard.indexOf('2 Days Late'));
assert.ok(timingCard.indexOf('2 Days Late') < timingCard.indexOf('SKD LINE'));
console.log('Completed delivery timing checks passed.');

const universalTimingBadge = renderToStaticMarkup(<CompactOrderHeading name="Party" reference="OD1"
  deliveryOrder={{ ...completed, completedAt: '2026-12-18' }} />);
assert.match(universalTimingBadge, /data-delivery-timing="late"[^>]*data-theme-foreground="fixed"/);
const themeUiFixesCss = readFileSync(new URL('../src/theme-ui-fixes.css', import.meta.url), 'utf8');
assert.match(themeUiFixesCss, /:not\(\[class\*="theme-urgency-"\]\):not\(\[data-delivery-timing\]\):not\(button\)/);
assert.match(themeUiFixesCss, /\[data-delivery-timing\] \{\s*display: inline-flex;/s);
console.log('Theme-independent delivery badge contrast checks passed.');

import { InlineOrderRow } from '../src/components/dashboard/CleanPipelineCard';
import { CompactOrderHeading } from '../src/components/dashboard/CompactOrderHeading';
import { AccountingOrderRow } from '../src/components/dashboard/AccountingOrderRow';
const operationalRow = renderToStaticMarkup(<InlineOrderRow operationalActions="workflow"
  summary={<CompactOrderHeading name="Test" reference="OD1" />}
  controls={<button data-workflow-action="production-complete">Complete production</button>}
  extraControls={<button>View order</button>} extraDetails={<p>Revision summary</p>}>
  <p>Item matrix</p>
</InlineOrderRow>);
const detailStart = operationalRow.indexOf('data-clean-detail-panel');
assert.ok(operationalRow.indexOf('data-workflow-action') < detailStart);
assert.ok(operationalRow.indexOf('View order') < detailStart);
assert.ok(operationalRow.indexOf('Revision summary') > detailStart);
assert.match(operationalRow, /hidden=""/);
const accountingRow = renderToStaticMarkup(<AccountingOrderRow
  summary={<CompactOrderHeading name="Test" reference="OD1" />}
  controls={<button>View voucher</button>} preview={<p>Expanded preview</p>}>
  <p>Expanded details</p>
</AccountingOrderRow>);
assert.ok(accountingRow.indexOf('View voucher') < accountingRow.indexOf('data-accounting-card-details'));
assert.doesNotMatch(accountingRow, /Expanded preview|Expanded details/);
console.log('Order row action placement and collapsed detail checks passed.');
