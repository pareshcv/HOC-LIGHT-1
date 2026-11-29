import assert from 'node:assert/strict';
import { triggerStoredFileDownload } from '../src/utils/storedFileDownload';

const originalCreateObjectUrl = URL.createObjectURL;
const originalRevokeObjectUrl = URL.revokeObjectURL;
const originalDocument = globalThis.document;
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
}
