import assert from 'node:assert/strict';
import {
  getSnapshotDomainBackfillCollections,
  resolveOrdersSqlOperationalGate,
  shouldCheckOrdersSnapshotParity
} from '../server/mysqlAdapter';

const parityBlockedButSqlReady = resolveOrdersSqlOperationalGate({
  requested: true,
  schemaReady: true,
  snapshotParityReady: false,
  writePathCoverageReady: true
});
assert.equal(parityBlockedButSqlReady, true, 'row-level Orders SQL must stay available while snapshot reconciliation is incomplete');

assert.equal(resolveOrdersSqlOperationalGate({
  requested: true,
  schemaReady: false,
  snapshotParityReady: false,
  writePathCoverageReady: true
}), false, 'SQL schema readiness remains required');

assert.equal(resolveOrdersSqlOperationalGate({
  requested: true,
  schemaReady: true,
  snapshotParityReady: true,
  writePathCoverageReady: false
}), false, 'row-level write coverage remains required');

assert.equal(shouldCheckOrdersSnapshotParity(undefined, true), false, 'generic snapshot parity must not gate the independent Orders SQL cutover');
assert.equal(shouldCheckOrdersSnapshotParity('orders', true), true, 'explicit Orders reconciliation must still audit Orders parity');
assert.equal(shouldCheckOrdersSnapshotParity(undefined, false), true, 'legacy snapshot mode still checks Orders parity');

const sqlCutoverDomains = getSnapshotDomainBackfillCollections(true);
assert.equal(sqlCutoverDomains.includes('orders'), false, 'generic domain backfill must not rewrite SQL-authoritative Orders');
assert.equal(getSnapshotDomainBackfillCollections(false).includes('orders'), true, 'legacy mode retains Orders snapshot backfill');

console.log('Orders SQL cutover readiness and backfill-isolation checks passed.');
