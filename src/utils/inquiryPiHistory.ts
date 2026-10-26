import type { EnquiryRecord, InquiryPiHistoryRecord } from '../types';

/** Returns saved Inquiry Estimate PI revisions, or a single best-effort legacy revision. */
export function getInquiryPiHistory(enquiry: Partial<EnquiryRecord> | null | undefined): InquiryPiHistoryRecord[] {
  if (!enquiry) return [];
  if (Array.isArray(enquiry.inquiryPiHistory) && enquiry.inquiryPiHistory.length > 0) {
    return [...enquiry.inquiryPiHistory].sort((a, b) => {
      const at = Date.parse(a.issuedAt || '');
      const bt = Date.parse(b.issuedAt || '');
      return (Number.isFinite(at) ? at : 0) - (Number.isFinite(bt) ? bt : 0);
    });
  }
  if (!enquiry.inquiryPiFileUrl && !enquiry.inquiryPiFileName && !enquiry.inquiryPiDate) return [];
  const status = enquiry.inquiryPiStatus === 'VERIFIED' || enquiry.inquiryPiStatus === 'ACCEPTED' || enquiry.inquiryPiStatus === 'REJECTED'
    ? enquiry.inquiryPiStatus
    : 'GENERATED';
  return [{
    id: `legacy-inquiry-pi-${enquiry.id || 'unknown'}`,
    fileUrl: enquiry.inquiryPiFileUrl || '',
    fileName: enquiry.inquiryPiFileName || 'Inquiry Estimate PI',
    notes: enquiry.inquiryPiNotes,
    issuedAt: enquiry.inquiryPiDate || enquiry.createdAt || '',
    status,
    verifiedAt: enquiry.inquiryPiVerifiedAt,
    verifiedBy: enquiry.inquiryPiVerifiedBy,
    rejectedAt: enquiry.inquiryPiRejectedAt,
    rejectedBy: enquiry.inquiryPiRejectedBy,
    rejectionReason: enquiry.inquiryPiRejectionReason
  }];
}
