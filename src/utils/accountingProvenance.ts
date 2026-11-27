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
  if (approved) return approved.paymentBreakdown && typeof approved.paymentBreakdown === 'object' ? approved.paymentBreakdown : null;
  // Older orders stored the breakdown on the order before revisions were introduced.
  if (Array.isArray(order?.piRevisions) && order.piRevisions.length > 0) return null;
  return order?.piPaymentBreakdown && typeof order.piPaymentBreakdown === 'object' ? order.piPaymentBreakdown : null;
}

export function approvedPiReference(order: any) {
  const pi = getApprovedPi(order);
  return pi ? { id: pi.id, revisionNumber: pi.revisionNumber, piFileUrl: pi.piFileUrl, verifiedAt: pi.verifiedAt, linePrices: pi.linePrices?.map((line: any) => ({ ...line })), paymentBreakdown: pi.paymentBreakdown ? { ...pi.paymentBreakdown } : undefined } : null;
}

export function getApprovedPiLinePrice(revision: any, item: any): any | undefined {
  if (!revision?.verified || !revision?.isCurrentApproved || !item?.id) return undefined;
  return revision.linePrices?.find((line: any) => line.itemId === item.id && line.specification === formatUniversalItemLine(item, { includeQuantity: false }));
}
