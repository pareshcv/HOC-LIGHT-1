import { getInquiryPiHistory } from '../src/utils/inquiryPiHistory';
import { hasInquiryPiInMonth } from '../src/utils/accountingHistoryMonth';

const inquiryPiStatus = (entry: any): string => String(entry.inquiryPiStatus || '').trim().toUpperCase();
const isEligibleInquiryPi = (entry: any): boolean => Boolean(entry.inquiryPiRequired) &&
  String(entry.status || '').toLowerCase() !== 'converted' && !entry.wonOrderId;

export const isNewInquiryPiRequest = (entry: any): boolean =>
  isEligibleInquiryPi(entry) && ['PENDING', 'NONE', 'REJECTED', ''].includes(inquiryPiStatus(entry));

export const isInquiryPiAwaitingSalesApproval = (entry: any): boolean =>
  isEligibleInquiryPi(entry) && ['GENERATED', 'ISSUED', 'UPLOADED', 'VERIFICATION_PENDING'].includes(inquiryPiStatus(entry));

export const isPendingInquiryPi = (entry: any): boolean =>
  isNewInquiryPiRequest(entry) || isInquiryPiAwaitingSalesApproval(entry);

export function matchesInquiryPiSearch(entry: any, query: string): boolean {
  if (!query) return true;
  return [entry.customerName, entry.customerShopName, entry.shopName, entry.companyName, entry.city,
    entry.customerMobile, entry.customerPhone, entry.customerEmail, entry.id,
    ...(entry.items || entry.inquiryItems || []).map((item: any) => item.description || item.productName)]
    .some(value => String(value || '').toLowerCase().includes(query.trim().toLowerCase()));
}

export function selectAccountingInquiryPis(records: any[], options: {
  status?: string; month?: string; query?: string; limit?: number; offset?: number; unpaged?: boolean;
}) {
  const { status, month, query = '' } = options;
  const hasHistory = (entry: any) => month ? hasInquiryPiInMonth(entry, month) : getInquiryPiHistory(entry).length > 0;
  const matches = records.filter(entry => entry.inquiryPiRequired && matchesInquiryPiSearch(entry, query) &&
    (!month || isPendingInquiryPi(entry) || hasHistory(entry)) &&
    (status === 'pending' ? isPendingInquiryPi(entry) : status === 'done'
      ? ['VERIFIED', 'ACCEPTED'].includes(inquiryPiStatus(entry)) || getInquiryPiHistory(entry).length > 0 : true));
  const sorted = matches.slice().sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(b.id).localeCompare(String(a.id)));
  const newRequestTotal = matches.filter(isNewInquiryPiRequest).length;
  const salesApprovalTotal = matches.filter(isInquiryPiAwaitingSalesApproval).length;
  const pendingTotal = newRequestTotal + salesApprovalTotal;
  const doneTotal = matches.filter(hasHistory).length;
  // Pending work is always complete. Only history uses a page.
  const limit = Math.max(1, Math.min(20, Math.floor(options.limit || 20)));
  const offset = Math.max(0, Math.floor(options.offset || 0));
  const page = status === 'pending' || options.unpaged ? sorted : sorted.slice(offset, offset + limit);
  const hasMore = status !== 'pending' && !options.unpaged && offset + page.length < sorted.length;
  return { records: page, totalMatches: sorted.length, pendingTotal, newRequestTotal, salesApprovalTotal, doneTotal, hasMore,
    nextCursor: hasMore ? String(offset + page.length) : null };
}
