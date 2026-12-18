type TimelineEvent = {
  id?: string;
  stage?: string;
  title?: string;
  description?: string;
  timestamp?: string;
  actorName?: string;
  metadata?: Record<string, any>;
};

const text = (value: unknown) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Remove copies of recorded events while retaining separate visits to a stage. */
export function deduplicateTimelineEvents<T extends TimelineEvent>(events: T[]): T[] {
  const ids = new Set<string>();
  const exact = new Set<string>();
  const eventKeys = new Set<string>();
  const recent = new Map<string, number>();
  return events.filter(event => {
    const id = String(event.id || '');
    const stage = text(event.stage);
    const eventId = String(event.metadata?.eventId || '');
    const part = String(event.metadata?.mixedPartCode || '');
    const key = [stage, text(event.timestamp), text(event.title), text(event.description), text(event.actorName), part, eventId].join('|');
    if ((id && ids.has(id)) || exact.has(key)) return false;
    if (eventId && eventKeys.has(stage + '|' + eventId + '|' + part)) return false;
    // Older writers generated different IDs for the same event within one second.
    // Require identical content and actor, and retain explicitly distinct event IDs.
    const signature = [stage, text(event.title), text(event.description), text(event.actorName), part, eventId].join('|');
    const time = Date.parse(event.timestamp || '');
    const previous = recent.get(signature);
    if (Number.isFinite(time) && previous !== undefined && Math.abs(time - previous) <= 1000) return false;
    if (id) ids.add(id);
    exact.add(key);
    if (eventId) eventKeys.add(stage + '|' + eventId + '|' + part);
    if (Number.isFinite(time)) recent.set(signature, time);
    return true;
  });
}
