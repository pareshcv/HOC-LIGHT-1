import type { OrderRecord } from '../types';

type DeliveryTiming = {
  kind: 'early' | 'on-time' | 'late' | 'unknown';
  label: string;
  title: string;
};

const indiaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
});

/** Calendar days in India, independent of the browser time zone. */
function dayNumber(value: unknown): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const indianDate = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(text);
  let year: number, month: number, day: number;
  if (dateOnly) {
    [, year, month, day] = dateOnly.map(Number);
  } else if (indianDate) {
    day = Number(indianDate[1]); month = Number(indianDate[2]); year = Number(indianDate[3]);
  } else {
    const date = new Date(text);
    if (!Number.isFinite(date.getTime())) return null;
    const parts = Object.fromEntries(indiaDate.formatToParts(date).map(part => [part.type, part.value]));
    year = Number(parts.year); month = Number(parts.month); day = Number(parts.day);
  }
  const stamp = Date.UTC(year, month - 1, day);
  const checked = new Date(stamp);
  if (checked.getUTCFullYear() !== year || checked.getUTCMonth() !== month - 1 || checked.getUTCDate() !== day) return null;
  return stamp / 86400000;
}

export function getDeliveryTiming(order: OrderRecord): DeliveryTiming | null {
  const status = String(order.orderStatus || '').toLowerCase();
  const stage = String(order.factoryStage || '').toLowerCase();
  if (['cancelled', 'canceled', 'rejected'].includes(status) || ['cancelled', 'canceled', 'rejected'].includes(stage) ||
      String(order.cancellationStatus || '').toUpperCase() === 'APPROVED' ||
      String(order.factoryAcceptanceStatus || '').toUpperCase() === 'REJECTED' ||
      (status !== 'completed' && stage !== 'completed')) return null;

  const unknown: DeliveryTiming = { kind: 'unknown', label: 'Timing unavailable', title: 'Delivery timing could not be established from recorded dates.' };
  const extra = order as OrderRecord & { deliveredAt?: string; dispatchedAt?: string; completionDate?: string };
  let due = dayNumber(order.dueDate);
  if (due === null) {
    const created = dayNumber(order.createdAt) ?? dayNumber(order.date);
    const days = order.deliveryTimeline == null ? NaN : Number(order.deliveryTimeline);
    if (created !== null && Number.isFinite(days) && days >= 0) due = created + Math.round(days);
  }
  const candidates: [unknown, string][] = [
    [extra.deliveredAt, 'Delivery'], [order.dispatchCompletedAt, 'Dispatch'],
    [order.dispatchSubmittedAt, 'Dispatch'], [extra.dispatchedAt, 'Dispatch'],
    [order.completedAt, 'Completion'], [extra.completionDate, 'Completion']
  ];
  let actual: number | null = null;
  let source = '';
  for (const [value, label] of candidates) {
    const parsed = dayNumber(value);
    if (parsed !== null) { actual = parsed; source = label; break; }
  }
  if (due === null || actual === null) return unknown;
  const difference = actual - due;
  const days = Math.abs(difference);
  const kind = difference < 0 ? 'early' : difference > 0 ? 'late' : 'on-time';
  const label = difference === 0 ? 'On Time' : `${days} ${days === 1 ? 'Day' : 'Days'} ${difference < 0 ? 'Early' : 'Late'}`;
  const formatDay = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10);
  return { kind, label, title: `${source} date ${formatDay(actual)} · Due ${formatDay(due)}` };
}
