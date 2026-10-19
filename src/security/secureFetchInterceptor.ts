import { safeLocalStorage, safeSessionStorage } from '../utils/safeStorage';

// All authenticated application API calls use the current first-party session.
// Never attach credentials to external origins, static assets or signed storage links.
export function installSecureFetchInterceptor() {
  const originalFetch = window.fetch;
  if (!originalFetch) return;

  const wrappedFetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    try {
      const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const url = new URL(rawUrl, window.location.href);
      const isOwnApi = url.origin === window.location.origin && url.pathname.startsWith('/api/');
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

        // Honor a caller's explicit authorization, including a caller-provided Request.
        const headers = new Headers(input instanceof Request ? input.headers : undefined);
        if (init.headers) new Headers(init.headers).forEach((value, name) => headers.set(name, value));
        if (token && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
        if (token && !headers.has('x-auth-token')) headers.set('x-auth-token', token);
        if (headers.has('Authorization') || headers.has('x-auth-token')) {
          init = { ...init, headers };
        }
      }
    } catch (error) {
      console.warn('Could not attach first-party API authorization', error);
    }
    return originalFetch(input, init);
  };

  window.fetch = wrappedFetch;
}
