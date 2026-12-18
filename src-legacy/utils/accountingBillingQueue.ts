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
  const billingStatus = String(order.billingStatus || '').trim().toUpperCase();
  if (order.isCancelled || order.cancelledAt || orderStatus === 'cancelled' || cancellationStatus === 'cancelled') return false;
  if (order.billingReviewRequired) return true;
  if (billingStatus === 'BILLING_COMPLETED') return false;
  if (billingStatus === 'BILLING_PENDING' || billingStatus === 'BILLING_IN_PROGRESS') return true;
  // Older complete invoices may not have a normalized status. A numbered
  // invoice is treated as complete only when no pending/in-progress status says otherwise.
  if (order.hasInvoiceNumber === true || Boolean(String(order.invoiceNumber || '').trim())) return false;

  return billingStatus === 'BILLING_PENDING' ||
    ['qc', 'qc_inspection', 'billing', 'packing', 'packed', 'parcel_packed', 'dispatch', 'completed'].includes(String(order.factoryStage || '').toLowerCase()) ||
    ['dispatched', 'completed'].includes(orderStatus);
};
