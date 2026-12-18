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
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(url, { ...options, cache: 'no-store' });
      if (attempt >= 3 || (response.status !== 408 && response.status !== 429 && response.status < 500)) return response;
      await response.body?.cancel();
    } catch (error) {
      if (signal?.aborted || attempt >= 3) throw error;
    }
    await waitForRetry(400 * 2 ** attempt, signal);
  }
}
