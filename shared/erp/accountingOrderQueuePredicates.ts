import { pendingFinishedReceipt, revisionBillingBlocked } from './orderQuantityRevision';
import { getYearMonth } from './pipelineDateUtils';
import { isAccountingBillingPendingOrder, isAccountingBillingCompletedOrder } from './accountingBillingQueue';
import { isAccountingStockJvPendingOrder } from './accountingStockJvQueue';
import { isOrderCancelled, isOrderRejected } from './universalOrderItemUtils';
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

const isEligibleOrderPi = (order: AccountingOrderQueueRecord): boolean =>
  !isMixedLinePart(order) && !isOrderCancelled(order) && !isOrderRejected(order) &&
  Boolean(order.piRequired) && !order.billingReviewRequired &&
  !['PI_APPROVED', 'PI_NOT_REQUIRED'].includes(normalizedCode(order.piStatus));

export const isAccountingOrderPiNewRequest = (order: AccountingOrderQueueRecord): boolean =>
  isEligibleOrderPi(order) &&
  ['PI_PENDING', 'PENDING', 'PI_REVISION_REQUIRED', 'PI_REJECTED', ''].includes(normalizedCode(order.piStatus));

export const isAccountingOrderPiAwaitingSalesApproval = (order: AccountingOrderQueueRecord): boolean =>
  isEligibleOrderPi(order) &&
  ['PI_CREATED', 'GENERATED', 'ISSUED', 'UPLOADED', 'PI_VERIFICATION_PENDING', 'VERIFICATION_PENDING'].includes(normalizedCode(order.piStatus));

export const isAccountingOrderPiPending = (order: AccountingOrderQueueRecord): boolean =>
  isAccountingOrderPiNewRequest(order) || isAccountingOrderPiAwaitingSalesApproval(order);

export const isAccountingOrderPiRevision = (order: AccountingOrderQueueRecord): boolean =>
  !isMixedLinePart(order) && !isOrderCancelled(order) && Boolean(order.piRequired) && (
    Boolean(order.piFileUrl) || Boolean(order.hasPiRevisions) || Number(order.piRevisionCount) > 0 ||
    (Array.isArray(order.piRevisions) && order.piRevisions.length > 0)
  );

export const isAccountingStockJournalPending = (order: AccountingOrderQueueRecord): boolean =>
  !isMixedLineParent(order) && (!isMixedLinePart(order) || normalizedCode(order.mixedPartCode) === 'B') &&
  !isOrderCancelled(order) && !isOrderRejected(order) && normalizedCode(order.factoryDivision) !== 'RAW_MATERIAL' && normalizedCode(order.orderSource) !== 'DIRECT_SKD' &&
  normalizedCode(order.orderType) !== 'SKD' &&
  !['POSTED', 'NOT_APPLICABLE'].includes(normalizedCode(order.stockJournalStatus)) &&
  (normalizedCode(order.stockJournalStatus) === 'PENDING' ||
    ['PARTIAL_ISSUED', 'FULL_ISSUED', 'ISSUED'].includes(normalizedCode(order.materialStatus)) ||
    Boolean(Number(order.materialIssuedQty) > 0) ||
    (Array.isArray(order.items) && order.items.some((item: any) =>
      !item?.isRejected && item?.status !== 'rejected' && !item?.rejected &&
      Number(item?.issuedQuantity ?? item?.actualIssuedQty ?? item?.producedQuantity) > 0
    )));

// The master carries billing; only the issued production part carries the JV.
export const isAccountingMixedStockQueuePart = (order: AccountingOrderQueueRecord): boolean =>
  isMixedLinePart(order) && normalizedCode(order.mixedPartCode) === 'B' && isAccountingStockJournalPending(order);

export const isAccountingFinishedStockChangePending = (order: AccountingOrderQueueRecord): boolean =>
  !isMixedLinePart(order) && !isOrderCancelled(order) && !isOrderRejected(order) && (normalizedCode(order.finishedStockChangeRequest?.status) === 'PENDING' ||
    [order.quantityRevision, ...(Array.isArray(order.quantityRevisionParts) ? order.quantityRevisionParts.map((p: any) => p?.quantityRevision) : [])]
      .some((r: any) => r && (revisionBillingBlocked(r) ||
        r.journalCorrections?.some((c: any) => !c.postedAt) ||
        r.lines?.some((l: any) => pendingFinishedReceipt(l) > 0))));

export const isAccountingBillingPending = (order: AccountingOrderQueueRecord): boolean => {
  if (isMixedLinePart(order) || isOrderCancelled(order) || isOrderRejected(order)) return false;
  const revisions = [
    order.quantityRevision,
    ...(Array.isArray(order.quantityRevisionParts) ? order.quantityRevisionParts.map((part: any) => part?.quantityRevision) : [])
  ].filter(Boolean);
  const revisionBlocked = revisions.some((revision: any) => revisionBillingBlocked(revision));
  const stage = normalizedCode(order.factoryStage).toLowerCase();
  const status = normalizedCode(order.orderStatus || order.status).toLowerCase();
  const billingStageReached = ['qc', 'qc_inspection', 'billing', 'packing', 'packed', 'parcel_packed', 'dispatch', 'completed'].includes(stage) ||
    ['dispatched', 'completed'].includes(status);
  return (revisionBlocked && billingStageReached) || isAccountingBillingPendingOrder(normalizedBillingOrder(order));
};

export const isAccountingBillingHistory = (order: AccountingOrderQueueRecord): boolean =>
  !isMixedLinePart(order) && isAccountingBillingCompletedOrder(normalizedBillingOrder(order));

export const isAccountingDispatch = (order: AccountingOrderQueueRecord): boolean => {
  const factoryStage = normalizedCode(order.factoryStage);
  const orderStatus = normalizedCode(order.orderStatus);
  return !isMixedLinePart(order) && !isOrderCancelled(order) && !isOrderRejected(order) && (
    factoryStage === 'DISPATCH' || factoryStage === 'COMPLETED' ||
    orderStatus === 'DISPATCHED' || orderStatus === 'COMPLETED'
  );
};

// A partial split invoice does not complete billing. Keep dispatched orders in
// the no-bill/outstanding queue until the master order is fully billed.
export const isAccountingDispatchWithoutBill = (order: AccountingOrderQueueRecord): boolean =>
  isAccountingDispatch(order) && !isAccountingDispatchWithBill(order);

export const isAccountingDispatchWithBill = (order: AccountingOrderQueueRecord): boolean =>
  isAccountingDispatch(order) && !['BILLING_PENDING', 'BILLING_IN_PROGRESS'].includes(normalizedCode(order.accountingQueue?.billingStatus ?? order.billingStatus)) &&
  (normalizedCode(order.accountingQueue?.billingStatus ?? order.billingStatus) === 'BILLING_COMPLETED' || Boolean(order.accountingQueue?.hasInvoiceNumber || String(order.invoiceNumber || '').trim()));

export const isAccountingDispatchWithBillInMonth = (order: AccountingOrderQueueRecord, month: string): boolean =>
  isAccountingDispatchWithBill(order) && (month === 'ALL' || getYearMonth(order) === month);
