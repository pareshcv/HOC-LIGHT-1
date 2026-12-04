import { clampGalleryZoom, MAX_GALLERY_ZOOM, resizeGalleryAtPoint } from '../src/utils/galleryZoom';
import assert from 'node:assert/strict';
import { triggerStoredFileDownload } from '../src/utils/storedFileDownload';
import { convertPhotoBlobToJpeg } from '../src/utils/imageExport';

const originalCreateObjectUrl = URL.createObjectURL;
const originalRevokeObjectUrl = URL.revokeObjectURL;
const originalDocument = globalThis.document;
const originalCreateImageBitmap = (globalThis as any).createImageBitmap;
const bytes = new Uint8Array([0, 255, 12, 34, 128, 76, 90]);
const storedBlob = new Blob([bytes], { type: 'image/webp' });
let createdFrom: Blob | null = null;
let revokedUrl = '';
let clicked = false;
let removed = false;
let anchor: any;

try {
  URL.createObjectURL = ((blob: Blob) => {
    createdFrom = blob;
    return 'blob:stored-file-test';
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = ((url: string) => { revokedUrl = url; }) as typeof URL.revokeObjectURL;
  anchor = {
    href: '',
    download: '',
    click() { clicked = true; },
    remove() { removed = true; }
  };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => anchor,
      body: { appendChild: () => {} }
    }
  });

  (globalThis as any).createImageBitmap = async () => ({ width: 320, height: 240, close() {} });
  const canvas: any = {
    width: 0,
    height: 0,
    getContext: () => ({ fillStyle: '', fillRect() {}, drawImage() {} }),
    toBlob: (callback: (blob: Blob) => void, type: string) => callback(new Blob([new Uint8Array([255, 216, 255, 217])], { type }))
  };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: (tag: string) => tag === 'canvas' ? canvas : anchor, body: { appendChild: () => {} } }
  });
  const jpegFile = await convertPhotoBlobToJpeg(storedBlob, 'packing-photo.webp');
  assert.equal(jpegFile.type, 'image/jpeg', 'WebP media exports as a JPEG file');
  assert.equal(jpegFile.name, 'packing-photo.jpg', 'JPEG export gets a matching .jpg extension');
  assert.notDeepEqual(new Uint8Array(await jpegFile.arrayBuffer()), bytes, 'export conversion leaves stored WebP bytes unchanged');

  createdFrom = null;
  const revoke = triggerStoredFileDownload(storedBlob, 'packing-photo.webp');
  assert.equal(createdFrom, storedBlob, 'the object URL receives the original stored Blob');
  assert.deepEqual(new Uint8Array(await (createdFrom as Blob).arrayBuffer()), bytes, 'download bytes are unchanged');
  assert.equal((createdFrom as Blob).size, storedBlob.size, 'download byte size is unchanged');
  assert.equal(anchor.href, 'blob:stored-file-test');
  assert.equal(anchor.download, 'packing-photo.webp');
  assert.equal(clicked, true);
  assert.equal(removed, true);
  revoke();
  assert.equal(revokedUrl, 'blob:stored-file-test');

  console.log('Gallery download checks passed: exact stored bytes and filename are preserved.');
} finally {
  URL.createObjectURL = originalCreateObjectUrl;
  URL.revokeObjectURL = originalRevokeObjectUrl;
  Object.defineProperty(globalThis, 'document', { configurable: true, value: originalDocument });
  if (originalCreateImageBitmap) (globalThis as any).createImageBitmap = originalCreateImageBitmap;
  else delete (globalThis as any).createImageBitmap;
}

assert.equal(clampGalleryZoom(7), MAX_GALLERY_ZOOM);
assert.equal(MAX_GALLERY_ZOOM, 6);
assert.equal(clampGalleryZoom(0.25), 1);
assert.equal(clampGalleryZoom(4.5), 4.5);
assert.deepEqual(resizeGalleryAtPoint({ x: 10, y: 0 }, { x: 40, y: 20 }, { x: 45, y: 25 }, 2), { x: -15, y: -15 });
