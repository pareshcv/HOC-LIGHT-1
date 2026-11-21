import React from 'react';

export interface OrderRouteLike {
  factoryDivision?: string | null;
  orderSource?: string | null;
  orderType?: string | null;
}

export type OrderRouteBadgeKind = 'skd' | 'production';

export const getOrderRouteBadgeKind = (order?: OrderRouteLike | null): OrderRouteBadgeKind | null => {
  if (!order) return null;
  const division = String(order.factoryDivision || '').toUpperCase();
  const source = String(order.orderSource || '').toUpperCase();
  const type = String(order.orderType || '').toUpperCase();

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

  const label = kind === 'skd' ? 'SKD LINE' : 'PRODUCTION LINE';
  return (
    <span
      data-order-route-badge={kind}
      data-theme-foreground="fixed"
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[9px] sm:text-[10px] font-black uppercase leading-none tracking-wide shadow-2xs ${className}`}
      aria-label={label}
    >
      {label}
    </span>
  );
};
