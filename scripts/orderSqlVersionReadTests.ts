import assert from 'node:assert/strict';
import { applySqlOrderVersion } from '../server/persistenceUtils';

const stalePayload = { id: 'stale-id', version: 3, orderStatus: 'PENDING' };
const authoritative = applySqlOrderVersion(stalePayload, { id: 'OD-442', version: 6 });
assert.deepEqual(authoritative, { id: 'OD-442', version: 6, orderStatus: 'PENDING' });
assert.deepEqual(stalePayload, { id: 'stale-id', version: 3, orderStatus: 'PENDING' }, 'normalization must not mutate cached JSON');

assert.deepEqual(
  applySqlOrderVersion({ id: 'OD-1', version: 4 }, { id: 'OD-1', version: 2 }),
  { id: 'OD-1', version: 2 },
  'a valid SQL version is authoritative even if it is lower than stale JSON'
);
assert.deepEqual(
  applySqlOrderVersion({ id: 'OD-1', version: 4 }, { id: 'OD-1', version: null }),
  { id: 'OD-1', version: 4 },
  'invalid SQL versions preserve the payload version'
);
assert.deepEqual(
  applySqlOrderVersion({ id: 'OD-1', version: 4 }, { id: 'OD-1', version: 0 }),
  { id: 'OD-1', version: 4 },
  'zero is not a valid optimistic-lock version'
);
assert.deepEqual(
  applySqlOrderVersion({ version: 2 }, { id: 'OD-2', version: 2 }),
  { id: 'OD-2', version: 2 },
  'the SQL primary key is canonical'
);

console.log('SQL order version authority regression tests passed.');
