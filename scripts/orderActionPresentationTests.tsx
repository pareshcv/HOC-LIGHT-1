import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { orderActionKind } from '../src/components/common/OrderActionPresentation';
import { CompactOrderHeading } from '../src/components/dashboard/CompactOrderHeading';
import { createCrmEnquiryDraftMiddleware } from '../server/crmEnquiryHandlers';
import { buildCrmListQuery } from '../server/crmSqlRepo';

for (const [label, kind] of [
  ['Dispatch & Bilty Photos', 'dispatch'], ['Upload Packing Photo', 'photo'],
  ['Issue Material (Full / Partial)', 'material'], ['View Order', 'view'],
  ['View JV Voucher', 'document'], ['Revision Chain', 'history'],
  ['Edit Billing', 'edit'], ['Inspect Order', 'inspect'],
  ['Timeline', 'history'], ['Cancel Order', 'danger'], ['Edit Department / Transfer', 'transfer']
]) assert.equal(orderActionKind(label), kind, label);

const markup = renderToStaticMarkup(<CompactOrderHeading reference="OD1" controls={<div>
  <button>Issue material</button><button>View Order</button>
</div>} />);
assert.match(markup, /data-order-action-kind="material"/);
assert.match(markup, /data-order-action-kind="view"/);
assert.match(markup, /data-order-action-symbol="all"/);

let reads = 0;
const middleware = createCrmEnquiryDraftMiddleware({ enabled: () => true, getDatabase: () => ({}),
  repository: { listCrmRecords: async () => { reads++; throw new Error('Unexpected draft read'); } } as any });
let allowed = false;
middleware({ method: 'GET', path: '/crm/inquiry-pis', user: { role: 'ACCOUNTING' } } as any,
  {} as any, () => { allowed = true; });
assert.equal(allowed, true);
assert.equal(reads, 0, 'PI GET must not load a second full enquiry draft');
let denied = 0;
middleware({ method: 'GET', path: '/crm/inquiry-pis', user: { role: 'CUSTOMER' } } as any,
  { status(code: number) { denied = code; return this; }, json() {} } as any,
  () => { throw new Error('Unauthorized PI access'); });
assert.equal(denied, 403);
const piQuery = buildCrmListQuery({ collection: 'enquiries', actor: { role: 'ACCOUNTING', allowEnquiryPi: true }, accountingPiOnly: true });
assert.match(piQuery.sql, /inquiryPiRequired/);
assert.equal(piQuery.statusCountsSql, null, 'PI history does not need enquiry status counts');
const normalQuery = buildCrmListQuery({ collection: 'enquiries', actor: { role: 'MAIN_ADMIN' } });
assert.doesNotMatch(normalQuery.sql, /inquiryPiRequired/);
assert.ok(normalQuery.statusCountsSql);
console.log('Order action presentation and PI access tests passed');
