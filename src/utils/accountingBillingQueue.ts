export type AccountingBillingQueueOrder = {
  billingStatus?: string | null;
  mixedParentBillingStatus?: string | null;
  factoryStage?: string | null;
  orderStatus?: string | null;
  invoiceNumber?: string | null;
  hasInvoiceNumber?: boolean;
  isCancelled?: boolean;
  cancelledAt?: string | null;
  cancellationStatus?: string | null;
  billingReviewRequired?: boolean;
  accountingQueue?: { billingStatus?: string | null; hasInvoiceNumber?: boolean } | null;
  finalInvoiceAmount?: number | string | null;
  billingReconciliationProgress?: { pending?: boolean } | null;
  orderAuditTrail?: Array<{ stage?: string; title?: string }> | null;
};

const billingCode = (order: AccountingBillingQueueOrder) =>
  String(order.accountingQueue?.billingStatus || order.billingStatus || '').trim().toUpperCase();
const hasInvoice = (order: AccountingBillingQueueOrder) =>
  Boolean(order.accountingQueue?.hasInvoiceNumber || order.hasInvoiceNumber || String(order.invoiceNumber || '').trim());

/** Recognize recorded final bills on legacy rows with a stale pending status.
 * Explicit review requests and incomplete split invoices remain pending.
 */
export const isAccountingBillingCompletedOrder = (order: AccountingBillingQueueOrder): boolean => {
  const status = billingCode(order);
  if (status === 'BILLING_COMPLETED') return true;
  if (order.billingReviewRequired || order.billingReconciliationProgress?.pending === true || status === 'BILLING_IN_PROGRESS') return false;
  if (!hasInvoice(order)) return false;
  if (status !== 'BILLING_PENDING') return true;
  const finalAudit = [...(order.orderAuditTrail || [])].reverse().find(event =>
    String(event.stage || '').toUpperCase() === 'BILLING_COMPLETED' &&
    !/split (?:delivery|invoice)/i.test(String(event.title || '')));
  return order.billingReconciliationProgress?.pending === false ||
    Number(order.finalInvoiceAmount) > 0 ||
    Boolean(finalAudit && /billing completed|final invoice (?:recorded|submitted|completed)/i.test(String(finalAudit.title || '')));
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

/** Operational child cards display the shared parent's billing state. */
export const isOperationalBillingPendingOrder = (order: AccountingBillingQueueOrder): boolean => {
  if (order.mixedParentBillingStatus) {
    return ['BILLING_PENDING', 'BILLING_IN_PROGRESS'].includes(String(order.mixedParentBillingStatus).toUpperCase());
  }
  return ['BILLING_PENDING', 'BILLING_IN_PROGRESS'].includes(billingCode(order)) && isAccountingBillingPendingOrder(order);
};
