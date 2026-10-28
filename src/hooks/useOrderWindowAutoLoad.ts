import { useEffect, useRef } from 'react';

type OlderOrderPageLoader = () => Promise<boolean | void>;

/**
 * Continue fetching cursor pages in the background after the initial order
 * window is shown. This keeps the full queue available without tying data
 * loading to scroll position, which was unreliable on mobile and left counts
 * larger than the records rendered on screen.
 */
export function useOrderWindowAutoLoad(loadOlder: OlderOrderPageLoader, enabled: boolean): void {
  const loaderRef = useRef(loadOlder);
  loaderRef.current = loadOlder;

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    const loadRemainingPages = async () => {
      while (!cancelled) {
        const hasMore = await loaderRef.current();
        if (hasMore !== true) return;
        // Give React time to publish the new cursor/loading state before the
        // next callback reads it, and keep requests from hammering the API.
        await new Promise<void>(resolve => window.setTimeout(resolve, 200));
      }
    };

    void loadRemainingPages();
    return () => { cancelled = true; };
  }, [enabled]);
}
