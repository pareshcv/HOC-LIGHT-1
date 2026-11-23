import React, { useCallback, useEffect, useState } from 'react';
import { MonthlyReportView, monthLongLabel } from './MonthlyReportView';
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
    <MonthlyReportView
      months={months.filter(item => Number(item.completedCount) > 0).map(item => ({ month: item.month, count: Number(item.completedCount) }))}
      monthKey={selectedMonthKey}
      onSelect={key => {
        const month = months.find(item => item.month === key);
        if (month) void loadMonth(month);
      }}
      label="Completed"
      open={Boolean(selectedMonth)}
      close={close}
      title={selectedMonth ? `${monthLongLabel(selectedMonth.month)} Completed Orders` : ''}
      summary={`${(selectedMonth?.completedCount || 0).toLocaleString('en-IN')} completed · ${records.length.toLocaleString('en-IN')} loaded`}
      loading={loading}
      onMore={hasMore && selectedMonth ? () => void loadMonth(selectedMonth, true) : undefined}
      moreLabel="Load next 50 completed orders"
    >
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
    </MonthlyReportView>
  );
};
