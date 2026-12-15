/**
 * Create a request-local JSON snapshot, cloning each top-level collection on
 * first access. Untouched collections never need to be copied for a read.
 * Assignment, deletion, enumeration and JSON serialization retain normal
 * object behavior. Snapshot sources must remain private to the cache.
 */
export function createIsolatedSnapshotView<T extends object>(source: T): T {
  const view = {} as T;
  for (const key of Object.keys(source) as Array<keyof T>) {
    const original = source[key];
    const materialize = (value: T[typeof key]) => {
      Object.defineProperty(view, key, {
        value, writable: true, enumerable: true, configurable: true
      });
      return value;
    };
    Object.defineProperty(view, key, {
      enumerable: true,
      configurable: true,
      get: () => materialize(original !== null && typeof original === 'object' ? structuredClone(original) : original),
      set: value => { materialize(value); }
    });
  }
  return view;
}
