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
