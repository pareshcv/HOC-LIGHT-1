import assert from 'node:assert/strict';
import sharp from 'sharp';
import { encodeOperationalThumbnail, thumbnailFromDataUrl } from '../server/operationalThumbnail';
import { accountingHistoryMonth, hasOrderPiInMonth } from '../src/utils/accountingHistoryMonth';

const full = await sharp({ create: { width: 1920, height: 2560, channels: 3, background: '#486a83' } }).png().toBuffer();
const thumb = await encodeOperationalThumbnail(full);
assert.ok(thumb?.length && thumb.length <= 5120);
assert.equal((await sharp(thumb).metadata()).format, 'webp');
assert.deepEqual(thumbnailFromDataUrl('data:image/png;base64,' + full.toString('base64')), full);
assert.equal(thumbnailFromDataUrl('data:application/pdf;base64,YQ=='), null);
assert.equal(accountingHistoryMonth('2026-11-30T19:00:00Z'), '2026-12');
assert.equal(accountingHistoryMonth('04/11/2026'), '2026-11');
const order = { createdAt: '2026-10-01', piRevisions: [{ createdAt: '2026-11-04' }, { createdAt: '2026-12-04' }] };
assert.ok(hasOrderPiInMonth(order, '2026-11'));
assert.ok(hasOrderPiInMonth(order, '2026-12'));
assert.ok(!hasOrderPiInMonth(order, '2026-10'));
console.log('Operational thumbnail and accounting history month tests passed.');
