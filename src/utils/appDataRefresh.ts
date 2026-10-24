const DATA_REVISION_EVENT = 'hoc-database-revision';
const MANUAL_REFRESH_EVENT = 'hoc-manual-app-refresh';

type RefreshCallback = (event?: Event) => void;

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
