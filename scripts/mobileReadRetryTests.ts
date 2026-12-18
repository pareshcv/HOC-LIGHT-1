import assert from 'node:assert/strict';
import { fetchMobileRead } from '../src/utils/mobileReadRetry';

let phone = true;
const delays: number[] = [];
Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: {
    matchMedia: () => ({ matches: phone }),
    setTimeout: (callback: () => void, delay: number) => {
      delays.push(delay);
      return setTimeout(callback, 0);
    },
    clearTimeout
  }
});

const originalFetch = globalThis.fetch;
try {
  let calls = 0;
  globalThis.fetch = async () => new Response('', { status: ++calls < 3 ? 503 : 200 });
  assert.equal((await fetchMobileRead('/test')).status, 200);
  assert.equal(calls, 3);
  assert.deepEqual(delays, [400, 800]);

  calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('', { status: 403 }); };
  assert.equal((await fetchMobileRead('/test')).status, 403);
  assert.equal(calls, 1);

  calls = 0;
  phone = false;
  globalThis.fetch = async () => { calls++; return new Response('', { status: 503 }); };
  assert.equal((await fetchMobileRead('/test')).status, 503);
  assert.equal(calls, 1);

  phone = true;
  const controller = new AbortController();
  calls = 0;
  globalThis.fetch = async () => { calls++; controller.abort(); throw new Error('aborted'); };
  await assert.rejects(fetchMobileRead('/test', { signal: controller.signal }));
  assert.equal(calls, 1);
} finally {
  globalThis.fetch = originalFetch;
}
console.log('Mobile read retry tests passed');
