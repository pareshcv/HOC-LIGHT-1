import React, { useEffect, useState } from 'react';
import { OrderRecord } from '../../types';
import { onAppDataRefresh } from '../../utils/appDataRefresh';
import { currentReportMonth, formatReportMonth, reportMonthOptions } from '../../utils/reportMonth';
import { MonthSelect } from './MonthSelect';

type Scope = 'all' | 'factory' | 'production' | 'store' | 'accounting';
type MonthCount = { month: string; count: number };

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
      fetch(`/api/orders?${params}`, { cache: 'no-store', signal })
        .then(response => response.ok ? response.json() : null)
        .then(payload => {
          if (!signal.aborted && Array.isArray(payload?.months)) {
            setMonths(payload.months);
            if (typeof payload.orderCount === 'number') setOrderCount(payload.orderCount);
          }
        })
        .catch(() => {});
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
    options: reportMonthOptions(months).map(month => ({
      value: month,
      label: `${formatReportMonth(month)} · ${(months.find(item => item.month === month)?.count ?? 0).toLocaleString('en-IN')}`
    }))
  };
}

export function MonthlyOrderReport({ onMonthOrdersChange, scope = 'all', refreshKey }: {
  onMonthOrdersChange: (orders: OrderRecord[]) => void;
  scope?: Scope;
  refreshKey?: unknown;
}) {
  const { options } = useOrderMonthOptions(scope);
  const [month, setMonth] = useState(currentReportMonth);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const liveRefreshKey = month === currentReportMonth() ? refreshKey : undefined;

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
        const response = await fetch(`/api/orders?${params}`, { cache: 'no-store', signal });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload.records)) throw new Error('Could not load this month’s orders.');
        records.push(...payload.records);
        cursor = payload.hasMore ? payload.nextCursor : null;
      } while (cursor && !signal.aborted);
      if (!signal.aborted) onMonthOrdersChange(records);
    };
    void load().catch(() => {
      if (!signal.aborted) setError('Could not load this month’s orders.');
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
      {error && <button type="button" aria-label={error + ' Retry'} className="text-xs text-rose-700 underline" onClick={() => setRevision(value => value + 1)}>Retry</button>}
    </div>
  );
}
