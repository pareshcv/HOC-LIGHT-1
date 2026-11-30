#!/usr/bin/env node

// Read-only owner-run comparison for the same persisted Orders dataset.
// Set HOC_BENCHMARK_AUTH_TOKEN in the shell; never pass or print the token here.
const args = process.argv.slice(2);
const baseIndex = args.indexOf('--base-url');
const runsIndex = args.indexOf('--runs');
const baseUrl = baseIndex >= 0 ? args[baseIndex + 1] : '';
const runs = runsIndex >= 0 ? Number(args[runsIndex + 1]) : 5;
const token = process.env.HOC_BENCHMARK_AUTH_TOKEN || '';

if (!baseUrl || !token || !Number.isInteger(runs) || runs < 1 || runs > 20) {
  console.error('Usage: HOC_BENCHMARK_AUTH_TOKEN=<staff-token> npm run benchmark:orders-read -- --base-url https://hoclight.in --runs 5');
  process.exitCode = 2;
} else {
  const routes = [
    ['summary', '/api/orders?window=summary'],
    ['initial-page', '/api/orders?window=initial&limit=50&pendingFirst=1']
  ];
  const results = [];
  for (const [name, path] of routes) {
    const samples = [];
    for (let index = 0; index < runs; index += 1) {
      const startedAt = performance.now();
      const response = await fetch(new URL(path, baseUrl), {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        cache: 'no-store'
      });
      const bytes = new Uint8Array(await response.arrayBuffer());
      const elapsedMs = performance.now() - startedAt;
      if (!response.ok) throw new Error(`${name} returned HTTP ${response.status}; no result was reported.`);
      let payload;
      try { payload = JSON.parse(new TextDecoder().decode(bytes)); }
      catch { throw new Error(`${name} did not return JSON; no result was reported.`); }
      samples.push({ elapsedMs: Number(elapsedMs.toFixed(2)), responseBytes: bytes.byteLength,
        totalMatches: Number(payload.totalMatches ?? payload.orderCount ?? payload.factoryOrderCounts?.total ?? 0),
        rowsReturned: Array.isArray(payload.orders) ? payload.orders.length : null });
    }
    const sortedTimes = samples.map(sample => sample.elapsedMs).sort((a, b) => a - b);
    const sortedBytes = samples.map(sample => sample.responseBytes).sort((a, b) => a - b);
    results.push({ name, medianElapsedMs: sortedTimes[Math.floor(sortedTimes.length / 2)],
      medianResponseBytes: sortedBytes[Math.floor(sortedBytes.length / 2)], samples });
  }
  console.log(JSON.stringify({ readOnly: true, target: new URL(baseUrl).origin, runCount: runs,
    reminder: 'Capture before and after against the unchanged same 425-order dataset; this command performs GET requests only.', results }, null, 2));
}
