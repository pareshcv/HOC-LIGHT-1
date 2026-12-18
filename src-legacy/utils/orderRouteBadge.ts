export interface OrderRouteLike {
  id?: string | null;
  mixedParentOrderId?: string | null;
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

  if (division === 'MIXED' || order.mixedPartCode === 'A' || order.mixedPartCode === 'B' ||
      order.mixedParentOrderId || /__PART_[AB]$/i.test(String(order.id || '')) ||
      (order.mixedPartOrderIds?.A && order.mixedPartOrderIds?.B)) return 'mixed';
  if (division === 'PRODUCTION_LINE') return 'production';
  if (division === 'RAW_MATERIAL') return 'skd';
  if (source === 'PRODUCTION') return 'production';
  if (source === 'DIRECT_SKD') return 'skd';
  if (type === 'SKD') return 'skd';
  return null;
};

