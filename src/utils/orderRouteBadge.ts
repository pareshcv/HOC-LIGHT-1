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



/** Human-facing reference for a confirmed Mixed Line child; never changes the API/database ID. */
export function getDisplayOrderReference(order?: OrderRouteLike & {
  masterOrderId?: string | null;
  isMixedChild?: boolean;
} | null): string {
  if (!order) return '';
  const rawId = String(order.id || order.masterOrderId || '').trim();
  const normalizedId = rawId.replace(/-[AB]$/i, '');
  const linkedParent = String(order.mixedParentOrderId || '').trim();
  let part = String(order.mixedPartCode || '').trim().toUpperCase();
  const hasPartLink = Boolean(linkedParent || order.isMixedChild || part === 'A' || part === 'B' || /__PART_[AB]$/i.test(rawId));
  if (part !== 'A' && part !== 'B' && hasPartLink) {
    const suffix = rawId.match(/__PART_([AB])$/i);
    if (suffix) part = suffix[1].toUpperCase();
    else {
      const division = String(order.factoryDivision || '').trim().toUpperCase();
      if (division === 'RAW_MATERIAL') part = 'A';
      else if (division === 'PRODUCTION_LINE') part = 'B';
    }
  }
  if ((part === 'A' || part === 'B') && hasPartLink) {
    const parent = (linkedParent || String(order.masterOrderId || '').trim() || normalizedId).replace(/__PART_[AB]$/i, '').replace(/-[AB]$/i, '');
    return parent ? `${parent}-${part}` : `${normalizedId}-${part}`;
  }
  return String(order.masterOrderId || rawId) || rawId;
}

/** Match master and child references without confusing ordinary order IDs. */
export function matchesDisplayOrderReference(order: OrderRouteLike & {
  masterOrderId?: string | null;
  isMixedChild?: boolean;
}, query: string): boolean {
  const normalize = (value: unknown) => String(value || '').trim().toLowerCase().replace(/^#/, '');
  const target = normalize(query);
  if (!target) return true;
  const rawId = normalize(order.id);
  const display = normalize(getDisplayOrderReference(order));
  if ([rawId, normalize(order.masterOrderId), normalize(order.mixedParentOrderId), display].includes(target)) return true;
  const isMixedFamily = Boolean(order.mixedPartCode || order.mixedParentOrderId || order.isMixedChild || /__part_[ab]$/i.test(rawId) || order.mixedPartOrderIds?.A || order.mixedPartOrderIds?.B || String(order.factoryDivision || '').toUpperCase() === 'MIXED');
  if (!isMixedFamily) return false;
  const baseTarget = target.replace(/-[ab]$/i, '');
  const baseOrder = normalize(order.mixedParentOrderId || order.masterOrderId || rawId.replace(/__part_[ab]$/i, '').replace(/-[ab]$/i, ''));
  return Boolean(baseTarget && baseOrder && baseTarget === baseOrder);
}
