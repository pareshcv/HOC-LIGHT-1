import { formatQuantityUnit, normalizeShortUnit, isProductionLineManufacturedItem } from './universalOrderItemUtils';

/** Keep totals with different units separate. */
export function formatGroupedOrderQuantities<T>(rows: T[], quantity: (row: T) => number, unit: (row: T) => string | undefined): string {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const key = normalizeShortUnit(unit(row));
    totals.set(key, (totals.get(key) || 0) + (Number(quantity(row)) || 0));
  }
  return Array.from(totals, ([key, value]) => formatQuantityUnit(value, key, ' ')).join(' · ') || '0 Pcs';
}

export interface OrderItemQuantitySource {
  quantity?: number | string;
  unit?: string;
  customerAllocatedQuantity?: number;
  readyStockQty?: number;
  issuedQuantity?: number;
  actualIssuedQty?: number;
  producedQuantity?: number;
  toManufactureQty?: number;
  materialRequestedQty?: number;
  qcPassedQuantity?: number;
  requiresProduction?: boolean;
  actualQuantity?: number;
  isRejected?: boolean;
  status?: string;
  rejected?: boolean;
}

export interface OrderRecordQuantitySource {
  items?: OrderItemQuantitySource[];
  readyStockQty?: number;
  materialIssuedQty?: number;
  producedQty?: number;
  toManufactureQty?: number;
  totalOrderedQty?: number;
  totalDeliverableQty?: number;
  acceptedQuantity?: number;
  orderSource?: string;
  factoryDivision?: string;
  orderType?: string;
  materialStatus?: string;
}

/**
 * Calculates item-level quantities consistently:
 * Deliverable Quantity = Ready Finished Stock + Actual Issued Material.
 * Requested/planned quantities are never evidence of actual material issuance.
 */
export function calculateItemQuantities(it: OrderItemQuantitySource, isSkd: boolean = false) {
  const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
  const ordQty = Number(it.quantity) || 0;
  
  if (isRej) {
    return {
      ordQty,
      readyQty: 0,
      reqQty: 0,
      toManufactureQty: 0,
      issuedQty: 0,
      deliverableQty: 0,
      isRej: true
    };
  }

  const readyQty = isSkd ? 0 : Math.min(Math.max(0, ordQty), Math.max(0, Number(it.readyStockQty) || 0));

  // Required quantity item-wise to be manufactured / requested by production manager
  const reqQty = it.customerAllocatedQuantity != null ? Math.max(0, ordQty - readyQty) : it.toManufactureQty !== undefined
    ? Number(it.toManufactureQty)
    : (it.materialRequestedQty !== undefined
      ? Number(it.materialRequestedQty)
      : Math.max(0, ordQty - readyQty));
  
  // Persisted actual facts only. Explicit zero must override older production data.
  const actual = Number(it.issuedQuantity ?? it.actualIssuedQty ?? it.producedQuantity ?? 0);
  const issuedQty = Number.isFinite(actual) ? Math.max(0, actual) : 0;

  const physicalQty = isSkd ? issuedQty : (readyQty + issuedQty);
  const deliverableQty = it.customerAllocatedQuantity == null ? physicalQty :
    Math.min(physicalQty, Math.max(0, Number(it.customerAllocatedQuantity) || 0));

  return {
    ordQty,
    readyQty,
    reqQty,
    toManufactureQty: reqQty,
    issuedQty,
    deliverableQty,
    isRej: false
  };
}

/** Final billing/dispatch quantity: ready stock plus actual manufactured output.
 * Direct SKD and ready-material supply continue to use confirmed Storekeeper issue.
 */
export function calculateItemBillingDeliverableQty(it: OrderItemQuantitySource, isSkd: boolean = false): number {
  const facts = calculateItemQuantities(it, isSkd);
  if (facts.isRej) return 0;
  const productionLineItem = !isSkd && Boolean(it.requiresProduction ?? isProductionLineManufacturedItem(it));
  const fulfilled = productionLineItem && it.producedQuantity !== undefined && it.producedQuantity !== null
    ? Math.max(0, Number(it.producedQuantity) || 0)
    : facts.issuedQty;
  const physical = isSkd ? facts.issuedQty : facts.readyQty + (productionLineItem ? fulfilled : facts.issuedQty);
  return it.customerAllocatedQuantity == null ? physical :
    Math.min(physical, Math.max(0, Number(it.customerAllocatedQuantity) || 0));
}

/**
 * Pipeline cards show the planned manufacturing requirement until the Store Keeper
 * records an issue. Once material is issued, they show the actual issued amount.
 * This presentation helper does not change accounting's actual-facts calculation.
 */
export function hasRecordedMaterialIssue(order: Pick<OrderRecordQuantitySource, 'materialStatus' | 'materialIssuedQty'>): boolean {
  const status = String(order.materialStatus || '').toUpperCase();
  return ['PARTIAL_ISSUED', 'PARTIALLY_ISSUED', 'ISSUED', 'FULL_ISSUED'].includes(status)
    || Number(order.materialIssuedQty) > 0;
}

export function calculatePipelineItemQuantities(
  item: OrderItemQuantitySource,
  isSkd: boolean = false,
  hasMaterialIssue: boolean = false
) {
  const quantities = calculateItemQuantities(item, isSkd);
  const produceQty = quantities.isRej ? 0 : (hasMaterialIssue ? quantities.issuedQty : quantities.reqQty);
  return {
    ...quantities,
    issuedQty: produceQty,
    deliverableQty: quantities.isRej ? 0 : item.customerAllocatedQuantity == null
      ? (isSkd ? produceQty : quantities.readyQty + produceQty)
      : Math.min(quantities.ordQty, Math.max(0, Number(item.customerAllocatedQuantity) || 0),
        isSkd ? produceQty : quantities.readyQty + produceQty)
  };
}

/**
 * Calculates the customer-billable/dispatchable order quantity consistently:
 * Finish production uses ready stock + confirmed actual produced output.
 * Direct SKD and ready-material supply use confirmed Storekeeper issue.
 * Requested or issued-but-not-produced Finish material is not billable.
 */
/** Display deliverable quantities without combining unlike units. */
export function formatOrderDeliverableQuantities(order: OrderRecordQuantitySource): string {
  const items = (order.items || []).filter(item => !item.isRejected && !item.rejected && item.status !== 'rejected');
  if (!items.length) return formatQuantityUnit(calculateOrderDeliverableQty(order), undefined, ' ');
  const isSkd = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL' ||
    (order.factoryDivision !== 'PRODUCTION_LINE' && order.orderType === 'SKD');
  return formatGroupedOrderQuantities(items, item => calculateItemBillingDeliverableQty(item, isSkd), item => item.unit);
}

export function calculateOrderDeliverableQty(order: OrderRecordQuantitySource): number {
  const isSkd = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL' || (order.factoryDivision !== 'PRODUCTION_LINE' && order.orderType === 'SKD');
  const activeItems = (order.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);

  if (order.items && order.items.length > 0) {
    return activeItems.reduce((acc, it) => acc + calculateItemBillingDeliverableQty(it, isSkd), 0);
  }

  // Fallback if order has no itemized array:
  const ready = isSkd ? 0 : (Number(order.readyStockQty) || 0);
  const actual = Number(isSkd ? (order.materialIssuedQty ?? order.producedQty ?? 0) : (order.producedQty ?? order.materialIssuedQty ?? 0));
  const issued = Number.isFinite(actual) ? Math.max(0, actual) : 0;

  return isSkd ? issued : (ready + issued);
}

/**
 * Ensures Accepted Quantity is ALWAYS strictly synchronized with Deliverable Quantity.
 */
export function calculateOrderAcceptedQty(order: OrderRecordQuantitySource): number {
  return calculateOrderDeliverableQty(order);
}

