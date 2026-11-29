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
      if (!((status >= 200 && status < 300) || status === 409)) return;
      const clearIfCurrent = (candidate?: StoredOrderWriteAttempt) => candidate?.key === attempt.key;
      if (clearIfCurrent(memoryAttempts.get(storageKey))) memoryAttempts.delete(storageKey);
      try {
        const current = sessionStorage.getItem(storageKey);
        if (current && clearIfCurrent(JSON.parse(current) as StoredOrderWriteAttempt)) sessionStorage.removeItem(storageKey);
      } catch {}
    }
  };
}

/** Adds the per-attempt key to any order mutation request; GETs pass through. */
export async function fetchOrderWrite(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const method = String(init.method || 'GET').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return fetch(input, init);
  let payload: unknown = init.body;
  if (typeof init.body === 'string') {
    try { payload = JSON.parse(init.body); } catch {}
  }
  const scope = `order-write:${method}:${String(input)}`;
  const attempt = beginOrderWriteAttempt(scope, payload);
  const headers = new Headers(init.headers || {});
  headers.set('Idempotency-Key', attempt.key);
  const response = await fetch(input, { ...init, headers });
  attempt.settle(response.status);
  return response;
}
