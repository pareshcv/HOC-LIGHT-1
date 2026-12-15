import { safeLocalStorage } from './safeStorage';

/** Coalesce updates per key and keep serialization off the immediate render path. */
export function deferCatalogueStorageWrite(key: string, value: unknown): () => void {
  let cancelled = false;
  const write = () => {
    if (cancelled) return;
    try {
      const serialized = JSON.stringify(value);
      if (serialized !== undefined && safeLocalStorage.getItem(key) !== serialized) {
        safeLocalStorage.setItem(key, serialized);
      }
    } catch {
      // Browser storage is optional. The API remains the source of truth.
    }
  };
  const idleWindow = window as Window & {
    requestIdleCallback?: (callback: () => void, options: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (idleWindow.requestIdleCallback && idleWindow.cancelIdleCallback) {
    const id = idleWindow.requestIdleCallback(write, { timeout: 1500 });
    return () => { cancelled = true; idleWindow.cancelIdleCallback?.(id); };
  }
  const id = window.setTimeout(write, 0);
  return () => { cancelled = true; window.clearTimeout(id); };
}
