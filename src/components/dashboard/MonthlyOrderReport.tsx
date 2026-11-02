import React, { useCallback, useEffect, useState } from 'react';

type MonthCount = { month: string; count: number };
type MonthlyOrder = {
  id: string;
  masterOrderId?: string;
  orderNumber?: string;
  customerShopName?: string;
  shopName?: string;
  customerName?: string;
  createdAt?: string;
  createdDate?: string;
  date?: string;
  orderStatus?: string;
  factoryStage?: string;
  billingStatus?: string;
};

const monthCode = (month: string) => {
  const [year, value] = month.split('-').map(Number);
  const shortMonth = new Date(year, value - 1, 1).toLocaleString('en-IN', { month: 'short' }).toUpperCase();
  return `${shortMonth}-${String(year).slice(-2)}`;
};

const monthLabel = (month: string) => {
  const [year, value] = month.split('-').map(Number);
  return new Date(year, value - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
};

const orderDate = (order: MonthlyOrder) => {
  const raw = order.createdAt || order.createdDate || order.date;
  if (!raw) return 'Date not recorded';
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? String(raw) : date.toLocaleDateString('en-IN');
};

export const MonthlyOrderReport: React.FC<{ salesRepId?: string; compact?: boolean }> = ({ salesRepId, compact = false }) => {
  const [months, setMonths] = useState<MonthCount[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<MonthCount | null>(null);
  const [records, setRecords] = useState<MonthlyOrder[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ window: 'monthly-summary' });
    if (salesRepId) params.set('salesRepId', salesRepId);
    fetch(`/api/orders?${params.toString()}`, { cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(payload => { if (active && Array.isArray(payload?.months)) setMonths(payload.months); })
      .catch(() => { if (active) setMonths([]); });
    return () => { active = false; };
  }, [salesRepId]);

  const loadMonth = useCallback(async (month: MonthCount, append = false) => {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ window: 'monthly-report', month: month.month, limit: '50' });
      if (salesRepId) params.set('salesRepId', salesRepId);
      if (append && cursor) params.set('cursor', cursor);
      const response = await fetch(`/api/orders?${params.toString()}`, { cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not load this month’s orders.');
      const page: MonthlyOrder[] = Array.isArray(payload.records) ? payload.records : [];
      setRecords(current => append ? [...current, ...page.filter(row => !current.some(existing => existing.id === row.id))] : page);
      setCursor(payload.nextCursor || null);
      setHasMore(Boolean(payload.hasMore));
      setSelectedMonth(month);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load this month’s orders.');
    } finally {
      setLoading(false);
    }
  }, [cursor, loading, salesRepId]);

  const close = () => {
    setSelectedMonth(null);
    setRecords([]);
    setCursor(null);
    setHasMore(false);
    setError('');
  };

  if (!months.length) return null;

  return (
    <>
      {compact ? (
        <label className="inline-flex h-8 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-2">
          <span className="sr-only">Monthly order summary</span>
          <select
            aria-label="Open monthly order summary"
            value={selectedMonth?.month || ''}
            onChange={event => {
              const month = months.find(item => item.month === event.target.value);
              if (month) void loadMonth(month);
            }}
            disabled={loading}
            className="max-w-24 bg-transparent text-[11px] font-bold text-slate-700 outline-none disabled:opacity-60"
            title="Monthly order summary"
          >
            <option value="">Month</option>
            {months.map(item => <option key={item.month} value={item.month}>{monthCode(item.month)}</option>)}
          </select>
        </label>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs sm:p-4" aria-label="Monthly order report">
          <div className="mb-3">
            <h3 className="text-sm font-black text-slate-900">Monthly Order Summary</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">Select a month to review its orders. Pending work queues continue to include every month.</p>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {months.map(item => (
              <button
                key={item.month}
                type="button"
                onClick={() => void loadMonth(item)}
                className="min-w-28 shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-amber-400 hover:bg-amber-50 disabled:opacity-60"
                disabled={loading}
              >
                <span className="block text-[10px] font-bold text-slate-500">{monthLabel(item.month)}</span>
                <span className="mt-0.5 block text-base font-black text-slate-900">{item.count.toLocaleString('en-IN')} orders</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {selectedMonth && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-3 sm:p-6" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="monthly-orders-title" className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
              <div>
                <h2 id="monthly-orders-title" className="text-base font-black text-slate-900">{monthLabel(selectedMonth.month)} Orders</h2>
                <p className="text-xs text-slate-500">{selectedMonth.count.toLocaleString('en-IN')} total orders · {records.length.toLocaleString('en-IN')} loaded</p>
              </div>
              <button type="button" onClick={close} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">Close</button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
              {error && <p role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700">{error}</p>}
              {loading && !records.length ? <p className="p-6 text-center text-sm text-slate-500">Loading orders…</p> : !records.length ? <p className="p-6 text-center text-sm text-slate-500">No orders found for this month.</p> : (
                <div className="space-y-2">
                  {records.map(order => (
                    <article key={order.id} className="grid gap-1 rounded-xl border border-slate-200 p-3 text-xs sm:grid-cols-[1.2fr_1.4fr_1fr_1fr] sm:items-center">
                      <strong className="break-all text-slate-900">{order.masterOrderId || order.orderNumber || order.id}</strong>
                      <span className="font-semibold text-slate-700">{order.customerShopName || order.shopName || order.customerName || 'Customer not recorded'}</span>
                      <span className="text-slate-600">{orderDate(order)}</span>
                      <span className="text-slate-600">{order.factoryStage || order.orderStatus || order.billingStatus || 'Status not recorded'}</span>
                    </article>
                  ))}
                </div>
              )}
            </div>
            {hasMore && (
              <footer className="border-t border-slate-200 p-3 text-center">
                <button type="button" onClick={() => void loadMonth(selectedMonth, true)} disabled={loading} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                  {loading ? 'Loading…' : 'Load next 50 orders'}
                </button>
              </footer>
            )}
          </section>
        </div>
      )}
    </>
  );
};
