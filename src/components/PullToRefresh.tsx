import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  children: React.ReactNode;
}

const REFRESH_THRESHOLD = 76;
const MAX_PULL_DISTANCE = 132;
const REFRESH_ANIMATION_MS = 700;

/** App-wide mobile pull-to-refresh with a small pull indicator and branded reload screen. */
export const PullToRefresh: React.FC<PullToRefreshProps> = ({ children }) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef<number | null>(null);
  const pullDistanceRef = useRef(0);
  const pullClaimedRef = useRef(false);
  const refreshingRef = useRef(false);
  const lastRefreshAtRef = useRef(0);
  const reloadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const canStartAtTop = (target: EventTarget | null) => {
      const pageScroller = document.scrollingElement;
      if ((pageScroller?.scrollTop || window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) > 2) return false;

      let element = target instanceof Element ? target : null;
      while (element && element !== document.documentElement) {
        if (element.matches('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="alertdialog"], [aria-modal="true"], .fixed')) return false;
        const style = window.getComputedStyle(element);
        const scrollable = /(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 2;
        if (scrollable && element.scrollTop > 2) return false;
        element = element.parentElement;
      }
      return true;
    };

    const resetPull = () => {
      startYRef.current = null;
      pullDistanceRef.current = 0;
      pullClaimedRef.current = false;
      setPullDistance(0);
    };

    const onTouchStart = (event: TouchEvent) => {
      pullClaimedRef.current = false;
      pullDistanceRef.current = 0;
      if (refreshingRef.current || event.touches.length !== 1 || !canStartAtTop(event.target)) {
        startYRef.current = null;
        setPullDistance(0);
        return;
      }
      startYRef.current = event.touches[0].clientY;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (startYRef.current === null || event.touches.length !== 1 || refreshingRef.current) return;
      const distance = event.touches[0].clientY - startYRef.current;
      if (distance < 0) {
        resetPull();
        return;
      }
      if (!canStartAtTop(event.target)) {
        resetPull();
        return;
      }

      const boundedDistance = Math.min(distance, MAX_PULL_DISTANCE);
      pullDistanceRef.current = boundedDistance;
      setPullDistance(boundedDistance);
      if (distance >= 12) {
        pullClaimedRef.current = true;
        // Keep the gesture in the app so Chrome does not replace it with its native refresh UI.
        event.preventDefault();
      }
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (event.changedTouches.length !== 1) {
        resetPull();
        return;
      }
      const distance = pullDistanceRef.current;
      const shouldRefresh = pullClaimedRef.current && distance >= REFRESH_THRESHOLD &&
        Date.now() - lastRefreshAtRef.current >= 2500;
      startYRef.current = null;
      pullClaimedRef.current = false;

      if (!shouldRefresh) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }

      refreshingRef.current = true;
      lastRefreshAtRef.current = Date.now();
      setPullDistance(0);
      setRefreshing(true);
      reloadTimerRef.current = window.setTimeout(() => window.location.reload(), REFRESH_ANIMATION_MS);
    };

    const onTouchCancel = () => resetPull();

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
    document.addEventListener('touchcancel', onTouchCancel, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', onTouchCancel);
      if (reloadTimerRef.current !== null) window.clearTimeout(reloadTimerRef.current);
    };
  }, []);

  const indicatorOpacity = Math.min(1, pullDistance / 24);
  const indicatorOffset = Math.min(72, pullDistance * 0.56);
  const showPullIndicator = pullDistance > 8 && !refreshing;

  return (
    <>
      {children}
      {typeof document !== 'undefined' && createPortal(
        <>
          {showPullIndicator && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed left-1/2 top-[calc(env(safe-area-inset-top)+8px)] z-[11000] grid h-11 w-11 place-items-center rounded-full bg-slate-950 text-white shadow-xl"
              style={{
                opacity: indicatorOpacity,
                transform: `translate(-50%, ${indicatorOffset}px) rotate(${Math.min(240, pullDistance * 2)}deg)`,
                transition: 'opacity 100ms linear'
              }}
            >
              <RefreshCw className="h-5 w-5" />
            </div>
          )}
          {refreshing && (
            <div
              role="status"
              aria-label="Refreshing page"
              className="fixed inset-0 z-[12000] flex items-center justify-center bg-[#f3f4f6]"
            >
              <div className="relative grid h-40 w-40 place-items-center">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border-2 border-violet-200 border-t-violet-700 motion-safe:animate-spin"
                  style={{ animationDuration: '1.4s' }}
                />
                <img
                  src="/icons/icon-192.png"
                  alt="HOC"
                  className="h-16 w-16 rounded-full object-contain"
                />
              </div>
            </div>
          )}
        </>,
        document.body
      )}
    </>
  );
};
