import { safeLocalStorage, safeSessionStorage } from '../utils/safeStorage';

/**
 * Attach the session only to same-origin HOC API requests. Never overwrite a
 * caller's explicit Authorization header or expose credentials to external URLs.
 * This preserves the existing dashboards whose fetch calls predate F14.
 */
export function installSecureFetchInterceptor() {
  const originalFetch = window.fetch;
  if (!originalFetch || (originalFetch as any).__hocSecureFetchInstalled) return;

  const wrappedFetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    try {
      const requestUrl = typeof input === 'string' ? input :
        input instanceof URL ? input.toString() : input.url;
      const resolved = new URL(requestUrl, window.location.href);
      if (resolved.origin === window.location.origin && resolved.pathname.startsWith('/api/')) {
        const role = (safeLocalStorage.getItem('hoc_member_role') || '').toUpperCase();
        const adminToken = safeLocalStorage.getItem('hoc_admin_token') || safeSessionStorage.getItem('hoc_admin_token');
        const memberToken = safeLocalStorage.getItem('hoc_member_token') || safeSessionStorage.getItem('hoc_member_token');
        const repToken = safeLocalStorage.getItem('hoc_rep_token') || safeSessionStorage.getItem('hoc_rep_token');
        const customerToken = safeLocalStorage.getItem('hoc_customer_token') || safeSessionStorage.getItem('hoc_customer_token');
        const isCustomer = role === 'CUSTOMER' || (!memberToken && !adminToken && !repToken && Boolean(customerToken));
        const token = isCustomer ? customerToken :
          role === 'MAIN_ADMIN' ? (adminToken || memberToken) :
          role === 'SALES_REPRESENTATIVE' || role === 'SALES_HEAD' ? (repToken || memberToken) :
          (memberToken || adminToken || repToken || customerToken);
        if (token) {
          const headers = new Headers(input instanceof Request ? input.headers : undefined);
          new Headers(init.headers).forEach((value, key) => headers.set(key, value));
          if (!headers.has('Authorization') && !headers.has('x-auth-token')) {
            headers.set('Authorization', 'Bearer ' + token);
          }
          init = { ...init, headers };
        }
      }
    } catch (error) {
      console.warn('Secure API header attachment failed:', error);
    }
    return originalFetch(input, init);
  };
  (wrappedFetch as any).__hocSecureFetchInstalled = true;
  window.fetch = wrappedFetch;
}
