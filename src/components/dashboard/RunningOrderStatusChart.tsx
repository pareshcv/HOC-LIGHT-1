import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { OrderStatusDistributionItem } from '../../utils/crmOrderStatusUtils';

interface Props {
  tab: 'running' | 'completed' | 'cancelled_rejected';
  data: OrderStatusDistributionItem[];
  selectedStatus: string;
  onStatusChange: (status: string) => void;
}

export function RunningOrderStatusChart({ tab, data, selectedStatus, onStatusChange }: Props) {
  if (tab !== 'running' || data.length === 0) return null;

  return (
    <section data-running-order-status-chart data-theme-surface-level="2"
      className="rounded-2xl border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-2)] p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--theme-surface-heading-2)] sm:text-base">My Running Order Status</h3>
        {selectedStatus !== 'ALL' && (
          <button type="button" onClick={() => onStatusChange('ALL')}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--theme-surface-text-2)] underline">
            Clear filter
          </button>
        )}
      </div>
      <div className="h-52 w-full sm:h-60" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={0}
              outerRadius="86%" paddingAngle={1}
              onClick={(_, index) => { if (data[index]) onStatusChange(data[index].statusKey); }}>
              {data.map(entry => <Cell key={entry.statusKey} fill={entry.color} />)}
            </Pie>
            <Tooltip formatter={(value: number) => [`${value} orders`, '']} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
        {data.map(entry => (
          <button key={entry.statusKey} type="button" aria-pressed={selectedStatus === entry.statusKey}
            onClick={() => onStatusChange(selectedStatus === entry.statusKey ? 'ALL' : entry.statusKey)}
            className="inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-xs text-[var(--theme-surface-text-2)] aria-pressed:underline">
            <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: entry.color }} />
            <span>{entry.name} · {entry.value}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
