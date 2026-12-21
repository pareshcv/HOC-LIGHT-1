export interface ApprovalOrderReference {
  orderId?: unknown;
  masterOrderId?: unknown;
}

export interface ApprovalRelatedOrder {
  id?: unknown;
  masterOrderId?: unknown;
}

/**
 * Resolve the order attached to an approval/request regardless of whether the
 * record stores its child order ID, master order ID, or either reference is
 * represented by the returned order's ID. Keep this shared by Old/New/Gemini.
 */
export function findApprovalRelatedOrder<T extends ApprovalRelatedOrder>(
  orders: T[],
  request: ApprovalOrderReference
): T | undefined {
  const orderId = String(request.orderId ?? '').trim();
  const masterOrderId = String(request.masterOrderId ?? '').trim();
  const matches = (order: T, reference: string) =>
    Boolean(reference) &&
    (String(order.id ?? '').trim() === reference ||
      String(order.masterOrderId ?? '').trim() === reference);

  if (orderId) {
    const exactOrder = orders.find(order => String(order.id ?? '').trim() === orderId);
    if (exactOrder) return exactOrder;
    const relatedOrder = orders.find(order => matches(order, orderId));
    if (relatedOrder) return relatedOrder;
  }

  if (masterOrderId) {
    const exactMaster = orders.find(order => String(order.id ?? '').trim() === masterOrderId);
    if (exactMaster) return exactMaster;
    return orders.find(order => matches(order, masterOrderId));
  }

  return undefined;
}
