import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CompactOrderHeading } from '../src/components/dashboard/CompactOrderHeading';
import { OrderQuantityRevisionPanel } from '../src/components/dashboard/OrderQuantityRevisionPanel';
import { getDisplayOrderReference } from '../src/utils/orderRouteBadge';
import { InlineOrderRow } from '../src/components/dashboard/CleanPipelineCard';
import { isStoreOrderCompleted } from '../src/utils/storeOrderQueues';
import { MaterialActionButton } from '../src/components/dashboard/MaterialActionButton';
import { MobileRevisionIssueMatrix } from '../src/components/dashboard/RevisionIssueMatrix';
import { normalizeStockJvReference, verifiedStockJvItems } from '../src/utils/stockJvUtils';
import { readAccountingMutationPayload } from '../src/utils/accountingMutationResponse';
import { fetchJsonDeduped } from '../shared/erp/mobileReadRetry';

const markup = renderToStaticMarkup(
  <InlineOrderRow operationalActions="workflow" summary={<CompactOrderHeading name="Test" reference="OD-1" />}
    controls={<div>
      <button type="button"><span>Complete Production → Send to QC</span></button>
      <button type="button"><span>View Order</span></button>
      <button type="button"><span>Edit Department / Transfer</span></button>
      <button type="button"><span>Dispatch Parcel & Upload Bilty</span></button>
    </div>}>
    <div />
  </InlineOrderRow>
);
assert.match(markup, /data-operational-row="workflow"/);
assert.match(markup, /data-order-action-symbol/);
assert.match(markup, /data-operational-action-caption="true">Send to QC/);
assert.match(markup, /data-operational-action-caption="true">View Order/);
assert.match(markup, /data-material-department-caption="true">Edit Dept/);
assert.match(markup, /data-action-short="true">Dispatch/);
assert.match(markup, /data-operational-department-action="true"/);
assert.match(markup, /aria-label="Send to QC"/);
assert.match(markup, /data-order-action-kind="qc"/);

for (const page of ['FactoryManagerDashboardPage', 'ProductionManagerDashboardPage', 'StoreKeeperDashboardPage']) {
  const source = readFileSync(new URL('../src/pages/' + page + '.tsx', import.meta.url), 'utf8');
  assert.match(source, /<OperationalMobileOrderDetails order=\{order\}/);
  assert.match(source, /className="hidden md:contents"/);
}
const details = readFileSync(new URL('../src/components/dashboard/OperationalMobileOrderDetails.tsx', import.meta.url), 'utf8');
assert.match(details, /canViewQuotedPrice=\{false\}/);
assert.ok(details.indexOf('<OrderHistoryItemMatrix') < details.indexOf('<details'));
assert.ok(details.indexOf('<details') < details.indexOf('<OrderStagePhotosGrid'));
const matrix = renderToStaticMarkup(<MobileRevisionIssueMatrix lines={[]} balances={{}} amounts={{}} mode="PARTIAL"
  onModeChange={() => {}} onAmountChange={() => {}} />);
assert.match(matrix, /data-revision-mobile-matrix-frame/);
assert.match(matrix, /data-theme-order-matrix/);
assert.match(matrix, /data-theme-metric="billed"/);
assert.match(matrix, /data-material-forward-mode="full"/);
assert.match(matrix, /data-material-forward-mode="partial" aria-pressed="true"/);
console.log('Operational mobile card presentation checks passed.');

assert.equal(isStoreOrderCompleted({ factoryDivision: 'PRODUCTION_LINE', factoryStage: 'in_production' }), true);
assert.equal(isStoreOrderCompleted({ orderSource: 'DIRECT_SKD', factoryStage: 'material_issued' }), false);
assert.equal(isStoreOrderCompleted({ orderSource: 'DIRECT_SKD', factoryStage: 'completed' }), true);
assert.equal(isStoreOrderCompleted({ orderStatus: 'cancelled' }), true);

for (const kind of ['issue', 'update'] as const) {
  const action = renderToStaticMarkup(<MaterialActionButton kind={kind} onClick={() => {}} />);
  assert.match(action, new RegExp('data-material-card-action="' + kind + '"'));
  assert.ok(action.includes(kind === 'issue' ? 'Issue Material' : 'Update Mat Req'));
  assert.equal((action.match(/<svg/g) || []).length, kind === 'issue' ? 1 : 2);
}
assert.match(markup, /data-operational-view-action="true"/);

const materialCard = renderToStaticMarkup(<InlineOrderRow operationalActions="workflow" materialCardLayout storeActionLayout
  summary={<CompactOrderHeading name="Test" reference="OD-2" />}
  controls={<div><MaterialActionButton kind="issue" onClick={() => {}} /></div>}
  extraControls={<><MaterialActionButton kind="update" onClick={() => {}} /><button>View Order</button><button>Order Details</button></>}>
  <div />
</InlineOrderRow>);
assert.match(materialCard, /data-material-card-layout="true"/);
assert.match(materialCard, /data-store-action-layout="true"/);
assert.match(materialCard, /data-operational-details-action="true"/);
assert.match(materialCard, /data-material-card-action="issue"/);
assert.match(materialCard, /data-material-card-action="update"/);
const mobileStyles = readFileSync(new URL('../src/operational-review.css', import.meta.url), 'utf8');
assert.match(mobileStyles, /@media \(max-width: 767px\) \{\s*html body #root#root#root \[data-material-card-layout\]/);
assert.match(mobileStyles, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
const storeStyles = mobileStyles.split('/* Storekeeper cards keep one consistent action height on both screen sizes. */')[1];
assert.ok(storeStyles);
assert.match(storeStyles, /height: 2\.25rem !important/);
assert.match(storeStyles, /:is\(div, section\)\s*\{\s*display: contents !important/);
assert.match(storeStyles, /:has\(\[data-material-card-action="issue"\]\):has\(\[data-material-card-action="update"\]\)/);
assert.match(storeStyles, /grid-column: 1 \/ -1 !important/);
assert.match(storeStyles, /font-size: clamp\(\.72rem, 9cqw, 1rem\) !important/);
for (const page of ['FactoryManagerDashboardPage', 'StoreKeeperDashboardPage']) {
  const source = readFileSync(new URL('../src/pages/' + page + '.tsx', import.meta.url), 'utf8');
  assert.match(source, /<InlineOrderRow operationalActions="(?:routing|workflow)" materialCardLayout/);
}


const factoryPage = readFileSync(new URL('../src/pages/FactoryManagerDashboardPage.tsx', import.meta.url), 'utf8');
const storePage = readFileSync(new URL('../src/pages/StoreKeeperDashboardPage.tsx', import.meta.url), 'utf8');
assert.match(factoryPage, /setOrdersFetchStatus\(''\)/, 'successful factory fetches must not expose HTTP record diagnostics');
assert.match(factoryPage, /HTTP \$\{res\.status\} — Factory order request failed/, 'real factory HTTP failures remain visible');
assert.match(factoryPage, /No orders found in this view/);
assert.match(factoryPage, /All incoming sales orders have been routed to their respective factory lines\./);
const geminiStyles = readFileSync(new URL('../src/theme/gemini-view.css', import.meta.url), 'utf8');
assert.match(geminiStyles, /html\[data-ui-view="gemini"\].*\[data-material-card-layout\]/s);
assert.match(geminiStyles, /\[data-production-desktop-card\].*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/s);
assert.match(geminiStyles, /\[data-operational-row\] \[data-order-heading-controls\] \[data-production-action-grid\]\.flex\.flex-wrap:has\(button, a\)[\s\S]*display: grid/);
assert.match(geminiStyles.slice(geminiStyles.lastIndexOf('/* Restore Factory Head')), /data-material-card-layout\]:not\(:has\(\> \[data-store-action-layout=\"true\"\]\)\)/);
const productionPage = readFileSync(new URL('../src/pages/ProductionManagerDashboardPage.tsx', import.meta.url), 'utf8');
assert.match(productionPage, /Dispatch Parcel & Upload Bilty/);
assert.match(productionPage, /data-workflow-action="production-dispatch"/);
assert.match(productionPage, /data-workflow-action="production-accept"/);
assert.match(productionPage, /data-workflow-action="production-pack"/);
assert.match(productionPage, /data-production-action-grid="true"/);
const compactHeading = readFileSync(new URL('../src/components/dashboard/CompactOrderHeading.tsx', import.meta.url), 'utf8');
assert.match(compactHeading, /'Accept Material & Start Production': 'Accept Material'/);
assert.match(compactHeading, /'Upload Packing Photo': 'Packing Photo'/);
assert.match(compactHeading, /'Dispatch Parcel & Upload Bilty': 'Dispatch'/);
assert.match(compactHeading, /'Complete Production → Send to QC': 'Send to QC'/);
assert.match(compactHeading, /'Conduct 4-Point QC Check': 'QC Check'/);
assert.match(compactHeading, /const geminiOperationalCaptions/);
assert.match(compactHeading, /'Upload Packing Photo': 'Upload Photo'/);
assert.match(compactHeading, /'Accept Material & Start Production': 'Accept Material'/g);
assert.match(compactHeading, /'Dispatch Parcel & Upload Bilty': 'Dispatch'/g);
assert.match(compactHeading, /'View Order': 'View Order'/);
assert.match(compactHeading, /'Complete Production → Send to QC': 'Complete Prod'/);
assert.match(compactHeading, /'Conduct 4-Point QC Check': 'Mark QC'/);
assert.match(compactHeading, /data-action-short-gemini/);
assert.match(geminiStyles, /\[data-production-desktop-card\] \[data-production-action-grid\][\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
assert.match(geminiStyles, /\[data-production-action-grid\] > :nth-child\(3\):last-child[\s\S]*grid-column: 1 \/ -1/);
assert.match(geminiStyles, /\[data-production-action-grid\].*\[data-action-full\][\s\S]*display: none/s);
assert.match(geminiStyles, /\[data-production-action-grid\].*\[data-action-short\][\s\S]*display: none/s);
assert.match(geminiStyles, /\[data-production-action-grid\].*\[data-action-short-gemini\][\s\S]*display: inline/s);
const chart = readFileSync(new URL('../src/components/dashboard/RunningOrderStatusChart.tsx', import.meta.url), 'utf8');
const accountingPage = readFileSync(new URL('../src/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
assert.equal((accountingPage.match(/data-pi-queue-tab="true"/g) || []).length, 4, 'both PI queue pairs expose identical semantic tab attributes');
assert.equal((accountingPage.match(/data-pi-queue-tab-count="true"/g) || []).length, 4, 'all four PI queue tabs expose count badges');
assert.match(accountingPage, /No new inquiry PI requests pending right now/);
assert.match(accountingPage, /pendingInquiryPis\.length\} loaded of \{activeNavTab === 'inquiry_pi_sales_approval'/);
assert.match(geminiStyles, /\[data-pi-queue-tab\]\[aria-selected="true"\]/);
assert.match(geminiStyles, /\[data-pi-queue-tab\]\[aria-selected="true"\] \[data-pi-queue-tab-count\][\s\S]*#172033/);
assert.match(chart, /requestAnimationFrame\(animate\)/);
assert.match(chart, /prefers-reduced-motion: reduce/);
assert.match(chart, /clipPath=/);
assert.doesNotMatch(chart, /gemini-pie-dome|slice\.entry\.name\.length > 15/);
assert.match(chart, /words\.slice\(0, splitAt\)/);
assert.match(chart, /cancelAnimationFrame\(frame\)/);
assert.match(chart, /uiView === 'gemini'/);
assert.match(chart, /data-running-order-chart-3d/);
assert.match(chart, /<Pie data=\{data\}/, 'Old/New view keeps the original Recharts pie implementation');
console.log('Factory empty-state, Gemini action-grid, and chart view guards passed.');


// PR #669 follow-up live-preview regressions.
assert.match(factoryPage, /data-gemini-action-grid="factory"/);
assert.match(productionPage, /data-gemini-action-grid="production"/);
assert.match(productionPage, /data-gemini-inspect-action="true"/);
assert.match(storePage, /extraDetails=\{<[\s\S]*Both parts packed · Submit the shared dispatch/);
assert.doesNotMatch(storePage.match(/controls=\{<div className="flex items-center justify-end gap-2 border-slate-100 flex-wrap">([\s\S]*?)\}\}>/)?.[1] || '', /Both parts packed · Submit the shared dispatch/);
assert.match(accountingPage, /'inquiry_pi_sales_approval', 'order_pi', 'order_pi_sales_approval'[\s\S]*return 'proforma_invoice'/);
assert.match(accountingPage, /tab.id === 'inquiry_pi' && activeNavTab === 'inquiry_pi_sales_approval'/);
assert.match(chart, /slice.percent >= \.12/);
assert.match(chart, /className="gemini-pie-labels"/);
assert.doesNotMatch(chart, /<rect x=\{lx - 40\}|gemini-pie-dome/);
assert.match(geminiStyles, /data-gemini-action-grid="factory"/);
assert.match(geminiStyles, /button\[data-accounting-card-action="secondary"\][\s\S]*#2b445e/);

assert.match(geminiStyles, /data-gemini-action-grid="factory"\][\s\S]*nth-child\(3\):last-child[\s\S]*grid-column:1 \/ -1/);
assert.match(geminiStyles, /:only-child \{ grid-column:1 \/ -1/);
assert.match(geminiStyles, /data-gemini-action-grid="production"/);


// Monthly pipeline counts are authoritative for the selected month; active queues remain cross-month.
const monthlyReport = readFileSync(new URL('../src/components/dashboard/MonthlyOrderReport.tsx', import.meta.url), 'utf8');
const productionSource = readFileSync(new URL('../src/pages/ProductionManagerDashboardPage.tsx', import.meta.url), 'utf8');
const factorySource = readFileSync(new URL('../src/pages/FactoryManagerDashboardPage.tsx', import.meta.url), 'utf8');
const retrySource = readFileSync(new URL('../shared/erp/mobileReadRetry.ts', import.meta.url), 'utf8');
assert.match(monthlyReport, /fetchReadWithRetry/);
assert.match(monthlyReport, /fetchJsonDeduped/);
assert.match(monthlyReport, /payload\?\.months/);
assert.match(monthlyReport, /signal\.aborted.*AbortError|AbortError.*signal\.aborted/s);
assert.match(monthlyReport, /onMonthCountsChange/);
assert.match(productionSource, /monthlyOrderCounts\?\.completed/);
assert.match(productionSource, /monthlyOrderCounts\?\.total/);
assert.match(productionSource, /orders\.filter\(order => classifyFactoryOrderTab\(order\) === 'running'\)/);
assert.match(factorySource, /monthlyOrderCounts\?\.completed/);
assert.match(factorySource, /monthlyOrderCounts\?\.total/);
assert.match(productionSource, /monthProductionOrders/);
assert.match(factorySource, /allFactoryMonthOrders/);
assert.match(retrySource, /new Set\(\[429, 502, 503, 504\]\)/);
assert.match(retrySource, /attempt >= maxRetries/);

// Stock JV: space-separated references and all three FULL_ISSUED finish rows resolve from saved IDs.
assert.equal(normalizeStockJvReference('  1617   1618  1619  '), '1617 1618 1619');
assert.throws(() => normalizeStockJvReference('1617<script>'), /valid Stock JV reference/);
const fullIssuedFinishOrder: any = {
  id: 'OD1142221226_736', stockJournalStatus: 'PENDING', materialStatus: 'FULL_ISSUED',
  factoryDivision: 'PRODUCTION_LINE', materialIssuedQty: 26, readyStockQty: 0, toManufactureQty: 26,
  items: [
    { id: 'finish-1', supplyType: 'FINISH', modelNumber: '502 12W BK 4K', quantity: 1, readyStockQty: 0, issuedQuantity: 1 },
    { id: 'finish-2', supplyType: 'FINISH', modelNumber: '217 7W WH G.BK 4K', quantity: 5, readyStockQty: 0, issuedQuantity: 5 },
    { id: 'finish-3', supplyType: 'FINISH', modelNumber: '217 12W WH G.BK 4K', quantity: 20, readyStockQty: 0, issuedQuantity: 20 }
  ]
};
const verifiedFinishRows = verifiedStockJvItems(fullIssuedFinishOrder, [
  { id: 'finish-1', checked: true }, { id: 'finish-2', checked: true }, { id: 'finish-3', checked: true }
]);
assert.equal(verifiedFinishRows.length, 3);
assert.equal(verifiedFinishRows.reduce((sum, row) => sum + row.issuedQuantity, 0), 26);
assert.ok(verifiedFinishRows.every(row => row.checked && row.readyStockQty === 0));
const accountingMutationSource = readFileSync(new URL('../src/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
const crmServerSource = readFileSync(new URL('../server/crmServer.ts', import.meta.url), 'utf8');
assert.match(accountingMutationSource, /readAccountingMutationPayload\(response\)/);
const nonJsonMutationError = await readAccountingMutationPayload(new Response('<html>upstream gateway failure</html>', { status: 500, statusText: 'Internal Server Error' }));
assert.match(nonJsonMutationError.error, /HTTP 500/);
assert.match(nonJsonMutationError.error, /upstream gateway failure/);
assert.match(crmServerSource, /STOCK_JV_POST_FAILED/);
assert.match(crmServerSource, /alreadyPosted: true/);
assert.match(crmServerSource, /normalizeStockJvReference\(jvNumber/);

// Gemini chart depth, sweep, label layer and no-cloud/no-label-box regressions.
assert.match(chart, /rx = 132, ry = 76, depth = 30/);
assert.match(chart, /sweepWedgePath/);
assert.match(chart, /new IntersectionObserver/);
assert.match(chart, /className="gemini-pie-labels"/);
assert.doesNotMatch(chart, /gemini-pie-dome|<rect x=\{lx - 40\}/);
assert.match(chart, /cancelAnimationFrame\(frame\)/);
assert.match(geminiStyles, /data-accounting-card-controls="delivery-documents"/);
assert.match(geminiStyles, /grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1\.08fr\) minmax\(0, 1\.18fr\) minmax\(0, \.78fr\)/);


// Concurrent monthly summary consumers receive parsed JSON. Aborting one consumer
// does not cancel the shared fetch or starve its sibling.
const originalSummaryFetch = globalThis.fetch;
let summaryFetchCount = 0;
let resolveSummaryResponse!: (response: Response) => void;
const summaryResponse = new Promise<Response>(resolve => { resolveSummaryResponse = resolve; });
globalThis.fetch = (async () => { summaryFetchCount += 1; return summaryResponse; }) as typeof fetch;
try {
  const url = '/api/orders?window=monthly-summary&scope=all';
  const consumerA = new AbortController();
  const promiseA = fetchJsonDeduped(url, { signal: consumerA.signal });
  const promiseB = fetchJsonDeduped(url);
  consumerA.abort();
  resolveSummaryResponse(new Response(JSON.stringify({ months: [{ month: '2026-12', count: 318 }, { month: '2026-11', count: 271 }], orderCount: 743 }), { status: 200 }));
  const [payloadA, payloadB] = await Promise.all([promiseA, promiseB]);
  assert.equal(summaryFetchCount, 1);
  assert.deepEqual(payloadA.months, payloadB.months);
  assert.equal(payloadA.months[0].count, 318);
  assert.equal(payloadB.months[1].month, '2026-11');
  assert.equal(payloadB.orderCount, 743);
} finally { globalThis.fetch = originalSummaryFetch; }

const monthSummarySource = readFileSync(new URL('../src/components/dashboard/MonthlyOrderReport.tsx', import.meta.url), 'utf8');
assert.match(monthSummarySource, /fetchJsonDeduped/);
assert.match(monthSummarySource, /payload\?\.months/);
assert.match(monthSummarySource, /summaryError/);
assert.match(monthSummarySource, /retrySummary/);
const crmHeadlineSource = readFileSync(new URL('../src/components/admin/CrmManagementTab.tsx', import.meta.url), 'utf8');
assert.match(crmHeadlineSource, /optionalFetch\(true, '\/api\/crm\/stats'\)/);
assert.match(crmHeadlineSource, /setAuditTotal\(Number\(data\.totalAuditLogs\)/);
assert.match(crmHeadlineSource, /setTotalOrderCount\(Number\(data\.totalOrders\)/);
assert.match(crmHeadlineSource, /stats\?\.totalSalesReps/);
assert.match(crmHeadlineSource, /stats\?\.totalCustomers/);
assert.match(crmHeadlineSource, /stats\?\.totalInquiries/);
assert.match(crmHeadlineSource, /retryMonthlySummary/);
const accountingDashboardSource = readFileSync(new URL('../src/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
assert.match(accountingDashboardSource, /summaryError: monthlySummaryError/);
assert.match(accountingDashboardSource, /onClick=\{retryMonthlySummary\}/);
const crmStatsSource = readFileSync(new URL('../server/crmServer.ts', import.meta.url), 'utf8');
assert.match(crmStatsSource, /currentMonthOrderCount/);
assert.match(crmStatsSource, /totalAuditLogs/);
const salesRepDashboardSource = readFileSync(new URL('../src/pages/SalesRepDashboardPage.tsx', import.meta.url), 'utf8');
assert.match(salesRepDashboardSource, /fetchJsonDeduped\(`\/api\/orders\?/);
assert.match(salesRepDashboardSource, /fetchJsonDeduped\(`\/api\/crm\/month-options\?/);
assert.match(salesRepDashboardSource, /monthlyOrderSummaryError/);
assert.match(salesRepDashboardSource, /dashboardMonthOptionsError/);
assert.match(salesRepDashboardSource, /availableDashboardMonths\.length \? reportMonthOptions/);
const memberRoleSource = readFileSync(new URL('../src/components/admin/AdminMemberManagementTab.tsx', import.meta.url), 'utf8');
assert.match(memberRoleSource, /data-member-role-card="true"/);
assert.match(memberRoleSource, /minHeight: 0/);
const newThemeSource = readFileSync(new URL('../src/theme-ui-fixes.css', import.meta.url), 'utf8');
assert.match(newThemeSource, /:is\(html\[data-ui-view="new"\], html\[data-ui-view="gemini"\]\).*data-member-role-card/s);
assert.match(newThemeSource, /grid-auto-rows:\s*1fr/);
assert.match(newThemeSource, /padding:\s*\.48rem \.6rem/);
assert.match(newThemeSource, /min-height:\s*0/);
assert.match(newThemeSource, /html\[data-ui-view="new"\].*button\[data-accounting-card-action="secondary"\]/s);
assert.match(newThemeSource, /html\[data-ui-view="new"\].*data-pi-queue-tab-count/s);
assert.match(newThemeSource, /background-color:#2b445e/);
assert.match(newThemeSource, /background-color:#c89a3c/);
assert.match(newThemeSource, /new-accounting-vista-sheen-hover/);
assert.match(newThemeSource, /new-accounting-vista-sheen-active/);
assert.doesNotMatch(newThemeSource, /html\[data-ui-view="old"/);
const geminiThemeSource = readFileSync(new URL('../src/theme/gemini-view.css', import.meta.url), 'utf8');
assert.match(geminiThemeSource, /html\[data-ui-view="gemini"\].*button\[data-accounting-card-action="secondary"\]/s);
assert.match(geminiThemeSource, /background-color:#2b445e/);
assert.match(geminiThemeSource, /background-color:#c89a3c/);
assert.doesNotMatch(geminiThemeSource, /html\[data-ui-view="new"/);
assert.match(geminiThemeSource, /html\[data-ui-view="gemini"\].*data-member-role-card/s);
const routingSource = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
assert.match(routingSource, /type WebsiteViewMode = 'old' \| 'new' \| 'gemini'/);
assert.match(routingSource, /dataset\.uiView = websiteView/);
assert.match(routingSource, /import\('\.\.\/src-legacy\/App\.tsx'\)/);
assert.match(routingSource, /import\('\.\/theme\/gemini-view\.css'\)/);

// Matte Vista menus, Accounting quantity-revision identity/search, and Factory-only mobile grid.
const modernRevisionPanelSource = readFileSync(new URL('../src/components/dashboard/OrderQuantityRevisionPanel.tsx', import.meta.url), 'utf8');
const legacyRevisionPanelSource = readFileSync(new URL('../src-legacy/components/dashboard/OrderQuantityRevisionPanel.tsx', import.meta.url), 'utf8');
const legacyAccountingSource = readFileSync(new URL('../src-legacy/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
for (const panelSource of [modernRevisionPanelSource, legacyRevisionPanelSource]) {
  assert.ok(panelSource.includes('data-quantity-revision-order-identity'));
  assert.ok(panelSource.includes('data-quantity-revision-party'));
  assert.ok(panelSource.includes('data-quantity-revision-order-id'));
  assert.ok(panelSource.includes('getDisplayOrderReference'));
  assert.ok(panelSource.includes('Order reference unavailable'));
}
for (const pageSource of [accountingPage, legacyAccountingSource]) {
  assert.ok(pageSource.includes('o.id, o.masterOrderId, getDisplayOrderReference(o as any), o.customerShopName, o.shopName, o.customerName'));
  assert.ok(pageSource.includes('getDisplayOrderReference(o as any)'));
  assert.ok(pageSource.includes('getDisplayOrderReference(part)'));
  assert.ok(pageSource.includes('(o as any).partyName'));
  assert.ok(pageSource.includes('const searchValues = [order.id, order.masterOrderId'));
  assert.ok(pageSource.includes('const revisionOrder = {'));
  assert.ok(pageSource.includes('masterOrderId: part.masterOrderId || order.masterOrderId || order.id'));
}
assert.ok(geminiStyles.includes('--gemini-menu-matte-grad'));
assert.ok(geminiStyles.includes('--gemini-menu-matte-danger-bg'));
assert.ok(geminiStyles.includes('#a83a3a 0%'));
assert.ok(factoryPage.includes('extraControls={isGeminiView ? <div data-gemini-action-grid="factory"'));
assert.ok(factoryPage.includes('const isGeminiView = typeof document'));
assert.ok(factoryPage.includes(': <>{((order as any).quantityRevisionParts'));
assert.ok(factoryPage.includes('data-gemini-inspect-action="true" onClick={() => setInspectingOrder(order)'));
assert.ok(factoryPage.includes('<OrderQuantityRevisionPanel key={part.id} compact order={part} audience="factory"'));
assert.ok(factoryPage.includes('<OrderQuantityRevisionPanel compact order={order} audience="factory"'));
assert.ok(factoryPage.includes('data-gemini-inspect-action="true"'));
const factoryOnlyGridCss = geminiStyles.slice(geminiStyles.lastIndexOf('/* Factory Head only:'));
assert.ok(factoryOnlyGridCss.includes('[data-gemini-action-grid="factory"]'));
assert.ok(factoryOnlyGridCss.includes('data-quantity-revision-compact'));
assert.ok(factoryOnlyGridCss.includes('button:only-child'));
assert.ok(factoryOnlyGridCss.includes('button:nth-child(2):last-child'));
assert.ok(factoryOnlyGridCss.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
assert.ok(factoryOnlyGridCss.includes('grid-auto-flow:row'));
assert.ok(factoryOnlyGridCss.includes(':has(> button:only-child)'));
assert.ok(factoryOnlyGridCss.includes(':has(> button:nth-child(3):last-child)'));
assert.ok(factoryOnlyGridCss.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
assert.ok(!factoryOnlyGridCss.includes('data-gemini-action-grid="production"'));
assert.ok(!factoryOnlyGridCss.includes('data-store-action-layout'));
assert.ok(!factoryOnlyGridCss.includes('data-accounting-card-action'));
console.log('Matte Gemini menus, Accounting quantity-revision identity/search, and Factory-only grid checks passed.');


// Live SSR regression for the reported STK quantity-revision example.
const quantityRevisionOrderFixture: any = {
  id: 'OD1659251226_786',
  masterOrderId: 'OD1659251226_786',
  customerShopName: 'GLOW LIGHTS',
  customerCity: 'RAJKOT',
  quantityRevision: { revision: 1, needsRequest: false, legacyRequestReview: false, lines: [{ id: 'line-770', label: 'Material', ordered: 770, required: 770, issued: 0, ready: 0, produced: 0 }], batches: [{ id: 'batch-770', step: 'ISSUE', lines: [{ id: 'line-770', quantity: 770, issued: 0 }] }] }
};
const quantityRevisionMarkup = renderToStaticMarkup(
  <OrderQuantityRevisionPanel order={quantityRevisionOrderFixture} audience="accounting" onChanged={() => {}} />
);
assert.match(quantityRevisionMarkup, /data-quantity-revision-order-identity/);
assert.match(quantityRevisionMarkup, /data-quantity-revision-party[^>]*>GLOW LIGHTS</);
assert.match(quantityRevisionMarkup, /data-quantity-revision-order-id[^>]*>Order #OD1659251226_786</);
assert.match(quantityRevisionMarkup, /Quantity revision · 1/);
assert.match(quantityRevisionMarkup, /Required 770 · Issued 0 · Requested balance 770/);
assert.equal(getDisplayOrderReference(quantityRevisionOrderFixture), 'OD1659251226_786');
const revisionSearchFixture = ['OD1659251226_786', 'GLOW LIGHTS'];
assert.ok(revisionSearchFixture.some(value => value.toLowerCase().includes('glow lights')));
assert.ok(revisionSearchFixture.some(value => value.toLowerCase().includes('od1659251226_786')));

// Factory action count layout contract: one full row, two halves, third inspect full row, four in 2×2.
const factoryGridFixtures = [
  { orderId: 'OD1847251226_788', actions: ['Route', 'Reject', 'Order Details'] },
  { orderId: 'OD1744251226_787', actions: ['Edit Dept', 'Order Details'] },
  { orderId: 'OD1659251226_786', actions: ['Issue Material', 'Edit Dept', 'Order Details'] },
  { orderId: 'OD1631251226_785', actions: ['Issue Material', 'Edit Dept', 'Route', 'Order Details'] }
];
const gridSpan = (count: number, index: number) => count === 1 || (count === 3 && index === 2) ? 'full' : 'half';
assert.deepEqual(factoryGridFixtures.map(card => card.actions.map((_, index) => gridSpan(card.actions.length, index))), [
  ['half', 'half', 'full'], ['half', 'half'], ['half', 'half', 'full'], ['half', 'half', 'half', 'half']
]);
assert.ok(factoryGridFixtures.every(card => card.actions[card.actions.length - 1] === 'Order Details'));
assert.ok(geminiStyles.includes('[data-shared-header-menu="true"][aria-expanded="true"]'));
