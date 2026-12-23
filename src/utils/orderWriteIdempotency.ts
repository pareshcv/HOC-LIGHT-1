import { getLatestOrderVersion, rememberOrderVersion } from './orderVersionSync';

type StoredOrderWriteAttempt = { fingerprint: string; key: string };

const memoryAttempts = new Map<string, StoredOrderWriteAttempt>();

function fingerprintPayload(payload: unknown): string {
  const source = JSON.stringify(payload) ?? String(payload);
  let hash = 2166136261;
  for (let index = 0; index < source.length; index++) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${source.length.toString(36)}-${(hash >>> 0).toString(36)}`;
}

function makeKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `hoc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Keeps one key for an unchanged submission across network failures. A
 * successful response or an optimistic-concurrency conflict retires the key;
 * a later save then receives a fresh attempt key.
 */
export function beginOrderWriteAttempt(scope: string, payload: unknown): { key: string; settle: (status: number) => void } {
  const storageKey = `hoc-order-write:${scope}`;
  const fingerprint = fingerprintPayload(payload);
  let stored: StoredOrderWriteAttempt | undefined;
  try {
    const raw = sessionStorage.getItem(storageKey);
    stored = raw ? JSON.parse(raw) as StoredOrderWriteAttempt : undefined;
  } catch {}
  if (!stored) stored = memoryAttempts.get(storageKey);
  const attempt = stored?.fingerprint === fingerprint ? stored : { fingerprint, key: makeKey() };
  memoryAttempts.set(storageKey, attempt);
  try { sessionStorage.setItem(storageKey, JSON.stringify(attempt)); } catch {}

  return {
    key: attempt.key,
    settle(status: number) {
      // Keep the same key for ambiguous network/5xx outcomes and the
      // server's retryable 425 response. Retire it after success, version
      // conflicts, and terminal client/auth errors so re-authentication or a
      // changed routing payload cannot remain trapped on an old attempt.
      const terminalClientError = status >= 400 && status < 500 && ![408, 425, 429].includes(status);
      if (!((status >= 200 && status < 300) || status === 409 || terminalClientError)) return;
      const clearIfCurrent = (candidate?: StoredOrderWriteAttempt) => candidate?.key === attempt.key;
      if (clearIfCurrent(memoryAttempts.get(storageKey))) memoryAttempts.delete(storageKey);
      try {
        const current = sessionStorage.getItem(storageKey);
        if (current && clearIfCurrent(JSON.parse(current) as StoredOrderWriteAttempt)) sessionStorage.removeItem(storageKey);
      } catch {}
    }
  };
}

/**
 * Adds a per-attempt idempotency key to order mutations. When an optimistic
 * version check rejects a stale draft, the server includes its authoritative
 * order snapshot. Refresh the request version and retry the rejected write a
 * bounded number of times; the server has not committed a request that returns
 * this structured conflict.
 */
export async function fetchOrderWrite(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const method = String(init.method || 'GET').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    if (method !== 'GET') return fetch(input, init);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch(input, init);
        if (response.status < 500 || attempt === 2) return response;
      } catch (error) {
        if (init.signal?.aborted || attempt === 2) throw error;
      }
      await new Promise(resolve => window.setTimeout(resolve, 250 * (attempt + 1)));
      if (init.signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
    }
    throw new Error('GET request did not return a response.');
  }

  const originalBody = init.body;
  let payload: unknown = originalBody;
  if (typeof originalBody === 'string') {
    try { payload = JSON.parse(originalBody); } catch {}
  }
  const canRefreshVersion = Boolean(payload && typeof payload === 'object' && !Array.isArray(payload)
    && Number.isInteger(Number((payload as Record<string, unknown>).version))
    && Number((payload as Record<string, unknown>).version) > 0);
  const inputText = String(input);
  const orderIdMatch = inputText.match(/\/api\/(?:admin\/)?orders\/([^/?#]+)/);
  const orderId = orderIdMatch ? decodeURIComponent(orderIdMatch[1]) : '';
  const bodyRecord = canRefreshVersion ? payload as Record<string, unknown> : null;
  if (bodyRecord && orderId) {
    const latestVersion = getLatestOrderVersion(orderId);
    if (latestVersion && latestVersion > Number(bodyRecord.version)) {
      payload = { ...bodyRecord, version: latestVersion };
    }
  }
  const scope = `order-write:${method}:${inputText}`;
  // Routing changes a department assignment and must not be transparently
  // replayed with a newer version after another route has already committed.
  // Let the dashboard refresh the authoritative order and request a fresh
  // explicit attempt instead of silently re-routing it.
  const isDepartmentRoutingWrite = /\\/orders\\/[^/]+\\/route-division(?:[?#]|$)/.test(inputText);
  const maxConflictRetries = canRefreshVersion && !isDepartmentRoutingWrite ? 3 : 0;

  for (let retry = 0; ; retry += 1) {
    const attempt = beginOrderWriteAttempt(scope, payload);
    const headers = new Headers(init.headers || {});
    headers.set('Idempotency-Key', attempt.key);
    const response = await fetch(input, { ...init, body: typeof originalBody === 'string' && payload !== originalBody ? JSON.stringify(payload) : originalBody, headers });
    attempt.settle(response.status);

    const result = await response.clone().json().catch(() => ({}));
    const resultOrder = result?.order || (result?.id && result?.version ? result : null);
    if (response.ok && resultOrder) rememberOrderVersion(resultOrder);

    if (response.status !== 409 || retry >= maxConflictRetries) return response;
    if (result?.code !== 'ORDER_VERSION_CONFLICT' || !result?.order) return response;
    rememberOrderVersion(result.order);
    const observedVersion = getLatestOrderVersion(orderId, result.order.id, result.order.masterOrderId);
    const currentVersion = Math.max(
      Number(result.currentVersion) || 0,
      Number(result.order.version) || 0,
      observedVersion || 0
    );
    const submittedVersion = Number((payload as Record<string, unknown>).version);
    if (!Number.isInteger(currentVersion) || currentVersion < 1 || currentVersion === submittedVersion) return response;

    payload = { ...(payload as Record<string, unknown>), version: currentVersion };
    await new Promise(resolve => window.setTimeout(resolve, 80 * (retry + 1)));
  }
}
