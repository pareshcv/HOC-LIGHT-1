import { getInquiryPiHistory } from '../src/utils/inquiryPiHistory';
import { hasInquiryPiInMonth } from '../src/utils/accountingHistoryMonth';

export const isPendingInquiryPi = (entry: any): boolean => Boolean(entry.inquiryPiRequired) &&
  String(entry.status || '').toLowerCase() !== 'converted' && !entry.wonOrderId &&
  ['PENDING', 'NONE', 'REJECTED', ''].includes(String(entry.inquiryPiStatus || '').trim().toUpperCase());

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
      ? ['GENERATED', 'VERIFIED', 'ACCEPTED'].includes(String(entry.inquiryPiStatus || '').toUpperCase()) ||
        getInquiryPiHistory(entry).length > 0 : true));
  const sorted = matches.slice().sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(b.id).localeCompare(String(a.id)));
  const pendingTotal = matches.filter(isPendingInquiryPi).length;
  const doneTotal = matches.filter(hasHistory).length;
  // Pending work is always complete. Only history uses a page.
  const limit = Math.max(1, Math.min(20, Math.floor(options.limit || 20)));
  const offset = Math.max(0, Math.floor(options.offset || 0));
  const page = status === 'pending' || options.unpaged ? sorted : sorted.slice(offset, offset + limit);
  const hasMore = status !== 'pending' && !options.unpaged && offset + page.length < sorted.length;
  return { records: page, totalMatches: sorted.length, pendingTotal, doneTotal, hasMore,
    nextCursor: hasMore ? String(offset + page.length) : null };
}
