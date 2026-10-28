/**
 * Compatibility shim for dashboards that still declare an older-history loader.
 * Operational queues load their complete active set up front. Older history is
 * available through explicit search/history actions, never from scroll events.
 */
export function useOrderWindowAutoLoad(_loadOlder: () => Promise<void> | void, _enabled: boolean): void {
  // Intentionally disabled: scrolling must not start background network loads.
}
