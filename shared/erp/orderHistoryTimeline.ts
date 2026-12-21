type OrderAuditTrailItem = {
  id?: string;
  stage?: string;
  title?: string;
  description?: string;
  timestamp?: string;
  actorName?: string;
  metadata?: Record<string, any>;
  [key: string]: any;
};
type OrderRecord = {
  orderAuditTrail?: OrderAuditTrailItem[];
  mixedChildren?: Array<{ mixedPartCode?: string; orderAuditTrail?: OrderAuditTrailItem[]; [key: string]: any }>;
  [key: string]: any;
};
import { deduplicateTimelineEvents } from './orderTimeline';

export type HistoryPart = 'A' | 'B' | 'shared';
export type HistoryPartFilter = 'all' | HistoryPart;
export type OrderHistoryTimelineEvent = OrderAuditTrailItem & { historyPart?: HistoryPart };

const partCode = (value: unknown): 'A' | 'B' | undefined =>
  value === 'A' || value === 'B' ? value : undefined;
const normalized = (value: unknown) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const eventIdentity = (event: OrderAuditTrailItem) => [
  normalized(event.stage), normalized(event.timestamp),
  normalized(event.title).replace(/^part [ab] · /, ''), normalized(event.description), normalized(event.actorName)
].join('|');

// These events belong to the master order even when older child records copied them.
const isMasterEvent = (event: OrderAuditTrailItem) =>
  /^(INQUIRY_|PI_|BILLING_)/i.test(String(event.stage || '')) ||
  ['ORDER_PLACED', 'ORDER_ENTRY_CONTEXT', 'MIXED_LINE_ROUTED', 'MIXED_SHARED_PACKING', 'MIXED_PACKING_CONFIRMED'].includes(String(event.stage || '').toUpperCase()) ||
  /^(direct factory order placed|order entry source recorded)$/i.test(String(event.title || '').trim());

/** Ignore inherited child copies while retaining independently recorded part work. */
export function collectOrderAuditEvents(order: OrderRecord): OrderHistoryTimelineEvent[] {
  const events: OrderHistoryTimelineEvent[] = [];
  const masterIds = new Set<string>();
  const masterIdentities = new Set<string>();
  const sharedKeys = new Set<string>();
  const addShared = (event: OrderAuditTrailItem) => {
    const identity = eventIdentity(event);
    const id = String(event.id || '');
    if ((id && masterIds.has(id)) || masterIdentities.has(identity)) return;
    if (isMasterEvent(event) && sharedKeys.has(identity)) return;
    if (id) masterIds.add(id);
    masterIdentities.add(identity);
    sharedKeys.add(identity);
    events.push({ ...event, historyPart: 'shared' });
  };
  (order.orderAuditTrail || []).forEach(addShared);
  for (const child of order.mixedChildren || []) {
    const part = partCode(child.mixedPartCode);
    for (const event of child.orderAuditTrail || []) {
      // Older splits cloned the complete parent audit array into both children.
      if ((event.id && masterIds.has(String(event.id))) || masterIdentities.has(eventIdentity(event))) continue;
      if (!part || isMasterEvent(event)) { addShared(event); continue; }
      events.push({
        ...event, id: `mixed-${part}-${event.id || events.length}`,
        title: new RegExp(`^Part ${part} · `).test(event.title) ? event.title : `Part ${part} · ${event.title}`,
        metadata: { ...event.metadata, mixedPartCode: part }, historyPart: part
      });
    }
  }
  return deduplicateTimelineEvents(events);
}

/** Part views include shared events so the full order context remains visible. */
export function filterOrderHistoryTimeline(events: OrderHistoryTimelineEvent[], filter: HistoryPartFilter) {
  if (filter === 'all') return events;
  return events.filter(event => (event.historyPart || 'shared') === filter ||
    (filter !== 'shared' && (!event.historyPart || event.historyPart === 'shared')));
}
