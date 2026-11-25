import React, { useMemo, useRef, useState } from 'react';

type WorkerSession = { label: string; role: string; name: string; token: string };
type SafeWorker = Omit<WorkerSession, 'token'>;
type Sample = {
  stage: number;
  workers: number;
  role: string;
  endpoint: string;
  ok: boolean;
  status: number;
  ms: number;
  bytes: number;
  error?: string;
};

const STAGES = [1, 3, 5, 10, 15];
const STAGE_SECONDS = 5;
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_RETRIES = 2;

function percentile(values: number[], p: number): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  return Math.round(sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] * 100) / 100;
}

function delay(ms: number) {
  return new Promise(resolve => window.setTimeout(resolve, ms));
}

function makeRunId() {
  return `HOCLOAD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

function endpointsFor(role: string): string[] {
  const normalized = role.toUpperCase();
  const base = ['/api/orders?window=initial&limit=50', '/api/orders?window=summary', '/api/notifications'];
  if (normalized === 'CUSTOMER') return ['/api/orders?window=initial&limit=50', '/api/orders?window=summary'];
  if (normalized.includes('SALES')) return [...base, '/api/crm/enquiries', '/api/crm/calls', '/api/crm/visits'];
  if (normalized === 'ACCOUNTING') return [...base, '/api/accounting/customer-directory'];
  if (normalized === 'MAIN_ADMIN' || normalized === 'ADMIN') {
    return [...base, '/api/crm/enquiries', '/api/crm/calls', '/api/crm/visits', '/api/accounting/customer-directory'];
  }
  return base;
}

async function requestWithRetry(worker: WorkerSession, endpoint: string, stage: number, workers: number, onSample: (sample: Sample) => void) {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const started = performance.now();
    try {
      const response = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${worker.token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: 'no-store'
      });
      const body = await response.text();
      const ms = Math.round((performance.now() - started) * 100) / 100;
      const ok = response.ok;
      onSample({
        stage, workers, role: worker.role, endpoint, ok, status: response.status, ms,
        bytes: new Blob([body]).size,
        ...(!ok ? { error: `HTTP ${response.status}` } : {})
      });
      if (ok) {
        let parsed: any = null;
        try { parsed = body ? JSON.parse(body) : null; } catch {}
        return parsed;
      }
      if (attempt === MAX_RETRIES || (response.status !== 429 && response.status < 500)) return null;
    } catch (error) {
      const ms = Math.round((performance.now() - started) * 100) / 100;
      onSample({
        stage, workers, role: worker.role, endpoint, ok: false, status: 0, ms, bytes: 0,
        error: String((error as Error)?.name || 'NetworkError').slice(0, 80)
      });
      if (attempt === MAX_RETRIES) return null;
    }
    await delay(200 * (2 ** attempt));
  }
  return null;
}

async function runWorker(worker: WorkerSession, stage: number, workers: number, until: number, onSample: (sample: Sample) => void) {
  const routes = endpointsFor(worker.role);
  while (Date.now() < until) {
    for (const endpoint of routes) {
      if (Date.now() >= until) break;
      const result = await requestWithRetry(worker, endpoint, stage, workers, onSample);
      if (endpoint.startsWith('/api/orders?window=initial')) {
        const rows = Array.isArray(result) ? result : Array.isArray(result?.orders) ? result.orders : [];
        const candidate = rows.find((order: any) => order?.id && !order?.archivedAt);
        if (candidate && Date.now() < until) {
          await requestWithRetry(worker, `/api/orders/${encodeURIComponent(String(candidate.id))}`, stage, workers, onSample);
        }
      }
    }
  }
}

export const TestingLoadLab: React.FC = () => {
  const tokenMap = useRef<WorkerSession[]>([]);
  const [runId, setRunId] = useState('');
  const [workers, setWorkers] = useState<SafeWorker[]>([]);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [running, setRunning] = useState(false);
  const [currentStage, setCurrentStage] = useState<number | null>(null);
  const [message, setMessage] = useState('Ready. Each stage runs authenticated, role-scoped read requests only.');
  const [startedAt, setStartedAt] = useState<string | null>(null);

  const summaries = useMemo(() => {
    const keyOf = (sample: Sample) => `${sample.stage}|${sample.workers}|${sample.role}|${sample.endpoint}`;
    const buckets = new Map<string, Sample[]>();
    for (const sample of samples) {
      const key = keyOf(sample);
      const bucket = buckets.get(key) || [];
      bucket.push(sample);
      buckets.set(key, bucket);
    }
    return [...buckets.entries()].map(([key, bucket]) => {
      const [stage, concurrency, role, endpoint] = key.split('|');
      const latencies = bucket.map(row => row.ms);
      return {
        key,
        stage: Number(stage),
        concurrency: Number(concurrency),
        role,
        endpoint,
        ok: bucket.filter(row => row.ok).length,
        errors: bucket.filter(row => !row.ok).length,
        p50: percentile(latencies, 0.50),
        p95: percentile(latencies, 0.95),
        max: latencies.length ? Math.round(Math.max(...latencies) * 100) / 100 : null,
        avgKB: bucket.length ? Math.round(bucket.reduce((sum, row) => sum + row.bytes, 0) / bucket.length / 10.24) / 100 : 0
      };
    }).sort((a, b) => a.stage - b.stage || a.role.localeCompare(b.role) || a.endpoint.localeCompare(b.endpoint));
  }, [samples]);

  const stopSessions = async (activeRunId: string) => {
    try {
      await fetch('/api/testing/load-lab/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: activeRunId }),
        signal: AbortSignal.timeout(10_000)
      });
    } catch {
      // Sessions still expire automatically after 20 minutes.
    }
  };

  const start = async () => {
    if (running) return;
    const activeRunId = makeRunId();
    setRunning(true);
    setRunId(activeRunId);
    setSamples([]);
    setWorkers([]);
    setStartedAt(new Date().toISOString());
    setMessage('Checking the isolated Testing database and creating short-lived role sessions…');
    try {
      const response = await fetch('/api/testing/load-lab/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: activeRunId }),
        signal: AbortSignal.timeout(15_000)
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.success !== true || !Array.isArray(body.workers) || body.workers.length !== 15) {
        throw new Error(String(body?.error || `Session setup failed (HTTP ${response.status}).`));
      }
      tokenMap.current = body.workers as WorkerSession[];
      setWorkers(body.workers.map(({ label, role, name }: WorkerSession) => ({ label, role, name })));
      for (const stage of STAGES) {
        setCurrentStage(stage);
        setMessage(`Stage ${stage}/15: ${stage} role sessions, ${STAGE_SECONDS} seconds each. All sessions expire automatically.`);
        const until = Date.now() + STAGE_SECONDS * 1000;
        const stageWorkers = tokenMap.current.slice(0, stage);
        await Promise.all(stageWorkers.map(worker => runWorker(worker, stage, stage, until, sample => {
          setSamples(current => current.length < 5000 ? [...current, sample] : current);
        })));
      }
      setMessage('Read-only role load completed. Temporary sessions were revoked.');
    } catch (error) {
      setMessage(String((error as Error)?.message || 'Load run stopped.'));
    } finally {
      tokenMap.current = [];
      await stopSessions(activeRunId);
      setCurrentStage(null);
      setRunning(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6" data-testid="testing-load-lab">
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <strong>Testing-only load lab.</strong> Runs read-only API requests with 12 staff and 3 synthetic customer sessions. It refuses to start unless the server confirms the exact Testing database and the feature flag is enabled. It does not create orders, inquiries, photos, or accounting entries.
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-black text-slate-900">Role load test</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">The ramp is 1, 3, 5, 10, then 15 concurrent role sessions. Each stage runs for five seconds, with up to two backoff retries for network, 429, and server errors.</p>
          </div>
          <button type="button" onClick={start} disabled={running} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {running ? 'Running Testing load…' : 'Start read-only load'}
          </button>
        </div>
        <p className="mt-4 text-sm text-slate-700" role="status" aria-live="polite">{message}</p>
        {runId && <p className="mt-2 text-xs text-slate-500">Run ID: {runId}{startedAt ? ` · Started ${new Date(startedAt).toLocaleTimeString()}` : ''}{currentStage ? ` · Current stage: ${currentStage}/15` : ''}</p>}
      </div>
      {workers.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Temporary role sessions ({workers.length})</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {workers.map(worker => (
              <div key={worker.label} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <span className="font-semibold text-slate-800">{worker.name}</span>
                <span className="ml-2 text-slate-500">{worker.role}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {summaries.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-slate-50 font-bold uppercase text-slate-600">
              <tr><th className="px-3 py-3">Stage / workers</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Endpoint</th><th className="px-3 py-3">OK / errors</th><th className="px-3 py-3">p50 / p95 / max ms</th><th className="px-3 py-3">Avg KB</th></tr>
            </thead>
            <tbody>
              {summaries.map(row => (
                <tr key={row.key} className="border-t border-slate-100">
                  <td className="whitespace-nowrap px-3 py-2">{row.stage} / {row.concurrency}</td>
                  <td className="whitespace-nowrap px-3 py-2">{row.role}</td>
                  <td className="max-w-[420px] truncate px-3 py-2 font-mono" title={row.endpoint}>{row.endpoint}</td>
                  <td className="whitespace-nowrap px-3 py-2">{row.ok} / {row.errors}</td>
                  <td className="whitespace-nowrap px-3 py-2">{row.p50 ?? '—'} / {row.p95 ?? '—'} / {row.max ?? '—'}</td>
                  <td className="whitespace-nowrap px-3 py-2">{row.avgKB}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
