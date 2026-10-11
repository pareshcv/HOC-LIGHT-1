export function installSecureFetchInterceptor() {
  const originalFetch = window.fetch;
  if (!originalFetch) return;
  
  const wrappedFetch = async function(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    const token = 
      localStorage.getItem('hoc_member_token') ||
      localStorage.getItem('hoc_rep_token') ||
      localStorage.getItem('hoc_customer_token') ||
      localStorage.getItem('hoc_admin_token') ||
      sessionStorage.getItem('hoc_rep_token') ||
      sessionStorage.getItem('hoc_customer_token');

    if (token) {
      init.headers = {
        ...init.headers,
        'Authorization': `Bearer ${token}`,
        'x-auth-token': token
      };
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
      // Fallback if window.fetch cannot be redefined via Object.defineProperty
      (window as any).fetch = wrappedFetch;
    } catch (err) {
      console.warn('Failed to install fetch interceptor:', err);
    }
  }
}
