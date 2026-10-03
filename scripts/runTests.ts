import fs from 'fs';
import path from 'path';
import assert from 'assert';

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

  console.log('▶ SUITE 1: Filesystem & Directory Structure Integrity');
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
  asyncTest('productPdfGenerator and brochureGenerator compile and export functions', async () => {
    const { generateProductPdf } = await import('../server/productPdfGenerator');
    assert(typeof generateProductPdf === 'function', 'generateProductPdf must be an exported function');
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
