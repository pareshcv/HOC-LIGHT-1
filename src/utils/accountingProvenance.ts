import { formatUniversalItemLine } from './universalOrderItemUtils';
/** An uploaded draft is never evidence of approval. Preserve revision IDs. */
export function getApprovedPi(order: any): any | undefined {
  const approved = (revision: any) => revision && revision.verified === true && revision.isCurrentApproved === true;
  const revisions = (order?.piRevisions || []).filter(approved);
  if (approved(order?.currentApprovedPi)) revisions.push(order.currentApprovedPi);
  return revisions.sort((a: any, b: any) => Number(b.revisionNumber || 0) - Number(a.revisionNumber || 0))[0];
}

export function approvedPiReference(order: any) {
  const pi = getApprovedPi(order);
  return pi ? { id: pi.id, revisionNumber: pi.revisionNumber, piFileUrl: pi.piFileUrl, verifiedAt: pi.verifiedAt, linePrices: pi.linePrices?.map((line: any) => ({ ...line })) } : null;
}

export function getApprovedPiLinePrice(revision: any, item: any): any | undefined {
  if (!revision?.verified || !revision?.isCurrentApproved || !item?.id) return undefined;
  return revision.linePrices?.find((line: any) => line.itemId === item.id && line.specification === formatUniversalItemLine(item, { includeQuantity: false }));
}
