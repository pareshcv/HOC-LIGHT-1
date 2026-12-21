type EnquiryRecord = Record<string, any>;
type OrderRecord = Record<string, any>;

export type SalesPendingAction = {
  key: 'contact' | 'inquiry-pi' | 'followup' | 'order-pi' | 'notification' | 'workflow';
  noticeId?: string;
  workflowAction?: 'factory-route' | 'production-stock' | 'production-accept' | 'production-complete' |
    'production-qc' | 'production-pack' | 'production-dispatch' | 'store-issue' | 'store-pack' | 'store-dispatch';
  label: string;
};

/** Only sales and accounting dashboards show the shared pending-action count. */
export function shouldShowPendingActionCount(role: unknown): boolean {
  return ['SALES_REPRESENTATIVE', 'SALES_REP', 'SALES_HEAD', 'ACCOUNTING']
    .includes(String(role || '').trim().toUpperCase());
}

export function inquiryPendingActions(inquiry: EnquiryRecord, today: string): SalesPendingAction[] {
  if (inquiry.wonOrderId || inquiry.convertedOrderId || ['converted', 'rejected'].includes(String(inquiry.status))) return [];
  const actions: SalesPendingAction[] = [];
  if (!inquiry.status || inquiry.status === 'pending') actions.push({ key: 'contact', label: 'Mark contacted' });
  if (inquiry.inquiryPiRequired && inquiry.inquiryPiStatus === 'GENERATED')
    actions.push({ key: 'inquiry-pi', label: 'Review inquiry PI' });
  if (inquiry.reminderDate && inquiry.reminderDate.slice(0, 10) <= today && inquiry.reminderStatus !== 'completed')
    actions.push({ key: 'followup', label: 'Follow-up due' });
  return actions;
}

export function orderPendingActions(order: OrderRecord): SalesPendingAction[] {
  if (['cancelled', 'completed', 'dispatched'].includes(String(order.orderStatus).toLowerCase())) return [];
  if (order.piRequired && String(order.piStatus) === 'PI_REVISION_REQUIRED') return [{ key: 'order-pi', label: 'Review PI revision' }];
  return order.piRequired && ['PI_CREATED', 'PI_VERIFICATION_PENDING'].includes(String(order.piStatus))
    ? [{ key: 'order-pi', label: 'Review order PI' }] : [];
}

type CardNotice = { id: string; eventId?: string; eventKey?: string; orderId?: string; masterOrderId?: string; title?: string; read?: boolean; acknowledged?: boolean; requiresAcknowledgement?: boolean };
let cardNotices: CardNotice[] = [];
const noticeListeners = new Set<() => void>();

function noticeKey(row: CardNotice) {
  return String(row.eventId || row.eventKey?.match(/^order-(?:edit|alert):([^:]+)/)?.[1] || row.eventKey || row.id);
}
/** Reuse the notification center's role-scoped feed; never mark anything read here. */
export function publishSalesCardNotices(rows: CardNotice[]) {
  const seen = new Set<string>();
  cardNotices = rows.filter(row => {
    if (!row.orderId && !row.masterOrderId) return false;
    if (row.requiresAcknowledgement ? row.acknowledged : row.read) return false;
    const key = noticeKey(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  noticeListeners.forEach(listener => listener());
}
export const subscribeSalesCardNotices = (listener: () => void) => {
  noticeListeners.add(listener);
  return () => { noticeListeners.delete(listener); };
};
export const getSalesCardNotices = () => cardNotices;

export function noticesForOrder(rows: CardNotice[], order: OrderRecord): SalesPendingAction[] {
  const ids = new Set([order.id, order.masterOrderId].filter(Boolean).map(String));
  return rows.filter(row => [row.orderId, row.masterOrderId].some(id => id && ids.has(String(id))))
    .map(row => ({ key: 'notification', label: row.title || 'Review order update', noticeId: noticeKey(row) }));
}

export function summarizeSalesCardQuantity(items: any[], fallback?: number | string) {
  const active = (items || []).filter(item => !item.isRejected && !item.rejected && item.status !== 'rejected');
  if (!active.length) return { quantity: parseFloat(String(fallback || 0)) || 0, quantityUnit: 'Units' };
  const units = new Set(active.map(item => String(item.unit || 'Pcs').trim().toLowerCase()));
  return {
    quantity: active.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
    quantityUnit: units.size === 1 ? String(active[0].unit || 'Pcs') : 'Units'
  };
}
