import type { OrderBlockingTaskDetail } from './crmOrderStatusUtils';

/** Formats safe, non-financial blocker labels without repeating an identical owner. */
export function formatPendingBlockerLabel(item: Pick<OrderBlockingTaskDetail, 'label' | 'ownerLabel' | 'partCode'>): string {
  const label = String(item.label || '').trim();
  const owner = String(item.ownerLabel || '').trim();
  const part = item.partCode ? `Part ${item.partCode}` : '';
  const sameOwner = Boolean(label && owner && label.toLocaleLowerCase() === owner.toLocaleLowerCase());
  return [label, part, sameOwner ? '' : owner].filter(Boolean).join(' · ');
}

/** Compact, complete blocker attribution for the expanded notice. */
export function formatPendingBlockerCompactLabel(item: Pick<OrderBlockingTaskDetail, 'label' | 'ownerLabel' | 'partCode'>): string {
  const label = String(item.label || '').trim();
  const owner = String(item.ownerLabel || '').trim();
  const part = item.partCode ? `Part ${item.partCode}` : '';
  const sameOwner = Boolean(label && owner && label.toLocaleLowerCase() === owner.toLocaleLowerCase());
  const attribution = [sameOwner ? '' : owner, part].filter(Boolean).join(' · ');
  return attribution ? `${label} (${attribution})` : label;
}

export function formatPendingBlockerCompactList(items: Array<Pick<OrderBlockingTaskDetail, 'label' | 'ownerLabel' | 'partCode'>>): string {
  return items.map(formatPendingBlockerCompactLabel).join(' · ');
}
