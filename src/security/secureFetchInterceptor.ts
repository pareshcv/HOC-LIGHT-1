/**
 * Secure Fetch Interceptor
 * 
 * 1. Automatically attaches active authentication token to all /api/* requests
 * 2. Attaches security headers (X-Requested-With, X-Security-Client)
 * 3. Handles 401 / 403 unauthorized or tampering responses by clearing forged sessions
 * 4. Safe prototype property definition avoiding "Cannot set property fetch which has only a getter"
 */

import { getDeviceContext } from './deviceFingerprint';

let isInterceptorInstalled = false;

export function getActiveAuthToken(): string | null {
  if (typeof window === 'undefined') return null;

  return (
    localStorage.getItem('hoc_member_token') ||
    localStorage.getItem('hoc_admin_token') ||
    localStorage.getItem('hoc_rep_token') ||
    localStorage.getItem('hoc_customer_token') ||
    sessionStorage.getItem('hoc_rep_token') ||
    sessionStorage.getItem('hoc_customer_token') ||
    null
  );
}

export function installSecureFetchInterceptor(): void {
  if (typeof window === 'undefined' || isInterceptorInstalled) return;
  isInterceptorInstalled = true;

  if (typeof window.fetch !== 'function') return;

  const originalFetch = window.fetch.bind(window);

  const interceptedFetch = async function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : (input as any)?.url || '';

    // Only modify internal API requests
    if (typeof url === 'string' && (url.startsWith('/api/') || url.includes('/api/'))) {
      const activeToken = getActiveAuthToken();
      const currentRole = localStorage.getItem('hoc_member_role') || '';

      const modifiedInit: RequestInit = { ...(init || {}) };
      const headers = new Headers(modifiedInit.headers || {});

      // Add Authorization header if not already explicitly present
      if (activeToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }

      // Add Security Verification Headers
      if (!headers.has('X-Requested-With')) {
        headers.set('X-Requested-With', 'XMLHttpRequest');
      }
      if (currentRole && !headers.has('X-Client-Role')) {
        headers.set('X-Client-Role', currentRole);
      }

      // Attach Device Context for Dual-Device (Mobile/Desktop) Policy & Security Monitoring
      const devCtx = getDeviceContext();
      if (!headers.has('X-Device-Id')) {
        headers.set('X-Device-Id', devCtx.deviceId);
      }
      if (!headers.has('X-Device-Type')) {
        headers.set('X-Device-Type', devCtx.deviceType);
      }
      if (!headers.has('X-Device-Info')) {
        headers.set('X-Device-Info', JSON.stringify(devCtx.deviceInfo));
      }

      modifiedInit.headers = headers;

      try {
        const response = await originalFetch(input, modifiedInit);

        // Check for session eviction or tamper rejection
        if (response.status === 401 || response.status === 403) {
          const clone = response.clone();
          try {
            const data = await clone.json();
            if (data?.error === 'INVALID_SESSION' || data?.error === 'TAMPER_DETECTED' || data?.deactivated) {
              localStorage.removeItem('hoc_member_token');
              localStorage.removeItem('hoc_member_user');
              localStorage.removeItem('hoc_member_role');
              localStorage.removeItem('hoc_admin_token');
              localStorage.removeItem('hoc_admin_user');
              localStorage.removeItem('hoc_rep_token');
              localStorage.removeItem('hoc_customer_token');
              sessionStorage.clear();
              window.location.hash = '';
            }
          } catch (e) {
            /* ignore JSON parse errors on responses */
          }
        }

        return response;
      } catch (err) {
        throw err;
      }
    }

    return originalFetch(input, init);
  };

  // Safely define own property on window to shadow prototype getter without throwing TypeError
  try {
    Object.defineProperty(window, 'fetch', {
      value: interceptedFetch,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  } catch (e1) {
    try {
      Object.defineProperty(Window.prototype, 'fetch', {
        value: interceptedFetch,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    } catch (e2) {
      try {
        (window as any).fetch = interceptedFetch;
      } catch (e3) {
        console.warn('[Security] Could not override window.fetch directly:', e3);
      }
    }
  }
}
