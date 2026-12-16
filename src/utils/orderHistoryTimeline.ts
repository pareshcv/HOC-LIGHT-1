import type { OrderAuditTrailItem, OrderRecord } from '../types';
import { deduplicateTimelineEvents } from './orderTimeline';

export type HistoryPart = 'A' | 'B' | 'shared';
export type HistoryPartFilter = 'all' | HistoryPart;
export type OrderHistoryTimelineEvent = OrderAuditTrailItem & { historyPart?: HistoryPart };

const partCode = (value: unknown): 'A' | 'B' | undefined =>
  value === 'A' || value === 'B' ? value : undefined;

const isSharedPlacementEvent = (event: OrderAuditTrailItem) =>
  ['ORDER_PLACED', 'ORDER_ENTRY_CONTEXT'].includes(String(event.stage || '').toUpperCase()) ||
  /^(direct factory order placed|order entry source recorded)$/i.test(String(event.title || '').trim());

/** Keep each part's recorded work, including its own factory acceptance. */
export function collectOrderAuditEvents(order: OrderRecord): OrderHistoryTimelineEvent[] {
  const events: OrderHistoryTimelineEvent[] = [];
  const placement = new Set<string>();
  const add = (event: OrderAuditTrailItem, childPart?: 'A' | 'B') => {
    const sharedPlacement = isSharedPlacementEvent(event);
    if (sharedPlacement) {
      const key = /entry source recorded/i.test(event.title) || event.stage === 'ORDER_ENTRY_CONTEXT'
        ? 'ORDER_ENTRY_CONTEXT' : 'ORDER_PLACED';
      if (placement.has(key)) return;
      placement.add(key);
    }
    const part = sharedPlacement ? undefined : childPart || partCode(event.metadata?.mixedPartCode);
    if (part) {
      events.push({
        ...event,
        id: `mixed-${part}-${event.id || events.length}`,
        title: new RegExp(`^Part ${part} · `).test(event.title) ? event.title : `Part ${part} · ${event.title}`,
        metadata: { ...event.metadata, mixedPartCode: part },
        historyPart: part
      });
    } else {
      events.push({ ...event, historyPart: 'shared' });
    }
  };
  (order.orderAuditTrail || []).forEach(event => add(event));
  (order.mixedChildren || []).forEach(child =>
    (child.orderAuditTrail || []).forEach(event => add(event, partCode(child.mixedPartCode))));
  return deduplicateTimelineEvents(events);
}

/** Part views include shared events so the full order context remains visible. */
export function filterOrderHistoryTimeline(events: OrderHistoryTimelineEvent[], filter: HistoryPartFilter) {
  if (filter === 'all') return events;
  return events.filter(event => (event.historyPart || 'shared') === filter ||
    (filter !== 'shared' && !event.historyPart) ||
    (filter !== 'shared' && event.historyPart === 'shared'));
}
