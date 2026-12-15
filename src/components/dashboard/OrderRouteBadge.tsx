import React from 'react';
import { getSupplyTypeBadgeKey, parseToUniversalItem } from '../../utils/universalOrderItemUtils';

export interface OrderRouteLike {
  mixedPartCode?: 'A' | 'B' | null;
  factoryDivision?: string | null;
  orderSource?: string | null;
  orderType?: string | null;
  mixedPartOrderIds?: { A?: string; B?: string } | null;
}

export type OrderRouteBadgeKind = 'skd' | 'production' | 'mixed';

export const getOrderRouteBadgeKind = (order?: OrderRouteLike | null): OrderRouteBadgeKind | null => {
  if (!order) return null;
  const division = String(order.factoryDivision || '').toUpperCase();
  const source = String(order.orderSource || '').toUpperCase();
  const type = String(order.orderType || '').toUpperCase();

  if (division === 'MIXED' || (order.mixedPartOrderIds?.A && order.mixedPartOrderIds?.B)) return 'mixed';
  if (division === 'PRODUCTION_LINE') return 'production';
  if (division === 'RAW_MATERIAL') return 'skd';
  if (source === 'PRODUCTION') return 'production';
  if (source === 'DIRECT_SKD') return 'skd';
  if (type === 'SKD') return 'skd';
  return null;
};

export const OrderRouteBadge: React.FC<{ order?: OrderRouteLike | null; className?: string }> = ({ order, className = '' }) => {
  const kind = getOrderRouteBadgeKind(order);
  if (!kind) return null;

  const label = kind === 'mixed' ? 'MIXED LINE' : kind === 'skd' ? 'SKD LINE' : 'PRODUCTION';
  const routeColor = kind === 'mixed'
    ? 'border-rose-300 bg-rose-100 text-slate-900'
    : kind === 'skd'
      ? 'border-blue-300 bg-blue-100 text-blue-900'
      : 'border-emerald-300 bg-emerald-100 text-emerald-900';
  return (
    <span
      data-order-route-badge={kind}
      data-theme-foreground="fixed"
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[9px] sm:text-[10px] font-black uppercase leading-none tracking-wide shadow-2xs ${routeColor} ${className}`}
      aria-label={kind === 'mixed' ? 'Mixed line order' : kind === 'production' ? 'Production line' : label}
    >
      {order?.mixedPartCode ? `PART ${order.mixedPartCode} · ` : ''}{label}
    </span>
  );
};

const SUPPLY_TYPE_ORDER = ['Finish', 'Housing', 'Strip', 'SMPS', 'Driver', 'Chip & PCB', 'Extra Item'];

export const OrderSupplyTypeBadges: React.FC<{ items?: unknown[] | null; className?: string }> = ({ items, className = '' }) => {
  const supplyTypes = Array.from(new Set(
    (items || [])
      .map(item => {
        const type = String(parseToUniversalItem(item).supplyType || '').trim();
        return type.toUpperCase() === 'SKD' ? 'Strip' : type;
      })
      .filter(Boolean)
  )).sort((left, right) => {
    const leftIndex = SUPPLY_TYPE_ORDER.indexOf(left);
    const rightIndex = SUPPLY_TYPE_ORDER.indexOf(right);
    return (leftIndex < 0 ? SUPPLY_TYPE_ORDER.length : leftIndex) - (rightIndex < 0 ? SUPPLY_TYPE_ORDER.length : rightIndex);
  });

  if (!supplyTypes.length) return null;

  return (
    <span data-order-supply-type-list="true" className={`inline-flex min-w-0 flex-wrap items-center gap-1 ${className}`}>
      <span className="shrink-0 text-[8px] sm:text-[9px] font-bold uppercase tracking-wide text-slate-600">SUPPLY TYPE</span>
      {supplyTypes.map(type => (
        <span
          key={type}
          data-order-supply-type={getSupplyTypeBadgeKey(type)}
          data-theme-foreground="fixed"
          className="order-supply-badge inline-flex shrink-0 items-center rounded-full px-2 py-px text-[9px] sm:text-[10px] font-black uppercase leading-none tracking-wide"
        >
          {type}
        </span>
      ))}
    </span>
  );
};

export const MixedPartStatuses: React.FC<{ order: { mixedPartStatuses?: Partial<Record<'A' | 'B', { factoryStage?: string; orderStatus?: string; responsibleMemberName?: string }>> } }> = ({ order }) => {
  if (!order.mixedPartStatuses) return null;
  return (
    <span className="inline-flex flex-wrap gap-1 text-[10px] font-bold">
      {(['A', 'B'] as const).map(code => {
        const part = order.mixedPartStatuses?.[code];
        if (!part) return null;
        const status = String(part.factoryStage || part.orderStatus || 'PENDING').replace(/_/g, ' ').toUpperCase();
        return <span key={code} className="rounded border border-slate-400 bg-slate-100 px-1.5 py-0.5 text-slate-800" data-theme-foreground="fixed">Part {code} · {status}{part.responsibleMemberName ? ` · ${part.responsibleMemberName}` : ''}</span>;
      })}
    </span>
  );
};
