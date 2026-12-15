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

/** Carry the approved inquiry document into the order without replacing a later order PI. */
export function withApprovedInquiryPi<T extends Record<string, any>>(order: T): T {
  if (order.currentApprovedPi || (Array.isArray(order.piRevisions) && order.piRevisions.length) ||
      ['PI_VERIFICATION_PENDING', 'PI_REJECTED', 'PI_REVISION_REQUIRED'].includes(String(order.piStatus || ''))) return order;
  const history: InquiryPiHistoryRecord[] = Array.isArray(order.sourceInquiryPiHistory) ? order.sourceInquiryPiHistory : [];
  const approved = history.filter(pi => ['VERIFIED', 'ACCEPTED'].includes(pi.status) && Boolean(pi.fileUrl?.trim()))
    .sort((a, b) => (Date.parse(b.verifiedAt || b.issuedAt) || 0) - (Date.parse(a.verifiedAt || a.issuedAt) || 0))[0];
  if (!approved) return order;
  const revision = {
    id: `inquiry-pi-${approved.id}`, revisionNumber: 1, piFileUrl: approved.fileUrl,
    accountingMessage: approved.notes || '', createdBy: approved.issuedBy || 'Inquiry PI',
    createdAt: approved.issuedAt, createdById: approved.createdById, createdByRole: approved.createdByRole,
    verified: true, verifiedBy: approved.verifiedBy, verifiedAt: approved.verifiedAt,
    isCurrentApproved: true, visibleToCustomer: false, snapshot: approved.snapshot,
    paymentBreakdown: approved.paymentBreakdown || order.inquiryPiPaymentBreakdown,
    linePrices: Array.isArray(approved.snapshot?.linePrices) ? approved.snapshot.linePrices : undefined
  };
  return { ...order, piRequired: true, piStatus: 'PI_APPROVED', piRevisions: [revision],
    currentApprovedPi: revision, ...(revision.paymentBreakdown ? { piPaymentBreakdown: revision.paymentBreakdown } : {}) };
}
