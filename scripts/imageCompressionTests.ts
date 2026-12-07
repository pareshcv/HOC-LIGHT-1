// @ts-nocheck
import assert from 'node:assert/strict';
import { compressImageDataUrlForUpload, compressImageForUpload } from '../src/utils/imageCompression';
import { formatPiSplitShareMessage } from '../src/utils/piShareMessage';

let byteFactor = 0.08;
const sourceByUrl = new Map<string, any>();
let objectUrlCounter = 0;

class MockCanvas {
  width = 0;
  height = 0;
  getContext() {
    return { imageSmoothingEnabled: false, imageSmoothingQuality: 'low', drawImage() {} };
  }
  toBlob(callback: (blob: Blob) => void, mimeType = 'image/jpeg', quality = 0.86) {
    const bytes = Math.max(64, Math.ceil(this.width * this.height * quality * byteFactor));
    callback(new Blob([new Uint8Array(bytes)], { type: mimeType }));
  }
}

class MockImage {
  naturalWidth = 0;
  naturalHeight = 0;
  width = 0;
  height = 0;
  onload: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  set src(url: string) {
    const source = sourceByUrl.get(url);
    this.naturalWidth = source?.mockWidth || 1000;
    this.naturalHeight = source?.mockHeight || 1000;
    this.width = this.naturalWidth;
    this.height = this.naturalHeight;
    queueMicrotask(() => this.onload?.({}));
  }
}

class MockFileReader {
  result: string | ArrayBuffer | null = null;
  onload: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  async readAsDataURL(blob: Blob) {
    const bytes = Buffer.from(await blob.arrayBuffer());
    this.result = `data:${blob.type || 'application/octet-stream'};base64,${bytes.toString('base64')}`;
    queueMicrotask(() => this.onload?.({ target: this }));
  }
}

const oldImage = globalThis.Image;
const oldFileReader = globalThis.FileReader;
const oldDocument = globalThis.document;
const oldCreateObjectURL = URL.createObjectURL;
const oldRevokeObjectURL = URL.revokeObjectURL;
globalThis.Image = MockImage as any;
globalThis.FileReader = MockFileReader as any;
Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => new MockCanvas() } });
URL.createObjectURL = ((blob: Blob) => {
  const url = `mock-image://${++objectUrlCounter}`;
  sourceByUrl.set(url, blob);
  return url;
}) as any;
URL.revokeObjectURL = (() => {}) as any;

function imageFile(name: string, width: number, height: number, size = 1024) {
  const file = new File([new Uint8Array(size)], name, { type: 'image/jpeg' });
  Object.defineProperties(file, {
    mockWidth: { value: width },
    mockHeight: { value: height }
  });
  return file;
}

try {
  const photo = await compressImageForUpload(imageFile('parcel.jpg', 4000, 3000), { preset: 'photo-3:4' });
  assert.equal(photo.width, 1920, 'Preset A uses 1920 px width');
  assert.equal(photo.height, 2560, 'Preset A uses 2560 px height');
  assert.equal(photo.width / photo.height, 3 / 4, 'Preset A has exact 3:4 output');
  assert(photo.sizeBytes <= 409600, 'Preset A stays under the 400 KB hard cap');
  assert(photo.sizeBytes >= 300 * 1024, 'high-detail Preset A lands in the target band when the encoder permits');

  byteFactor = 0.11;
  const document = await compressImageForUpload(imageFile('invoice.jpg', 4000, 2000), { preset: 'document', maxDimension: 2560 });
  assert.equal(document.width, 2560, 'Preset B scales the long edge to 2560 px');
  assert.equal(document.height, 1280, 'Preset B preserves the full original ratio');
  assert.equal(document.width / document.height, 2, 'Preset B does not crop document edges');
  assert(document.sizeBytes <= 409600, 'Preset B stays under the 400 KB hard cap');

  byteFactor = 0.08;
  const smallerStagePhoto = await compressImageForUpload(imageFile('small-stage.jpg', 1440, 1920, 10 * 1024), { preset: 'photo-3:4' });
  assert.equal(smallerStagePhoto.width, 1920, 'stage-photo preset upscales smaller 3:4 files to the required width');
  assert.equal(smallerStagePhoto.height, 2560, 'stage-photo preset upscales smaller 3:4 files to the required height');
  assert.equal(smallerStagePhoto.mimeType, 'image/webp', 'stage-photo upload is stored as WebP');

  byteFactor = 0.15;
  const reducedPhoto = await compressImageForUpload(imageFile('large-parcel.jpg', 4000, 3000), { preset: 'photo-3:4' });
  assert.equal(reducedPhoto.width, 1728, 'Preset A reduces resolution by one 10% step when necessary');
  assert.equal(reducedPhoto.height, 2304, 'Preset A keeps the 3:4 ratio during fallback');
  assert(reducedPhoto.sizeBytes <= 409600, 'resolution fallback still respects the 400 KB hard cap');

  byteFactor = 0.08;
  const small = imageFile('small.jpg', 700, 900, 10 * 1024);
  const preserved = await compressImageForUpload(small, { preset: 'document' });
  assert.equal(preserved.mimeType, 'image/webp', 'small dashboard JPEGs are normalized to WebP');
  assert.notEqual(preserved.file, small, 'small dashboard JPEGs do not bypass WebP normalization');

  const oversizedDataUrl = 'data:image/jpeg;base64,' + Buffer.alloc(450 * 1024, 17).toString('base64');
  const normalizedDataUrl = await compressImageDataUrlForUpload(oversizedDataUrl, { preset: 'document', maxDimension: 2560 });
  assert(normalizedDataUrl.sizeBytes <= 409600, 'base64 image uploads use the shared hard cap');
  assert.equal(normalizedDataUrl.mimeType, 'image/webp', 'large dashboard image data URLs are normalized to WebP');

  const pdf = new File([new Uint8Array([37, 80, 68, 70])], 'invoice.pdf', { type: 'application/pdf' });
  const untouchedPdf = await compressImageForUpload(pdf, { preset: 'document' });
  assert.equal(untouchedPdf.file, pdf, 'PDF attachments pass through untouched');

  const piCaption = formatPiSplitShareMessage(
    { paymentMode: 'split', cashAmount: 400, bankAmount: 600, totalAmount: 1000 },
    { partyName: 'Test Party', salesRepName: 'Dishant' },
  );
  assert.match(piCaption || '', /Cash Amount: ₹400\.00/);
  assert.match(piCaption || '', /Bank Amount: ₹600\.00/);
  assert.match(piCaption || '', /Total Amount: ₹1,000\.00/);
  assert.ok(piCaption?.startsWith('Test Party\n\nCash Amount: ₹400.00\nBank Amount: ₹600.00\nTotal Amount: ₹1,000.00\n\nPlease, find attached PI for your review and approval.'));
  assert.ok(piCaption?.endsWith('\n\nRegards,\nDishant'));

  console.log('Image compression and PI share checks passed: WebP cap, resolution fallback, PDF pass-through, and one-message payment details.');
} finally {
  if (oldImage) globalThis.Image = oldImage;
  else delete (globalThis as any).Image;
  if (oldFileReader) globalThis.FileReader = oldFileReader;
  else delete (globalThis as any).FileReader;
  if (oldDocument) Object.defineProperty(globalThis, 'document', { configurable: true, value: oldDocument });
  else delete (globalThis as any).document;
  URL.createObjectURL = oldCreateObjectURL;
  URL.revokeObjectURL = oldRevokeObjectURL;
}
