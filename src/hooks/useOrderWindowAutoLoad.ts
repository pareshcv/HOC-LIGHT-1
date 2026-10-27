import { useEffect, useRef } from 'react';

/**
 * Trigger an older-history page when the document scroll approaches its end.
 * The callback ref avoids reinstalling a passive scroll listener on every render.
 */
export function useOrderWindowAutoLoad(loadOlder: () => void, enabled: boolean): void {
  const loadOlderRef = useRef(loadOlder);
  const loadingRef = useRef(false);
  loadOlderRef.current = loadOlder;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const checkPosition = () => {
      const documentHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body?.scrollHeight || 0
      );
      if (window.innerHeight + window.scrollY >= documentHeight - 700) {
        if (loadingRef.current) return;
        loadingRef.current = true;
        Promise.resolve(loadOlderRef.current())
          .catch(() => {})
          .finally(() => { loadingRef.current = false; });
      }
    };

    window.addEventListener('scroll', checkPosition, { passive: true });
    checkPosition();
    return () => window.removeEventListener('scroll', checkPosition);
  }, [enabled]);
}
