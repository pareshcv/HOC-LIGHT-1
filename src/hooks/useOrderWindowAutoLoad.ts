import { useEffect, useRef } from 'react';

/**
 * Load older order-history pages near the end of either the document or an
 * independently scrolling dashboard panel (common in installed mobile PWAs).
 */
export function useOrderWindowAutoLoad(loadOlder: () => Promise<void> | void, enabled: boolean): void {
  const loadOlderRef = useRef(loadOlder);
  const loadingRef = useRef(false);
  const enabledRef = useRef(enabled);
  const lastScrollContainerRef = useRef<HTMLElement | null>(null);
  loadOlderRef.current = loadOlder;
  enabledRef.current = enabled;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') return;

    const requestOlder = () => {
      if (!enabledRef.current || loadingRef.current) return;
      loadingRef.current = true;
      Promise.resolve(loadOlderRef.current())
        .catch(() => {})
        .finally(() => {
          loadingRef.current = false;
          // If the appended page still does not fill the viewport/panel, keep
          // paging until there is room to scroll or the API reports no more.
          window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
            const container = lastScrollContainerRef.current;
            if (container && container.isConnected) checkContainerPosition(container);
            else checkDocumentPosition();
          }));
        });
    };

    const isNearEnd = (element: HTMLElement) =>
      element.scrollHeight - element.scrollTop - element.clientHeight <= 700;

    const checkContainerPosition = (container: HTMLElement) => {
      if (container.scrollHeight > container.clientHeight + 8 && isNearEnd(container)) requestOlder();
    };

    const checkDocumentPosition = () => {
      const documentHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body?.scrollHeight || 0
      );
      if (window.innerHeight + window.scrollY >= documentHeight - 700) requestOlder();
    };

    const onDocumentScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLElement && target !== document.documentElement && target !== document.body) {
        lastScrollContainerRef.current = target;
        checkContainerPosition(target);
        return;
      }
      checkDocumentPosition();
    };

    const onWindowScroll = () => checkDocumentPosition();
    document.addEventListener('scroll', onDocumentScroll, { capture: true, passive: true });
    window.addEventListener('scroll', onWindowScroll, { passive: true });
    window.addEventListener('resize', onWindowScroll, { passive: true });
    checkDocumentPosition();
    return () => {
      document.removeEventListener('scroll', onDocumentScroll, true);
      window.removeEventListener('scroll', onWindowScroll);
      window.removeEventListener('resize', onWindowScroll);
    };
  }, [enabled]);
}
