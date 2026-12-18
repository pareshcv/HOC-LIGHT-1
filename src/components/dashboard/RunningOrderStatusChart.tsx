import React, { useEffect, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { OrderStatusDistributionItem } from '../../utils/crmOrderStatusUtils';

interface Props {
  tab: 'running' | 'completed' | 'cancelled_rejected';
  data: OrderStatusDistributionItem[];
  selectedStatus: string;
  onStatusChange: (status: string) => void;
}

export function RunningOrderStatusChart({ tab, data, selectedStatus, onStatusChange }: Props) {
  const [desktop, setDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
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
      <div data-running-order-chart-plot className="h-52 w-full sm:h-60" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={0}
              outerRadius={desktop ? 105 : '86%'} paddingAngle={desktop ? 1.5 : 1} labelLine={false}
              label={({ cx, cy, midAngle, outerRadius, percent, name, value }: any) => {
                if (!value || !percent) return null;
                const angle = -midAngle * Math.PI / 180;
                const x = cx + outerRadius * (desktop ? 0.58 : 0.65) * Math.cos(angle);
                const y = cy + outerRadius * (desktop ? 0.58 : 0.65) * Math.sin(angle);
                const percentage = `${Math.round(percent * 100)}%`;
                const words = String(name).split(' ');
                if (!desktop && words.length > 1) return <text data-running-chart-label x={x} y={y} textAnchor="middle"
                  dominantBaseline="central" fill="#fff" style={{ fontSize: 8.5, fontWeight: 800, pointerEvents: 'none' }}>
                  <tspan x={x} dy="-1em">{words.slice(0, -1).join(' ')}</tspan>
                  <tspan x={x} dy="1.1em">{words.at(-1)}</tspan>
                  <tspan x={x} dy="1.1em">{value} ({percentage})</tspan>
                </text>;
                return <text data-running-chart-label x={x} y={y} textAnchor="middle" dominantBaseline="central"
                  fill="#fff" style={{ fontSize: desktop ? 11 : 9, fontWeight: 800, pointerEvents: 'none' }}>
                  {percent >= 0.06 && <tspan x={x} dy="-0.5em">{name}</tspan>}
                  <tspan x={x} dy={percent >= 0.06 ? '1.2em' : '0'}>{value} ({percentage})</tspan>
                </text>;
              }}
              onClick={(entry: any, index) => {
                const key = entry?.statusKey || entry?.payload?.statusKey || data[index]?.statusKey;
                if (key) onStatusChange(key);
              }}>
              {data.map(entry => <Cell key={entry.statusKey} fill={entry.color} stroke={desktop ? '#fff' : undefined} strokeWidth={desktop ? 1.5 : undefined} />)}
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
