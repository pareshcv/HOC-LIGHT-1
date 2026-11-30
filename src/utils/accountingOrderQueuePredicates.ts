import { isAccountingBillingPendingOrder } from './accountingBillingQueue';
import { isAccountingStockJvPendingOrder } from './accountingStockJvQueue';
import { isOrderCancelled } from './universalOrderItemUtils';

export type AccountingOrderQueueRecord = Record<string, any>;

export const isAccountingOrderPiPending = (order: AccountingOrderQueueRecord): boolean => {
  if (isOrderCancelled(order) || !order.piRequired || order.billingReviewRequired) return false;
  if (order.piStatus === 'PI_APPROVED' || order.piStatus === 'PI_NOT_REQUIRED') return false;
  const hasPi = Boolean(order.piFileUrl) || Boolean(order.hasPiRevisions) ||
    Number(order.piRevisionCount) > 0 || (Array.isArray(order.piRevisions) && order.piRevisions.length > 0);
  return hasPi
    ? order.piStatus === 'PI_REVISION_REQUIRED' || order.piStatus === 'PI_REJECTED'
    : order.piStatus === 'PI_PENDING' || order.piStatus === 'PENDING' || !order.piStatus;
};

export const isAccountingOrderPiRevision = (order: AccountingOrderQueueRecord): boolean =>
  !isOrderCancelled(order) && Boolean(order.piRequired) && (
    Boolean(order.piFileUrl) || Boolean(order.hasPiRevisions) || Number(order.piRevisionCount) > 0 ||
    (Array.isArray(order.piRevisions) && order.piRevisions.length > 0)
  );

export const isAccountingStockJournalPending = (order: AccountingOrderQueueRecord): boolean =>
  !isOrderCancelled(order) && order.factoryDivision !== 'RAW_MATERIAL' && order.orderSource !== 'DIRECT_SKD' &&
  String(order.orderType || '').toUpperCase() !== 'SKD' &&
  order.stockJournalStatus !== 'POSTED' && order.stockJournalStatus !== 'NOT_APPLICABLE' &&
  (order.stockJournalStatus === 'PENDING' ||
    ['PARTIAL_ISSUED', 'FULL_ISSUED', 'ISSUED'].includes(String(order.materialStatus || '')) ||
    Boolean(order.materialIssuedQty));

export const isAccountingFinishedStockChangePending = (order: AccountingOrderQueueRecord): boolean =>
  !isOrderCancelled(order) && order.finishedStockChangeRequest?.status === 'PENDING';

export const isAccountingBillingPending = (order: AccountingOrderQueueRecord): boolean =>
  !isOrderCancelled(order) && isAccountingBillingPendingOrder(order);

export const isAccountingBillingHistory = (order: AccountingOrderQueueRecord): boolean =>
  !order.billingReviewRequired && (order.billingStatus === 'BILLING_COMPLETED' || Boolean(order.invoiceNumber));

export const isAccountingDispatch = (order: AccountingOrderQueueRecord): boolean =>
  !isOrderCancelled(order) && (
    order.factoryStage === 'dispatch' || order.factoryStage === 'completed' ||
    order.orderStatus === 'dispatched' || order.orderStatus === 'completed'
  );

// Keep the legacy order-level invoice classification: split delivery fields and
// partial invoice records are retained in history and do not reclassify this queue.
export const isAccountingDispatchWithoutBill = (order: AccountingOrderQueueRecord): boolean =>
  isAccountingDispatch(order) && !order.invoiceNumber;

export const isAccountingDispatchWithBill = (order: AccountingOrderQueueRecord): boolean =>
  isAccountingDispatch(order) && Boolean(order.invoiceNumber);
