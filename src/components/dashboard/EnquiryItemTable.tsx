import React from 'react';
import { MatrixScrollContainer } from '../common/MatrixScrollContainer';
import { formatOrderItemLine, deduplicateItemDisplayText, getOrderItemSupplyLabel, formatQuantityUnit } from '../../utils/universalOrderItemUtils';

export function EnquiryItemTable({ items = [] }: { items: any[] }) {
  const money = (value: any) => value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value)) ? `₹${value}` : '—';
  return <div data-universal-item-matrix-frame="true" className="w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white">
    <MatrixScrollContainer itemMatrix maxHeightClass="max-h-64">
    <table className="text-left text-xs whitespace-nowrap border-collapse">
      <thead className="sticky top-0 z-10 bg-slate-100 text-slate-900"><tr>
        {['#', 'Requested Item / Specification', 'Additional Details', 'Quantity', 'Quoted Unit Rate', 'Recorded Amount', 'Status'].map(label => <th key={label} className="px-3 py-2 font-bold">{label}</th>)}
      </tr></thead>
      <tbody className="divide-y divide-slate-100">{items.map((item, index) => {
        const rejected = item.isRejected || item.rejected || item.status === 'rejected';
        const specification = formatOrderItemLine(item);
        const supplyType = getOrderItemSupplyLabel(item);
        const normalizedDetail = (text: unknown) => deduplicateItemDisplayText(String(text || ''), supplyType).replace(/\s+/g, ' ').trim().toLocaleLowerCase();
        const seen = new Set<string>([normalizedDetail(specification), normalizedDetail(item.productName), normalizedDetail(item.customName)]);
        const details = [item.variant, item.specifications, item.description].filter(detail => {
          const key = normalizedDetail(detail);
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        }).map(detail => deduplicateItemDisplayText(String(detail), supplyType));
        return <tr key={item.id || index} className={rejected ? 'text-slate-400 line-through' : 'text-slate-800'}>
          <td className="px-3 py-2">{index + 1}</td>
          <td className="px-3 py-2 font-semibold">{specification}</td>
          <td className="px-3 py-2">{details.join(' · ') || '—'}</td>
          <td className="px-3 py-2 font-mono">{formatQuantityUnit(item.quantity ?? 1, item.unit, ' ')}</td>
          <td className="px-3 py-2 font-mono">{money(item.unitPrice ?? item.quotedPrice)}</td>
          <td className="px-3 py-2 font-mono">{money(item.totalPrice ?? item.totalAmount)}</td>
          <td className="px-3 py-2">{rejected ? 'REJECTED' : item.status || 'Active'}</td>
        </tr>;
      })}</tbody>
    </table>
    </MatrixScrollContainer>
  </div>;
}
