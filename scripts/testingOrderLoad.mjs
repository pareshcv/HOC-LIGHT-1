#!/usr/bin/env node
/**
 * Testing-only order volume and matched preview benchmark.
 *
 * This script never accepts production hostnames. It requires an existing
 * authenticated staff session and a customer record explicitly named as test.
 * Every seed order is visibly marked TEST ONLY / DO NOT PROCESS.
 *
 * Usage:
 *   HOC_TESTING_BASE_URL=https://linear-greenyellow-jay-14.hostingersite.com \
 *   HOC_TESTING_AUTH_TOKEN=... HOC_TESTING_CUSTOMER_ID=... \
 *   HOC_TESTING_PREVIEW_URL=https://<current-pr-preview>.hostingersite.com \
 *   node scripts/testingOrderLoad.mjs --target=1000 --run-id=HOCLOAD-20261125-A
 *
 * Repeat with the same --run-id and target=2000, then target=5000. Orders are
 * created on the Testing base deployment only. The base and preview share the
 * Testing database, so each target is measured against the same stored rows.
 */

const TEST_DATABASE = 'u615518074_Testing';
const TEST_BASE_HOST = 'linear-greenyellow-jay-14.hostingersite.com';
const KNOWN_LIVE_HOSTS = new Set(['hoclight.in', 'www.hoclight.in', 'hoclive.in', 'www.hoclive.in']);
const ALLOWED_TARGETS = new Set([1000, 2000, 5000]);
const REQUEST_TIMEOUT_MS = 120_000;
const PAUSE_EVERY_ORDERS = 20;
const PAUSE_MS = 100;
const READ_SAMPLES = 8;

function fail(message) {
  throw new Error(message);
}

function parseArgs() {
  const args = Object.fromEntries(process.argv.slice(2).map((arg) => {
    const match = arg.match(/^--([^=]+)=(.*)$/);
    return match ? [match[1], match[2]] : [arg.replace(/^--/, ''), 'true'];
  }));
  const target = Number(args.target);
  if (!ALLOWED_TARGETS.has(target)) fail('--target must be exactly 1000, 2000, or 5000.');
  const runId = String(args['run-id'] || '').trim();
  if (!/^[A-Za-z0-9-]{6,40}$/.test(runId)) fail('--run-id must be 6–40 letters, numbers, or hyphens.');
  return { target, runId };
}

function parseTestingUrl(value, name, allowPreview) {
  if (!value) fail(`${name} is required.`);
  let url;
  try { url = new URL(value); } catch { fail(`${name} must be a valid HTTPS URL.`); }
  if (url.protocol !== 'https:') fail(`${name} must use HTTPS.`);
  const host = url.hostname.toLowerCase();
  if (KNOWN_LIVE_HOSTS.has(host) || host === 'hoclight.in' || host.endsWith('.hoclight.in') ||
      host === 'hoclive.in' || host.endsWith('.hoclive.in')) {
    fail('Live HOC/Lacto domains are blocked by this test harness.');
  }
  if (allowPreview) {
    if (host !== TEST_BASE_HOST && !host.endsWith('.hostingersite.com')) {
      fail(`${name} must be the Testing site or a Hostinger PR preview.`);
    }
  } else if (host !== TEST_BASE_HOST) {
    fail('Order seeding is allowed only from the exact Main Testing deployment.');
  }
  url.hash = '';
  return url;
}

function authHeaders(token) {
  return { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json' };
}

async function requestJson(baseUrl, token, path, init = {}) {
  const response = await fetch(new URL(path, baseUrl), {
    ...init,
    headers: { ...authHeaders(token), ...(init.headers || {}) },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const text = await response.text();
  let body;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!response.ok) {
    const reason = typeof body?.error === 'string' ? body.error : `HTTP ${response.status}`;
    fail(`${init.method || 'GET'} ${path} failed: ${reason}`);
  }
  return { body, response, bytes: Buffer.byteLength(text) };
}

async function requireTestingDatabase(baseUrl, token) {
  const { body } = await requestJson(baseUrl, token, '/api/admin/hostinger-db-status');
  if (body?.configured !== true || body?.connected !== true || body?.database !== TEST_DATABASE) {
    fail(`Database safety check failed for ${baseUrl.hostname}; refusing all further requests.`);
  }
  return { database: body.database, connected: body.connected };
}

function recordsFrom(body) {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.orders)) return body.orders;
  return null;
}

async function getActiveOrders(baseUrl, token) {
  const { body } = await requestJson(baseUrl, token, '/api/orders');
  const orders = recordsFrom(body);
  if (!orders) fail('The order-list response had an unexpected shape; no seeding was attempted.');
  return orders;
}

async function verifyTestCustomer(baseUrl, token, requestedCustomerId) {
  const query = new URLSearchParams({ search: 'Test', limit: '50' });
  const { body } = await requestJson(baseUrl, token, `/api/customers?${query}`);
  const customers = Array.isArray(body) ? body : body?.records;
  if (!Array.isArray(customers)) fail('Could not verify a Testing customer in the customer directory.');
  const activeTestCustomers = customers.filter((entry) => {
    const testName = `${entry?.fullName || ''} ${entry?.shopName || ''}`.toLowerCase();
    return testName.includes('test') && String(entry?.status || '').toLowerCase() !== 'inactive';
  });
  const customer = requestedCustomerId
    ? activeTestCustomers.find((entry) => String(entry.id) === requestedCustomerId)
    : activeTestCustomers.length === 1 ? activeTestCustomers[0] : null;
  if (!customer) {
    fail(requestedCustomerId
      ? 'The supplied customer ID must match an active customer whose name or shop explicitly contains “Test”.'
      : `Found ${activeTestCustomers.length} active Test-named customers; set HOC_TESTING_CUSTOMER_ID locally to select exactly one.`);
  }
  return customer;
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  return Math.round(sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] * 100) / 100;
}

function summarize(samples) {
  return {
    n: samples.length,
    p50Ms: percentile(samples, 0.50),
    p95Ms: percentile(samples, 0.95),
    maxMs: Math.round(Math.max(...samples) * 100) / 100
  };
}

async function benchmarkDeployment(baseUrl, token) {
  const endpoints = [
    ['orders-initial-page', '/api/orders?window=initial&limit=50'],
    ['orders-summary', '/api/orders?window=summary']
  ];
  const results = [];
  for (const [name, path] of endpoints) {
    const samples = [];
    let warmupMs = null;
    let bytes = 0;
    for (let index = 0; index < READ_SAMPLES + 1; index += 1) {
      const start = performance.now();
      const result = await requestJson(baseUrl, token, path);
      const elapsed = performance.now() - start;
      if (index === 0) warmupMs = Math.round(elapsed * 100) / 100;
      else samples.push(elapsed); // first request is warm-up
      bytes = result.bytes;
    }
    results.push({ endpoint: name, warmupMs, ...summarize(samples), responseBytes: bytes });
  }
  return { host: baseUrl.hostname, results };
}

async function seedToTarget(baseUrl, token, customerId, runId, target, existingOrders) {
  if (existingOrders.length > target) {
    fail(`There are already ${existingOrders.length} active orders; cannot create an exact ${target}-order dataset without deleting data.`);
  }
  const needed = target - existingOrders.length;
  const samples = [];
  let created = 0;
  const seedingStarted = performance.now();
  for (let index = 0; index < needed; index += 1) {
    const suffix = String(existingOrders.length + index + 1).padStart(5, '0');
    const testLabel = `HOC LOAD TEST ONLY ${runId}`;
    const item = {
      modelNumber: `${runId}-${suffix}`,
      productName: testLabel,
      description: testLabel,
      quantity: 1,
      variant: 'TEST DATA - DO NOT PROCESS'
    };
    const payload = {
      customerId,
      items: [item],
      totalQuantity: '1 Test Unit',
      notes: `${testLabel} - fake load fixture; do not accept, manufacture, dispatch, invoice, or bill.`,
      shareInstructions: `${testLabel} - fake load fixture; do not process.`,
      deliveryTimeline: 4,
      emergencyProduction: false
    };
    const start = performance.now();
    await requestJson(baseUrl, token, '/api/orders', { method: 'POST', body: JSON.stringify(payload) });
    samples.push(performance.now() - start);
    created += 1;
    if (created % PAUSE_EVERY_ORDERS === 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  const after = await getActiveOrders(baseUrl, token);
  if (after.length !== target) fail(`Post-seed integrity check failed: expected ${target}, found ${after.length}. No cleanup was attempted.`);
  const durationMs = Math.round((performance.now() - seedingStarted) * 100) / 100;
  return { created, totalActiveOrders: after.length, durationMs, ordersPerSecond: created ? Math.round((created / (durationMs / 1000)) * 100) / 100 : 0, submitLatency: summarize(samples) };
}

async function main() {
  const { target, runId } = parseArgs();
  const token = String(process.env.HOC_TESTING_AUTH_TOKEN || '').trim();
  const requestedCustomerId = String(process.env.HOC_TESTING_CUSTOMER_ID || '').trim();
  if (!token) fail('Set HOC_TESTING_AUTH_TOKEN locally; do not put credentials in chat or commit them.');
  const baseUrl = parseTestingUrl(process.env.HOC_TESTING_BASE_URL, 'HOC_TESTING_BASE_URL', false);
  const previewUrl = process.env.HOC_TESTING_PREVIEW_URL
    ? parseTestingUrl(process.env.HOC_TESTING_PREVIEW_URL, 'HOC_TESTING_PREVIEW_URL', true)
    : null;

  const baseDb = await requireTestingDatabase(baseUrl, token);
  const customer = await verifyTestCustomer(baseUrl, token, requestedCustomerId);
  const customerId = String(customer.id);
  const before = await getActiveOrders(baseUrl, token);
  let previewBefore = null;
  if (previewUrl) {
    const previewDb = await requireTestingDatabase(previewUrl, token);
    if (previewDb.database !== baseDb.database) fail('Main and preview do not report the same Testing database.');
    previewBefore = await getActiveOrders(previewUrl, token);
    if (previewBefore.length !== before.length) fail('Main and preview do not show the same pre-seed active-order count; refusing to write.');
  }
  const seeded = await seedToTarget(baseUrl, token, customerId, runId, target, before);
  const deploymentResults = [await benchmarkDeployment(baseUrl, token)];
  if (previewUrl) {
    const previewAfter = await getActiveOrders(previewUrl, token);
    if (previewAfter.length !== target) fail('Preview does not see the verified Testing order count after seeding.');
    deploymentResults.push(await benchmarkDeployment(previewUrl, token));
  }

  console.log(JSON.stringify({
    runId,
    targetActiveOrders: target,
    existingActiveOrders: before.length,
    createdOrders: seeded.created,
    testCustomerVerified: true,
    testCustomerId: customer.id,
    database: TEST_DATABASE,
    seedEndpoint: baseUrl.hostname,
    seedingLatency: seeded.submitLatency,
    deployments: deploymentResults,
    note: 'Seeded records are persistent fake Testing orders. This tool does not delete them.'
  }, null, 2));
}

main().catch((error) => {
  console.error(`Testing order load run stopped safely: ${error.message}`);
  process.exitCode = 1;
});
