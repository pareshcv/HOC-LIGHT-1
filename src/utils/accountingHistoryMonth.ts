import { indianDateKey } from './followupUtils';
import { getInquiryPiHistory } from './inquiryPiHistory';

export function accountingHistoryMonth(...dates: unknown[]): string {
  for (const date of dates) {
    if (typeof date !== 'string' || !date.trim()) continue;
    const raw = date.trim();
    const legacy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s|$)/.exec(raw);
    if (legacy && +legacy[2] >= 1 && +legacy[2] <= 12 && +legacy[1] >= 1 && +legacy[1] <= 31) {
      return legacy[3] + '-' + legacy[2].padStart(2, '0');
    }
    const dateKey = indianDateKey(raw);
    if (/^\d{4}-\d{2}/.test(dateKey)) return dateKey.slice(0, 7);
  }
  return '';
}

export function hasInquiryPiInMonth(inquiry: Parameters<typeof getInquiryPiHistory>[0], month: string): boolean {
  return getInquiryPiHistory(inquiry).some(pi => accountingHistoryMonth(pi.issuedAt) === month);
}

export function hasOrderPiInMonth(order: any, month: string): boolean {
  const revisions = Array.isArray(order.piRevisions) ? order.piRevisions : [];
  const entries = [...revisions, order.currentApprovedPi].filter(Boolean);
  if (entries.length) return entries.some(pi => accountingHistoryMonth(pi.createdAt, pi.createdDate) === month);
  return Boolean(order.piFileUrl) && accountingHistoryMonth(order.piCreatedAt, order.piDate, order.createdAt, order.date) === month;
}
