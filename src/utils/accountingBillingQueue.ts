export type AccountingBillingQueueOrder = {
  billingStatus?: string | null;
  factoryStage?: string | null;
  orderStatus?: string | null;
  invoiceNumber?: string | null;
  hasInvoiceNumber?: boolean;
  isCancelled?: boolean;
  cancelledAt?: string | null;
  cancellationStatus?: string | null;
  billingReviewRequired?: boolean;
};

export const isAccountingBillingPendingOrder = (order: AccountingBillingQueueOrder): boolean => {
  const orderStatus = String(order.orderStatus || '').toLowerCase();
  const cancellationStatus = String(order.cancellationStatus || '').toLowerCase();
  if (order.isCancelled || order.cancelledAt || orderStatus === 'cancelled' || cancellationStatus === 'cancelled') return false;
  if (order.billingReviewRequired) return true;
  if (order.billingStatus === 'BILLING_COMPLETED' || order.hasInvoiceNumber === true || Boolean(String(order.invoiceNumber || '').trim())) return false;

  return order.billingStatus === 'BILLING_PENDING' ||
    ['qc', 'qc_inspection', 'billing', 'packing', 'packed', 'parcel_packed', 'dispatch', 'completed'].includes(String(order.factoryStage || '').toLowerCase()) ||
    ['dispatched', 'completed'].includes(orderStatus);
};
