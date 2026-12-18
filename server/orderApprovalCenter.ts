/** Collect the recorded approval and modification ledgers without changing orders. */
export function buildOrderApprovalCenter(orders: any[], requests: any[], approvals: any[]) {
  const collect = (globalRows: any[], nestedRows: any[]) => {
    const byId = new Map<string, any>();
    for (const row of [...globalRows, ...nestedRows]) {
      const id = String(row?.id || '').trim();
      if (!id) continue;
      const previous = byId.get(id);
      // A completed decision takes precedence over an older pending copy.
      if (!previous || (String(previous.status).toUpperCase() === 'PENDING' &&
          String(row.status).toUpperCase() !== 'PENDING')) byId.set(id, row);
    }
    return [...byId.values()];
  };
  const allRequests = collect(requests, orders.flatMap(order =>
    Array.isArray(order?.modificationRequests) ? order.modificationRequests : []));
  const orderByReference = new Map<string, any>();
  for (const order of orders) {
    if (order?.id) orderByReference.set(String(order.id), order);
    if (order?.masterOrderId) orderByReference.set(String(order.masterOrderId), order);
  }
  const allApprovals = collect(approvals, orders.flatMap(order => [
    ...(Array.isArray(order?.approvalHistory) ? order.approvalHistory : []),
    ...(order?.pendingApproval ? [order.pendingApproval] : [])
  ])).map(request => {
    const order = orderByReference.get(String(request.orderId || request.masterOrderId || ''));
    const cancelled = String(order?.orderStatus || '').toLowerCase() === 'cancelled' ||
      String(order?.cancellationStatus || '').toUpperCase() === 'APPROVED';
    // Match the existing order-read reconciliation for a completed cancellation.
    if (cancelled && request.type === 'CANCEL' && request.status === 'PENDING') {
      return { ...request, status: 'APPROVED',
        adminDecisionAt: request.adminDecisionAt || order.updatedAt || order.createdAt,
        adminDecisionBy: request.adminDecisionBy || 'Admin' };
    }
    return request;
  });
  const references = new Set([...allRequests, ...allApprovals].flatMap(row =>
    [row.orderId, row.masterOrderId].filter(Boolean).map(String)));
  const relatedOrders = orders.filter(order =>
    references.has(String(order?.id)) || references.has(String(order?.masterOrderId)))
    .map(order => ({
      id: order.id, masterOrderId: order.masterOrderId, shopName: order.shopName,
      customerShopName: order.customerShopName, orderStatus: order.orderStatus,
      factoryStage: order.factoryStage, piStatus: order.piStatus,
      totalQuantity: order.totalQuantity, cancellationStatus: order.cancellationStatus
    }));
  return { requests: allRequests, approvals: allApprovals, orders: relatedOrders };
}
