/** Retry transient read failures on phones without changing desktop requests. */
export function isPhoneViewport(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
}

function waitForRetry(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function fetchMobileRead(url: string, options: RequestInit = {}): Promise<Response> {
  if (!isPhoneViewport()) return fetch(url, options);
  return fetchReadWithRetry(url, options);
}

/** Retry transient read failures consistently at every viewport width. */
export async function fetchReadWithRetry(url: string, options: RequestInit = {}): Promise<Response> {
  const signal = options.signal;
  const maxRetries = 2;
  const transientStatuses = new Set([429, 502, 503, 504]);
  for (let attempt = 0; ; attempt += 1) {
    if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
    try {
      const response = await fetch(url, { ...options, cache: 'no-store' });
      if (!transientStatuses.has(response.status) || attempt >= maxRetries) return response;
      await response.body?.cancel();
    } catch (error) {
      if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) throw error;
      if (attempt >= maxRetries) throw error;
    }
    await waitForRetry(attempt === 0 ? 350 : 800, signal);
  }
}

const pendingReadJsonRequests = new Map<string, Promise<any>>();

/** Deduplicate in-flight GETs after JSON parsing; never share one-shot Response streams. */
export function fetchJsonDeduped(url: string, options: RequestInit = {}): Promise<any> {
  const method = String(options.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    return fetchReadWithRetry(url, options).then(async response => {
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.message || payload?.error || `Request failed (HTTP ${response.status}).`);
      return payload;
    });
  }
  const sharedOptions = { ...options };
  delete sharedOptions.signal;
  const headers = new Headers(sharedOptions.headers);
  const headerKey = Array.from(headers.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([name, value]) => `${name.toLowerCase()}: ${value}`).join('|');
  const key = `GET:${url}:${sharedOptions.credentials || 'same-origin'}:${headerKey}`;
  const existing = pendingReadJsonRequests.get(key);
  if (existing) return existing;
  const request = (async () => {
    const response = await fetchReadWithRetry(url, sharedOptions);
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(payload?.message || payload?.error || `Request failed (HTTP ${response.status}).`);
    }
    return response.json();
  })().finally(() => { if (pendingReadJsonRequests.get(key) === request) pendingReadJsonRequests.delete(key); });
  pendingReadJsonRequests.set(key, request);
  return request;
}