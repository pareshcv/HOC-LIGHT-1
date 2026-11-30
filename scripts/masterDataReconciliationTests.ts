import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ARRAY_DOMAINS,
  READ_QUERIES,
  compareDomain,
  compareSettings,
  parseArguments,
  relationshipReport
} from './reconcileMasterDataSql';

assert.equal(parseArguments(['--dry-run']), 'dry-run');
assert.equal(parseArguments(['--reconcile']), 'reconcile');
assert.throws(() => parseArguments([]), /Usage:/);
assert.throws(() => parseArguments(['--apply']), /Usage:/);
assert.throws(() => parseArguments(['--dry-run', '--reconcile']), /Usage:/);

for (const [name, query] of Object.entries(READ_QUERIES)) {
  assert.match(query.trim(), /^SELECT\b/i, `${name} must be an explicit read query`);
  assert.doesNotMatch(query, /;\s*\S/, `${name} must contain one statement`);
}
assert.deepEqual(ARRAY_DOMAINS.map(item => item.key), [
  'products', 'categories', 'customers', 'members', 'salesReps', 'compatibilityRules'
]);

const settings = compareSettings(
  { settings: { featureEnabled: false, count: 3, nested: { b: 2, a: 1 } } },
  [
    { setting_key: 'featureEnabled', setting_value: 'false' },
    { setting_key: 'count', setting_value: '3' },
    { setting_key: 'nested', setting_value: '{"a":1,"b":2}' },
    { setting_key: 'legacyText', setting_value: 'enabled-by-owner' }
  ]
);
assert.equal(settings.matches, false);
assert.equal(compareSettings(
  { settings: { legacyText: 'enabled-by-owner' } },
  [{ setting_key: 'legacyText', setting_value: 'enabled-by-owner' }]
).matches, true);

const productSnapshot = { products: [{ id: 'p1', modelNumber: 'M1', name: 'N1', categoryId: 'c1', categoryName: 'C1', wattage: '12W', price: 10, status: 'active', mainImage: '/p.jpg', updatedAt: '2026-11-01T10:00:00.000Z' }] };
const productSqlRow = { id: 'p1', model_number: 'M1', name: 'N1', category_id: 'c1', category_name: 'C1', wattage: '12W', price: 10, status: 'active', main_image: '/p.jpg', updated_at: new Date('2026-11-01T10:00:00Z'), data_json: JSON.stringify(productSnapshot.products[0]) };
assert.equal(compareDomain(productSnapshot, [productSqlRow], ARRAY_DOMAINS[0]).matches, true);
assert.equal(compareDomain(productSnapshot, [{ ...productSqlRow, updated_at: new Date('2026-11-01T10:00:02Z') }], ARRAY_DOMAINS[0]).sqlColumnMismatchCount, 1);

const relationships = relationshipReport({
  products: [{ id: 'p1', categoryId: 'c1' }],
  categories: [{ id: 'c1' }],
  customers: [{ id: 'u1', assignedSalesRepId: 'rep-1' }],
  salesReps: [{ id: 'rep-1' }],
  members: []
});
assert.equal(relationships.matches, true);

const source = readFileSync(fileURLToPath(new URL('./reconcileMasterDataSql.ts', import.meta.url)), 'utf8');
assert.doesNotMatch(source, /\b(?:initMySQLPool|loadFullRelationalDatabase|loadFromMySQL|saveToMySQL|saveDatabase|runSnapshotDomainBackfill)\b/);
assert.doesNotMatch(source, /\b(?:INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE)\b/i);
assert.match(source, /withReadOnlyMySQLConnection/);
assert.doesNotMatch(source, /--apply/);

console.log('Master-data reconciliation checks passed.');
