import { useEffect, useRef } from 'react';

type OlderOrderPageLoader = () => Promise<boolean | null | void>;

/**
 * Load one 50-record cursor page when the user scrolls near the end of a
 * dashboard. A completed request waits for the next scroll gesture, so large
 * queues are never drained into memory in the background.
 */
export function useOrderWindowAutoLoad(loadOlder: OlderOrderPageLoader, enabled: boolean): void {
  const loaderRef = useRef(loadOlder);
  const loadingRef = useRef(false);
  const moreRef = useRef(enabled);
  loaderRef.current = loadOlder;
  moreRef.current = enabled;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const maybeLoadNext = async () => {
      if (cancelled || loadingRef.current || !moreRef.current) return;
      const remaining = document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
      if (remaining > 500) return;
      loadingRef.current = true;
      try {
        const hasMore = await loaderRef.current();
        if (hasMore === false) moreRef.current = false;
      } finally {
        loadingRef.current = false;
      }
    };
    window.addEventListener('scroll', maybeLoadNext, { passive: true });
    window.addEventListener('resize', maybeLoadNext, { passive: true });
    void maybeLoadNext();
    return () => {
      cancelled = true;
      window.removeEventListener('scroll', maybeLoadNext);
      window.removeEventListener('resize', maybeLoadNext);
    };
  }, [enabled]);
}
