import { safeLocalStorage, safeSessionStorage } from '../utils/safeStorage';

export function classifySessionResponse(response: { status: number; headers: { get(name: string): string | null }; clone(): { json(): Promise<any> } }, url: string): 'invalid' | 'unavailable' | null {
  try {
    const origin = typeof window === 'undefined' ? 'https://hoclight.in' : window.location.origin;
    const parsed = new URL(url, origin);
    if (parsed.origin !== origin || !parsed.pathname.startsWith('/api/')) return null;
    if (response.status === 503 && response.headers.get('x-session-store-unavailable') === '1') return 'unavailable';
    if (response.status !== 401) return null;
    const endpoint = parsed.pathname.replace(/^\/api/, '');
    if (/^\/auth\/(member-login|rep\/login|customer\/login|customer\/verify-account)$/.test(endpoint)) return null;
    return 'invalid';
  } catch { return null; }
}

export function installSecureFetchInterceptor() {
  const originalFetch = window.fetch.bind(window);
  if (!originalFetch) return;

  const wrappedFetch: typeof window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const requestUrl = input instanceof Request ? input.url : input instanceof URL ? input.toString() : String(input);
    let parsed: URL;
    try { parsed = new URL(requestUrl, window.location.origin); } catch { return originalFetch(input, init); }
    const sameOriginApi = parsed.origin === window.location.origin && (parsed.pathname === '/api' || parsed.pathname.startsWith('/api/'));
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init.headers).forEach((value, key) => headers.set(key, value));

    if (sameOriginApi && !headers.has('x-hoc-device-id')) {
      let deviceId = safeLocalStorage.getItem('hoc_device_id');
      if (!deviceId) {
        deviceId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        safeLocalStorage.setItem('hoc_device_id', deviceId);
      }
      if (deviceId) headers.set('x-hoc-device-id', deviceId);
    }

    if (sameOriginApi && !headers.has('Authorization') && !headers.has('x-auth-token')) {
      const token = ['hoc_admin_token', 'hoc_member_token', 'hoc_rep_token', 'hoc_customer_token']
        .map(key => safeLocalStorage.getItem(key) || safeSessionStorage.getItem(key)).find(Boolean);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
        headers.set('x-auth-token', token);
      }
    }

    // Explicit RequestInit fields retain precedence; passing the Request object
    // through preserves its method, body, mode, and cache policy.
    const response = await originalFetch(input, { ...init, headers });
    if (sameOriginApi && typeof window !== 'undefined') {
      const outcome = classifySessionResponse(response, parsed.toString());
      const authorization = headers.get('Authorization') || '';
      const sentToken = authorization.replace(/^Bearer\s+/i, '') || headers.get('x-auth-token') || '';
      if (outcome === 'invalid' && sentToken) {
        window.dispatchEvent(new CustomEvent('hoc:session-invalid', { detail: { token: sentToken } }));
      } else if (outcome === 'unavailable') {
        window.dispatchEvent(new CustomEvent('hoc:session-unavailable'));
      } else if (response.ok && response.headers.get('x-session-valid') === '1' && window.navigator.onLine) {
        window.dispatchEvent(new CustomEvent('hoc:session-available'));
      }
    }
    return response;
  };

  try {
    Object.defineProperty(window, 'fetch', {
      value: wrappedFetch,
      writable: true,
      configurable: true,
      enumerable: true
    });
  } catch {
    try {
      window.fetch = wrappedFetch;
    } catch (err) {
      console.warn('[secureFetchInterceptor] Failed to patch window.fetch:', err);
    }
  }
}
