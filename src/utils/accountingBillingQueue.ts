export type AccountingBillingQueueOrder = {
  billingDisplayState?: string | null;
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
  totalDeliverableQty?: number | string | null;
  deliveryParts?: Array<{ status?: string; quantity?: number | string }> | null;
  orderAuditTrail?: Array<{ stage?: string; title?: string }> | null;
};

const billingCode = (order: AccountingBillingQueueOrder) =>
  String(order.billingDisplayState || order.accountingQueue?.billingStatus || order.billingStatus || '').trim().toUpperCase();
const hasInvoice = (order: AccountingBillingQueueOrder) =>
  Boolean(order.accountingQueue?.hasInvoiceNumber || order.hasInvoiceNumber || String(order.invoiceNumber || '').trim());

/** Recognize recorded final bills on legacy rows with a stale pending status.
 * Explicit review requests and incomplete split invoices remain pending.
 */
export const isAccountingBillingCompletedOrder = (order: AccountingBillingQueueOrder): boolean => {
  if (order.billingDisplayState) return String(order.billingDisplayState).trim().toUpperCase() === 'BILLING_COMPLETED';
  const status = billingCode(order);
  if (status === 'BILLING_COMPLETED') return true;
  if (order.billingReviewRequired || order.billingReconciliationProgress?.pending === true || status === 'BILLING_IN_PROGRESS') return false;
  // Legacy split invoices may have an invoice number and amount while only
  // part of the deliverable quantity has been billed.
  const target = Number(order.totalDeliverableQty) || 0;
  const billed = (Array.isArray(order.deliveryParts) ? order.deliveryParts : [])
    .filter(part => ['billed', 'dispatched'].includes(String(part.status || '').toLowerCase()))
    .reduce((sum, part) => sum + Math.max(0, Number(part.quantity) || 0), 0);
  if (target > 0 && billed > 0 && billed < target) return false;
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
  if (order.billingDisplayState) return ['BILLING_PENDING', 'BILLING_IN_PROGRESS'].includes(String(order.billingDisplayState).trim().toUpperCase());
  if (isAccountingBillingCompletedOrder(order)) return false;
  if (order.billingReviewRequired) return true;
  const status = billingCode(order);
  if (status === 'BILLING_PENDING' || status === 'BILLING_IN_PROGRESS') return true;
  return ['qc', 'qc_inspection', 'billing', 'packing', 'packed', 'parcel_packed', 'dispatch', 'completed'].includes(String(order.factoryStage || '').toLowerCase()) ||
    ['dispatched', 'completed'].includes(orderStatus);
};

/** Operational child cards display the shared parent's billing state. */
export const isOperationalBillingPendingOrder = (order: AccountingBillingQueueOrder): boolean => {
  if (order.billingDisplayState) return ['BILLING_PENDING', 'BILLING_IN_PROGRESS'].includes(String(order.billingDisplayState).trim().toUpperCase());
  if (order.mixedParentBillingStatus) {
    return ['BILLING_PENDING', 'BILLING_IN_PROGRESS'].includes(String(order.mixedParentBillingStatus).toUpperCase());
  }
  return ['BILLING_PENDING', 'BILLING_IN_PROGRESS'].includes(billingCode(order)) && isAccountingBillingPendingOrder(order);
};

/** Safe, non-financial status for staff cards after financial fields are removed. */
export function getBillingDisplayState(order: AccountingBillingQueueOrder): string {
  if (order.mixedParentBillingStatus) return String(order.mixedParentBillingStatus).trim().toUpperCase();
  if (isAccountingBillingCompletedOrder(order)) return 'BILLING_COMPLETED';
  if (isAccountingBillingPendingOrder(order)) {
    return billingCode(order) === 'BILLING_IN_PROGRESS' ? 'BILLING_IN_PROGRESS' : 'BILLING_PENDING';
  }
  return 'NOT_TRIGGERED';
}
