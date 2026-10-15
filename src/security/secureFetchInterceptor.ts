import { safeLocalStorage, safeSessionStorage } from '../utils/safeStorage';

export function installSecureFetchInterceptor() {
  const originalFetch = window.fetch;
  if (!originalFetch) return;
  
  const wrappedFetch = async function(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    try {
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
        let headers: Record<string, string> = {};
        if (init.headers) {
          if (typeof Headers !== 'undefined' && init.headers instanceof Headers) {
            init.headers.forEach((val, key) => { headers[key] = val; });
          } else if (Array.isArray(init.headers)) {
            init.headers.forEach(([key, val]) => { headers[key] = val; });
          } else if (typeof init.headers === 'object') {
            headers = { ...(init.headers as Record<string, string>) };
          }
        }
        headers['Authorization'] = `Bearer ${token}`;
        headers['x-auth-token'] = token;
        init.headers = headers;
      }
    } catch (err) {
      console.warn('Fetch interceptor header attachment error:', err);
    }
    return originalFetch(input, init);
  };

  try {
    Object.defineProperty(window, 'fetch', {
      configurable: true,
      writable: true,
      value: wrappedFetch
    });
  } catch (e) {
    try {
      (window as any).fetch = wrappedFetch;
    } catch (err) {
      console.warn('Failed to install fetch interceptor:', err);
    }
  }
}
