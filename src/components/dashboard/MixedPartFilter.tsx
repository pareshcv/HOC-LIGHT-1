import React from 'react';
import type { HistoryPartFilter } from '../../utils/orderHistoryTimeline';

export function MixedPartFilter({ value, onChange, includeShared = false, label }: {
  value: HistoryPartFilter;
  onChange: (value: HistoryPartFilter) => void;
  includeShared?: boolean;
  label: string;
}) {
  const options: { value: HistoryPartFilter; label: string }[] = [
    { value: 'all', label: 'All parts' },
    { value: 'A', label: 'Part A · SKD' },
    { value: 'B', label: 'Part B · Production' },
    ...(includeShared ? [{ value: 'shared' as const, label: 'Shared' }] : [])
  ];
  return <div role="group" aria-label={label} className="flex flex-wrap gap-1.5 px-3 py-2">
    {options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value}
      data-theme-foreground="fixed" onClick={() => onChange(option.value)}
      className={`min-h-9 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${value === option.value
        ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-900'}`}>
      {option.label}
    </button>)}
  </div>;
}
