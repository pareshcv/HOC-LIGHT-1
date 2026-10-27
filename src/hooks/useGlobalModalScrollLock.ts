import { useEffect } from 'react';
import { lockBodyScroll } from './useBodyScrollLock';

const MODAL_OVERLAY_SELECTOR = '.fixed, [role="dialog"], [role="alertdialog"], [aria-modal="true"]';

/**
 * Lock the document whenever any visible app modal is mounted. This central
 * guard covers dashboard dialogs and popup sheets, including ones that do not
 * call the scroll-lock hook directly.
 */
export function useGlobalModalScrollLock(): void {
  useEffect(() => {
    let releaseLock: (() => void) | null = null;

    const hasVisibleModal = () => {
      const overlays = document.querySelectorAll<HTMLElement>(MODAL_OVERLAY_SELECTOR);
      return Array.from(overlays).some(overlay => {
        if (overlay.hidden || overlay.getAttribute('aria-hidden') === 'true') return false;
        const style = window.getComputedStyle(overlay);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        const rect = overlay.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        if (overlay.matches('.fixed.inset-0, [role="dialog"], [role="alertdialog"], [aria-modal="true"]')) return true;

        // Full-screen shades and large fixed popup panels may not declare dialog semantics.
        const viewportArea = Math.max(1, window.innerWidth * window.innerHeight);
        const overlayArea = rect.width * rect.height;
        return overlayArea >= viewportArea * 0.12 && Number.parseInt(style.zIndex, 10) >= 40;
      });
    };

    const syncLock = () => {
      const shouldLock = hasVisibleModal();
      if (shouldLock && !releaseLock) {
        releaseLock = lockBodyScroll();
      } else if (!shouldLock && releaseLock) {
        releaseLock();
        releaseLock = null;
      }
    };

    const observer = new MutationObserver(syncLock);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'role', 'aria-modal', 'aria-hidden', 'hidden']
    });
    syncLock();

    return () => {
      observer.disconnect();
      releaseLock?.();
      releaseLock = null;
    };
  }, []);
}
