import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw } from 'lucide-react';
import { requestManualAppRefresh } from '../utils/appDataRefresh';

interface PullToRefreshProps {
  children: React.ReactNode;
}

const REFRESH_THRESHOLD = 76;
const MAX_PULL_DISTANCE = 132;
const REFRESH_INDICATOR_MS = 1100;

/** App-wide pull-to-refresh that keeps the current page visible during background data refresh. */
export const PullToRefresh: React.FC<PullToRefreshProps> = ({ children }) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef<number | null>(null);
  const pullDistanceRef = useRef(0);
  const pullClaimedRef = useRef(false);
  const refreshingRef = useRef(false);
  const lastRefreshAtRef = useRef(0);
  const refreshIndicatorTimerRef = useRef<number | null>(null);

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
      pullDistanceRef.current = 0;
      setPullDistance(0);
      setRefreshing(true);
      requestManualAppRefresh();
      refreshIndicatorTimerRef.current = window.setTimeout(() => {
        refreshingRef.current = false;
        setRefreshing(false);
      }, REFRESH_INDICATOR_MS);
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
      if (refreshIndicatorTimerRef.current !== null) window.clearTimeout(refreshIndicatorTimerRef.current);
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
          {(showPullIndicator || refreshing) && (
            <div
              role={refreshing ? 'status' : undefined}
              aria-label={refreshing ? 'Refreshing data in background' : undefined}
              aria-hidden={refreshing ? undefined : true}
              className="pointer-events-none fixed left-1/2 top-[calc(env(safe-area-inset-top)+8px)] z-[11000] grid h-11 w-11 place-items-center rounded-full bg-slate-950 text-white shadow-xl"
              style={{
                opacity: refreshing ? 1 : indicatorOpacity,
                transform: `translate(-50%, ${refreshing ? 8 : indicatorOffset}px) rotate(${Math.min(240, pullDistance * 2)}deg)`,
                transition: 'opacity 100ms linear, transform 160ms ease-out'
              }}
            >
              <RefreshCw className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} />
            </div>
          )}
        </>,
        document.body
      )}
    </>
  );
};
