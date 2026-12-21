import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { extractTimelineOrderPhotos } from '../src/utils/orderStagePhotos';
import { MixedPipelineTrack } from '../src/components/dashboard/MixedPipelineTrack';
import { getLatestApprovedInquiryPi } from '../src/utils/inquiryPiHistory';
import type { InquiryPiHistoryRecord } from '../src/types';

const order = {
  id: 'master', masterOrderId: 'OD-1', parcelPhotoUrl: '/uploads/parcel.jpg',
  factoryPhotos: [{ stage: 'PACKING', photoUrl: '/uploads/a.jpg' }],
  mixedChildren: [
    { id: 'a', mixedPartCode: 'A', packingPhotoUrls: ['/uploads/a.jpg'], parcelPhotoUrl: '/uploads/parcel.jpg' },
    { id: 'b', mixedPartCode: 'B', factoryPhotos: [
      { stage: 'QC', photoUrl: '/uploads/b.jpg', uploadedBy: 'QC Staff' },
      { stage: 'PACKING', photoUrl: '/uploads/a.jpg?thumbnail=%2Fthumb.jpg' }
    ], parcelPhotoUrl: '/uploads/parcel.jpg', biltyPhotoUrl: '/uploads/bilty.pdf' }
  ]
};
const photos = extractTimelineOrderPhotos(order);
assert.equal(photos.length, 4, 'Master, child and thumbnail copies appear once');
assert.equal(photos.find(p => p.url.includes('b.jpg'))?.stageKey, 'QC');
assert.equal(photos.find(p => p.url.includes('b.jpg'))?.partCode, 'B');
assert.equal(photos.find(p => p.url.includes('parcel.jpg'))?.partCode, undefined);
assert.ok(photos.every(p => p.title.includes('OD-1')), 'Viewer references the master order');
assert.equal(extractTimelineOrderPhotos({ id: 'single', materialIssuedPhoto: '/uploads/m.jpg' })[0].stageKey, 'MATERIAL');

const auditPhoto = extractTimelineOrderPhotos({ id: 'audit-only', orderAuditTrail: [{
  stage: 'QC_COMPLETED', actorName: 'QC Staff', timestamp: '2026-12-16T10:00:00Z',
  metadata: { photoUrls: ['/uploads/qc-only.jpg'] }
}] });
assert.equal(auditPhoto[0].stageKey, 'QC');
assert.equal(auditPhoto[0].uploadedBy, 'QC Staff');

const revision = (id: string, status: InquiryPiHistoryRecord['status'], day: number): InquiryPiHistoryRecord => ({
  id, status, fileUrl: '/' + id + '.pdf', fileName: id + '.pdf',
  issuedAt: `2026-12-${day.toString().padStart(2, '0')}T10:00:00Z`
});
const history = [revision('1', 'VERIFIED', 1), revision('2', 'ACCEPTED', 2),
  revision('3', 'GENERATED', 3), revision('4', 'REJECTED', 4)];
assert.equal(getLatestApprovedInquiryPi(history)?.id, '2');
assert.equal(getLatestApprovedInquiryPi([revision('5', 'GENERATED', 5)]), undefined);
assert.equal(getLatestApprovedInquiryPi(undefined), undefined);
assert.equal(history.length, 4, 'Presentation does not delete revisions');

const stage = (key: string) => ({ key, label: key === 'material' ? 'Store Materials' : key, done: true, active: false, notApplicable: false });
const markup = renderToStaticMarkup(<MixedPipelineTrack
  shared={['placed','pi','accepted','billing','packing','dispatch'].map(stage)}
  partA={['material'].map(stage)} partB={['material','jv','production','qc'].map(stage)}
  cancelled={false} completed />);
assert.match(markup, /Part A · SKD/);
assert.match(markup, /Part B · Production Line/);
assert.match(markup, /data-mixed-lane-caption="B"/);
assert.ok(markup.indexOf('data-mixed-stage-key="a-material"') < markup.indexOf('Part A · SKD'));

const legacyHistorySource = readFileSync(new URL('../src-legacy/pages/OrderDetailHistoryPage.tsx', import.meta.url), 'utf8');
const newHistorySource = readFileSync(new URL('../src/pages/OrderDetailHistoryPage.tsx', import.meta.url), 'utf8');
for (const source of [legacyHistorySource, newHistorySource]) {
  assert.match(source, /<OrderHistoryItemMatrix\b/,
    'Old, New and Gemini order history must use the shared item matrix renderer');
  assert.match(source, /<MatrixScrollContainer itemMatrix/,
    'Order history item matrices must use the shared horizontal scroll behavior');
  assert.match(source, /data-history-item-matrix-frame/,
    'Order history matrix frame must expose the shared presentation hook');
}
assert.doesNotMatch(legacyHistorySource, /<table data-theme-order-matrix/,
  'Old view must not keep a divergent inline item matrix');

const legacyUniversalSearch = readFileSync(new URL('../src-legacy/pages/UniversalOrderSearchPage.tsx', import.meta.url), 'utf8');
const newUniversalSearch = readFileSync(new URL('../src/pages/UniversalOrderSearchPage.tsx', import.meta.url), 'utf8');
for (const source of [legacyUniversalSearch, newUniversalSearch]) {
  assert.match(source, /OrderHistoryItemMatrix/,
    'Universal Order Search must use the canonical order-history item matrix in every view');
  assert.match(source, /getOrderHistoryMatrixRows\(ord\)/,
    'Universal Order Search must use the shared mixed-line row mapping');
  assert.match(source, /MatrixScrollContainer itemMatrix/,
    'Universal Order Search item matrices must use the same horizontal scroll contract');
  assert.match(source, /canViewQuotedPrice=\{\[['"]MAIN_ADMIN['"], ['"]ADMIN['"], ['"]SALES_HEAD['"], ['"]SALES_REPRESENTATIVE['"], ['"]ACCOUNTING['"]\]/,
    'Quoted prices must retain the same role visibility in every view');
}
assert.doesNotMatch(legacyUniversalSearch, /Items Breakdown:/,
  'Old Universal Order Search must not retain the reduced chip-only item preview');

const metricColumnsSource = readFileSync(new URL('../src/components/dashboard/OrderHistoryMetricColumns.tsx', import.meta.url), 'utf8');
for (const key of ["'order'", "'price'", "'ready'", "'issued'", "'total'"]) {
  assert.ok(metricColumnsSource.includes(`key: ${key}`),
    `Shared order history matrix must include the ${key} metric column`);
}
assert.match(metricColumnsSource, /column\.key !== 'price'/,
  'Quoted price remains the only role-gated matrix metric');

const legacyThemeFixes = readFileSync(new URL('../src-legacy/theme-ui-fixes.css', import.meta.url), 'utf8');
assert.match(legacyThemeFixes, /\[data-universal-item-matrix-scroll="true"\] table \{[\s\S]*?table-layout: auto !important;[\s\S]*?width: max-content !important;/,
  'Old view must use the same matrix table sizing and horizontal scroll contract');
assert.match(legacyThemeFixes, /\[data-theme-order-matrix\] \{[\s\S]*?width: max-content;[\s\S]*?min-width: 100%;[\s\S]*?table-layout: auto;/,
  'Old view matrix columns must remain aligned without wrapping metric headers');
assert.match(legacyThemeFixes, /\[data-history-item-matrix-frame\][\s\S]*?\[data-universal-item-matrix-scroll="true"\]/,
  'Old order history frame must use the shared responsive matrix inset');

console.log('Order timeline photo, approved estimate, mixed pipeline and cross-view matrix checks passed.');
