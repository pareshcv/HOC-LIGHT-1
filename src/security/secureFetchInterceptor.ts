import { safeLocalStorage, safeSessionStorage } from '../utils/safeStorage';

/**
 * Attach current first-party session only to same-origin HOC API calls.
 * Never send bearer credentials to outside websites, R2, image/CDN URLs,
 * WhatsApp or a Request with an already-specified Authorization header.
 */
export function installSecureFetchInterceptor() {
  const originalFetch = window.fetch;
  if (!originalFetch) return;

  const wrappedFetch = async function(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    try {
      const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const parsedUrl = new URL(rawUrl, window.location.href);
      const isOwnApi = parsedUrl.origin === window.location.origin && parsedUrl.pathname.startsWith('/api/');
      if (isOwnApi) {
        const token =
          safeLocalStorage.getItem('hoc_admin_token') ||
          safeLocalStorage.getItem('hoc_member_token') ||
          safeLocalStorage.getItem('hoc_rep_token') ||
          safeLocalStorage.getItem('hoc_customer_token') ||
          safeSessionStorage.getItem('hoc_admin_token') ||
          safeSessionStorage.getItem('hoc_member_token') ||
          safeSessionStorage.getItem('hoc_rep_token') ||
          safeSessionStorage.getItem('hoc_customer_token');

        if (token) {
          const inputHeaders = typeof Request !== 'undefined' && input instanceof Request
            ? input.headers : undefined;
          const headers = new Headers(init.headers || inputHeaders);
          if (!headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
          if (!headers.has('x-auth-token')) headers.set('x-auth-token', token);
          init = { ...init, headers };
        }
      }
    } catch (err) {
      console.warn('HOC API authentication header attachment failed:', err);
    }
    return originalFetch(input, init);
  };

  try {
    Object.defineProperty(window, 'fetch', {
      configurable: true,
      writable: true,
      value: wrappedFetch
    });
  } catch {
    (window as any).fetch = wrappedFetch;
  }
}
