import { OrderRecord } from '../types';
import { getItemTimestamp } from './pipelineDateUtils';
import { getOrderUrgencyInfo, sortOrdersByUrgency } from './urgencyUtils';
import { calculateOrderDeliverableQty } from './orderQuantityUtils';

export type UniversalOrderSortOption =
  | 'NEWEST_FIRST'
  | 'OLDEST_FIRST'
  | 'PARTY_ASC'
  | 'PARTY_DESC'
  | 'REP_ASC'
  | 'REP_DESC'
  | 'QTY_DESC'
  | 'DUE_DATE_ASC'
  | 'DUE_DATE_DESC'
  | 'URGENCY_FIRST';

export interface SortOptionItem {
  value: UniversalOrderSortOption;
  label: string;
}

export const UNIVERSAL_SORT_OPTIONS: SortOptionItem[] = [
  { value: 'NEWEST_FIRST', label: '1. Newest First (Default)' },
  { value: 'OLDEST_FIRST', label: '2. Oldest First' },
  { value: 'PARTY_ASC', label: '3. Party A–Z' },
  { value: 'PARTY_DESC', label: '4. Party Z–A' },
  { value: 'REP_ASC', label: '5. Representative A–Z' },
  { value: 'REP_DESC', label: '6. Representative Z–A' },
  { value: 'QTY_DESC', label: '7. Highest Quantity First' },
  { value: 'DUE_DATE_ASC', label: '8. Due Date — Earliest First' },
  { value: 'DUE_DATE_DESC', label: '9. Due Date — Latest First' },
  { value: 'URGENCY_FIRST', label: '10. Emergency / Urgency First' },
];

export function getOrderPartyName(order: any): string {
  if (!order) return '';
  return String(
    order.customerShopName ||
    order.shopName ||
    order.customerName ||
    order.name ||
    order.partyName ||
    ''
  ).trim();
}

export function getOrderRepName(order: any): string {
  if (!order) return '';
  return String(
    order.salesRepName ||
    order.createdByName ||
    order.salesPerson ||
    order.assignedSalesRepName ||
    ''
  ).trim();
}

export function getOrderTotalQty(order: any): number {
  if (!order) return 0;
  if (Array.isArray(order.items) && order.items.length > 0) {
    const active = order.items.filter((i: any) => !i.isRejected && i.status !== 'rejected' && !i.rejected);
    if (active.length > 0) {
      const sum = active.reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0);
      if (sum > 0) return sum;
    }
  }
  const deliverable = calculateOrderDeliverableQty(order);
  if (deliverable > 0) return deliverable;
  return Number(order.totalOrderedQty) || Number(order.quantity) || 0;
}

export function getOrderDueDateTimestamp(order: any): number {
  if (!order) return Number.MAX_SAFE_INTEGER;
  if (order.dueDate) {
    const t = new Date(order.dueDate).getTime();
    if (!isNaN(t)) return t;
  }
  const uInfo = getOrderUrgencyInfo(order);
  const now = Date.now();
  return now + (uInfo.remainingDays * 86400000);
}

/**
 * Universal Order Sorter across all dashboards and pipeline stages.
 * Default: NEWEST FIRST (latest created order at top).
 * Changing sorting never alters order status, stage, quantities, or database records.
 */
export function sortOrdersUniversally<T extends OrderRecord | any>(
  orders: T[],
  sortOption: UniversalOrderSortOption = 'NEWEST_FIRST'
): T[] {
  if (!Array.isArray(orders) || orders.length <= 1) return orders ? [...orders] : [];

  if (sortOption === 'URGENCY_FIRST') {
    return sortOrdersByUrgency(orders as OrderRecord[]) as T[];
  }

  return [...orders].sort((a, b) => {
    const timeA = getItemTimestamp(a);
    const timeB = getItemTimestamp(b);
    const idA = String((a as any).id || (a as any).masterOrderId || '');
    const idB = String((b as any).id || (b as any).masterOrderId || '');

    switch (sortOption) {
      case 'NEWEST_FIRST': {
        if (timeA !== timeB) return timeB - timeA;
        return idB.localeCompare(idA);
      }
      case 'OLDEST_FIRST': {
        if (timeA !== timeB) return timeA - timeB;
        return idA.localeCompare(idB);
      }
      case 'PARTY_ASC': {
        const pA = getOrderPartyName(a);
        const pB = getOrderPartyName(b);
        const cmp = pA.localeCompare(pB, undefined, { sensitivity: 'base' });
        if (cmp !== 0) return cmp;
        if (timeA !== timeB) return timeB - timeA;
        return idB.localeCompare(idA);
      }
      case 'PARTY_DESC': {
        const pA = getOrderPartyName(a);
        const pB = getOrderPartyName(b);
        const cmp = pB.localeCompare(pA, undefined, { sensitivity: 'base' });
        if (cmp !== 0) return cmp;
        if (timeA !== timeB) return timeB - timeA;
        return idB.localeCompare(idA);
      }
      case 'REP_ASC': {
        const rA = getOrderRepName(a);
        const rB = getOrderRepName(b);
        const cmp = rA.localeCompare(rB, undefined, { sensitivity: 'base' });
        if (cmp !== 0) return cmp;
        if (timeA !== timeB) return timeB - timeA;
        return idB.localeCompare(idA);
      }
      case 'REP_DESC': {
        const rA = getOrderRepName(a);
        const rB = getOrderRepName(b);
        const cmp = rB.localeCompare(rA, undefined, { sensitivity: 'base' });
        if (cmp !== 0) return cmp;
        if (timeA !== timeB) return timeB - timeA;
        return idB.localeCompare(idA);
      }
      case 'QTY_DESC': {
        const qA = getOrderTotalQty(a);
        const qB = getOrderTotalQty(b);
        if (qA !== qB) return qB - qA;
        if (timeA !== timeB) return timeB - timeA;
        return idB.localeCompare(idA);
      }
      case 'DUE_DATE_ASC': {
        const dScoreA = getOrderDueDateTimestamp(a);
        const dScoreB = getOrderDueDateTimestamp(b);
        if (dScoreA !== dScoreB) return dScoreA - dScoreB;
        if (timeA !== timeB) return timeB - timeA;
        return idB.localeCompare(idA);
      }
      case 'DUE_DATE_DESC': {
        const dScoreA = getOrderDueDateTimestamp(a);
        const dScoreB = getOrderDueDateTimestamp(b);
        if (dScoreA !== dScoreB) return dScoreB - dScoreA;
        if (timeA !== timeB) return timeB - timeA;
        return idB.localeCompare(idA);
      }
      default: {
        if (timeA !== timeB) return timeB - timeA;
        return idB.localeCompare(idA);
      }
    }
  });
}
