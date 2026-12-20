type DashboardApiCacheEntry = {
  url: string;
  scope: string;
  body: string;
  status: number;
  statusText: string;
  headers: Array<[string, string]>;
  requestHeaders: Array<[string, string]>;
  credentials: RequestCredentials;
  updatedAt: number;
  freshUntil: number;
  lastUsedAt: number;
  inFlight?: Promise<void>;
  domains: string[];
  invalidated?: boolean;
};

const CACHE_TTL_MS = 30_000;
const PERSISTENT_CACHE_STORAGE_KEY = 'hoc_dashboard_api_cache_v1';
const PERSISTENT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_PERSISTENT_CACHE_CHARS = 1_700_000;
const ACTIVE_WINDOW_MS = 90_000;
const MAX_CACHE_ENTRIES = 300;
const MAX_RESPONSE_CHARS = 2_000_000;
const apiCache = new Map<string, DashboardApiCacheEntry>();
let persistentCacheScope = '';
const pendingInitialFetches = new Map<string, Promise<Response>>();
let cacheInstalled = false;
let nativeFetch: typeof window.fetch;
let refreshEventTimer: number | null = null;
let persistTimer: number | null = null;

function readStorage(key: string): string {
  try { return localStorage.getItem(key) || sessionStorage.getItem(key) || ''; } catch { return ''; }
}

function hashText(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function getUserCacheScope(headers: Headers): string {
  const profileKeys = ['hoc_admin_user', 'hoc_member_user', 'hoc_rep_user', 'hoc_customer_user'];
  let identity = '';
  for (const key of profileKeys) {
    const raw = readStorage(key);
    if (!raw) continue;
    try {
      const user = JSON.parse(raw);
      const id = user?.id || user?.memberId || user?.mobile;
      if (id) {
        identity = String(readStorage('hoc_member_role') || user?.role || key);
        identity += ':' + String(id);
        break;
      }
    } catch {}
  }
  const token = headers.get('Authorization') || headers.get('x-auth-token')
    || readStorage('hoc_admin_token') || readStorage('hoc_member_token')
    || readStorage('hoc_rep_token') || readStorage('hoc_customer_token');
  const device = headers.get('x-hoc-device-id') || readStorage('hoc_device_id');
  return (identity || 'anonymous') + ':session:' + hashText(token) + ':device:' + hashText(device);
}

function buildResponse(entry: DashboardApiCacheEntry): Response {
  const headers = new Headers(entry.headers);
  const body = entry.status === 204 || entry.status === 304 ? null : entry.body;
  return new Response(body, { status: entry.status, statusText: entry.statusText, headers });
}

function cacheDomainsForPath(pathname: string): string[] {
  const path = pathname.toLowerCase();
  if (/\/(orders?|order-)/.test(path)) return ['orders', 'operations', 'accounting', 'notifications'];
  if (/\/(enquiries|inquiries|enquiry|inquiry)(\/|$|-)/.test(path)) return ['enquiries', 'notifications'];
  if (/\/crm\//.test(path)) return ['crm', 'notifications'];
  if (/\/customers?(\/|$|-)/.test(path)) return ['crm', 'orders', 'notifications'];
  if (/\/notifications?(\/|$)/.test(path)) return ['notifications'];
  if (/\/(products?|catalogue|categories|brochure|wishlist)(\/|$|-)/.test(path)) return ['catalogue'];
  if (/\/(stock|inventory|mounting-pcb|production|packing|dispatch)(\/|$|-)/.test(path)) return ['operations', 'orders'];
  if (/\/(settings?|users?|members)(\/|$|-)/.test(path)) return ['settings'];
  return ['global'];
}

function cacheDomainsForUrl(value: string): string[] {
  try { return cacheDomainsForPath(new URL(value, window.location.origin).pathname); }
  catch { return ['global']; }
}

function mutationDomainsForUrl(value: string): string[] {
  return cacheDomainsForUrl(value);
}

function domainsOverlap(entryDomains: string[], changedDomains: string[]): boolean {
  return entryDomains.includes('global') || changedDomains.includes('global')
    || entryDomains.some(domain => changedDomains.includes(domain));
}

function notifyDashboardDataChanged(): void {
  if (refreshEventTimer !== null) return;
  refreshEventTimer = window.setTimeout(() => {
    refreshEventTimer = null;
    window.dispatchEvent(new Event('hoc-manual-app-refresh'));
  }, 150);
}

function trimApiCache(): void {
  if (apiCache.size <= MAX_CACHE_ENTRIES) return;
  const oldest = Array.from(apiCache.entries()).sort((a, b) => a[1].lastUsedAt - b[1].lastUsedAt);
  for (const [key] of oldest.slice(0, apiCache.size - MAX_CACHE_ENTRIES)) apiCache.delete(key);
}

function persistedHeaders(headers: Array<[string, string]>): Array<[string, string]> {
  return headers.filter(([name]) => ['content-type', 'etag', 'last-modified'].includes(name.toLowerCase()));
}

function writePersistentApiCache(): void {
  try {
    const now = Date.now();
    const entries = Array.from(apiCache.entries())
      .filter(([, entry]) => entry.scope === persistentCacheScope && now - entry.updatedAt < PERSISTENT_CACHE_TTL_MS)
      .sort((a, b) => b[1].lastUsedAt - a[1].lastUsedAt)
      .map(([key, entry]) => [key, {
        url: entry.url, scope: entry.scope, body: entry.body, status: entry.status,
        statusText: entry.statusText, headers: persistedHeaders(entry.headers),
        updatedAt: entry.updatedAt, lastUsedAt: entry.lastUsedAt
      }]);
    let payload = JSON.stringify({ scope: persistentCacheScope, entries });
    while (payload.length > MAX_PERSISTENT_CACHE_CHARS && entries.length > 0) {
      entries.pop();
      payload = JSON.stringify({ scope: persistentCacheScope, entries });
    }
    if (persistentCacheScope && entries.length) localStorage.setItem(PERSISTENT_CACHE_STORAGE_KEY, payload);
    else localStorage.removeItem(PERSISTENT_CACHE_STORAGE_KEY);
  } catch {
    // Storage is optional; keep the in-memory dashboard cache available.
  }
}

// Cache persistence is optional. Debounce the whole-session serialization so
// network response handling across every dashboard does not synchronously
// stringify and write up to 1.7 MB to localStorage for each API response.
function persistApiCache(): void {
  if (persistTimer !== null || typeof window === 'undefined') return;
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    writePersistentApiCache();
  }, 300);
}

function restorePersistentCache(): void {
  try {
    const raw = localStorage.getItem(PERSISTENT_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const scope = getUserCacheScope(new Headers());
    const now = Date.now();
    if (!scope || parsed?.scope !== scope || !Array.isArray(parsed?.entries)) {
      localStorage.removeItem(PERSISTENT_CACHE_STORAGE_KEY);
      return;
    }
    persistentCacheScope = scope;
    for (const item of parsed.entries) {
      if (!item || item.scope !== scope || typeof item.url !== 'string' || typeof item.body !== 'string'
        || now - Number(item.updatedAt) >= PERSISTENT_CACHE_TTL_MS || item.body.length > MAX_RESPONSE_CHARS) continue;
      const key = scope + '|' + item.url;
      apiCache.set(key, {
        url: item.url, scope, body: item.body, status: Number(item.status) || 200,
        statusText: String(item.statusText || 'OK'),
        headers: Array.isArray(item.headers) ? persistedHeaders(item.headers) : [['content-type', 'application/json']],
        requestHeaders: [], credentials: 'same-origin', updatedAt: Number(item.updatedAt),
        freshUntil: 0, lastUsedAt: now - ACTIVE_WINDOW_MS - 1, domains: cacheDomainsForUrl(item.url)
      });
    }
    trimApiCache();
  } catch {
    try { localStorage.removeItem(PERSISTENT_CACHE_STORAGE_KEY); } catch {}
  }
}

function hasDashboardRows(body: string): boolean {
  try {
    const payload = JSON.parse(body);
    if (Array.isArray(payload)) return payload.length > 0;
    if (!payload || typeof payload !== 'object') return false;
    return ['orders', 'records', 'customers', 'enquiries', 'items', 'auditLogs', 'logs']
      .some(key => Array.isArray((payload as Record<string, unknown>)[key]) && ((payload as Record<string, unknown>)[key] as unknown[]).length > 0);
  } catch {
    return false;
  }
}

function isEmptyDashboardCollection(body: string): boolean {
  try {
    const payload = JSON.parse(body);
    if (Array.isArray(payload)) return payload.length === 0;
    if (!payload || typeof payload !== 'object') return false;
    const record = payload as Record<string, unknown>;
    const keys = ['orders', 'records', 'customers', 'enquiries', 'items', 'auditLogs', 'logs'];
    const lists = keys.map(key => record[key]).filter(Array.isArray) as unknown[][];
    if (!lists.length || lists.some(list => list.length > 0)) return false;
    const totals = [record.totalMatches, record.totalCount, record.total, ...Object.values((record.factoryOrderCounts && typeof record.factoryOrderCounts === 'object') ? record.factoryOrderCounts as Record<string, unknown> : {})]
      .filter(value => typeof value === 'number' && Number.isFinite(value)) as number[];
    return totals.length === 0 || totals.every(total => total === 0);
  } catch {
    return false;
  }
}

async function storeResponse(key: string, url: string, scope: string, requestHeaders: Headers, credentials: RequestCredentials, response: Response, previous?: DashboardApiCacheEntry): Promise<boolean> {
  if (!response.ok || response.status === 204 || response.status === 304) return false;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) return false;
  let body = '';
  try { body = await response.clone().text(); } catch { return false; }
  if (!body || body.length > MAX_RESPONSE_CHARS) return false;
  if (previous && !previous.invalidated && hasDashboardRows(previous.body) && isEmptyDashboardCollection(body)) {
    // Keep the last useful dashboard snapshot when a transient successful response is empty.
    // Successful mutations already invalidate the relevant GET entries before a true empty state is read.
    previous.freshUntil = Date.now() + CACHE_TTL_MS;
    previous.lastUsedAt = Date.now();
    return false;
  }
  const changed = Boolean(previous && previous.body !== body);
  const now = Date.now();
  if (persistentCacheScope && persistentCacheScope !== scope) apiCache.clear();
  persistentCacheScope = scope;
  apiCache.set(key, {
    url,
    scope,
    body,
    status: response.status,
    statusText: response.statusText,
    headers: Array.from(response.headers.entries()),
    requestHeaders: Array.from(requestHeaders.entries()),
    credentials,
    updatedAt: now,
    freshUntil: now + CACHE_TTL_MS,
    lastUsedAt: now,
    domains: cacheDomainsForUrl(url),
    invalidated: false
  });
  trimApiCache();
  persistApiCache();
  return changed;
}

async function refreshEntry(key: string, entry: DashboardApiCacheEntry): Promise<void> {
  if (!nativeFetch || entry.inFlight) return entry.inFlight;
  const headers = new Headers(entry.requestHeaders);
  if (!headers.has('Authorization')) {
    const token = readStorage('hoc_admin_token') || readStorage('hoc_member_token') || readStorage('member_token')
      || readStorage('hoc_rep_token') || readStorage('hoc_customer_token');
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }
  const deviceId = readStorage('hoc_device_id');
  if (deviceId && !headers.has('x-hoc-device-id')) headers.set('x-hoc-device-id', deviceId);
  const refresh = (async () => {
    try {
      const response = await nativeFetch(entry.url, {
        method: 'GET',
        headers,
        credentials: entry.credentials,
        cache: 'no-store'
      });
      const changed = await storeResponse(key, entry.url, entry.scope, headers, entry.credentials, response, entry);
      if (changed) notifyDashboardDataChanged();
    } catch {
      // Keep the last successful dashboard snapshot visible during network outages.
    } finally {
      const current = apiCache.get(key);
      if (current) current.inFlight = undefined;
      persistApiCache();
    }
  })();
  entry.inFlight = refresh;
  return refresh;
}

function refreshActiveEntries(force = false, domains?: string[]): void {
  if (document.visibilityState === 'hidden') return;
  const now = Date.now();
  for (const [key, entry] of apiCache) {
    if (domains && !domainsOverlap(entry.domains, domains)) continue;
    if (now - entry.lastUsedAt > ACTIVE_WINDOW_MS || entry.inFlight) continue;
    if (force || now >= entry.freshUntil) void refreshEntry(key, entry);
  }
}

function invalidateCurrentSessionCache(domains: string[] = ['global']): void {
  const changedDomains = domains.length ? domains : ['global'];
  const now = Date.now();
  for (const entry of apiCache.values()) {
    if (now - entry.lastUsedAt <= ACTIVE_WINDOW_MS && domainsOverlap(entry.domains, changedDomains)) {
      entry.freshUntil = 0;
      entry.invalidated = true;
    }
  }
  if (persistentCacheScope) persistApiCache();
  notifyDashboardDataChanged();
  window.setTimeout(() => refreshActiveEntries(true, changedDomains), 250);
}

function requestInfo(input: RequestInfo | URL, init: RequestInit) {
  const request = typeof Request !== 'undefined' && input instanceof Request ? input : null;
  const rawUrl = request ? request.url : input instanceof URL ? input.toString() : String(input);
  const method = String(init.method || request?.method || 'GET').toUpperCase();
  const headers = new Headers(request?.headers);
  new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  const credentials = init.credentials || request?.credentials || 'same-origin';
  const hasAbortSignal = Boolean(init.signal || request?.signal);
  const explicitNoStore = init.cache === 'no-store' || request?.cache === 'no-store'
    || /\bno-store\b/i.test(headers.get('Cache-Control') || '');
  return { rawUrl, method, headers, credentials, hasAbortSignal, explicitNoStore };
}

/**
 * A session-scoped stale-while-revalidate cache for JSON dashboard GETs.
 * Successful snapshots persist for six hours; screens paint them immediately and refresh in the background.
 */
export function installDashboardApiCache(): void {
  if (cacheInstalled || typeof window === 'undefined' || typeof fetch === 'undefined') return;
  cacheInstalled = true;
  nativeFetch = window.fetch.bind(window);
  persistentCacheScope = getUserCacheScope(new Headers());
  restorePersistentCache();

  const cachedFetch = (async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const info = requestInfo(input, init);
    let url: URL;
    try { url = new URL(info.rawUrl, window.location.origin); } catch { return nativeFetch(input, init); }
    const isSameOriginApi = url.origin === window.location.origin
      && (url.pathname === '/api' || url.pathname.startsWith('/api/'));
    const cacheable = isSameOriginApi && info.method === 'GET' && !info.explicitNoStore
      && !url.pathname.startsWith('/api/events/')
      // These reads drive recipient-specific blocking/review decisions. A stale
      // Notification Center snapshot must never hide an order-change blocker.
      && !/^\/api\/admin\/alerts(?:\/|$)/.test(url.pathname)
      && !/^\/api\/notifications(?:\/|$)/.test(url.pathname)
      && !url.pathname.startsWith('/api/auth/');
    if (!cacheable) {
      const response = await nativeFetch(input, init);
      const isSuggestionWrite = url.pathname === '/api/crm/order-item-suggestions';
      const isAlertAcknowledgement = /^\/api\/admin\/alerts\/[^/]+\/acknowledge$/.test(url.pathname);
      if (isSameOriginApi && info.method !== 'GET' && response.ok && !url.pathname.startsWith('/api/auth/')
        && !isSuggestionWrite && !isAlertAcknowledgement) {
        invalidateCurrentSessionCache(mutationDomainsForUrl(url.pathname));
      }
      return response;
    }

    const scope = getUserCacheScope(info.headers);
    const key = scope + '|' + url.toString();
    const existing = apiCache.get(key);
    if (existing) {
      existing.lastUsedAt = Date.now();
      if (Date.now() >= existing.freshUntil) void refreshEntry(key, existing);
      return buildResponse(existing);
    }

    const pending = pendingInitialFetches.get(key);
    if (pending) return (await pending).clone();

    const requestPromise = (async () => {
      const response = await nativeFetch(input, init);
      await storeResponse(key, url.toString(), scope, info.headers, info.credentials, response);
      return response;
    })();
    pendingInitialFetches.set(key, requestPromise);
    try { return await requestPromise; }
    finally { pendingInitialFetches.delete(key); }
  }) as typeof window.fetch;

  try {
    Object.defineProperty(window, 'fetch', {
      value: cachedFetch,
      writable: true,
      configurable: true,
      enumerable: true
    });
  } catch {
    try {
      window.fetch = cachedFetch;
    } catch (err) {
      console.warn('[dashboardApiCache] Failed to patch window.fetch:', err);
    }
  }

  window.addEventListener('hoc-database-revision', (event: Event) => {
    const detail = (event as CustomEvent<{ domains?: unknown }>).detail;
    const domains = Array.isArray(detail?.domains) ? detail.domains.filter((domain): domain is string => typeof domain === 'string') : ['global'];
    invalidateCurrentSessionCache(domains);
  });
  // The cache TTL and staff dashboard fallback refresh are both 30 seconds.
  // Scanning the full cache every five seconds adds work without fresher data.
  window.setInterval(() => refreshActiveEntries(), 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshActiveEntries();
  });
}
