import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { rememberOrderVersions } from './orderVersionSync';

const DASHBOARD_SNAPSHOT_PREFIX = 'hoc_dashboard_snapshot_v1:';
const FACTORY_OPERATIONS_ORDERS_CACHE_KEY = 'factory-operations:orders';
const memorySnapshots = new Map<string, { savedAt: number; value: unknown }>();
const DASHBOARD_SNAPSHOT_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const DASHBOARD_SNAPSHOT_MAX_CHARS = 1_500_000;
const identitySnapshotSanitizer = <T,>(value: T): T => value;

function readStoredValue(key: string): string | null {
  try {
    return localStorage.getItem(key) || sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function getDashboardSessionScope(): string | null {
  const userKeys = ['hoc_admin_user', 'hoc_member_user', 'hoc_rep_user', 'hoc_customer_user'];
  for (const storageKey of userKeys) {
    const raw = readStoredValue(storageKey);
    if (!raw) continue;
    try {
      const user = JSON.parse(raw);
      const id = user?.id || user?.memberId || user?.mobile;
      if (id) {
        const role = readStoredValue('hoc_member_role') || user?.role || storageKey.replace(/^hoc_|_user$/g, '');
        return `${String(role).toLowerCase()}:${String(id)}`;
      }
    } catch {
      // Try the next known profile key.
    }
  }

  const token = readStoredValue('hoc_admin_token') || readStoredValue('hoc_member_token')
    || readStoredValue('hoc_rep_token') || readStoredValue('hoc_customer_token');
  if (!token) return null;
  let hash = 2166136261;
  for (let index = 0; index < token.length; index++) {
    hash ^= token.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `token:${(hash >>> 0).toString(36)}`;
}

function removeInlineImagePayloads(value: unknown): unknown {
  if (typeof value === 'string') return value.startsWith('data:image/') ? undefined : value;
  if (Array.isArray(value)) return value.map(removeInlineImagePayloads).filter(item => item !== undefined);
  if (value && typeof value === 'object') {
    const output: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([key, item]) => {
      const cleaned = removeInlineImagePayloads(item);
      if (cleaned !== undefined) output[key] = cleaned;
    });
    return output;
  }
  return value;
}

function readSnapshot<T>(key: string, fallback: T, sanitize: (value: T) => T): T {
  if (typeof window === 'undefined') return fallback;
  const scope = getDashboardSessionScope();
  if (!scope) return fallback;

  const storageKey = `${DASHBOARD_SNAPSHOT_PREFIX}${scope}:${key}`;
  const memorySnapshot = memorySnapshots.get(storageKey);
  if (memorySnapshot) {
    if (Date.now() - memorySnapshot.savedAt <= DASHBOARD_SNAPSHOT_MAX_AGE_MS) {
      const safeValue = sanitize(memorySnapshot.value as T);
      memorySnapshots.set(storageKey, { ...memorySnapshot, value: safeValue });
      return safeValue;
    }
    memorySnapshots.delete(storageKey);
  }

  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return fallback;
    const snapshot = JSON.parse(raw);
    if (snapshot?.version !== 1 || !Number.isFinite(snapshot.savedAt)
      || Date.now() - snapshot.savedAt > DASHBOARD_SNAPSHOT_MAX_AGE_MS
      || !('value' in snapshot)) return fallback;
    const safeValue = sanitize(snapshot.value as T);
    memorySnapshots.set(storageKey, { savedAt: snapshot.savedAt, value: safeValue });
    return safeValue;
  } catch {
    return fallback;
  }
}

function writeSnapshot<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  const scope = getDashboardSessionScope();
  if (!scope) return;

  const storageKey = `${DASHBOARD_SNAPSHOT_PREFIX}${scope}:${key}`;
  const savedAt = Date.now();

  // Pipeline dashboards share this in-memory snapshot so moving between Factory,
  // Production, and Store Keeper shows the last loaded orders immediately. The
  // normal dashboard fetch then refreshes it silently in the background.
  if (key === FACTORY_OPERATIONS_ORDERS_CACHE_KEY) {
    // Keep full records, including in-memory photo data, for dashboard switches
    // while storing a compact image-free snapshot for reloads.
    memorySnapshots.set(storageKey, { savedAt, value });
    try {
      const cleaned = removeInlineImagePayloads(value);
      const serialized = JSON.stringify({ version: 1, savedAt, value: cleaned });
      if (serialized.length <= DASHBOARD_SNAPSHOT_MAX_CHARS) {
        sessionStorage.setItem(storageKey, serialized);
      }
    } catch {
      // Storage quota or privacy-mode errors must not interrupt the dashboard.
    }
    return;
  }

  try {
    const cleaned = removeInlineImagePayloads(value);
    const serialized = JSON.stringify({ version: 1, savedAt, value: cleaned });
    if (serialized.length <= DASHBOARD_SNAPSHOT_MAX_CHARS) {
      sessionStorage.setItem(storageKey, serialized);
      memorySnapshots.set(storageKey, { savedAt, value: cleaned });
    }
  } catch {
    // Storage quota or privacy-mode errors must not interrupt the dashboard.
  }
}

/**
 * Hydrates dashboard data from this tab's last successful view, then allows the
 * dashboard's existing API loader to replace it with current server data.
 */
export function useDashboardSnapshotState<T>(
  key: string,
  initialValue: T,
  sanitize: (value: T) => T = identitySnapshotSanitizer
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => readSnapshot(key, initialValue, sanitize));
  useEffect(() => {
    const safeValue = sanitize(value);
    rememberOrderVersions(safeValue);
    writeSnapshot(key, safeValue);
  }, [key, value, sanitize]);
  return [value, setValue];
}
