import React from 'react';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { collectOrderAuditEvents, filterOrderHistoryTimeline } from '../src/utils/orderHistoryTimeline';
import { MixedPartFilter } from '../src/components/dashboard/MixedPartFilter';
import { OrderSupplyTypeBadges } from '../src/components/dashboard/OrderRouteBadge';
import { MaterialActionButton } from '../src/components/dashboard/MaterialActionButton';
import { InlineOrderRow } from '../src/components/dashboard/CleanPipelineCard';
import { PiPaymentSummary } from '../src/components/dashboard/PiPaymentSummary';
import { getPiPaymentDisplayRows } from '../src/utils/piPaymentPresentation';
import { InternalProformaInvoiceGenerator } from '../src/components/dashboard/InternalProformaInvoiceGenerator';
import { AccountingOrderRow } from '../src/components/dashboard/AccountingOrderRow';
import { MixedPipelineTrack } from '../src/components/dashboard/MixedPipelineTrack';
import { shouldShowPendingActionCount } from '../src/utils/salesPendingActions';
import type { OrderAuditTrailItem, OrderRecord } from '../src/types';

const event = (id: string, stage: string, title: string): OrderAuditTrailItem => ({
  id, stage, title, description: title, timestamp: '2026-12-16T09:00:00Z',
  formattedDate: '', actorName: 'Factory Head', actorRole: 'FACTORY_MANAGER'
});
const placed = event('placed', 'ORDER_PLACED', 'Direct factory order placed');
const accepted = event('accepted', 'FACTORY_ACCEPTED', 'Factory accepted');
const order = {
  id: 'master', orderAuditTrail: [placed],
  mixedChildren: [
    { id: 'a', mixedPartCode: 'A', orderAuditTrail: [placed, accepted] },
    { id: 'b', mixedPartCode: 'B', orderAuditTrail: [placed, accepted] }
  ]
} as OrderRecord;
const events = collectOrderAuditEvents(order);
assert.equal(events.length, 3);
assert.deepEqual(events.map(e => e.historyPart), ['shared', 'A', 'B']);
assert.deepEqual(filterOrderHistoryTimeline(events, 'A').map(e => e.historyPart), ['shared', 'A']);
assert.deepEqual(filterOrderHistoryTimeline(events, 'B').map(e => e.historyPart), ['shared', 'B']);
assert.deepEqual(filterOrderHistoryTimeline(events, 'shared').map(e => e.historyPart), ['shared']);
assert.equal(filterOrderHistoryTimeline(events, 'all').length, 3);
assert.equal(collectOrderAuditEvents({ id: 'empty' } as OrderRecord).length, 0);

const filter = renderToStaticMarkup(<MixedPartFilter label="Timeline parts" value="A" onChange={() => {}} includeShared />);
assert.match(filter, /aria-label="Timeline parts"/);
assert.match(filter, /aria-pressed="true"[^>]*>\s*Part A/);
assert.match(filter, /Shared/);
const badges = renderToStaticMarkup(<OrderSupplyTypeBadges items={[{ supplyType: 'SKD' }, { supplyType: 'Strip' }]} />);
assert.match(badges, />SKD<\/span>/);
assert.match(badges, />Strip<\/span>/);
const row = renderToStaticMarkup(<InlineOrderRow summary={<strong>Order</strong>}
  pendingActions={[{ key: 'workflow', workflowAction: 'store-issue', label: 'Issue material' }]}>
  <button data-workflow-action="store-issue">Existing control</button>
</InlineOrderRow>);
assert.match(row, /<button[^>]*>Issue material →<\/button>/);
assert.match(row, /data-order-card-clickable="true"/);
assert.match(row, /data-order-click-region/);
const operational = renderToStaticMarkup(<InlineOrderRow operationalActions="workflow"
  summary={<strong>Order</strong>} controls={<button data-workflow-action="store-issue">Issue Material</button>}
  pendingActions={[{ key: 'workflow', workflowAction: 'store-issue', label: 'Issue material' }]}>
  <p>Details</p>
</InlineOrderRow>);
assert.doesNotMatch(operational, /Pending|pending actions|Issue material →/);
assert.match(operational, /aria-label="Expand order details"/);
assert.match(operational, /data-workflow-action="store-issue"/);
assert.ok(operational.indexOf('data-workflow-action') < operational.indexOf('data-clean-detail-panel'),
  'Operational controls remain visible above the collapsed details panel');
const accounting = renderToStaticMarkup(<AccountingOrderRow summary={<strong>Order</strong>}
  preview={<p>Source: SKD</p>} controls={<button>View Matrix &amp; Add Invoice</button>} expandDetails>
  <p>Production instructions</p>
</AccountingOrderRow>);
assert.doesNotMatch(accounting, /Pending|pending actions|order-pending-count/);
assert.match(accounting, /aria-expanded="false"/);
assert.match(accounting, /data-accounting-card-details="true" hidden=""/);
assert.ok(accounting.indexOf('View Matrix') < accounting.indexOf('data-accounting-card-details'),
  'Accounting actions remain visible above supplementary notes');

const payment = { cashAmount: 3000, bankAmount: 7000, totalAmount: 10000, billingComparableTotal: 10000 };
assert.deepEqual(getPiPaymentDisplayRows({ ...payment, paymentMode: 'cash' }).map(row => row.label), ['Cash', 'Billing check']);
assert.deepEqual(getPiPaymentDisplayRows({ ...payment, paymentMode: 'bank' }).map(row => row.label), ['Bank', 'Billing check']);
assert.deepEqual(getPiPaymentDisplayRows({ ...payment, paymentMode: 'split' }).map(row => row.label), ['Cash', 'Bank', 'Billing check']);
assert.deepEqual(getPiPaymentDisplayRows({ paymentMode: 'cash', cashAmount: 0 }), [{ label: 'Cash', amount: 0 }]);
assert.deepEqual(getPiPaymentDisplayRows({ paymentMode: 'bank', bankAmount: null }), []);
const cashSummary = renderToStaticMarkup(<PiPaymentSummary payment={{ ...payment, paymentMode: 'cash' }} />);
assert.match(cashSummary, /Cash/);
assert.match(cashSummary, /Billing check/);
assert.doesNotMatch(cashSummary, /Bank|Total/);
const accountingGenerator = renderToStaticMarkup(<InternalProformaInvoiceGenerator layout="accounting"
  referenceId="OD1" party="Test" items={[{ id: '1', productName: 'Light', quantity: 10, rate: 6.5 }]}
  initialSnapshot={{ paymentMode: 'cash', forceGenerate: true }} onGenerated={() => {}} />);
assert.match(accountingGenerator, /PI items and payment/);
assert.match(accountingGenerator, /PI preview/);
assert.doesNotMatch(accountingGenerator, /Show PI preview|Hide PI preview|aria-expanded/);
assert.match(accountingGenerator, /Charges, old balances and rounding/);
assert.match(accountingGenerator, /inputMode="decimal"/i);
assert.doesNotMatch(accountingGenerator, /Bank Amount:/);
const accountingSource = readFileSync(new URL('../src/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
assert.doesNotMatch(accountingSource, /<InlineOrderRow|pendingActions=/);
assert.match(accountingSource, /<CompanyRunningOrdersTab hidePendingActions/);
const accountingSearch = readFileSync(new URL('../src/pages/UniversalOrderSearchPage.tsx', import.meta.url), 'utf8');
assert.match(accountingSearch, /=== 'ACCOUNTING' \|\| !shouldShowPendingActionCount/);
const accountingButtons = accountingSource.match(/<button\b[\s\S]*?<\/button>/g) || [];
const accountingLive = JSON.parse(readFileSync(new URL('./fixtures/accountingLiveButtons.json', import.meta.url), 'utf8')) as
  Record<string, { className: string; icon: [string, string] }>;
for (const [label, expected] of Object.entries(accountingLive)) {
  const button = accountingButtons.find(item => item.includes(label));
  assert.ok(button, 'Missing accounting button: ' + label);
  assert.equal(button.match(/className="([^"]+)"/)?.[1], expected.className, 'Live class changed: ' + label);
  assert.deepEqual(button.match(/<([A-Z][A-Za-z0-9]*) className="([^"]+)"/)?.slice(1), expected.icon, 'Live icon changed: ' + label);
}
const hidden = renderToStaticMarkup(<InlineOrderRow hidePending summary={<strong>Order</strong>}
  pendingActions={[{ key: 'workflow', workflowAction: 'store-issue', label: 'Issue material' }]}>
  <p>Details</p>
</InlineOrderRow>);
assert.doesNotMatch(hidden, /Pending|pending actions|Issue material →/);
assert.match(hidden, /aria-label="Expand order details"/);

for (const [role, visible] of [
  ['SALES_REPRESENTATIVE', true], ['SALES_REP', true], ['SALES_HEAD', true], ['ACCOUNTING', true],
  ['FACTORY_MANAGER', false], ['PRODUCTION_TEAM', false], ['STORE_KEEPER_WAREHOUSE', false],
  ['MAIN_ADMIN', false], ['CUSTOMER', false], ['PCB_JOB_WORK_PARTY', false]
] as const) {
  assert.equal(shouldShowPendingActionCount(role), visible, role);
  const markup = renderToStaticMarkup(<InlineOrderRow hidePending={!shouldShowPendingActionCount(role)}
    summary={<strong>Order</strong>} pendingActions={[{ key: 'notification', label: 'Review order update' }]}>
    <p>Details</p>
  </InlineOrderRow>);
  assert.equal(markup.includes('1 Pending'), visible, role + ': visible pending count');
  assert.equal(markup.includes('Review order update →'), visible, role + ': visible pending action');
}

const milestone = (key: string, label: string) => ({ key, label, done: true, active: false, notApplicable: false });
const mixedTrack = renderToStaticMarkup(<MixedPipelineTrack
  shared={['placed', 'pi', 'accepted', 'billing', 'packing', 'dispatch'].map(key => milestone(key, key))}
  partA={[milestone('material', 'Material / SKD')]}
  partB={['material', 'jv', 'production', 'qc'].map(key => milestone(key, key))}
  cancelled={false} completed={false} />);
const partAX = mixedTrack.match(/data-mixed-part="A"[^>]*style="left:([^;]+);top:/)?.[1];
assert.equal(partAX, '50%', 'Part A is centered between the fork and join');
assert.match(mixedTrack, /data-mixed-pipeline-width="1120"/);
assert.match(mixedTrack, /min-w-\[1120px\]/);
assert.match(mixedTrack, /h-\[158px\]/);
assert.match(mixedTrack, /data-mixed-lane-caption="B"/);
assert.match(mixedTrack, /M280 52 H300 L340 20 H780 L820 52/);
assert.match(mixedTrack, /M280 52 H300 L340 84/);

const css = readFileSync(new URL('../src/theme-ui-fixes.css', import.meta.url), 'utf8');
assert.doesNotMatch(css, /\[data-operational-actions\]/, 'Operational button overrides must remain removed');
assert.match(css, /Desktop order lists keep the identity, status and actions on one row/);

// Preserve the live button classes and icons at every breakpoint.
const liveButtons = JSON.parse(readFileSync(new URL('./fixtures/operationalLiveButtons.json', import.meta.url), 'utf8')) as
  Record<string, Record<string, { className: string; icon: { name: string; className: string } }[]>>;
for (const [page, labels] of Object.entries(liveButtons)) {
  const source = readFileSync(new URL('../src/pages/' + page + '.tsx', import.meta.url), 'utf8');
  const buttons = source.match(/<button\b[\s\S]*?<\/button>/g) || [];
  for (const [label, expected] of Object.entries(labels)) {
    if (page === 'StoreKeeperDashboardPage' && label === 'Issue Material (Full / Partial)') {
      assert.match(source, /<MaterialActionButton kind="issue" workflowAction="store-issue"/);
      const issue = renderToStaticMarkup(<MaterialActionButton kind="issue" workflowAction="store-issue" onClick={() => {}} />);
      assert.match(issue, /data-material-card-action="issue"/);
      assert.match(issue, /lucide-boxes/);
      assert.match(issue, /Issue Material/);
      continue;
    }
    const matches = buttons.filter(button => button.includes('<span>' + label + '</span>'));
    const actual = matches.map(button => ({
      className: button.match(/className="([^"]*)"/)?.[1],
      icon: { name: button.match(/<([A-Z][A-Za-z0-9]*) className="([^"]+)"/)?.[1],
        className: button.match(/<([A-Z][A-Za-z0-9]*) className="([^"]+)"/)?.[2] }
    }));
    assert.deepEqual(actual, page === 'FactoryManagerDashboardPage' ? expected.slice(0, 1) : expected, page + ': live button presentation changed for ' + label);
    assert.ok(matches.every(button => !button.includes('data-theme-foreground="fixed"')),
      page + ': unexpected foreground override for ' + label);
  }
}

for (const [file, expectedHiddenCount] of [
  ['../src/components/admin/CrmManagementTab.tsx', 2],
  ['../src/components/admin/AdminOrderRequestsTab.tsx', 1]
] as const) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  assert.ok((source.match(/<InlineOrderRow hidePending/g) || []).length >= expectedHiddenCount,
    file + ': admin rows should not show pending counts');
}

for (const [file, expected] of [
  ['FactoryManagerDashboardPage.tsx', []],
  ['ProductionManagerDashboardPage.tsx', ['production-stock', 'production-accept', 'production-complete', 'production-qc', 'production-pack', 'production-dispatch']],
  ['StoreKeeperDashboardPage.tsx', ['store-issue', 'store-pack', 'store-dispatch']]
] as const) {
  const source = readFileSync(new URL('../src/pages/' + file, import.meta.url), 'utf8');
  assert.ok(source.includes('operationalActions='), file + ': missing operational card mode');
  assert.ok(!source.includes('workflowAction: '), file + ': operational pending shortcut remains');
  for (const action of expected) {
    const sharedStoreIssue = action === 'store-issue' && source.includes('workflowAction="store-issue"');
    assert.ok(sharedStoreIssue || source.includes('data-workflow-action="' + action + '"'), file + ': missing control ' + action);

  }
}
console.log('Operational shortcuts and Mixed Line history presentation checks passed.');
