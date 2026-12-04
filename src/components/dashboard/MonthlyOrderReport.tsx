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
  scope?: 'all' | 'factory' | 'production' | 'store';
}> = ({ salesRepId, onMonthOrdersChange, scope = 'all' }) => {
  const [months, setMonths] = useState<MonthCount[]>([]);
  const [selectedMonthKey, setSelectedMonthKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [isMonthMenuOpen, setIsMonthMenuOpen] = useState(false);
  const [loadedCount, setLoadedCount] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ window: 'monthly-summary' });
    if (salesRepId) params.set('salesRepId', salesRepId);
    params.set('scope', scope);
    fetch(`/api/orders?${params.toString()}`, { cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(payload => {
        if (!active || !Array.isArray(payload?.months)) return;
        const available = payload.months
          .filter((item: MonthCount) => Number(item.count) > 0)
          .sort((a: MonthCount, b: MonthCount) => b.month.localeCompare(a.month));
        const current = currentMonthKey();
        if (!available.some((item: MonthCount) => item.month === current)) available.unshift({ month: current, count: 0 });
        setMonths(available);
        const defaultMonth = current;
        setSelectedMonthKey(defaultMonth);
        void handleMonthChange(defaultMonth);
      })
      .catch(() => { if (active) setMonths([]); });
    return () => { active = false; };
  }, [salesRepId, scope]);

  const handleMonthChange = async (month: string) => {
    setSelectedMonthKey(month);
    setIsMonthMenuOpen(false);
    setError('');
    if (!month) {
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
        params.set('scope', scope);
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
      <div className="relative">
        <button
          type="button"
          data-month-select-shell="true"
          aria-haspopup="listbox"
          aria-expanded={isMonthMenuOpen}
          aria-label="Select order month"
          disabled={loading || months.length === 0}
          onClick={() => setIsMonthMenuOpen(open => !open)}
          className="inline-flex w-[12rem] shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 shadow-3xs disabled:opacity-60 sm:w-[16rem] md:w-[17rem]"
        >
          <span className="hidden sm:inline">Month:</span>
          <span className="min-w-0 flex-1 truncate text-xs font-black text-slate-900">{months.find(item => item.month === selectedMonthKey) ? `${monthLabel(selectedMonthKey)} · ${months.find(item => item.month === selectedMonthKey)?.count.toLocaleString('en-IN')}` : loading ? 'Loading…' : 'Month'}</span>
          <ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 transition-transform ${isMonthMenuOpen ? 'rotate-180' : ''}`} />
        </button>
        {isMonthMenuOpen && months.length > 0 && (
          <div role="listbox" aria-label="Order month options" className="absolute left-0 top-full z-40 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-300 bg-white p-1 shadow-xl">
            {months.map(item => (
              <button
                key={item.month}
                type="button"
                role="option"
                aria-selected={item.month === selectedMonthKey}
                onClick={() => void handleMonthChange(item.month)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold ${item.month === selectedMonthKey ? 'bg-slate-900 text-white' : 'text-slate-800 hover:bg-slate-100'}`}
              >
                <span>{monthLabel(item.month)}</span>
                <span className="font-mono">{item.count.toLocaleString('en-IN')}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {loading && <span role="status" className="whitespace-nowrap text-[10px] font-semibold text-slate-500">Loading month…</span>}
      {!loading && selectedMonthKey !== currentMonthKey() && loadedCount > 0 && <span className="whitespace-nowrap text-[10px] font-semibold text-slate-600">{loadedCount.toLocaleString('en-IN')} loaded</span>}
      {error && <span role="alert" className="whitespace-nowrap text-[10px] font-semibold text-rose-700">{error}</span>}
    </div>
  );
};
