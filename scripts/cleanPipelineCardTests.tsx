import React from 'react';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { CleanPipelineCard } from '../src/components/dashboard/CleanPipelineCard';
const html = renderToStaticMarkup(<CleanPipelineCard name="Noble Electricals" city="Delhi" reference="#EN1"
  stage="Contacted" quantity={30} actions={[{ key: 'inquiry-pi', label: 'Review inquiry PI' }]}
  onAction={() => {}} onEdit={() => {}}><p>Item details</p></CleanPipelineCard>);
assert.match(html, /1 pending/);
assert.match(html, /aria-expanded="false"/);
assert.match(html, /hidden=""/);
assert.match(html, /30 Pcs/);
assert.match(html, /Review inquiry PI/);
console.log('Clean pipeline card rendering checks passed.');
