const DATA_REVISION_EVENT = 'hoc-database-revision';
const MANUAL_REFRESH_EVENT = 'hoc-manual-app-refresh';

type RefreshCallback = (event?: Event) => void;
type BackgroundRefreshCallback = () => void | Promise<void>;
type BackgroundRefreshTask = {
  callback: BackgroundRefreshCallback;
  intervalMs: number;
  lastRunAt: number;
  inFlight: boolean;
};

const backgroundRefreshTasks = new Set<BackgroundRefreshTask>();
let backgroundRefreshTimer: number | null = null;
let backgroundRefreshListenersInstalled = false;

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
  backgroundRefreshTasks.forEach(task => { task.lastRunAt = now; });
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

function installBackgroundRefreshListeners(): void {
  if (backgroundRefreshListenersInstalled || typeof window === 'undefined' || typeof document === 'undefined') return;
  backgroundRefreshListenersInstalled = true;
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
  intervalMs = 30000
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  installBackgroundRefreshListeners();
  const task: BackgroundRefreshTask = {
    callback,
    intervalMs: Math.max(5000, intervalMs),
    lastRunAt: Date.now(),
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
}

export function publishDatabaseRevision(revision: number): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(DATA_REVISION_EVENT, { detail: { revision } }));
}

export function onManualAppRefresh(callback: RefreshCallback): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(MANUAL_REFRESH_EVENT, callback as EventListener);
  return () => window.removeEventListener(MANUAL_REFRESH_EVENT, callback as EventListener);
}

export function onAppDataRefresh(callback: RefreshCallback): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(DATA_REVISION_EVENT, callback as EventListener);
  window.addEventListener(MANUAL_REFRESH_EVENT, callback as EventListener);
  return () => {
    window.removeEventListener(DATA_REVISION_EVENT, callback as EventListener);
    window.removeEventListener(MANUAL_REFRESH_EVENT, callback as EventListener);
  };
}
