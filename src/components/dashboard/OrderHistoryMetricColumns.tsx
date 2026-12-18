import React from 'react';
import { ITEM_MATRIX_LABELS } from '../../utils/itemMatrixLabels';

type MetricKey = 'order' | 'price' | 'ready' | 'issued' | 'total';
interface MetricValues {
  order: number;
  ready: number;
  issued: number;
  total: number;
  price?: string | number | null;
  unit?: string;
  formattedTotals?: Partial<Record<'order' | 'ready' | 'issued' | 'total', string>>;
  rejected?: boolean;
}

const columns: { key: MetricKey; metric?: 'order' | 'orderPrice' | 'physical' | 'produced' | 'billed'; color: string }[] = [
  { key: 'order', metric: 'order', color: 'text-slate-900' },
  { key: 'price', metric: 'orderPrice', color: '' },
  { key: 'ready', metric: 'physical', color: 'text-emerald-700' },
  { key: 'issued', metric: 'produced', color: 'text-blue-700' },
  { key: 'total', metric: 'billed', color: 'text-amber-800' }
];
const visibleColumns = (showPrice: boolean) => columns.filter(column => showPrice || column.key !== 'price');

export function OrderHistoryMetricHeaders({ showPrice }: { showPrice: boolean }) {
  return <>{visibleColumns(showPrice).map(({ key, metric, color }) => (
    <th key={key} scope="col" data-history-metric={key} data-theme-metric={metric} data-theme-foreground={metric ? 'fixed' : undefined}
      title={key === 'price' ? 'Quoted unit price' : ITEM_MATRIX_LABELS[key].full}
      className={`px-2 py-2 text-right font-semibold ${color}`}>
      {key === 'price' ? 'Quoted Price' : ITEM_MATRIX_LABELS[key].short}
    </th>
  ))}</>;
}

/** The header, item rows and totals all use the same column order. */
export function OrderHistoryMetricCells({ showPrice, values, totalRow = false }: {
  showPrice: boolean; values: MetricValues; totalRow?: boolean;
}) {
  return <>{visibleColumns(showPrice).map(({ key, metric, color }) => {
    let content: React.ReactNode;
    if (key === 'price') {
      content = totalRow ? null : values.price !== undefined && values.price !== null && values.price !== '' ? `₹${values.price}` : '—';
    } else if (values.rejected && key !== 'order') {
      content = '-';
    } else {
      const unit = key !== 'order' && (!values.unit || /^pcs$/i.test(values.unit)) ? 'pcs' : values.unit || 'Pcs';
      content = (totalRow && values.formattedTotals?.[key]) || `${values[key]} ${unit}`;
    }
    return <td key={key} data-theme-metric={metric} data-theme-foreground={metric ? 'fixed' : undefined}
      data-history-metric={key} aria-label={key === 'price' && totalRow ? 'No quoted price total' : undefined}
      className={`p-3 text-right font-mono font-bold ${color}`}>{content}</td>;
  })}</>;
}
