import { formatUniversalItemLine } from './universalOrderItemUtils';
/** An uploaded draft is never evidence of approval. Preserve revision IDs. */
export function getApprovedPi(order: any): any | undefined {
  const approved = (revision: any) => revision && revision.verified === true && revision.isCurrentApproved === true;
  const revisions = (order?.piRevisions || []).filter(approved);
  if (approved(order?.currentApprovedPi)) revisions.push(order.currentApprovedPi);
  return revisions.sort((a: any, b: any) => Number(b.revisionNumber || 0) - Number(a.revisionNumber || 0))[0];
}

/** Payment terms must come from the approved PI revision, never a pending replacement. */
export function getApprovedPiPaymentBreakdown(order: any): Record<string, any> | null {
  const approved = getApprovedPi(order);
  if (approved?.paymentBreakdown && typeof approved.paymentBreakdown === 'object') return approved.paymentBreakdown;
  // Older orders stored the breakdown on the order before revisions were introduced.
  if (!Array.isArray(order?.piRevisions) || order.piRevisions.length === 0) {
    if (order?.piPaymentBreakdown && typeof order.piPaymentBreakdown === 'object') return order.piPaymentBreakdown;
  }

  // Converted inquiry approvals are copied onto the order summary so Accounting
  // can reconcile billing without loading the full inquiry revision history.
  if (['VERIFIED', 'ACCEPTED'].includes(String(order?.inquiryPiStatus || '').toUpperCase()) &&
      order?.inquiryPiPaymentBreakdown && typeof order.inquiryPiPaymentBreakdown === 'object') {
    const amount = order.inquiryPiPaymentBreakdown.billingComparableTotal;
    if (Number.isFinite(Number(amount))) return order.inquiryPiPaymentBreakdown;
  }

  // An Inquiry Estimate PI remains an approved billing reference after its
  // inquiry is converted. Only use the most recent accepted revision; a later
  // generated or rejected revision must not silently replace approval.
  const inquiryHistory = Array.isArray(order?.sourceInquiryPiHistory) ? order.sourceInquiryPiHistory : [];
  const approvedInquiryPi = inquiryHistory
    .filter((revision: any) => ['VERIFIED', 'ACCEPTED'].includes(String(revision?.status || '').toUpperCase()))
    .sort((a: any, b: any) => Date.parse(b?.verifiedAt || b?.issuedAt || '') - Date.parse(a?.verifiedAt || a?.issuedAt || ''))[0];
  if (!approvedInquiryPi) return null;

  let snapshot = approvedInquiryPi.snapshot;
  if (typeof snapshot === 'string') {
    try { snapshot = JSON.parse(snapshot); } catch { snapshot = null; }
  }
  const payment = approvedInquiryPi.paymentBreakdown && typeof approvedInquiryPi.paymentBreakdown === 'object'
    ? approvedInquiryPi.paymentBreakdown
    : {};
  const totals = snapshot?.totals && typeof snapshot.totals === 'object' ? snapshot.totals : {};
  const billingComparableTotal = payment.billingComparableTotal ?? totals.billingComparableTotal;
  if (!Number.isFinite(Number(billingComparableTotal))) return null;
  return {
    ...payment,
    billingComparableTotal: Number(billingComparableTotal),
    cashAmount: payment.cashAmount ?? totals.cashPayableTotal,
    bankAmount: payment.bankAmount ?? totals.bankPayableTotal,
    oldCashAmount: payment.oldCashAmount ?? snapshot?.oldCashAmount,
    oldBankAmount: payment.oldBankAmount ?? snapshot?.oldBankAmount,
    generatorSnapshot: snapshot
  };
}

export function approvedPiReference(order: any) {
  const pi = getApprovedPi(order);
  return pi ? { id: pi.id, revisionNumber: pi.revisionNumber, piFileUrl: pi.piFileUrl, verifiedAt: pi.verifiedAt, linePrices: pi.linePrices?.map((line: any) => ({ ...line })), paymentBreakdown: pi.paymentBreakdown ? { ...pi.paymentBreakdown } : undefined } : null;
}

export function getApprovedPiLinePrice(revision: any, item: any): any | undefined {
  if (!revision?.verified || !revision?.isCurrentApproved || !item?.id) return undefined;
  return revision.linePrices?.find((line: any) => line.itemId === item.id && line.specification === formatUniversalItemLine(item, { includeQuantity: false }));
}
