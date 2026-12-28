import type { OrderBlockingTaskDetail } from './crmOrderStatusUtils';

/** Formats safe, non-financial blocker labels without repeating an identical owner. */
export function formatPendingBlockerLabel(item: Pick<OrderBlockingTaskDetail, 'label' | 'ownerLabel' | 'partCode'>): string {
  const label = String(item.label || '').trim();
  const owner = String(item.ownerLabel || '').trim();
  const part = item.partCode ? `Part ${item.partCode}` : '';
  const sameOwner = Boolean(label && owner && label.toLocaleLowerCase() === owner.toLocaleLowerCase());
  return [label, part, sameOwner ? '' : owner].filter(Boolean).join(' · ');
}
