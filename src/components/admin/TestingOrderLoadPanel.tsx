import React, { useCallback, useEffect, useState } from 'react';

const PREVIEW_HOST = 'parallel-whitesmoke-octopus-12.hostingersite.com';
const TEST_DATABASE = 'u615518074_Testing';
const TARGETS = [1000, 2000, 5000] as const;

type TestCustomer = {
  id: string;
  fullName?: string;
  shopName?: string;
  status?: string;
};

type DbStatus = {
  configured?: boolean;
  connected?: boolean;
  database?: string;
};

type ApiResponse = {
  error?: string;
  success?: boolean;
  [key: string]: any;
};

function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] * 100) / 100;
}

export const TestingOrderLoadPanel: React.FC = () => {
  const [ready, setReady] = useState(false);
  const [currentCount, setCurrentCount] = useState<number | null>(null);
  const [customer, setCustomer] = useState<TestCustomer | null>(null);
  const [message, setMessage] = useState('Checking Testing database and test customer…');
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<string>('');

  const isPreview = typeof window !== 'undefined' && window.location.hostname === PREVIEW_HOST;

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const token = localStorage.getItem('hoc_admin_token') || '';
    if (!token) throw new Error('Sign in to the PR preview as Admin before using this tool.');
    const response = await fetch(path, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {})
      }
    });
    const body = await response.json().catch(() => ({})) as ApiResponse;
    if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
    return body;
  }, []);

  const refresh = useCallback(async () => {
    setReady(false);
    try {
      if (!isPreview) return;
      const status = await request('/api/admin/hostinger-db-status') as DbStatus;
      if (status.configured !== true || status.connected !== true || status.database !== TEST_DATABASE) {
        throw new Error('Safety check failed. The preview is not connected to the expected Testing database.');
      }
      const customerData = await request('/api/customers?search=Test&limit=50');
      const customers = Array.isArray(customerData) ? customerData : customerData.records;
      const candidates = (Array.isArray(customers) ? customers : []).filter((entry: TestCustomer) => {
        const label = `${entry.fullName || ''} ${entry.shopName || ''}`.toLowerCase();
        return label.includes('test') && String(entry.status || '').toLowerCase() !== 'inactive';
      });
      if (candidates.length !== 1) {
        throw new Error(`Expected exactly one active Test-named customer; found ${candidates.length}.`);
      }
      const orders = await request('/api/orders');
      if (!Array.isArray(orders)) throw new Error('Could not read the active order count.');
      setCustomer(candidates[0]);
      setCurrentCount(orders.filter((order: any) => !order.archivedAt).length);
      setMessage(`Testing MySQL verified: ${TEST_DATABASE}. Ready to seed only the Test customer.`);
      setReady(true);
      return true;
    } catch (error: any) {
      setMessage(error?.message || 'Could not verify the Testing setup.');
      setReady(false);
      setCurrentCount(null);
      setCustomer(null);
      return false;
    }
  }, [isPreview, request]);

  useEffect(() => { void refresh(); }, [refresh]);

  const measureReads = useCallback(async () => {
    const endpoints = [
      ['Order first page', '/api/orders?window=initial&limit=50'],
      ['Order summary', '/api/orders?window=summary']
    ] as const;
    const results = [];
    for (const [name, path] of endpoints) {
      const samples: number[] = [];
      let warmupMs = 0;
      let responseBytes = 0;
      for (let index = 0; index < 9; index += 1) {
        const start = performance.now();
        const token = localStorage.getItem('hoc_admin_token') || '';
        const response = await fetch(path, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
        const text = await response.text();
        if (!response.ok) throw new Error(`${name} benchmark failed (${response.status}).`);
        const elapsed = performance.now() - start;
        if (index === 0) warmupMs = Math.round(elapsed * 100) / 100;
        else samples.push(elapsed);
        responseBytes = new TextEncoder().encode(text).length;
      }
      results.push({
        endpoint: name,
        warmupMs,
        p50Ms: percentile(samples, 0.5),
        p95Ms: percentile(samples, 0.95),
        responseBytes,
        samples: samples.length
      });
    }
    return results;
  }, []);

  const runTarget = useCallback(async (targetTotal: number) => {
    if (!ready || !customer || currentCount === null) return;
    if (currentCount > targetTotal) {
      setMessage(`Current active orders already exceed ${targetTotal}; no data was changed.`);
      return;
    }
    const creating = targetTotal - currentCount;
    const accepted = window.confirm(
      `Create ${creating} fake orders in Testing MySQL to reach ${targetTotal} active orders? They will be tagged TEST ONLY / DO NOT PROCESS and will remain in Testing. The seeder creates no notification or audit records.`
    );
    if (!accepted) return;

    setRunning(true);
    setReport('');
    setMessage(creating ? `Creating ${creating} Testing-only fixture orders…` : 'Order count already matches; measuring reads…');
    try {
      if (!(await refresh())) throw new Error('Testing preflight must pass before seeding.');
      const runId = `HOCLOAD-${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}`;
      const result = await request('/api/testing/order-load/seed', {
        method: 'POST',
        body: JSON.stringify({ targetTotal, customerId: customer.id, runId })
      });
      if (result.success !== true || result.database !== TEST_DATABASE || result.activeOrderCount !== targetTotal) {
        throw new Error('The seeder did not confirm the expected Testing database and order count.');
      }
      const benchmarks = await measureReads();
      setCurrentCount(targetTotal);
      setReport(JSON.stringify({
        runId,
        database: result.database,
        targetActiveOrders: targetTotal,
        createdOrders: result.created,
        notificationsCreated: result.notificationsCreated,
        auditEventsCreated: result.auditEventsCreated,
        previewHost: PREVIEW_HOST,
        reads: benchmarks
      }, null, 2));
      setMessage(`Completed on PR preview: ${targetTotal} active orders. Fixture rows remain in Testing MySQL.`);
    } catch (error: any) {
      setMessage(error?.message || 'Testing run stopped. Any completed Testing fixtures remain and can be resumed.');
      await refresh();
    } finally {
      setRunning(false);
    }
  }, [currentCount, customer, measureReads, ready, refresh, request]);

  if (!isPreview) return null;

  return (
    <section className="col-span-full rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Testing-only Order Load Lab</h2>
          <p className="mt-1 text-xs text-slate-700">
            PR preview only. Uses the existing Admin session and refuses any database except {TEST_DATABASE}.
            Seeded orders are fake, remain in Testing, and must not be processed.
          </p>
          <p className="mt-1 text-xs font-semibold text-slate-700">{message}</p>
          {currentCount !== null && <p className="mt-1 text-xs text-slate-600">Current active orders: {currentCount}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {TARGETS.map((target) => (
            <button
              key={target}
              type="button"
              disabled={!ready || running}
              onClick={() => void runTarget(target)}
              className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {running ? 'Running…' : `Seed / test ${target.toLocaleString()}`}
            </button>
          ))}
          <button
            type="button"
            disabled={running}
            onClick={() => void refresh()}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 disabled:opacity-50"
          >
            Recheck Testing DB
          </button>
        </div>
      </div>
      {report && <pre className="mt-3 max-h-80 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] text-emerald-100">{report}</pre>}
      <p className="mt-2 text-[11px] text-slate-600">
        Each target is an active-order total. Existing data is preserved; the seeder never deletes, dispatches, invoices, bills, or sends notifications.
      </p>
    </section>
  );
};
