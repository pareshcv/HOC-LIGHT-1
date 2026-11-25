#!/usr/bin/env node
/**
 * Read-only concurrent Testing-site benchmark (up to 15 isolated workers).
 *
 * This measures authenticated API read paths only. It never creates orders,
 * uploads media, changes workflow stages, deletes data, or writes credentials.
 *
 * Required environment:
 *   HOC_TESTING_BASE_URL=https://linear-greenyellow-jay-14.hostingersite.com
 *   HOC_TESTING_AUTH_TOKEN=... (or HOC_TESTING_WORKER_TOKENS_JSON)
 *   HOC_TESTING_PREVIEW_URL=https://<PR-preview>.hostingersite.com
 *
 * Optional:
 *   HOC_TESTING_WORKERS=15
 *   HOC_TESTING_DURATION_SECONDS=30
 *   HOC_TESTING_WORKER_TOKENS_JSON='{"admin":"...","accounting":"..."}'
 *
 * Run: node scripts/testingConcurrentLoad.mjs
 */

const TEST_DATABASE = 'u615518074_Testing';
const TEST_BASE_HOST = 'linear-greenyellow-jay-14.hostingersite.com';
const LIVE_HOSTS = new Set(['hoclight.in', 'www.hoclight.in', 'hoclive.in', 'www.hoclive.in']);
const TIMEOUT_MS = 30_000;
const WORKLOAD = [
  ['orders-initial-page', '/api/orders?window=initial&limit=50'],
  ['orders-summary', '/api/orders?window=summary'],
  ['test-customer-search', '/api/customers?search=Test&limit=50']
];

function fail(message) { throw new Error(message); }

function parseUrl(raw, label, preview = false) {
  if (!raw) fail(label + ' is required.');
  let url;
  try { url = new URL(raw); } catch { fail(label + ' must be a valid URL.'); }
  if (url.protocol !== 'https:') fail(label + ' must use HTTPS.');
  const host = url.hostname.toLowerCase();
  if ([...LIVE_HOSTS].some((live) => host === live || host.endsWith('.' + live.replace(/^www\./, '')))) {
    fail('Live HOC/Lacto domains are blocked; no request was sent.');
  }
  if (preview) {
    if (host !== TEST_BASE_HOST && !host.endsWith('.hostingersite.com')) {
      fail(label + ' must be the main Testing host or a Hostinger PR preview.');
    }
  } else if (host !== TEST_BASE_HOST) {
    fail('Only the exact Main Testing host is accepted for HOC_TESTING_BASE_URL.');
  }
  url.hash = '';
  return url;
}

function loadTokens() {
  let parsed = {};
  const raw = String(process.env.HOC_TESTING_WORKER_TOKENS_JSON || '').trim();
  if (raw) {
    try { parsed = JSON.parse(raw); } catch { fail('HOC_TESTING_WORKER_TOKENS_JSON must be valid JSON.'); }
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') fail('Worker tokens must be a JSON object keyed by role/name.');
  }
  const fallback = String(process.env.HOC_TESTING_AUTH_TOKEN || '').trim();
  const entries = Object.entries(parsed)
    .filter(([, token]) => typeof token === 'string' && token.trim())
    .map(([name, token]) => ({ name: String(name).slice(0, 40), token: token.trim() }));
  if (!entries.length && fallback) entries.push({ name: 'admin', token: fallback });
  if (!entries.length) fail('Set HOC_TESTING_AUTH_TOKEN or HOC_TESTING_WORKER_TOKENS_JSON locally. Never commit tokens.');
  return entries;
}

function percentile(samples, p) {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted.length ? Math.round(sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] * 100) / 100 : null;
}
function summarize(samples) {
  return {
    requests: samples.length,
    p50Ms: percentile(samples, 0.5),
    p95Ms: percentile(samples, 0.95),
    maxMs: samples.length ? Math.round(Math.max(...samples) * 100) / 100 : null
  };
}
function authHeaders(token) {
  return { authorization: 'Bearer ' + token, accept: 'application/json' };
}

async function request(url, token, path) {
  const started = performance.now();
  const response = await fetch(new URL(path, url), {
    headers: authHeaders(token),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const body = await response.arrayBuffer();
  return {
    status: response.status,
    ms: Math.round((performance.now() - started) * 100) / 100,
    bytes: body.byteLength
  };
}

async function dbStatus(url, token) {
  const result = await request(url, token, '/api/admin/hostinger-db-status');
  if (result.status !== 200) fail('Database guard failed for ' + url.hostname + ' (HTTP ' + result.status + ').');
  // Re-fetch as JSON so the guard checks the reported DB name, not just HTTP success.
  const response = await fetch(new URL('/api/admin/hostinger-db-status', url), {
    headers: { ...authHeaders(token), accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const data = await response.json().catch(() => null);
  if (data?.configured !== true || data?.connected !== true || data?.database !== TEST_DATABASE) {
    fail('Exact Testing database confirmation failed for ' + url.hostname + '; benchmark stopped.');
  }
  return data.database;
}

async function activeOrderCount(url, token) {
  const response = await fetch(new URL('/api/orders', url), {
    headers: { ...authHeaders(token), accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) fail('Could not verify active-order count at ' + url.hostname + ' (HTTP ' + response.status + ').');
  const data = await response.json().catch(() => null);
  const orders = Array.isArray(data) ? data : Array.isArray(data?.orders) ? data.orders : null;
  if (!orders) fail('Unexpected order-list response at ' + url.hostname + '; benchmark stopped.');
  return orders.filter((order) => !order?.archivedAt).length;
}

async function main() {
  const workers = Number(process.env.HOC_TESTING_WORKERS || 15);
  const durationSeconds = Number(process.env.HOC_TESTING_DURATION_SECONDS || 30);
  if (!Number.isInteger(workers) || workers < 1 || workers > 15) fail('HOC_TESTING_WORKERS must be an integer from 1 to 15.');
  if (!Number.isInteger(durationSeconds) || durationSeconds < 5 || durationSeconds > 300) fail('HOC_TESTING_DURATION_SECONDS must be an integer from 5 to 300.');
  const tokens = loadTokens();
  const base = parseUrl(process.env.HOC_TESTING_BASE_URL, 'HOC_TESTING_BASE_URL');
  const preview = parseUrl(process.env.HOC_TESTING_PREVIEW_URL, 'HOC_TESTING_PREVIEW_URL', true);

  // Validate both deployments and their shared dataset before any workload begins.
  const [baseDb, previewDb] = await Promise.all([dbStatus(base, tokens[0].token), dbStatus(preview, tokens[0].token)]);
  if (baseDb !== previewDb) fail('Testing and preview deployments report different databases.');
  const [baseCount, previewCount] = await Promise.all([activeOrderCount(base, tokens[0].token), activeOrderCount(preview, tokens[0].token)]);
  if (baseCount !== previewCount) fail('Testing and preview order counts differ; refusing to benchmark mismatched deployments.');

  const targets = [
    { name: 'testing', url: base },
    { name: 'preview', url: preview }
  ];
  const reports = [];
  for (const target of targets) {
    const samples = new Map(WORKLOAD.map(([name]) => [name, []]));
    const errors = [];
    const bytes = new Map(WORKLOAD.map(([name]) => [name, 0]));
    const deadline = Date.now() + durationSeconds * 1000;
    let nextWorker = 0;
    const runWorker = async () => {
      const workerIndex = nextWorker++;
      const identity = tokens[workerIndex % tokens.length];
      while (Date.now() < deadline) {
        for (const [name, path] of WORKLOAD) {
          if (Date.now() >= deadline) break;
          try {
            const result = await request(target.url, identity.token, path);
            if (result.status < 200 || result.status >= 300) {
              errors.push({ worker: workerIndex + 1, identity: identity.name, endpoint: name, status: result.status });
            } else {
              samples.get(name).push(result.ms);
              bytes.set(name, result.bytes);
            }
          } catch (error) {
            errors.push({ worker: workerIndex + 1, identity: identity.name, endpoint: name, error: String(error?.message || error).slice(0, 240) });
          }
        }
      }
    };
    const startedAt = new Date().toISOString();
    await Promise.all(Array.from({ length: workers }, runWorker));
    reports.push({
      deployment: target.name,
      host: target.url.hostname,
      workers,
      durationSeconds,
      startedAt,
      endpoints: Object.fromEntries(WORKLOAD.map(([name]) => [name, { ...summarize(samples.get(name)), lastResponseBytes: bytes.get(name) }])),
      errorCount: errors.length,
      errors: errors.slice(0, 25)
    });
  }
  console.log(JSON.stringify({
    mode: 'read-only authenticated API concurrency',
    database: TEST_DATABASE,
    verifiedSharedActiveOrders: baseCount,
    workerCount: workers,
    tokenIdentities: [...new Set(Array.from({ length: workers }, (_, index) => tokens[index % tokens.length].name))],
    reports,
    limitations: [
      'No browser dashboards, uploads, order creation, timeline writes, accounting actions, stage transitions, or cleanup are included.',
      'Use HOC_TESTING_WORKER_TOKENS_JSON to benchmark distinct existing role sessions; HOC_TESTING_AUTH_TOKEN fallback repeats one identity.',
      'This runner never prints token values and never mutates application data.'
    ]
  }, null, 2));
  if (reports.some((report) => report.errorCount > 0)) process.exitCode = 2;
}

main().catch((error) => {
  console.error('Testing concurrent load stopped safely: ' + error.message);
  process.exitCode = 1;
});
