export type OrderIdentity = { id?: unknown; masterOrderId?: unknown };

/**
 * Apply the server's authoritative order fields after a version conflict while
 * retaining client-only fields on the currently open order draft.
 */
export function mergeServerOrderAfterVersionConflict<T extends OrderIdentity>(
  current: T | null | undefined,
  latest: Partial<T> | null | undefined
): T | null | undefined {
  if (!current || !latest) return current;
  const currentIds = new Set([current.id, current.masterOrderId].map(value => String(value || '').trim()).filter(Boolean));
  const latestIds = new Set([latest.id, latest.masterOrderId].map(value => String(value || '').trim()).filter(Boolean));
  if (![...currentIds].some(id => latestIds.has(id))) return current;
  return { ...current, ...latest } as T;
}
