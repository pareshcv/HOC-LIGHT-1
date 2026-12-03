type VersionedOrderIdentity = {
  id?: unknown;
  masterOrderId?: unknown;
  version?: unknown;
};

const orderVersions = new Map<string, number>();
const VERSION_CHANNEL_NAME = 'hoc-order-version-sync';
const VERSION_STORAGE_KEY = 'hoc-order-version-sync-event';
let versionChannel: BroadcastChannel | null = null;

function normalizeId(value: unknown): string {
  return String(value ?? '').trim();
}

function applyVersionMessage(message: unknown): void {
  if (!message || typeof message !== 'object') return;
  const candidate = message as VersionedOrderIdentity;
  const version = Number(candidate.version);
  if (!Number.isInteger(version) || version < 1) return;
  const ids = [normalizeId(candidate.id), normalizeId(candidate.masterOrderId)].filter(Boolean);
  ids.forEach(id => {
    if (version > (orderVersions.get(id) || 0)) orderVersions.set(id, version);
  });
}

function ensureVersionChannel(): void {
  if (typeof window === 'undefined' || versionChannel || typeof BroadcastChannel === 'undefined') return;
  try {
    versionChannel = new BroadcastChannel(VERSION_CHANNEL_NAME);
    versionChannel.onmessage = event => applyVersionMessage(event.data);
  } catch {
    versionChannel = null;
  }
}

function broadcastVersion(order: VersionedOrderIdentity): void {
  if (typeof window === 'undefined') return;
  const message = {
    id: normalizeId(order.id),
    masterOrderId: normalizeId(order.masterOrderId),
    version: Number(order.version),
    nonce: Date.now() + Math.random()
  };
  ensureVersionChannel();
  if (versionChannel) {
    try { versionChannel.postMessage(message); return; } catch {}
  }
  try {
    localStorage.setItem(VERSION_STORAGE_KEY, JSON.stringify(message));
  } catch {}
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key !== VERSION_STORAGE_KEY || !event.newValue) return;
    try { applyVersionMessage(JSON.parse(event.newValue)); } catch {}
  });
}

/** Remember only newer server versions so a delayed list response cannot roll a tab back. */
export function rememberOrderVersion(order: VersionedOrderIdentity | null | undefined): void {
  if (!order) return;
  const version = Number(order.version);
  if (!Number.isInteger(version) || version < 1) return;
  const ids = [normalizeId(order.id), normalizeId(order.masterOrderId)].filter(Boolean);
  if (!ids.length || !ids.some(id => version > (orderVersions.get(id) || 0))) return;
  applyVersionMessage(order);
  broadcastVersion(order);
}

/** Seed the shared version registry from an observed dashboard order list. */
export function rememberOrderVersions(orders: unknown): void {
  if (!Array.isArray(orders)) return;
  orders.forEach(order => {
    if (order && typeof order === 'object') rememberOrderVersion(order as VersionedOrderIdentity);
  });
}

/** Get the newest version observed by this tab or another open tab. */
export function getLatestOrderVersion(...identifiers: unknown[]): number | undefined {
  const versions = identifiers
    .map(normalizeId)
    .filter(Boolean)
    .map(id => orderVersions.get(id) || 0);
  const latest = Math.max(0, ...versions);
  return latest > 0 ? latest : undefined;
}
