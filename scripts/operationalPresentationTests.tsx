import React from 'react';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { collectOrderAuditEvents, filterOrderHistoryTimeline } from '../src/utils/orderHistoryTimeline';
import { MixedPartFilter } from '../src/components/dashboard/MixedPartFilter';
import { OrderSupplyTypeBadges } from '../src/components/dashboard/OrderRouteBadge';
import { InlineOrderRow } from '../src/components/dashboard/CleanPipelineCard';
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
const operational = renderToStaticMarkup(<InlineOrderRow operationalActions="workflow"
  summary={<strong>Order</strong>} pendingActions={[{ key: 'workflow', workflowAction: 'store-issue', label: 'Issue material' }]}>
  <button data-workflow-action="store-issue">Issue Material</button>
</InlineOrderRow>);
assert.doesNotMatch(operational, /Pending|pending actions|Issue material →/);
assert.match(operational, /aria-label="Expand order details"/);
assert.match(operational, /data-workflow-action="store-issue"/);
const hidden = renderToStaticMarkup(<InlineOrderRow hidePending summary={<strong>Order</strong>}
  pendingActions={[{ key: 'workflow', workflowAction: 'store-issue', label: 'Issue material' }]}>
  <p>Details</p>
</InlineOrderRow>);
assert.doesNotMatch(hidden, /Pending|pending actions|Issue material →/);
assert.match(hidden, /aria-label="Expand order details"/);

for (const [file, expected] of [
  ['FactoryManagerDashboardPage.tsx', ['factory-route']],
  ['ProductionManagerDashboardPage.tsx', ['production-stock', 'production-accept', 'production-complete', 'production-qc', 'production-pack', 'production-dispatch']],
  ['StoreKeeperDashboardPage.tsx', ['store-issue', 'store-pack', 'store-dispatch']]
] as const) {
  const source = readFileSync(new URL('../src/pages/' + file, import.meta.url), 'utf8');
  assert.ok(source.includes('operationalActions='), file + ': missing operational card mode');
  assert.ok(!source.includes('workflowAction: '), file + ': operational pending shortcut remains');
  for (const action of expected) {
    assert.ok(source.includes('data-workflow-action="' + action + '"'), file + ': missing control ' + action);

  }
}
console.log('Operational shortcuts and Mixed Line history presentation checks passed.');
