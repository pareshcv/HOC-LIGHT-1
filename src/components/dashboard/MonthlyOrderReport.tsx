import React, { useEffect, useState } from 'react';
import { OrderRecord } from '../../types';
import { onAppDataRefresh } from '../../utils/appDataRefresh';
import { fetchReadWithRetry } from '../../utils/mobileReadRetry';
import { currentReportMonth, formatReportMonth, reportMonthOptions } from '../../utils/reportMonth';
import { MonthSelect } from './MonthSelect';

type Scope = 'all' | 'factory' | 'production' | 'store' | 'accounting';
type MonthCount = { month: string; count: number; completedCount?: number };

const pendingMonthlySummaryRequests = new Map<string, Promise<any>>();
function fetchMonthlySummaryOnce(url: string): Promise<any> {
  const pending = pendingMonthlySummaryRequests.get(url);
  if (pending) return pending;
  const request = fetchReadWithRetry(url)
    .then(async response => {
      if (!response.ok) throw new Error(`Monthly summary request failed (HTTP ${response.status}).`);
      return response.json();
    });
  pendingMonthlySummaryRequests.set(url, request);
  void request.then(
    () => { if (pendingMonthlySummaryRequests.get(url) === request) pendingMonthlySummaryRequests.delete(url); },
    () => { if (pendingMonthlySummaryRequests.get(url) === request) pendingMonthlySummaryRequests.delete(url); }
  );
  return request;
}

export function useOrderMonthOptions(scope: Scope) {
  const [months, setMonths] = useState<MonthCount[]>([]);
  const [orderCount, setOrderCount] = useState<number>();
  useEffect(() => {
    let controller: AbortController | undefined;
    const refresh = () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const params = new URLSearchParams({ window: 'monthly-summary', scope });
      fetchMonthlySummaryOnce(`/api/orders?${params}`)
        .then(response => response.ok ? response.json() : null)
        .then(payload => {
          if (!signal.aborted && Array.isArray(payload?.months)) {
            setMonths(payload.months);
            if (typeof payload.orderCount === 'number') setOrderCount(payload.orderCount);
          }
        })
        .catch(error => {
          if (signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return;
          console.warn('Monthly order summary refresh failed; retaining previous options:', error);
        });
    };
    refresh();
    const unsubscribe = onAppDataRefresh(refresh, ['orders']);
    return () => {
      controller?.abort();
      unsubscribe();
    };
  }, [scope]);

  return {
    orderCount,
    currentCount: months.find(item => item.month === currentReportMonth())?.count,
    months,
    options: reportMonthOptions(months).map(month => ({
      value: month,
      label: `${formatReportMonth(month)} · ${(months.find(item => item.month === month)?.count ?? 0).toLocaleString('en-IN')}`
    }))
  };
}

export function MonthlyOrderReport({ onMonthOrdersChange, onMonthCountsChange, scope = 'all', refreshKey }: {
  onMonthOrdersChange: (orders: OrderRecord[]) => void;
  onMonthCountsChange?: (counts: { total: number; completed: number }) => void;
  scope?: Scope;
  refreshKey?: unknown;
}) {
  const { options, months } = useOrderMonthOptions(scope);
  const [month, setMonth] = useState(currentReportMonth);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const liveRefreshKey = month === currentReportMonth() ? refreshKey : undefined;
  useEffect(() => {
    const summary = months.find(item => item.month === month);
    if (months.length && onMonthCountsChange) {
      onMonthCountsChange(summary
        ? { total: summary.count, completed: Number(summary.completedCount) || 0 }
        : { total: 0, completed: 0 });
    }
  }, [month, months, onMonthCountsChange]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError('');
    const load = async () => {
      const records: OrderRecord[] = [];
      let cursor: string | null = null;
      do {
        const params = new URLSearchParams({ window: 'monthly-report', month, scope, limit: '50' });
        if (cursor) params.set('cursor', cursor);
        const response = await fetchReadWithRetry(`/api/orders?${params}`, { cache: 'no-store', signal });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload.records)) throw new Error('Could not load this month’s orders.');
        records.push(...payload.records);
        cursor = payload.hasMore ? payload.nextCursor : null;
      } while (cursor && !signal.aborted);
      if (!signal.aborted) onMonthOrdersChange(records);
    };
    void load().catch(error => {
      if (signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return;
      setError(error instanceof Error ? error.message : 'Could not load this month’s orders.');
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [month, scope, onMonthOrdersChange, liveRefreshKey, revision]);

  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
      <MonthSelect value={month} options={options} label="Select order month" busy={loading} onChange={value => {
        onMonthOrdersChange([]);
        setMonth(value);
      }} />
      {error && <button type="button" aria-label={error + ' Retry'} className="rounded-full border border-[var(--theme-danger-border,#dc2626)] bg-[var(--theme-danger-surface,#fee2e2)] px-2.5 py-1 text-xs font-bold text-[var(--theme-danger-text,#991b1b)] shadow-sm" onClick={() => setRevision(value => value + 1)}>Retry</button>}
    </div>
  );
}
