import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { reportMonthOptions } from '../../utils/reportMonth';

type MonthCount = { month: string; count: number; completedCount?: number };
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

const monthLabel = (month: string) => {
  const [year, value] = month.split('-').map(Number);
  return new Date(year, value - 1, 1).toLocaleString('en-IN', { month: 'short', year: '2-digit' }).toUpperCase();
};

const monthLongLabel = (month: string) => {
  const [year, value] = month.split('-').map(Number);
  return new Date(year, value - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
};

const orderDate = (order: MonthlyOrder) => {
  const raw = order.createdAt || order.createdDate || order.date;
  if (!raw) return 'Date not recorded';
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? String(raw) : date.toLocaleDateString('en-IN');
};

export const MonthlyOrderReport: React.FC<{ salesRepId?: string; onOpenOrder?: (orderId: string) => void }> = ({ salesRepId, onOpenOrder }) => {
  const [months, setMonths] = useState<MonthCount[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<MonthCount | null>(null);
  const [selectedMonthKey, setSelectedMonthKey] = useState('');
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
      .then(payload => {
        if (!active || !Array.isArray(payload?.months)) return;
        const availableMonths = new Set(reportMonthOptions(payload.months));
        const recentMonths = payload.months
          .filter((item: MonthCount) => availableMonths.has(item.month))
          .sort((a: MonthCount, b: MonthCount) => b.month.localeCompare(a.month));
        setMonths(recentMonths);
        const firstCompleted = recentMonths.find((item: MonthCount) => Number(item.completedCount || 0) > 0);
        setSelectedMonthKey(current => recentMonths.some((item: MonthCount) => item.month === current) ? current : firstCompleted?.month || '');
      })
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
      if (!response.ok) throw new Error(payload.error || 'Could not load this month’s completed orders.');
      const page: MonthlyOrder[] = Array.isArray(payload.records) ? payload.records : [];
      setRecords(current => append ? [...current, ...page.filter(row => !current.some(existing => existing.id === row.id))] : page);
      setCursor(payload.nextCursor || null);
      setHasMore(Boolean(payload.hasMore));
      setSelectedMonth(month);
      setSelectedMonthKey(month.month);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load this month’s completed orders.');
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

  return (
    <>
      <label data-month-select-shell="true" className="inline-flex w-[12rem] shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-3xs sm:w-[16rem] md:w-[17rem]" aria-label="Select completed order month">
        <span className="hidden sm:inline">Completed:</span>
        <select
          aria-label="Select completed order month"
          value={selectedMonthKey}
          onChange={event => {
            const month = months.find(item => item.month === event.target.value);
            if (month) {
              setSelectedMonthKey(month.month);
              void loadMonth(month);
            }
          }}
          disabled={loading || months.length === 0}
          className="min-w-0 max-w-none flex-1 cursor-pointer bg-transparent text-xs font-black text-slate-900 outline-none disabled:opacity-60"
        >
          <option value="" disabled>{loading ? 'Loading…' : months.length === 0 ? 'No months' : 'Month'}</option>
          {months.filter(item => Number(item.completedCount || 0) > 0).map(item => (
            <option key={item.month} value={item.month}>
              {monthLabel(item.month)} · {Number(item.completedCount || 0).toLocaleString('en-IN')}
            </option>
          ))}
        </select>
      </label>

      {selectedMonth && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-3 sm:p-6" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="monthly-orders-title" data-theme-surface-level="2" className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <header data-theme-navigation="true" className="flex items-start justify-between gap-3 border-b border-slate-200 p-4" style={{ backgroundColor: 'var(--theme-navigation, #142b50)', color: 'var(--theme-navigation-text, #ffffff)' }}>
              <div>
                <h2 id="monthly-orders-title" data-theme-foreground="navigation" className="text-base font-black">{monthLongLabel(selectedMonth.month)} Completed Orders</h2>
                <p className="text-xs text-white/80">{Number(selectedMonth.completedCount || 0).toLocaleString('en-IN')} completed · {records.length.toLocaleString('en-IN')} loaded</p>
              </div>
              <button type="button" onClick={close} aria-label="Close completed orders" data-theme-button="danger" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rose-900 bg-rose-700 text-white shadow-sm transition-colors hover:bg-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"><X className="h-4 w-4" /></button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
              {error && <p role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700">{error}</p>}
              {loading && !records.length ? <p className="p-6 text-center text-sm text-slate-500">Loading completed orders…</p> : !records.length ? <p className="p-6 text-center text-sm text-slate-500">No completed orders found for this month.</p> : (
                <div className="space-y-2">
                  {records.map(order => (
                    <article key={order.id} data-theme-surface-level="3" className="grid gap-1 rounded-xl border border-slate-200 p-3 text-xs sm:grid-cols-[1.2fr_1.4fr_1fr_1fr] sm:items-center">
                      <strong className="break-all"><button type="button" onClick={() => { const orderId = String(order.id); setSelectedMonth(null); if (onOpenOrder) onOpenOrder(orderId); else window.location.hash = `order-detail/${orderId}`; }} data-order-report-id="true" data-theme-foreground="fixed" className="inline-flex max-w-full items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-left font-mono text-[12px] font-black leading-tight text-slate-950 no-underline transition-colors hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2" title="Open order timeline and history">{order.masterOrderId || order.orderNumber || order.id}</button></strong>
                      <span className="font-semibold text-slate-700">{order.customerShopName || order.shopName || order.customerName || 'Customer not recorded'}</span>
                      <span className="text-slate-600">{orderDate(order)}</span>
                      <span className="text-slate-600">{order.factoryStage || order.orderStatus || order.billingStatus || 'Completed'}</span>
                    </article>
                  ))}
                </div>
              )}
            </div>
            {hasMore && (
              <footer className="border-t border-slate-200 p-3 text-center">
                <button type="button" onClick={() => void loadMonth(selectedMonth, true)} disabled={loading} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                  {loading ? 'Loading…' : 'Load next 50 completed orders'}
                </button>
              </footer>
            )}
          </section>
        </div>
      )}
    </>
  );
};
