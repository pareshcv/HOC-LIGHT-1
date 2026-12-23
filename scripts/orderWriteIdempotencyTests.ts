import assert from 'node:assert/strict';
import { beginOrderWriteAttempt } from '../src/utils/orderWriteIdempotency';

const values = new Map<string, string>();
Object.defineProperty(globalThis, 'sessionStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); }
  }
});

const scope = 'order-write:POST:/api/orders/order-743/route-division';
const productionPayload = { division: 'PRODUCTION_LINE', memberId: 'operator-1' };
const first = beginOrderWriteAttempt(scope, productionPayload);
const concurrentDuplicate = beginOrderWriteAttempt(scope, productionPayload);
assert.equal(concurrentDuplicate.key, first.key, 'unchanged concurrent submissions reuse the same idempotency key');

const switchedDepartment = beginOrderWriteAttempt(scope, { division: 'MIXED', memberId: 'operator-1' });
assert.notEqual(switchedDepartment.key, first.key, 'changing department/payload creates a fresh attempt key');
switchedDepartment.settle(425);
assert.equal(beginOrderWriteAttempt(scope, { division: 'MIXED', memberId: 'operator-1' }).key, switchedDepartment.key,
  'retryable in-flight response retains the same attempt key');

switchedDepartment.settle(401);
const afterAuthReconnect = beginOrderWriteAttempt(scope, { division: 'MIXED', memberId: 'operator-1' });
assert.notEqual(afterAuthReconnect.key, switchedDepartment.key, 'terminal auth response retires the stale key');

afterAuthReconnect.settle(503);
assert.equal(beginOrderWriteAttempt(scope, { division: 'MIXED', memberId: 'operator-1' }).key, afterAuthReconnect.key,
  'ambiguous server errors retain the key for safe retry');
afterAuthReconnect.settle(200);
assert.notEqual(beginOrderWriteAttempt(scope, { division: 'MIXED', memberId: 'operator-1' }).key, afterAuthReconnect.key,
  'successful completion retires the attempt key');

console.log('Order write idempotency client tests passed.');
