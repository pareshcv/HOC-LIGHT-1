import { useEffect, useRef } from 'react';

type OlderOrderPageLoader = () => Promise<boolean | null | void>;

let loadButtonSequence = 0;

/**
 * Load a 50-record cursor page near the end of the page and expose an explicit
 * control so touch users can continue when scroll events do not reach the edge.
 */
export function useOrderWindowAutoLoad(
  loadOlder: OlderOrderPageLoader,
  enabled: boolean,
  buttonLabel = 'Load more records'
): void {
  const loaderRef = useRef(loadOlder);
  const loadingRef = useRef(false);
  const moreRef = useRef(enabled);
  const labelRef = useRef(buttonLabel);
  loaderRef.current = loadOlder;
  moreRef.current = enabled;
  labelRef.current = buttonLabel;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const buttonId = `order-window-load-more-${++loadButtonSequence}`;
    let button: HTMLButtonElement | null = null;
    let container: HTMLDivElement | null = document.getElementById('order-window-load-more-controls') as HTMLDivElement | null;
    if (!container) {
      container = document.createElement('div');
      container.id = 'order-window-load-more-controls';
      Object.assign(container.style, {
        position: 'fixed', right: '16px', bottom: 'calc(128px + env(safe-area-inset-bottom, 0px))',
        zIndex: '10000', display: 'flex', flexDirection: 'column', alignItems: 'flex-end',
        gap: '8px', maxWidth: 'calc(100vw - 32px)'
      });
      document.body.appendChild(container);
    }
    button = document.createElement('button');
    button.id = buttonId;
    button.type = 'button';
    button.setAttribute('aria-label', labelRef.current);
    Object.assign(button.style, {
      border: '1px solid #d97706', borderRadius: '9999px', padding: '10px 16px',
      background: '#0f172a', color: '#fbbf24', font: '700 14px system-ui, sans-serif',
      boxShadow: '0 4px 14px rgba(15, 23, 42, .25)', cursor: 'pointer',
      touchAction: 'manipulation'
    });
    button.textContent = labelRef.current;
    container.appendChild(button);

    const loadNext = async () => {
      if (cancelled || loadingRef.current || !moreRef.current) return;
      loadingRef.current = true;
      if (button) {
        button.disabled = true;
        button.textContent = 'Loading…';
      }
      try {
        const hasMore = await loaderRef.current();
        if (hasMore === false) {
          moreRef.current = false;
          button?.remove();
        } else if (button) {
          button.disabled = false;
          button.textContent = labelRef.current;
        }
      } finally {
        loadingRef.current = false;
      }
    };
    button.addEventListener('click', loadNext);
    const maybeLoadNext = async () => {
      if (cancelled || loadingRef.current || !moreRef.current) return;
      const remaining = document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
      if (remaining > 500) return;
      loadingRef.current = true;
      try {
        const hasMore = await loaderRef.current();
        if (hasMore === false) {
          moreRef.current = false;
          button?.remove();
        }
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
      button?.removeEventListener('click', loadNext);
      button?.remove();
      if (container && container.childElementCount === 0) container.remove();
    };
  }, [enabled]);
}
