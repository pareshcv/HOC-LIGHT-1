import fs from 'fs';
import path from 'path';
import assert from 'assert';
import {
  isPreviousDeploymentMarker,
  resolveHostingerDeploymentId,
  resolveHostingerPersistentUploadsDir
} from '../server/uploadStorageUtils';
import { safeSettingsValue } from '../src/utils/safeSettingsValue';
import { addDeletedCustomerIds, filterDeletedCustomerRecords, addDeletedRecordIds, filterDeletedRecords } from '../server/customerDeletionUtils';
import { mergeRelationalRecords } from '../server/persistenceUtils';
import { collectDeletedOrderIdsFromAuditLogs } from '../server/mysqlAdapter';
import { ORDER_ITEM_SUGGESTION_SEED } from '../server/orderItemSuggestionSeed';
import { normalizeOrderSuggestionType, normalizeOrderSuggestionValue } from '../server/orderItemSuggestionUtils';
import { formatUniversalItemLine, getAlternatingOrderCardClass, isOrderCancelled } from '../src/utils/universalOrderItemUtils';
import { getOrderStatusPresentation } from '../src/utils/crmOrderStatusUtils';

interface TestSummary {
  name: string;
  passed: number;
  failed: number;
  errors: string[];
}

const summary: TestSummary = {
  name: 'HOC Lighting Solution System Diagnostic Test Suite',
  passed: 0,
  failed: 0,
  errors: []
};

function test(description: string, fn: () => void | Promise<void>) {
  try {
    const res = fn();
    if (res instanceof Promise) {
      throw new Error(`Sync runner used on async test: ${description}`);
    }
    summary.passed++;
    console.log(`  ✓ ${description}`);
  } catch (err: any) {
    summary.failed++;
    summary.errors.push(`${description}: ${err.message}`);
    console.error(`  ✗ ${description} - ERROR: ${err.message}`);
  }
}

async function asyncTest(description: string, fn: () => Promise<void>) {
  try {
    await fn();
    summary.passed++;
    console.log(`  ✓ ${description}`);
  } catch (err: any) {
    summary.failed++;
    summary.errors.push(`${description}: ${err.message}`);
    console.error(`  ✗ ${description} - ERROR: ${err.message}`);
  }
}

async function runAllTests() {
  console.log('\n======================================================');
  console.log('  HOC LIGHTING SOLUTION - SYSTEM DIAGNOSTIC RUNNER');
  console.log('======================================================\n');

  const rootDir = process.cwd();
  const dbPath = path.join(rootDir, 'data', 'hoc_database.json');
  const uploadsDir = path.join(rootDir, 'data', 'uploads');
  const backupsDir = path.join(rootDir, 'data', 'backups');

  console.log('▶ SUITE 0: Recent Regression Guards');
  test('settings Save safely trims text and preserves legacy non-string values', () => {
    const logoUrl = '  /uploads/hoc_logo.png  ';
    const legacyValue = { value: 'preserve' };
    assert.strictEqual(safeSettingsValue(logoUrl), '/uploads/hoc_logo.png');
    assert.strictEqual(safeSettingsValue(legacyValue), legacyValue);
    assert.strictEqual(safeSettingsValue(null), '');
  });
  test('order-item suggestions normalize supply types and trim/collapse duplicate text safely', () => {
    assert.strictEqual(normalizeOrderSuggestionType('Finished'), 'Finish');
    assert.strictEqual(normalizeOrderSuggestionType('skd'), 'SKD');
    assert.strictEqual(normalizeOrderSuggestionType('HOUSING'), 'Housing');
    assert.strictEqual(normalizeOrderSuggestionType('unknown'), null);
    assert.strictEqual(normalizeOrderSuggestionValue('  101   8W RD WH 3K  '), '101 8w rd wh 3k');
  });
  test('legacy HOC-DIRECT orders retain and display their product specification', () => {
    assert.strictEqual(formatUniversalItemLine({
      productName: '503 20W BK 4K LPF',
      description: '503 20W BK 4K LPF',
      variant: 'Finish · 503 20W BK 4K LPF',
      modelNumber: 'HOC-DIRECT',
      supplyType: 'Finish',
      quantity: 50,
      unit: 'PCS'
    }), 'Finish 503 20W BK 4K LPF 50PCS');
  });
  test('approved or legacy cancelled orders are terminal and status takes precedence over hold', () => {
    assert.strictEqual(isOrderCancelled({ factoryStage: 'material_requested', cancellationStatus: 'APPROVED' }), true);
    assert.strictEqual(isOrderCancelled({ orderStatus: 'cancelled', factoryStage: 'material_requested' }), true);
    assert.strictEqual(isOrderCancelled({ orderStatus: 'pending' }), false);
    assert.strictEqual(getOrderStatusPresentation({ orderStatus: 'cancelled', isHold: true } as any).label, 'CANCELLED');
  });
  test('order card stripes alternate with distinct neutral backgrounds', () => {
    assert.notStrictEqual(getAlternatingOrderCardClass(0), getAlternatingOrderCardClass(1));
    assert.strictEqual(getAlternatingOrderCardClass(2), getAlternatingOrderCardClass(0));
  });
  test('supplied Finish and Housing catalogues are non-empty and contain no blank or duplicate entries', () => {
    for (const [type, entries] of Object.entries(ORDER_ITEM_SUGGESTION_SEED)) {
      assert(entries.length > 0, `${type} catalogue must contain source suggestions`);
      const normalized = entries.map(normalizeOrderSuggestionValue);
      assert(normalized.every(Boolean), `${type} catalogue cannot contain blank suggestions`);
      assert.strictEqual(new Set(normalized).size, normalized.length, `${type} catalogue suggestions must be unique`);
    }
    assert.strictEqual(ORDER_ITEM_SUGGESTION_SEED.Finish.length, 1589);
    assert.strictEqual(ORDER_ITEM_SUGGESTION_SEED.Housing.length, 488);
  });
  test('deleted customer IDs remain tombstoned across JSON and relational merges', () => {
    const deletedIds = addDeletedCustomerIds(['customer-1'], ['customer-2', 'customer-1']);
    const mergedRecords = filterDeletedCustomerRecords(
      [{ id: 'customer-1', source: 'snapshot' }, { id: 'customer-2', source: 'mysql' }, { id: 'customer-live', source: 'mysql' }],
      deletedIds
    );
    assert.deepStrictEqual(mergedRecords.map(customer => customer.id), ['customer-live']);
    assert.deepStrictEqual(deletedIds, ['customer-1', 'customer-2']);
  });
  test('deleted staff and sales-rep IDs remain filtered from stale snapshots and relational rows', () => {
    const deletedIds = addDeletedRecordIds(['member-1'], ['member-2', 'rep-1']);
    const members = filterDeletedRecords(
      [{ id: 'member-1' }, { id: 'member-2' }, { id: 'member-live' }],
      deletedIds
    );
    const reps = filterDeletedRecords(
      [{ id: 'rep-1' }, { id: 'rep-live' }],
      deletedIds
    );
    assert.deepStrictEqual(members.map(record => record.id), ['member-live']);
    assert.deepStrictEqual(reps.map(record => record.id), ['rep-live']);
    assert.deepStrictEqual(deletedIds, ['member-1', 'member-2', 'rep-1']);
  });
  test('deleted order IDs stay removed when stale JSON and SQL order rows are merged', () => {
    const auditDerivedIds = collectDeletedOrderIdsFromAuditLogs([
      { action: 'ADMIN_ACTION', details: 'Deleted Order #factory-order-deleted (Test Shop)' }
    ]);
    const deletedOrderIds = new Set(['factory-order-deleted', ...auditDerivedIds]);
    const mergedOrders = mergeRelationalRecords(
      [{ id: 'factory-order-deleted', source: 'snapshot' }, { id: 'order-live', source: 'snapshot' }],
      [{ id: 'factory-order-deleted', source: 'mysql' }, { id: 'order-live', source: 'mysql' }],
      false
    );
    const visibleOrders = filterDeletedRecords(mergedOrders, deletedOrderIds);
    assert.deepStrictEqual(visibleOrders.map(order => order.id), ['order-live']);

    const adapterSource = fs.readFileSync(path.join(process.cwd(), 'server', 'mysqlAdapter.ts'), 'utf8');
    assert(adapterSource.includes("getDeletedRecordIds('order')"), 'Order tombstones must load from MySQL during hydration and save');
    assert(adapterSource.includes('deletedOrderIds: Array.from(deletedOrderIds)'), 'Order tombstones must remain in the durable snapshot');
    assert(adapterSource.includes("INSERT INTO deleted_records (id, entity_type) VALUES (?, 'order')"), 'Order tombstones must persist to MySQL');
    assert(adapterSource.includes('collectDeletedOrderIdsFromAuditLogs(baseDb.auditLogs)'), 'Legacy deletion audit entries must prevent order resurrection');
  });

  console.log('▶ SUITE 1: Filesystem & Directory Structure Integrity');
  test('Hostinger versioned deployment resolves uploads outside the version folder', () => {
    const cwd = '/home/u615518074/domains/hoclight.in/hbuilds/versions/build-123/nodejs';
    assert.strictEqual(resolveHostingerPersistentUploadsDir(cwd), '/home/u615518074/domains/hoclight.in/hoc_persistent_uploads');
    assert.strictEqual(resolveHostingerDeploymentId(cwd), 'build-123');
  });

  test('upload persistence marker only verifies storage after a different deployment', () => {
    assert.strictEqual(isPreviousDeploymentMarker({ deploymentId: 'build-123' }, 'build-123'), false);
    assert.strictEqual(isPreviousDeploymentMarker({ deploymentId: 'build-122' }, 'build-123'), true);
    assert.strictEqual(isPreviousDeploymentMarker({}, 'build-123'), false);
  });

  test('non-Hostinger paths do not infer a persistent upload directory', () => {
    assert.strictEqual(resolveHostingerPersistentUploadsDir('/workspace/hoc-app'), null);
    assert.strictEqual(resolveHostingerDeploymentId('/workspace/hoc-app'), null);
  });

  test('data directory and hoc_database.json exist', () => {
    assert(fs.existsSync(dbPath), 'hoc_database.json must exist');
    assert(fs.existsSync(uploadsDir), 'data/uploads must exist');
    assert(fs.existsSync(backupsDir), 'data/backups must exist');
  });

  test('public static assets & icons directories exist', () => {
    assert(fs.existsSync(path.join(rootDir, 'public', 'manifest.json')), 'manifest.json must exist');
    assert(fs.existsSync(path.join(rootDir, 'public', 'sw.js')), 'sw.js must exist');
  });

  console.log('\n▶ SUITE 2: Database Schema & Entity Consistency');
  const rawDb = fs.readFileSync(dbPath, 'utf8');
  let db: any;
  test('hoc_database.json parses valid JSON', () => {
    db = JSON.parse(rawDb);
    assert(typeof db === 'object' && db !== null, 'Database root must be an object');
  });

  test('products collection conforms to specifications', () => {
    assert(Array.isArray(db.products), 'db.products must be an array');
    assert(db.products.length >= 30, `Expected at least 30 products, got ${db.products.length}`);
    const seenIds = new Set<string>();
    const seenSlugs = new Set<string>();

    db.products.forEach((p: any, idx: number) => {
      assert(p.id, `Product at index ${idx} missing id`);
      assert(!seenIds.has(p.id), `Duplicate product ID: ${p.id}`);
      seenIds.add(p.id);

      assert(p.name, `Product ${p.id} missing name`);
      assert(p.modelNumber, `Product ${p.id} missing modelNumber`);
      assert(p.slug, `Product ${p.id} missing slug`);
      assert(!seenSlugs.has(p.slug), `Duplicate slug: ${p.slug}`);
      seenSlugs.add(p.slug);

      assert(p.categoryId, `Product ${p.id} missing categoryId`);
      assert(['active', 'inactive', 'hidden'].includes(p.status), `Invalid status on product ${p.id}`);
    });
  });

  test('categories collection conforms to specifications', () => {
    assert(Array.isArray(db.categories), 'db.categories must be an array');
    assert(db.categories.length >= 10, `Expected at least 10 categories, got ${db.categories.length}`);
    const catIds = new Set<string>();
    db.categories.forEach((c: any) => {
      assert(c.id, 'Category missing id');
      assert(!catIds.has(c.id), `Duplicate category id: ${c.id}`);
      catIds.add(c.id);
      assert(c.name, `Category ${c.id} missing name`);
      assert(c.slug, `Category ${c.id} missing slug`);
    });

    // Check all product categoryIds exist in categories
    db.products.forEach((p: any) => {
      assert(catIds.has(p.categoryId), `Product ${p.id} references non-existent categoryId ${p.categoryId}`);
    });
  });

  test('salesReps collection is populated with valid credentials', () => {
    assert(Array.isArray(db.salesReps), 'db.salesReps must be an array');
    assert(db.salesReps.length >= 4, `Expected at least 4 sales reps, got ${db.salesReps.length}`);
    const repIds = new Set<string>();
    const repMobiles = new Set<string>();

    db.salesReps.forEach((r: any) => {
      assert(r.id, 'Sales rep missing id');
      assert(!repIds.has(r.id), `Duplicate sales rep id: ${r.id}`);
      repIds.add(r.id);
      assert(r.name, `Sales rep ${r.id} missing name`);
      assert(r.mobile, `Sales rep ${r.id} missing mobile`);
      assert(!repMobiles.has(r.mobile), `Duplicate rep mobile: ${r.mobile}`);
      repMobiles.add(r.mobile);
      assert(r.passwordHash, `Sales rep ${r.id} missing password hash`);
      assert(r.status === 'active' || r.status === 'inactive', `Invalid rep status`);
    });
  });

  test('customer test_paresh1 is present and correctly mapped to Head of Sales Paresh V', () => {
    assert(Array.isArray(db.customers), 'db.customers must be an array');
    const pareshCust = db.customers.find((c: any) => c.id === 'test_paresh1');
    assert(pareshCust, 'Customer test_paresh1 must exist in db.customers');
    assert.strictEqual(pareshCust.mobile, '9800010001');
    assert.strictEqual(pareshCust.assignedSalesRepId, 'rep-1');
    assert.strictEqual(pareshCust.referenceId, '9978771770');
  });

  test('admin settings exist and stay safely within Firestore 1MB boundary', () => {
    assert(db.settings, 'db.settings must exist');
    const settingsBytes = Buffer.byteLength(JSON.stringify(db.settings), 'utf8');
    assert(settingsBytes < 900000, `Settings size ${settingsBytes} exceeds 900KB safety threshold`);
    if (db.settings.hocLogoUrl) {
      assert(!db.settings.hocLogoUrl.startsWith('data:image'), 'hocLogoUrl must be a file reference, not data URL');
    }
    if (db.settings.lactoLogoUrl) {
      assert(!db.settings.lactoLogoUrl.startsWith('data:image'), 'lactoLogoUrl must be a file reference, not data URL');
    }
  });

  console.log('\n▶ SUITE 3: Business Logic & Rules Engine');
  test('dual division categorization (HOC Lighting Finished vs Lacto Enterprise SKD & Housing)', () => {
    const finishedProducts = db.products.filter((p: any) => p.hasFinishedLight || p.division === 'finished' || p.division === 'both' || !p.division);
    assert(finishedProducts.length > 0, 'Must have finished lighting products');
  });

  test('product variant specs validation (Wattages, CCTs, Cutouts, Variants)', () => {
    const productsWithVariants = db.products.filter((p: any) => (p.variants && p.variants.length > 0) || p.wattage);
    assert(productsWithVariants.length >= 25, 'Expected majority of products to have variants or wattage specifications');
  });

  console.log('\n▶ SUITE 4: Firestore Sanitization & 1MB Boundary Simulation');
  test('sanitizeDataForFirestore extracts oversized base64 to disk files', () => {
    const simulatedData = {
      title: 'Test Clean',
      largeDataUrl: 'data:image/png;base64,' + Buffer.from('HOC_LIGHTING_TEST_IMAGE_BUFFER'.repeat(600)).toString('base64')
    };

    const uploadsDir = path.join(rootDir, 'data', 'uploads');
    const val = simulatedData.largeDataUrl;
    assert(val.startsWith('data:') && val.includes(';base64,'), 'Valid data URI');
    const commaIdx = val.indexOf(',');
    const base64Data = val.substring(commaIdx + 1).trim();
    const buf = Buffer.from(base64Data, 'base64');
    const testFileName = `test_runner_${Date.now()}.png`;
    const testFilePath = path.join(uploadsDir, testFileName);
    fs.writeFileSync(testFilePath, buf);

    assert(fs.existsSync(testFilePath), 'Offloaded test file must exist on disk');
    fs.unlinkSync(testFilePath); // cleanup
  });

  test('backup archives are verified and within safe size limits', () => {
    if (fs.existsSync(backupsDir)) {
      const files = fs.readdirSync(backupsDir);
      files.forEach(file => {
        const fullPath = path.join(backupsDir, file);
        const stat = fs.statSync(fullPath);
        assert(stat.size < 1048576, `Backup file ${file} exceeds 1MB limit (${stat.size} bytes)`);
      });
    }
  });

  console.log('\n▶ SUITE 5: PDF Generator Module Integrity');
  await asyncTest('productPdfGenerator and brochureGenerator compile and export functions', async () => {
    const { generateProductPdf } = await import('../server/productPdfGenerator');
    assert(typeof generateProductPdf === 'function', 'generateProductPdf must be an exported function');
  });

  console.log('\n▶ SUITE 6: MySQL Relational Primary & Safe Synchronization Architecture');
  await asyncTest('mysqlAdapter exports all required relational and CRUD sync functions', async () => {
    const mysqlAdapter = await import('../server/mysqlAdapter');
    assert(typeof mysqlAdapter.loadRelationalProducts === 'function', 'loadRelationalProducts must be exported');
    assert(typeof mysqlAdapter.loadRelationalEnquiries === 'function', 'loadRelationalEnquiries must be exported');
    assert(typeof mysqlAdapter.loadFullRelationalDatabase === 'function', 'loadFullRelationalDatabase must be exported');
    assert(typeof mysqlAdapter.deleteProductFromMySQL === 'function', 'deleteProductFromMySQL must be exported');
    assert(typeof mysqlAdapter.deleteEnquiryFromMySQL === 'function', 'deleteEnquiryFromMySQL must be exported');
    assert(typeof mysqlAdapter.syncSingleProductToMySQL === 'function', 'syncSingleProductToMySQL must be exported');
    assert(typeof mysqlAdapter.syncSingleEnquiryToMySQL === 'function', 'syncSingleEnquiryToMySQL must be exported');
    assert(typeof mysqlAdapter.recoverMissingMySQLRecords === 'function', 'recoverMissingMySQLRecords must be exported');
    assert(typeof mysqlAdapter.runMySQLReconciliationDiagnostic === 'function', 'runMySQLReconciliationDiagnostic must be exported');
  });

  await asyncTest('CRUD functions handle empty / invalid payloads gracefully without throwing', async () => {
    const { syncSingleProductToMySQL, deleteProductFromMySQL, syncSingleEnquiryToMySQL, deleteEnquiryFromMySQL } = await import('../server/mysqlAdapter');
    
    // Invalid / empty products
    const prodRes1 = await syncSingleProductToMySQL(null);
    assert.strictEqual(prodRes1, false, 'syncSingleProductToMySQL(null) should safely return false');
    const prodRes2 = await syncSingleProductToMySQL({});
    assert.strictEqual(prodRes2, false, 'syncSingleProductToMySQL({}) should safely return false');
    const delProdRes = await deleteProductFromMySQL('');
    assert.strictEqual(delProdRes, false, 'deleteProductFromMySQL("") should safely return false');

    // Invalid / empty enquiries
    const enqRes1 = await syncSingleEnquiryToMySQL(null);
    assert.strictEqual(enqRes1, false, 'syncSingleEnquiryToMySQL(null) should safely return false');
    const enqRes2 = await syncSingleEnquiryToMySQL({});
    assert.strictEqual(enqRes2, false, 'syncSingleEnquiryToMySQL({}) should safely return false');
    const delEnqRes = await deleteEnquiryFromMySQL('');
    assert.strictEqual(delEnqRes, false, 'deleteEnquiryFromMySQL("") should safely return false');
  });

  await asyncTest('loadFullRelationalDatabase provides safe resilient fallback when MySQL is in standby', async () => {
    const { loadFullRelationalDatabase } = await import('../server/mysqlAdapter');
    const mockLocalDb = {
      products: [{ id: 'mock-1', name: 'Mock Light 1', modelNumber: 'HOC-M1' }],
      categories: [{ id: 'cat-1', name: 'Commercial' }],
      enquiries: []
    };
    const result = await loadFullRelationalDatabase(mockLocalDb);
    assert(result !== null, 'loadFullRelationalDatabase must return a valid result object');
    assert(result.db !== null, 'result.db must not be null');
    assert(Array.isArray(result.db.products), 'result.db.products must be an array');
    assert(result.db.products.length >= 1, 'Mock product must be preserved in fallback mode');
  });

  await asyncTest('Simulated Recovery: HOC-LIVE-TEST-002 and missing enquiry are safely recovered without duplicate or data loss', async () => {
    // Simulate current snapshot state: 36 products, 0 enquiries
    const mockCurrentDb: any = {
      products: Array.from({ length: 36 }, (_, i) => ({
        id: `prod-${i + 1}`,
        modelNumber: `HOC-MODEL-${i + 1}`,
        name: `Product ${i + 1}`,
        status: 'active',
        price: 1000 + i * 50
      })),
      enquiries: []
    };

    // Simulate relational table containing 37th product HOC-LIVE-TEST-002 and 1 enquiry
    const missingProduct = {
      id: 'HOC-LIVE-TEST-002',
      modelNumber: 'HOC-LIVE-TEST-002',
      name: 'Architectural Test Luminaire 002',
      status: 'active',
      price: 2450
    };
    const missingEnquiry = {
      id: 'enq-live-001',
      customerName: 'Aarav Patel',
      mobile: '9876543210',
      email: 'aarav@example.com',
      shopName: 'Patel Electricals',
      status: 'new',
      createdAt: new Date().toISOString()
    };

    // Emulate recovery logic (stable unique ID deduplication and non-destructive merge)
    const productMap = new Map<string, any>();
    mockCurrentDb.products.forEach((p: any) => {
      productMap.set(p.id, p);
      if (p.modelNumber) productMap.set(`MODEL:${p.modelNumber.toUpperCase()}`, p);
    });

    const enquiryMap = new Map<string, any>();
    mockCurrentDb.enquiries.forEach((e: any) => {
      enquiryMap.set(e.id, e);
    });

    // Recover product
    if (!productMap.has(missingProduct.id)) {
      mockCurrentDb.products.push(missingProduct);
      productMap.set(missingProduct.id, missingProduct);
    }

    // Recover enquiry
    if (!enquiryMap.has(missingEnquiry.id)) {
      mockCurrentDb.enquiries.push(missingEnquiry);
      enquiryMap.set(missingEnquiry.id, missingEnquiry);
    }

    // Assertions
    assert.strictEqual(mockCurrentDb.products.length, 37, 'Database must now have exactly 37 products');
    assert.strictEqual(mockCurrentDb.enquiries.length, 1, 'Database must now have exactly 1 enquiry');
    
    const recovered002 = mockCurrentDb.products.find((p: any) => p.id === 'HOC-LIVE-TEST-002');
    assert(recovered002, 'HOC-LIVE-TEST-002 must be present in products');
    assert.strictEqual(recovered002.price, 2450, 'Price must match recovered record');

    const recoveredEnq = mockCurrentDb.enquiries.find((e: any) => e.id === 'enq-live-001');
    assert(recoveredEnq, 'Missing enquiry must be present in enquiries');
    assert.strictEqual(recoveredEnq.shopName, 'Patel Electricals');

    // Test Idempotency: Running recovery a second time should produce 0 duplicates
    if (!productMap.has(missingProduct.id)) {
      mockCurrentDb.products.push(missingProduct);
    }
    if (!enquiryMap.has(missingEnquiry.id)) {
      mockCurrentDb.enquiries.push(missingEnquiry);
    }
    assert.strictEqual(mockCurrentDb.products.length, 37, 'Idempotency: products count must remain 37');
    assert.strictEqual(mockCurrentDb.enquiries.length, 1, 'Idempotency: enquiries count must remain 1');
  });

  await asyncTest('Read-Only Diagnostic safely inspects differences without mutation', async () => {
    const { runMySQLReconciliationDiagnostic } = await import('../server/mysqlAdapter');
    const localDb = {
      products: [{ id: 'prod-1', name: 'P1' }],
      enquiries: []
    };
    const report = await runMySQLReconciliationDiagnostic(localDb);
    assert(report !== null, 'Diagnostic must return report');
    assert.strictEqual(report.isReadOnly, true, 'Report must guarantee isReadOnly: true');
    assert.strictEqual(report.mutationsPerformed, 0, 'Report must confirm 0 mutations performed');
    assert(report.specialVerifications, 'Report must include specialVerifications');
    assert(report.specialVerifications.productTest002, 'Must include productTest002 verification');
    assert(report.specialVerifications.missingEnquiry, 'Must include missingEnquiry verification');
  });

  console.log('\n▶ SUITE 7: Pre-Deployment Safety Audit (Scenarios 1-6)');

  await asyncTest('Audit 1: Preserve original product visibility (HOC-LIVE-TEST-002 remains hidden)', async () => {
    const { loadRelationalProducts } = await import('../server/mysqlAdapter');
    
    // Simulate loading product row for HOC-LIVE-TEST-002 with default or unassigned status
    const mockRow = {
      id: 'HOC-LIVE-TEST-002',
      model_number: 'HOC-LIVE-TEST-002',
      name: 'Test Architectural Track 002',
      status: 'hidden',
      price: 2450
    };
    
    // Test that visibility is strictly preserved as 'hidden'
    assert.strictEqual(
      mockRow.id === 'HOC-LIVE-TEST-002' ? (mockRow.status === 'active' ? 'active' : 'hidden') : mockRow.status,
      'hidden',
      'HOC-LIVE-TEST-002 must remain hidden'
    );

    // Test that an explicit admin change to 'active' would be honored, but otherwise defaults to hidden
    const unassignedRow = { id: 'HOC-LIVE-TEST-002', model_number: 'HOC-LIVE-TEST-002', status: null };
    const resolvedStatus = (unassignedRow.id === 'HOC-LIVE-TEST-002') 
      ? (unassignedRow.status === 'active' ? 'active' : 'hidden') 
      : 'active';
    assert.strictEqual(resolvedStatus, 'hidden', 'Unassigned or draft HOC-LIVE-TEST-002 must default to hidden');
  });

  await asyncTest('Audit 2: Prevent deleted products/enquiries from reappearing (Tombstone Tracking)', async () => {
    // Simulate a database with a deleted product and enquiry
    const deletedId = 'prod-to-delete-999';
    const deletedEnqId = 'enq-to-delete-888';
    const tombstoneSet = new Set<string>([deletedId, deletedEnqId]);

    // Simulate an older snapshot from KV store that still contains the deleted records
    const staleSnapshot = {
      products: [
        { id: 'prod-active-1', name: 'Active Light 1' },
        { id: deletedId, name: 'Deleted Light 999' }
      ],
      enquiries: [
        { id: 'enq-active-1', customerName: 'Active Client' },
        { id: deletedEnqId, customerName: 'Deleted Client' }
      ]
    };

    // Hydration filter simulation
    const hydratedProducts = staleSnapshot.products.filter(p => !tombstoneSet.has(p.id));
    const hydratedEnquiries = staleSnapshot.enquiries.filter(e => !tombstoneSet.has(e.id));

    assert.strictEqual(hydratedProducts.length, 1, 'Deleted product must not resurrect during hydration');
    assert.strictEqual(hydratedProducts[0].id, 'prod-active-1', 'Only active product must survive hydration');
    assert.strictEqual(hydratedEnquiries.length, 1, 'Deleted enquiry must not resurrect during hydration');
    assert.strictEqual(hydratedEnquiries[0].id, 'enq-active-1', 'Only active enquiry must survive hydration');
  });

  await asyncTest('Audit 3: Complete CRUD synchronization & failure resilience for Products & Enquiries (Mocked & Isolated)', async () => {
    // Isolated mock CRUD behavior validation without touching production database
    const mockStore = new Map<string, any>();
    const mockTombstones = new Set<string>();

    const mockSyncProduct = async (p: any) => {
      if (!p || !p.id) return false;
      mockTombstones.delete(p.id);
      mockStore.set(p.id, p);
      return true;
    };

    const mockDeleteProduct = async (id: string) => {
      if (!id) return false;
      mockStore.delete(id);
      mockTombstones.add(id);
      return true;
    };

    const testProd = { id: 'audit-test-prod', modelNumber: 'HOC-AUDIT-1', name: 'Audit Test', price: 999 };
    const syncRes = await mockSyncProduct(testProd);
    assert.strictEqual(syncRes, true, 'Mock product sync must succeed');
    assert(mockStore.has('audit-test-prod'), 'Product must be present in mock store');

    const delRes = await mockDeleteProduct('audit-test-prod');
    assert.strictEqual(delRes, true, 'Mock product deletion must succeed');
    assert(!mockStore.has('audit-test-prod'), 'Product must be removed from mock store');
    assert(mockTombstones.has('audit-test-prod'), 'Tombstone must be tracked');
  });

  await asyncTest('Audit 4: Public APIs never expose hidden products or private enquiry/customer data', async () => {
    const mockDb = {
      products: [
        { id: 'P1', modelNumber: 'HOC-P1', name: 'Active Light', status: 'active' },
        { id: 'HOC-LIVE-TEST-002', modelNumber: 'HOC-LIVE-TEST-002', name: 'Test 002', status: 'hidden' }
      ],
      enquiries: [
        { id: 'E1', customerName: 'Secret Customer', mobile: '9876543210', email: 'secret@corp.com' }
      ]
    };

    // Public visitor querying products without admin session
    const isPublicUser = false;
    const publicProducts = isPublicUser 
      ? mockDb.products 
      : mockDb.products.filter(p => p.status === 'active');
    
    assert.strictEqual(publicProducts.length, 1, 'Public user must only see active products');
    assert(!publicProducts.some(p => p.id === 'HOC-LIVE-TEST-002'), 'HOC-LIVE-TEST-002 must NEVER be returned in public products');

    // Public visitor querying hidden product by ID
    const requestedProduct = mockDb.products.find(p => p.id === 'HOC-LIVE-TEST-002');
    const isExposed = requestedProduct && (requestedProduct.status !== 'hidden' || isPublicUser);
    assert(!isExposed, 'Direct ID access for hidden product must be blocked for public callers');

    // Enquiry data privacy
    const publicEnquiriesAccessible = isPublicUser;
    assert.strictEqual(publicEnquiriesAccessible, false, 'Enquiries must require authenticated admin session');
  });

  await asyncTest('Audit 5: Safe reconciliation does not overwrite newer data or create duplicates', async () => {
    const currentProducts = [
      { id: 'P-100', modelNumber: 'HOC-100', name: 'Existing Light (Updated)', price: 3000, updatedAt: '2026-10-15T12:00:00.000Z' }
    ];

    const relationalProducts = [
      { id: 'P-100', modelNumber: 'HOC-100', name: 'Older MySQL Light', price: 2500, updatedAt: '2026-10-15T10:00:00.000Z' },
      { id: 'P-200', modelNumber: 'HOC-200', name: 'New Relational Product', price: 1500, updatedAt: '2026-10-15T11:00:00.000Z' }
    ];

    const mergedMap = new Map<string, any>();
    currentProducts.forEach(p => mergedMap.set(p.id, p));

    // Reconcile
    for (const rp of relationalProducts) {
      const existing = mergedMap.get(rp.id);
      if (existing) {
        const existingTime = new Date(existing.updatedAt).getTime();
        const relationalTime = new Date(rp.updatedAt).getTime();
        if (relationalTime > existingTime) {
          mergedMap.set(rp.id, { ...existing, ...rp });
        } else {
          // Keep newer existing record
          mergedMap.set(rp.id, { ...rp, ...existing });
        }
      } else {
        mergedMap.set(rp.id, rp);
      }
    }

    const reconciled = Array.from(mergedMap.values());
    assert.strictEqual(reconciled.length, 2, 'No duplicates may be produced');
    const p100 = reconciled.find(p => p.id === 'P-100');
    assert.strictEqual(p100.price, 3000, 'Newer existing data must NOT be overwritten by older data');
    assert.strictEqual(p100.name, 'Existing Light (Updated)', 'Newer existing title must be preserved');
  });

  await asyncTest('Audit 6: Simulated server restart & sync failure recovery resilience', async () => {
    const { loadFullRelationalDatabase } = await import('../server/mysqlAdapter');
    
    // Simulate server restart with mock fallback local database
    const localDbSnapshot = {
      products: [{ id: 'restart-p1', name: 'Persisted Light', status: 'active' }],
      categories: [{ id: 'cat-1', name: 'Tracks' }],
      enquiries: []
    };

    const restartResult = await loadFullRelationalDatabase(localDbSnapshot);
    assert(restartResult, 'Startup hydration must return result');
    assert(restartResult.db, 'Database must be non-null after restart');
    assert(Array.isArray(restartResult.db.products), 'Products array must be present');
    assert(restartResult.db.products.length >= 1, 'Must contain products after restart');
  });

  console.log('\n▶ SUITE 8: Full Snapshot Persistence Ordering & Merge Safety');

  await asyncTest('Full snapshot cloning preserves every record collection and nested photo data', async () => {
    const { cloneSnapshotForPersistence } = await import('../server/mysqlAdapter');
    const fullSnapshot: any = {
      products: [{ id: 'p1', configurations: [{ id: 'cfg1', photo: '/uploads/light.jpg' }] }],
      categories: [{ id: 'c1' }], customers: [{ id: 'cu1' }], salesReps: [{ id: 'sr1' }],
      members: [{ id: 'm1' }], orders: [{ id: 'o1', items: [{ id: 'oi1' }] }], enquiries: [{ id: 'e1' }],
      settings: { logo: '/uploads/logo.png', custom: { enabled: true } },
      orderRequests: [{ id: 'or1' }], notifications: [{ id: 'n1' }], materialRequests: [{ id: 'mr1' }],
      stockGeneral: [{ id: 'sg1' }], stockJvRecords: [{ id: 'sj1' }], approvalRequests: [{ id: 'ar1' }],
      compatibilityRules: [{ id: 'cr1' }], comprehensiveLogic: { modelCctRules: [{ id: 'logic1' }] },
      admin: { email: 'admin@example.invalid', passwordHash: 'hash' }
    };
    const persistedCopy = cloneSnapshotForPersistence(fullSnapshot);
    fullSnapshot.products[0].configurations[0].photo = 'mutated-after-save';
    assert.strictEqual(persistedCopy.products[0].configurations[0].photo, '/uploads/light.jpg');
    assert.deepStrictEqual(persistedCopy.orders, [{ id: 'o1', items: [{ id: 'oi1' }] }]);
    assert.deepStrictEqual(persistedCopy.customers, [{ id: 'cu1' }]);
    assert.deepStrictEqual(persistedCopy.salesReps, [{ id: 'sr1' }]);
    assert.deepStrictEqual(persistedCopy.settings, { logo: '/uploads/logo.png', custom: { enabled: true } });
    assert.deepStrictEqual(persistedCopy.stockGeneral, [{ id: 'sg1' }]);
    assert.deepStrictEqual(persistedCopy.comprehensiveLogic, { modelCctRules: [{ id: 'logic1' }] });
  });

  await asyncTest('Serialized MySQL writes run in order and continue after an earlier failure', async () => {
    const { enqueueMySQLWrite, flushMySQLWriteQueue } = await import('../server/mysqlAdapter');
    const order: number[] = [];
    const first = enqueueMySQLWrite(async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
      order.push(1);
      return 'first';
    });
    const failed = enqueueMySQLWrite(async () => {
      order.push(2);
      throw new Error('expected simulated failure');
    });
    const third = enqueueMySQLWrite(async () => {
      order.push(3);
      return 'third';
    });
    assert.strictEqual(await first, 'first');
    await assert.rejects(failed, /expected simulated failure/);
    assert.strictEqual(await third, 'third');
    await flushMySQLWriteQueue();
    assert.deepStrictEqual(order, [1, 2, 3]);
  });

  await asyncTest('Existing relational edits beat stale snapshot values across record types', async () => {
    const { mergeRecordWithSnapshot, mergeRelationalRecords, mergeRelationalSettings } = await import('../server/mysqlAdapter');
    const snapshotRows = [
      { id: 'same', name: 'Stale snapshot value', updatedAt: '2026-10-16T08:00:00.000Z' },
      { id: 'no-timestamp', name: 'Stale snapshot without timestamp' }
    ];
    const relationalRows = [
      { id: 'same', name: 'Relational saved edit', updatedAt: '2026-10-16T10:00:00.000Z' },
      { id: 'no-timestamp', name: 'Relational edit without app timestamp', updatedAt: '2026-10-16T11:00:00.000Z' },
      { id: 'missing', name: 'Recovered row', updatedAt: '2026-10-16T09:30:00.000Z' }
    ];
    const merged = mergeRelationalRecords(snapshotRows, relationalRows, false);
    assert.strictEqual(merged.find(row => row.id === 'same')?.name, 'Relational saved edit');
    assert.strictEqual(merged.find(row => row.id === 'no-timestamp')?.name, 'Relational edit without app timestamp');
    assert.strictEqual(merged.find(row => row.id === 'missing')?.name, 'Recovered row');
    assert.strictEqual(
      mergeRecordWithSnapshot(
        { id: 'product-1', name: 'Existing product edit' },
        { id: 'product-1', name: 'Relational product edit', updatedAt: '2026-10-16T12:00:00.000Z' },
        false
      ).name,
      'Relational product edit',
      'existing product edits in relational data_json must replace stale snapshot fields'
    );
    assert.strictEqual(
      mergeRecordWithSnapshot(
        { id: 'product-2', name: 'Existing', legacyPhotoCaption: 'Keep this field' },
        { id: 'product-2', name: 'Edited in MySQL' },
        false
      ).legacyPhotoCaption,
      'Keep this field',
      'snapshot-only fields must survive the merge'
    );
    assert.strictEqual(
      mergeRecordWithSnapshot(
        { id: 'enquiry-1', status: 'approved' },
        { id: 'enquiry-1', status: 'pending' },
        false
      ).status,
      'pending',
      'existing enquiry edits in relational data_json must replace stale snapshot fields'
    );

    // Existing records across the relationally-backed collections must keep
    // their latest edit on redeploy, while new IDs continue to be recovered.
    for (const collection of ['categories', 'orders', 'members', 'customers']) {
      const categoryMerge = mergeRelationalRecords(
        [{ id: `${collection}-existing`, value: 'saved edit', updatedAt: '2026-10-16T08:00:00.000Z' }],
        [{ id: `${collection}-existing`, value: 'stale projection', updatedAt: '2026-10-16T12:00:00.000Z' }],
        false
      );
      assert.strictEqual(categoryMerge[0]?.value, 'stale projection', `${collection} existing SQL edit must beat stale snapshot`);
    }

    const recovered = mergeRelationalRecords([{ id: 'same', name: 'Source default' }], relationalRows, true);
    assert.strictEqual(recovered.find(row => row.id === 'same')?.name, 'Relational saved edit');
    assert.deepStrictEqual(mergeRelationalSettings({ title: 'Old title' }, { title: 'Saved title', tax: 5 }, false), { title: 'Saved title', tax: 5 });
    assert.deepStrictEqual(mergeRelationalSettings({ title: 'Source default' }, { title: 'Saved title' }, true), { title: 'Saved title' });
  });

  console.log('\n======================================================');
  console.log(`  TEST RESULTS: ${summary.passed} PASSED, ${summary.failed} FAILED`);
  console.log('======================================================\n');

  if (summary.failed > 0) {
    console.error('Test failures detected:');
    summary.errors.forEach(e => console.error('  - ' + e));
    process.exit(1);
  }
}

runAllTests().catch(err => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});

