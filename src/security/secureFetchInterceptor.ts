import { safeLocalStorage, safeSessionStorage } from '../utils/safeStorage';

export function installSecureFetchInterceptor() {
  const originalFetch = window.fetch;
  if (!originalFetch) return;
  
  const wrappedFetch = async function(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    try {
      // Determine request URL string
      let requestUrl = '';
      if (typeof input === 'string') {
        requestUrl = input;
      } else if (input instanceof URL) {
        requestUrl = input.toString();
      } else if (typeof Request !== 'undefined' && input instanceof Request) {
        requestUrl = input.url;
      }

      // F14 / PR 58: Attach bearer credentials ONLY to same-origin /api/ endpoints.
      // Never send credentials to external services, WhatsApp (wa.me), or third-party CDNs.
      let isSameOriginApi = false;
      if (requestUrl.startsWith('/api/') || requestUrl.startsWith('api/') || requestUrl === '/api') {
        isSameOriginApi = true;
      } else if (typeof window !== 'undefined' && window.location) {
        try {
          const parsed = new URL(requestUrl, window.location.origin);
          if (parsed.origin === window.location.origin && parsed.pathname.startsWith('/api')) {
            isSameOriginApi = true;
          }
        } catch {}
      }

      // Check if user or caller already supplied an explicit Authorization header
      let hasExplicitAuth = false;
      if (init.headers) {
        if (typeof Headers !== 'undefined' && init.headers instanceof Headers) {
          hasExplicitAuth = init.headers.has('Authorization') || init.headers.has('authorization') || init.headers.has('x-auth-token');
        } else if (Array.isArray(init.headers)) {
          hasExplicitAuth = init.headers.some(([k]) => k.toLowerCase() === 'authorization' || k.toLowerCase() === 'x-auth-token');
        } else if (typeof init.headers === 'object') {
          hasExplicitAuth = Boolean((init.headers as any)['Authorization'] || (init.headers as any)['authorization'] || (init.headers as any)['x-auth-token']);
        }
      }

      if (isSameOriginApi && !hasExplicitAuth) {
        // Prioritize session tokens in order of role privilege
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

