import { getYearMonth } from './pipelineDateUtils';
import { isAccountingBillingPendingOrder } from './accountingBillingQueue';
import { isAccountingStockJvPendingOrder } from './accountingStockJvQueue';
import { isOrderCancelled } from './universalOrderItemUtils';
import { isMixedLineParent, isMixedLinePart } from './mixedOrderWorkflow';

export type AccountingOrderQueueRecord = Record<string, any>;

const normalizedCode = (value: unknown): string => String(value ?? '').trim().toUpperCase();

const normalizedBillingOrder = (order: AccountingOrderQueueRecord): AccountingOrderQueueRecord => ({
  ...order,
  billingStatus: normalizedCode(order.accountingQueue?.billingStatus ?? order.billingStatus),
  hasInvoiceNumber: Boolean(order.accountingQueue?.hasInvoiceNumber || String(order.invoiceNumber || '').trim()),
  factoryStage: normalizedCode(order.factoryStage).toLowerCase(),
  orderStatus: normalizedCode(order.orderStatus).toLowerCase(),
  cancellationStatus: normalizedCode(order.cancellationStatus).toLowerCase()
});

export const isAccountingOrderPiPending = (order: AccountingOrderQueueRecord): boolean => {
  if (isMixedLinePart(order) || isOrderCancelled(order) || !order.piRequired || order.billingReviewRequired) return false;
  const piStatus = normalizedCode(order.piStatus);
  if (piStatus === 'PI_APPROVED' || piStatus === 'PI_NOT_REQUIRED') return false;
  const hasPi = Boolean(order.piFileUrl) || Boolean(order.hasPiRevisions) ||
    Number(order.piRevisionCount) > 0 || (Array.isArray(order.piRevisions) && order.piRevisions.length > 0);
  return hasPi
    ? piStatus === 'PI_REVISION_REQUIRED' || piStatus === 'PI_REJECTED'
    : piStatus === 'PI_PENDING' || piStatus === 'PENDING' || !piStatus;
};

export const isAccountingOrderPiRevision = (order: AccountingOrderQueueRecord): boolean =>
  !isMixedLinePart(order) && !isOrderCancelled(order) && Boolean(order.piRequired) && (
    Boolean(order.piFileUrl) || Boolean(order.hasPiRevisions) || Number(order.piRevisionCount) > 0 ||
    (Array.isArray(order.piRevisions) && order.piRevisions.length > 0)
  );

export const isAccountingStockJournalPending = (order: AccountingOrderQueueRecord): boolean =>
  !isMixedLineParent(order) && (!isMixedLinePart(order) || normalizedCode(order.mixedPartCode) === 'B') &&
  !isOrderCancelled(order) && normalizedCode(order.factoryDivision) !== 'RAW_MATERIAL' && normalizedCode(order.orderSource) !== 'DIRECT_SKD' &&
  normalizedCode(order.orderType) !== 'SKD' &&
  !['POSTED', 'NOT_APPLICABLE'].includes(normalizedCode(order.stockJournalStatus)) &&
  (normalizedCode(order.stockJournalStatus) === 'PENDING' ||
    ['PARTIAL_ISSUED', 'FULL_ISSUED', 'ISSUED'].includes(normalizedCode(order.materialStatus)) ||
    Boolean(order.materialIssuedQty));

export const isAccountingFinishedStockChangePending = (order: AccountingOrderQueueRecord): boolean =>
  !isOrderCancelled(order) && normalizedCode(order.finishedStockChangeRequest?.status) === 'PENDING';

export const isAccountingBillingPending = (order: AccountingOrderQueueRecord): boolean =>
  !isMixedLinePart(order) && !isOrderCancelled(order) && isAccountingBillingPendingOrder(normalizedBillingOrder(order));

export const isAccountingBillingHistory = (order: AccountingOrderQueueRecord): boolean =>
  !isMixedLinePart(order) && !order.billingReviewRequired && (normalizedCode(order.accountingQueue?.billingStatus ?? order.billingStatus) === 'BILLING_COMPLETED' || Boolean(order.accountingQueue?.hasInvoiceNumber || String(order.invoiceNumber || '').trim()));

export const isAccountingDispatch = (order: AccountingOrderQueueRecord): boolean => {
  const factoryStage = normalizedCode(order.factoryStage);
  const orderStatus = normalizedCode(order.orderStatus);
  return !isMixedLinePart(order) && !isOrderCancelled(order) && (
    factoryStage === 'DISPATCH' || factoryStage === 'COMPLETED' ||
    orderStatus === 'DISPATCHED' || orderStatus === 'COMPLETED'
  );
};

// Keep the legacy order-level invoice classification: split delivery fields and
// partial invoice records are retained in history and do not reclassify this queue.
export const isAccountingDispatchWithoutBill = (order: AccountingOrderQueueRecord): boolean =>
  isAccountingDispatch(order) && !order.accountingQueue?.hasInvoiceNumber && !String(order.invoiceNumber || '').trim();

export const isAccountingDispatchWithBill = (order: AccountingOrderQueueRecord): boolean =>
  isAccountingDispatch(order) && Boolean(order.accountingQueue?.hasInvoiceNumber || String(order.invoiceNumber || '').trim());

export const isAccountingDispatchWithBillInMonth = (order: AccountingOrderQueueRecord, month: string): boolean =>
  isAccountingDispatchWithBill(order) && (month === 'ALL' || getYearMonth(order) === month);
