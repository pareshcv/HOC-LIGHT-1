import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { OrderRecord } from '../../types';

type MonthCount = { month: string; count: number; completedCount?: number };

const currentMonthKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const monthLabel = (month: string) => {
  const [year, value] = month.split('-').map(Number);
  return new Date(year, value - 1, 1).toLocaleString('en-IN', { month: 'short', year: '2-digit' }).toUpperCase();
};

export const MonthlyOrderReport: React.FC<{
  salesRepId?: string;
  onOpenOrder?: (orderId: string) => void;
  onMonthOrdersChange?: (orders: OrderRecord[] | null) => void;
}> = ({ salesRepId, onMonthOrdersChange }) => {
  const [months, setMonths] = useState<MonthCount[]>([]);
  const [selectedMonthKey, setSelectedMonthKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadedCount, setLoadedCount] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ window: 'monthly-summary' });
    if (salesRepId) params.set('salesRepId', salesRepId);
    fetch(`/api/orders?${params.toString()}`, { cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(payload => {
        if (!active || !Array.isArray(payload?.months)) return;
        const available = payload.months
          .filter((item: MonthCount) => Number(item.count) > 0)
          .sort((a: MonthCount, b: MonthCount) => b.month.localeCompare(a.month));
        setMonths(available);
        const current = currentMonthKey();
        setSelectedMonthKey(available.some((item: MonthCount) => item.month === current) ? current : available[0]?.month || '');
      })
      .catch(() => { if (active) setMonths([]); });
    return () => { active = false; };
  }, [salesRepId]);

  const handleMonthChange = async (month: string) => {
    setSelectedMonthKey(month);
    setError('');
    if (!month || month === currentMonthKey()) {
      setLoadedCount(0);
      onMonthOrdersChange?.(null);
      return;
    }

    setLoading(true);
    try {
      const records: OrderRecord[] = [];
      let cursor: string | null = null;
      do {
        const params = new URLSearchParams({ window: 'monthly-report', month, limit: '50' });
        if (salesRepId) params.set('salesRepId', salesRepId);
        if (cursor) params.set('cursor', cursor);
        const response = await fetch(`/api/orders?${params.toString()}`, { cache: 'no-store' });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'Could not load this month’s orders.');
        if (Array.isArray(payload.records)) records.push(...payload.records);
        cursor = payload.hasMore ? (payload.nextCursor || null) : null;
      } while (cursor);

      setLoadedCount(records.length);
      onMonthOrdersChange?.(records);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load this month’s orders.');
      setLoadedCount(0);
      onMonthOrdersChange?.([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="inline-flex max-w-full items-center gap-2">
      <label data-month-select-shell="true" className="relative inline-flex w-[12rem] shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-3xs sm:w-[16rem] md:w-[17rem]" aria-label="Select order month">
        <span className="hidden sm:inline">Month:</span>
        <select
          aria-label="Select order month"
          value={selectedMonthKey}
          onChange={event => void handleMonthChange(event.target.value)}
          disabled={loading || months.length === 0}
          className="min-w-0 max-w-none flex-1 cursor-pointer appearance-none bg-transparent text-xs font-black text-slate-900 outline-none disabled:opacity-60"
        >
          <option value="" disabled>{loading ? 'Loading…' : months.length === 0 ? 'No months' : 'Month'}</option>
          {months.map(item => (
            <option key={item.month} value={item.month}>
              {monthLabel(item.month)} · {item.count.toLocaleString('en-IN')}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0 pointer-events-none" />
      </label>
      {loading && <span role="status" className="whitespace-nowrap text-[10px] font-semibold text-slate-500">Loading month…</span>}
      {!loading && selectedMonthKey !== currentMonthKey() && loadedCount > 0 && <span className="whitespace-nowrap text-[10px] font-semibold text-slate-600">{loadedCount.toLocaleString('en-IN')} loaded</span>}
      {error && <span role="alert" className="whitespace-nowrap text-[10px] font-semibold text-rose-700">{error}</span>}
    </div>
  );
};
