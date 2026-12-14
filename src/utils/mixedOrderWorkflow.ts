export type MixedOrderRecord = Record<string, any> & {
  id?: string;
  mixedParentOrderId?: string;
  mixedPartCode?: 'A' | 'B';
  mixedPartOrderIds?: { A?: string; B?: string };
  mixedPackingReady?: boolean;
  mixedPartStatus?: string;
  mixedPartBilling?: { A?: boolean; B?: boolean };
  mixedBillingReady?: boolean;
  mixedBillingGateMessage?: string;
  mixedBothPacked?: boolean;
  mixedCounterpartPackingReady?: boolean;
  mixedParentBillingReady?: boolean;
  mixedParentBillingStatus?: string;
  mixedParentStockJournalStatus?: string;
  factoryAcceptanceStatus?: string;
  factoryStage?: string;
  billingStatus?: string;
  stockJournalStatus?: string;
  stockJournalQuantity?: number;
  materialIssuedQty?: number;
  materialStatus?: string;
  piRequired?: boolean;
  piStatus?: string;
  orderStatus?: string;
  invoiceNumber?: string;
};

const normalized = (value: unknown) => String(value || '').trim().toUpperCase();
const stage = (order: MixedOrderRecord | undefined) => String(order?.factoryStage || '').trim().toLowerCase();

export const isMixedLinePart = (order: MixedOrderRecord | null | undefined): boolean =>
  Boolean(order?.mixedParentOrderId && (order.mixedPartCode === 'A' || order.mixedPartCode === 'B'));

export const isMixedLineParent = (order: MixedOrderRecord | null | undefined): boolean =>
  Boolean(order?.mixedPartOrderIds?.A && order?.mixedPartOrderIds?.B);

const partArrivedForBilling = (order: MixedOrderRecord | undefined): boolean => Boolean(order && (
  order.mixedPartStatus === 'MERGED' ||
  ['BILLING_PENDING', 'BILLING_IN_PROGRESS', 'BILLING_COMPLETED'].includes(normalized(order.billingStatus)) ||
  ['qc', 'qc_inspection', 'packing', 'packed', 'parcel_packed', 'dispatch', 'completed'].includes(stage(order))
));

/**
 * Derive the read model shared by the master order and its two operational
 * tasks. This is intentionally a projection: callers should persist changes
 * only through the workflow mutation that caused them.
 */
export function projectMixedOrderWorkflow<T extends MixedOrderRecord>(orders: T[]): T[] {
  const byId = new Map(orders.map(order => [String(order.id || ''), order]));
  for (const parent of orders) {
    if (!isMixedLineParent(parent)) continue;
    const partA = byId.get(String(parent.mixedPartOrderIds?.A || ''));
    const partB = byId.get(String(parent.mixedPartOrderIds?.B || ''));
    if (!partA || !partB) continue;

    const readyA = partArrivedForBilling(partA);
    const readyB = partArrivedForBilling(partB);
    const bothPacked = Boolean(partA.mixedPackingReady && partB.mixedPackingReady);
    parent.factoryAcceptanceStatus = parent.factoryAcceptanceStatus === 'REJECTED' ? parent.factoryAcceptanceStatus : 'FULL_ACCEPTED';
    for (const part of [partA, partB]) {
      if (part.factoryAcceptanceStatus !== 'REJECTED') part.factoryAcceptanceStatus = 'FULL_ACCEPTED';
    }
    parent.mixedPartBilling = { A: readyA, B: readyB };
    parent.mixedBillingReady = readyA && readyB;
    parent.mixedBillingGateMessage = parent.mixedBillingReady
      ? 'Part A and Part B are ready. Create one final invoice for the complete order.'
      : `Part ${readyA ? 'B' : readyB ? 'A' : 'A and B'} is still required before final billing.`;
    parent.mixedPackingReady = bothPacked;

    const partBStockStatus = normalized(partB.stockJournalStatus);
    parent.stockJournalStatus = partBStockStatus || (partB.materialIssuedQty || partB.materialStatus === 'FULL_ISSUED' ? 'PENDING' : 'NOT_APPLICABLE');
    parent.stockJournalQuantity = Number(partB.stockJournalQuantity ?? partB.materialIssuedQty) || 0;

    const hasAnyBillablePart = readyA || readyB;
    if (hasAnyBillablePart && !['BILLING_COMPLETED', 'BILLING_IN_PROGRESS'].includes(normalized(parent.billingStatus)) && !parent.invoiceNumber) {
      parent.billingStatus = 'BILLING_PENDING';
    }
    if (bothPacked && !['completed', 'cancelled'].includes(stage(parent)) && String(parent.orderStatus || '').toLowerCase() !== 'completed') {
      parent.factoryStage = 'dispatch';
    }

    for (const [part, other] of [[partA, partB], [partB, partA]] as const) {
      part.mixedBothPacked = bothPacked;
      part.mixedCounterpartPackingReady = Boolean(other.mixedPackingReady);
      part.mixedParentBillingReady = Boolean(parent.mixedBillingReady);
      part.mixedParentBillingStatus = String(parent.billingStatus || 'NOT_TRIGGERED');
      part.mixedParentStockJournalStatus = String(parent.stockJournalStatus || 'NOT_APPLICABLE');
    }
  }
  return orders;
}

export function canDispatchMixedOrder(parent: MixedOrderRecord | undefined, partA: MixedOrderRecord | undefined, partB: MixedOrderRecord | undefined): boolean {
  if (!parent || !partA || !partB || !partA.mixedPackingReady || !partB.mixedPackingReady) return false;
  if (Boolean(parent.piRequired) && !['PI_APPROVED', 'PI_NOT_REQUIRED'].includes(normalized(parent.piStatus))) return false;
  if (!['BILLING_COMPLETED'].includes(normalized(parent.billingStatus)) && !String(parent.invoiceNumber || '').trim()) return false;
  const stockStatus = normalized(partB.stockJournalStatus || parent.stockJournalStatus);
  return stockStatus === 'POSTED' || stockStatus === 'NOT_APPLICABLE';
}
