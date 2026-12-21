import { getStaffAuthHeaders } from './privateMedia';

const DATA_REVISION_EVENT = 'hoc-database-revision';
const MANUAL_REFRESH_EVENT = 'hoc-manual-app-refresh';

type RefreshCallback = (event?: Event) => void;
type RefreshDomain = 'orders' | 'enquiries' | 'crm' | 'notifications' | 'catalogue' | 'operations' | 'settings' | 'global';
type BackgroundRefreshCallback = () => void | Promise<void>;
type BackgroundRefreshTask = {
  callback: BackgroundRefreshCallback;
  intervalMs: number;
  lastRunAt: number;
  lastExecutedAt: number;
  suppressWhenRevisionHealthy: boolean;
  inFlight: boolean;
};

const backgroundRefreshTasks = new Set<BackgroundRefreshTask>();
let backgroundRefreshTimer: number | null = null;
let backgroundRefreshListenersInstalled = false;
let refreshChannel: BroadcastChannel | null = null;
let revisionStreamStarted = false;
let revisionStreamLastMessageAt = 0;

// The server emits a heartbeat every 25 seconds. A silent stream must never
// suppress recovery polling indefinitely.
export function isRevisionStreamHealthy(): boolean {
  return revisionStreamLastMessageAt > 0 && Date.now() - revisionStreamLastMessageAt < 65000;
}
let revisionStreamAbort: AbortController | null = null;
let lastSeenDatabaseRevision = 0;
let lastSeenDatabaseRevisionAt = '';

function dispatchDatabaseRevision(detail: unknown, rebroadcast = false): void {
  const revision = Number((detail as { revision?: number } | null)?.revision);
  const revisionAt = String((detail as { lastModified?: string } | null)?.lastModified || '');
  if (Number.isFinite(revision)) {
    const serverRestarted = Boolean(revisionAt && lastSeenDatabaseRevisionAt && revisionAt > lastSeenDatabaseRevisionAt);
    if (!serverRestarted && revision <= lastSeenDatabaseRevision) return;
    lastSeenDatabaseRevision = revision;
    if (revisionAt) lastSeenDatabaseRevisionAt = revisionAt;
  }
  window.dispatchEvent(new CustomEvent(DATA_REVISION_EVENT, { detail }));
  if (rebroadcast) broadcastAcrossTabs(DATA_REVISION_EVENT, detail);
}

function scheduleBackgroundRefresh(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (backgroundRefreshTimer !== null) {
    window.clearTimeout(backgroundRefreshTimer);
    backgroundRefreshTimer = null;
  }
  if (document.visibilityState === 'hidden' || backgroundRefreshTasks.size === 0) return;
  const nextRunAt = Math.min(...Array.from(backgroundRefreshTasks, task => task.lastRunAt + task.intervalMs));
  backgroundRefreshTimer = window.setTimeout(
    () => runDueBackgroundRefreshes(),
    Math.max(250, nextRunAt - Date.now())
  );
}

function markBackgroundTasksFresh(): void {
  const now = Date.now();
  backgroundRefreshTasks.forEach(task => {
    if (!task.suppressWhenRevisionHealthy) task.lastRunAt = now;
  });
  scheduleBackgroundRefresh();
}

function runDueBackgroundRefreshes(force = false): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    scheduleBackgroundRefresh();
    return;
  }
  const now = Date.now();
  backgroundRefreshTasks.forEach(task => {
    if (task.inFlight || (!force && now < task.lastRunAt + task.intervalMs)) return;
    task.lastRunAt = now;
    if (!force && task.suppressWhenRevisionHealthy && isRevisionStreamHealthy()
      && now - task.lastExecutedAt < 120000) return;
    task.lastExecutedAt = now;
    task.inFlight = true;
    Promise.resolve()
      .then(task.callback)
      .catch(() => {
        // Keep stale cached data visible during transient background failures.
      })
      .finally(() => {
        task.inFlight = false;
        scheduleBackgroundRefresh();
      });
  });
  scheduleBackgroundRefresh();
}

function setupCrossTabRefresh(): void {
  if (typeof window === 'undefined') return;
  if (typeof BroadcastChannel !== 'undefined') {
    refreshChannel = new BroadcastChannel('hoc-app-data-refresh');
    refreshChannel.onmessage = event => {
      if (event.data?.type === DATA_REVISION_EVENT) {
        dispatchDatabaseRevision(event.data.detail);
      } else if (event.data?.type === MANUAL_REFRESH_EVENT) {
        window.dispatchEvent(new Event(MANUAL_REFRESH_EVENT));
      }
    };
    return;
  }
  window.addEventListener('storage', event => {
    if (event.key !== 'hoc-app-data-refresh' || !event.newValue) return;
    try {
      const message = JSON.parse(event.newValue);
      if (message.type === DATA_REVISION_EVENT) dispatchDatabaseRevision(message.detail);
      if (message.type === MANUAL_REFRESH_EVENT) window.dispatchEvent(new Event(MANUAL_REFRESH_EVENT));
    } catch {}
  });
}

function broadcastAcrossTabs(type: string, detail?: unknown): void {
  const message = { type, detail, nonce: Date.now() + Math.random() };
  if (refreshChannel) {
    try { refreshChannel.postMessage(message); return; } catch {}
  }
  try {
    localStorage.setItem('hoc-app-data-refresh', JSON.stringify(message));
    localStorage.removeItem('hoc-app-data-refresh');
  } catch {}
}

function startDatabaseRevisionStream(): void {
  if (revisionStreamStarted || typeof window === 'undefined' || typeof fetch === 'undefined') return;
  revisionStreamStarted = true;
  let stopped = false;
  let retryAttempt = 0;
  const connect = async () => {
    while (!stopped) {
      revisionStreamAbort = new AbortController();
      let connectedAt = 0;
      try {
        const response = await fetch('/api/events/database-revision', {
          headers: getStaffAuthHeaders(),
          credentials: 'same-origin',
          cache: 'no-store',
          signal: revisionStreamAbort.signal
        });
        if (!response.ok || !response.body) throw new Error('Database refresh stream unavailable');
        connectedAt = Date.now();
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!stopped) {
          const { value, done } = await reader.read();
          if (done) break;
          revisionStreamLastMessageAt = Date.now();
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const eventName = frame.split('\n').find(line => line.startsWith('event:'))?.slice(6).trim();
            const dataLine = frame.split('\n').find(line => line.startsWith('data:'));
            if (!dataLine) continue;
            if (eventName === 'session-revoked') {
              window.dispatchEvent(new Event('hoc:session-revoked'));
              continue;
            }
            if (eventName === 'account-permissions-changed') {
              try {
                const detail = JSON.parse(dataLine.slice(5).trim());
                window.dispatchEvent(new Event('hoc:account-permissions-changed'));
                window.dispatchEvent(new CustomEvent(DATA_REVISION_EVENT, { detail }));
              } catch {}
              continue;
            }
            if (eventName && eventName !== 'revision') continue;
            try {
              const detail = JSON.parse(dataLine.slice(5).trim());
              dispatchDatabaseRevision(detail, true);
            } catch {}
          }
        }
      } catch {
        if (stopped) return;
      }
      revisionStreamLastMessageAt = 0;
      if (!stopped) {
        retryAttempt = connectedAt && Date.now() - connectedAt >= 15000 ? 0 : retryAttempt + 1;
        const backoffMs = Math.min(30000, 1000 * (2 ** Math.min(retryAttempt, 5)));
        const jitteredMs = backoffMs * (0.75 + Math.random() * 0.5);
        await new Promise(resolve => window.setTimeout(resolve, jitteredMs));
      }
    }
  };
  window.addEventListener('beforeunload', () => {
    stopped = true;
    revisionStreamAbort?.abort();
    refreshChannel?.close();
  }, { once: true });
  void connect();
}

function installBackgroundRefreshListeners(): void {
  if (backgroundRefreshListenersInstalled || typeof window === 'undefined' || typeof document === 'undefined') return;
  backgroundRefreshListenersInstalled = true;
  setupCrossTabRefresh();
  startDatabaseRevisionStream();
  window.addEventListener(DATA_REVISION_EVENT, markBackgroundTasksFresh);
  window.addEventListener(MANUAL_REFRESH_EVENT, markBackgroundTasksFresh);
  window.addEventListener('focus', () => runDueBackgroundRefreshes());
  window.addEventListener('online', () => runDueBackgroundRefreshes(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && backgroundRefreshTimer !== null) {
      window.clearTimeout(backgroundRefreshTimer);
      backgroundRefreshTimer = null;
    } else if (document.visibilityState === 'visible') {
      runDueBackgroundRefreshes();
    }
  });
  window.addEventListener('pageshow', () => runDueBackgroundRefreshes());
}

export function registerBackgroundRefresh(
  callback: BackgroundRefreshCallback,
  intervalMs = 30000,
  options: { suppressWhenRevisionHealthy?: boolean } = {}
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  installBackgroundRefreshListeners();
  const task: BackgroundRefreshTask = {
    callback,
    intervalMs: Math.max(5000, intervalMs),
    lastRunAt: Date.now(),
    lastExecutedAt: Date.now(),
    suppressWhenRevisionHealthy: Boolean(options.suppressWhenRevisionHealthy),
    inFlight: false
  };
  backgroundRefreshTasks.add(task);
  scheduleBackgroundRefresh();
  return () => {
    backgroundRefreshTasks.delete(task);
    scheduleBackgroundRefresh();
  };
}

export function requestManualAppRefresh(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(MANUAL_REFRESH_EVENT));
  broadcastAcrossTabs(MANUAL_REFRESH_EVENT);
}

export function publishDatabaseRevision(revision: number, lastModified?: string): void {
  if (typeof window === 'undefined') return;
  const detail = { revision, ...(lastModified ? { lastModified } : {}) };
  dispatchDatabaseRevision(detail, true);
}

export function onManualAppRefresh(callback: RefreshCallback): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(MANUAL_REFRESH_EVENT, callback as EventListener);
  return () => window.removeEventListener(MANUAL_REFRESH_EVENT, callback as EventListener);
}

export function onAppDataRefresh(callback: RefreshCallback, interestedDomains?: RefreshDomain[]): () => void {
  if (typeof window === 'undefined') return () => {};
  let revisionTimer: number | undefined;
  const domains = interestedDomains ? new Set(interestedDomains) : null;
  const onRevision = (event: Event) => {
    const changed = (event as CustomEvent<{ domains?: string[] }>).detail?.domains;
    if (domains && Array.isArray(changed) && !changed.includes('global') && !changed.some(domain => domains.has(domain as RefreshDomain))) return;
    if (revisionTimer !== undefined) return;
    revisionTimer = window.setTimeout(() => {
      revisionTimer = undefined;
      callback(event);
    }, 100);
  };
  const onManual = (event: Event) => {
    if (revisionTimer !== undefined) window.clearTimeout(revisionTimer);
    revisionTimer = undefined;
    callback(event);
  };
  window.addEventListener(DATA_REVISION_EVENT, onRevision);
  window.addEventListener(MANUAL_REFRESH_EVENT, onManual);
  return () => {
    if (revisionTimer !== undefined) window.clearTimeout(revisionTimer);
    window.removeEventListener(DATA_REVISION_EVENT, onRevision);
    window.removeEventListener(MANUAL_REFRESH_EVENT, onManual);
  };
}
