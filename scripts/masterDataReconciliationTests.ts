import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ARRAY_DOMAINS,
  CATALOG_READ_QUERIES,
  READ_QUERIES,
  compareDomain,
  compareSettings,
  createCatalogReport,
  parseArguments,
  relationshipReport
} from './reconcileMasterDataSql';

assert.equal(parseArguments(['--dry-run']), 'dry-run');
assert.equal(parseArguments(['--reconcile']), 'reconcile');
assert.equal(parseArguments(['--catalog-reconcile']), 'catalog-reconcile');
assert.throws(() => parseArguments([]), /Usage:/);
assert.throws(() => parseArguments(['--apply']), /Usage:/);
assert.throws(() => parseArguments(['--catalog-reconcile', '--reconcile']), /Usage:/);
assert.throws(() => parseArguments(['--dry-run', '--reconcile']), /Usage:/);

for (const [name, query] of Object.entries(READ_QUERIES)) {
  assert.match(query.trim(), /^SELECT\b/i, `${name} must be an explicit read query`);
  assert.doesNotMatch(query, /;\s*\S/, `${name} must contain one statement`);
}
assert.match(READ_QUERIES.productTombstones, /^SELECT\b/i);
assert.deepEqual(Object.keys(CATALOG_READ_QUERIES), ['snapshot', 'products', 'categories', 'productTombstones']);
for (const query of Object.values(CATALOG_READ_QUERIES)) {
  assert.match(query.trim(), /^SELECT\b/i);
  assert.doesNotMatch(query, /\b(?:customers|members|sales_reps)\b/i);
}
assert.match(READ_QUERIES.productTombstones, /entity_type = 'product'/);
assert.doesNotMatch(READ_QUERIES.productTombstones, /\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER)\b/i);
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
const sqlNewerComparison = compareDomain(productSnapshot, [{ ...productSqlRow, updated_at: new Date('2026-11-01T10:00:02Z') }], ARRAY_DOMAINS[0]);
assert.equal(sqlNewerComparison.sqlColumnMismatchCount, 0);
assert.equal(sqlNewerComparison.sqlNewerThanKvUpdatedAtCount, 1);
assert.equal(sqlNewerComparison.matches, true);
const categorySnapshot = { categories: [{ id: 'c1', name: 'C1', slug: 'c1', description: '' }] };
const categorySqlRow = {
  id: 'c1',
  name: 'C1',
  slug: 'c1',
  description: '',
  updated_at: new Date('2026-11-01T10:00:00Z'),
  data_json: JSON.stringify(categorySnapshot.categories[0])
};
const categoryComparison = compareDomain(categorySnapshot, [categorySqlRow], ARRAY_DOMAINS[1]);
assert.equal(categoryComparison.payloadMismatchCount, 0);
assert.equal(categoryComparison.sqlColumnMismatchCount, 0);
assert.equal(categoryComparison.matches, true);
assert.equal('timestampComparison' in categoryComparison, false);

const relationships = relationshipReport({
  products: [{ id: 'p1', categoryId: 'c1' }],
  categories: [{ id: 'c1' }],
  customers: [{ id: 'u1', assignedSalesRepId: 'rep-1' }],
  salesReps: [{ id: 'rep-1' }],
  members: []
});
assert.equal(relationships.matches, true);
const sqlRelationships = relationshipReport(
  { products: [{ id: 'p1', categoryId: 'missing' }], categories: [{ id: 'c1' }] },
  {
    products: [
      { id: 'p1', category_id: 'missing', data_json: JSON.stringify({ id: 'p1', categoryId: 'c1' }) },
      { id: 'p2', category_id: 'c1', data_json: JSON.stringify({ id: 'p2', categoryId: 'missing' }) }
    ],
    categories: [{ id: 'c1' }]
  },
  [{ id: 'p1', entity_type: 'product' }]
);
assert.equal(sqlRelationships.productCategoryOrphans, 1);
assert.equal(sqlRelationships.sqlProductCategoryColumnOrphans, 1);
assert.equal(sqlRelationships.sqlProductCategoryPayloadOrphans, 1);
assert.equal(sqlRelationships.kvProductTombstoneCollisions, 1);
assert.equal(sqlRelationships.sqlProductTombstoneCollisions, 1);
assert.equal(sqlRelationships.matches, false);
const catalogReport = createCatalogReport({
  snapshot: {
    products: productSnapshot.products,
    categories: [{ id: 'c1', name: 'C1', slug: 'c1', description: '' }],
    deletedRecordIds: []
  },
  sql: {
    products: [productSqlRow],
    categories: [{ id: 'c1', name: 'C1', slug: 'c1', description: '', updated_at: new Date('2026-11-01T10:00:00Z'), data_json: JSON.stringify({ id: 'c1', name: 'C1', slug: 'c1', description: '' }) }]
  },
  tombstones: []
});
assert.equal(catalogReport.mode, 'catalog-reconcile');
assert.equal(catalogReport.readOnly, true);
assert.equal(catalogReport.matches, true);
assert.deepEqual(catalogReport.domains.map((domain: any) => domain.domain), ['products', 'categories']);

const source = readFileSync(fileURLToPath(new URL('./reconcileMasterDataSql.ts', import.meta.url)), 'utf8');
assert.doesNotMatch(source, /\b(?:initMySQLPool|loadFullRelationalDatabase|loadFromMySQL|saveToMySQL|saveDatabase|runSnapshotDomainBackfill)\b/);
assert.doesNotMatch(source, /\b(?:INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE)\b/i);
assert.match(source, /withReadOnlyMySQLConnection/);
assert.doesNotMatch(source, /--apply/);

console.log('Master-data reconciliation checks passed.');
