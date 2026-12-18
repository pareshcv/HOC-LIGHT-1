import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CompactOrderHeading } from '../src/components/dashboard/CompactOrderHeading';
import { InlineOrderRow } from '../src/components/dashboard/CleanPipelineCard';

const markup = renderToStaticMarkup(
  <InlineOrderRow operationalActions="workflow" summary={<CompactOrderHeading name="Test" reference="OD-1" />}
    controls={<div>
      <button type="button"><span>Complete Production → Send to QC</span></button>
      <button type="button"><span>View Order</span></button>
      <button type="button"><span>Edit Department / Transfer</span></button>
    </div>}>
    <div />
  </InlineOrderRow>
);
assert.match(markup, /data-operational-row="workflow"/);
assert.match(markup, /data-order-action-symbol/);
assert.match(markup, /data-operational-qc="true">Send to QC/);
assert.match(markup, /data-action-short="true">View Order/);
assert.match(markup, /data-action-short="true">Edit Dept/);
assert.match(markup, /aria-label="Complete Production → Send to QC"/);

for (const page of ['FactoryManagerDashboardPage', 'ProductionManagerDashboardPage', 'StoreKeeperDashboardPage']) {
  const source = readFileSync(new URL('../src/pages/' + page + '.tsx', import.meta.url), 'utf8');
  assert.match(source, /<OperationalMobileOrderDetails order=\{order\}/);
  assert.match(source, /className="hidden md:contents"/);
}
const details = readFileSync(new URL('../src/components/dashboard/OperationalMobileOrderDetails.tsx', import.meta.url), 'utf8');
assert.match(details, /canViewQuotedPrice=\{false\}/);
assert.ok(details.indexOf('<OrderHistoryItemMatrix') < details.indexOf('<details'));
assert.ok(details.indexOf('<details') < details.indexOf('<OrderStagePhotosGrid'));
console.log('Operational mobile card presentation checks passed.');
