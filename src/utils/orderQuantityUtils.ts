export interface OrderItemQuantitySource {
  quantity?: number | string;
  readyStockQty?: number;
  issuedQuantity?: number;
  actualIssuedQty?: number;
  producedQuantity?: number;
  toManufactureQty?: number;
  materialRequestedQty?: number;
  qcPassedQuantity?: number;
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
}

/**
 * Calculates item-level quantities consistently:
 * Deliverable Quantity = Ready Stock + Actual Issued Material / Produced Quantity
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

  const readyQty = isSkd ? 0 : (Number(it.readyStockQty) || 0);

  // Required quantity item-wise to be manufactured / requested by production manager
  const reqQty = it.toManufactureQty !== undefined
    ? Number(it.toManufactureQty)
    : (it.materialRequestedQty !== undefined
      ? Number(it.materialRequestedQty)
      : Math.max(0, ordQty - readyQty));
  
  // Actual issued or produced material quantity
  const issuedQty = (it.issuedQuantity !== undefined)
    ? Number(it.issuedQuantity)
    : ((it.actualIssuedQty !== undefined)
      ? Number(it.actualIssuedQty)
      : ((it.producedQuantity !== undefined && Number(it.producedQuantity) > 0)
        ? Number(it.producedQuantity)
        : reqQty));

  const deliverableQty = isSkd ? (issuedQty || reqQty) : (readyQty + (issuedQty || reqQty));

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

/**
 * Calculates overall order deliverable quantity consistently:
 * Total Deliverable Qty = Total Ready Stock + Total Actual Issued Material
 * And Accepted Quantity = Total Deliverable Quantity
 */
export function calculateOrderDeliverableQty(order: OrderRecordQuantitySource): number {
  const isSkd = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL' || order.orderType === 'SKD';
  const activeItems = (order.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);

  if (activeItems.length > 0) {
    return activeItems.reduce((acc, it) => acc + calculateItemQuantities(it, isSkd).deliverableQty, 0);
  }

  // Fallback if order has no itemized array:
  const ready = isSkd ? 0 : (Number(order.readyStockQty) || 0);
  const issued = order.materialIssuedQty !== undefined
    ? Number(order.materialIssuedQty)
    : (order.producedQty !== undefined
      ? Number(order.producedQty)
      : (order.toManufactureQty !== undefined
        ? Number(order.toManufactureQty)
        : Math.max(0, (Number(order.totalOrderedQty) || 0) - ready)));

  return isSkd ? issued : (ready + issued);
}

/**
 * Ensures Accepted Quantity is ALWAYS strictly synchronized with Deliverable Quantity.
 */
export function calculateOrderAcceptedQty(order: OrderRecordQuantitySource): number {
  return calculateOrderDeliverableQty(order);
}
