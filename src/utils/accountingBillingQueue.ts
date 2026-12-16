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
  accountingQueue?: { billingStatus?: string | null; hasInvoiceNumber?: boolean } | null;
};

const billingCode = (order: AccountingBillingQueueOrder) =>
  String(order.accountingQueue?.billingStatus || order.billingStatus || '').trim().toUpperCase();
const hasInvoice = (order: AccountingBillingQueueOrder) =>
  Boolean(order.accountingQueue?.hasInvoiceNumber || order.hasInvoiceNumber || String(order.invoiceNumber || '').trim());

/** Use the same master billing authority in history and Accounting queues. */
export const isAccountingBillingCompletedOrder = (order: AccountingBillingQueueOrder): boolean => {
  const status = billingCode(order);
  if (status === 'BILLING_COMPLETED') return true;
  if (['BILLING_PENDING', 'BILLING_IN_PROGRESS'].includes(status) || order.billingReviewRequired) return false;
  return hasInvoice(order);
};

export const isAccountingBillingPendingOrder = (order: AccountingBillingQueueOrder): boolean => {
  const orderStatus = String(order.orderStatus || '').toLowerCase();
  const cancellationStatus = String(order.cancellationStatus || '').toLowerCase();
  if (order.isCancelled || order.cancelledAt || orderStatus === 'cancelled' || cancellationStatus === 'cancelled') return false;
  if (isAccountingBillingCompletedOrder(order)) return false;
  if (order.billingReviewRequired) return true;
  const status = billingCode(order);
  if (status === 'BILLING_PENDING' || status === 'BILLING_IN_PROGRESS') return true;
  return ['qc', 'qc_inspection', 'billing', 'packing', 'packed', 'parcel_packed', 'dispatch', 'completed'].includes(String(order.factoryStage || '').toLowerCase()) ||
    ['dispatched', 'completed'].includes(orderStatus);
};
