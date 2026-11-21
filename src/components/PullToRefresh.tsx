import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  children: React.ReactNode;
}

const REFRESH_THRESHOLD = 84;
const MAX_PULL_DISTANCE = 132;
const RELOAD_DELAY_MS = 140;
const HOLD_TO_REFRESH_MS = 1000;
const HOLD_STABILITY_MS = 300;
const HOLD_MOVEMENT_SLOP_PX = 1.5;
const PULL_REFRESH_RESTORE_KEY = 'hoc_pull_refresh_restore_v1';

/** App-wide pull-to-refresh that reloads the current route and restores its scroll position. */
export const PullToRefresh: React.FC<PullToRefreshProps> = ({ children }) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const startYRef = useRef<number | null>(null);
  const pullDistanceRef = useRef(0);
  const pullClaimedRef = useRef(false);
  const refreshingRef = useRef(false);
  const lastRefreshAtRef = useRef(0);
  const reloadTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdQuietTimerRef = useRef<number | null>(null);
  const holdCandidateDistanceRef = useRef(0);
  const holdStartedAtRef = useRef<number | null>(null);
  const holdProgressIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    const rootOverscroll = document.documentElement.style.overscrollBehaviorY;
    const bodyOverscroll = document.body.style.overscrollBehaviorY;
    document.documentElement.style.overscrollBehaviorY = 'contain';
    document.body.style.overscrollBehaviorY = 'contain';
    let restoreObserver: MutationObserver | null = null;
    let restoreInterval: number | null = null;
    let restoreTimeout: number | null = null;
    let restoreDeadline: number | null = null;

    try {
      const saved = JSON.parse(sessionStorage.getItem(PULL_REFRESH_RESTORE_KEY) || 'null');
      const currentRoute = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (saved?.route === currentRoute && Number.isFinite(saved.scrollY) && Date.now() - saved.savedAt < 30_000) {
        restoreDeadline = Date.now() + 5000;
        const restorePosition = () => {
          const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          if (saved.scrollY > maxScrollY + 2 && Date.now() < (restoreDeadline || 0)) return;
          window.scrollTo(0, Math.min(Math.max(0, saved.scrollY), maxScrollY));
          sessionStorage.removeItem(PULL_REFRESH_RESTORE_KEY);
          restoreObserver?.disconnect();
          if (restoreInterval !== null) window.clearInterval(restoreInterval);
          if (restoreTimeout !== null) window.clearTimeout(restoreTimeout);
          restoreInterval = null;
          restoreTimeout = null;
        };
        restoreObserver = new MutationObserver(restorePosition);
        restoreObserver.observe(document.body, { childList: true, subtree: true, attributes: true });
        restoreInterval = window.setInterval(restorePosition, 120);
        window.requestAnimationFrame(() => window.requestAnimationFrame(restorePosition));
        restoreTimeout = window.setTimeout(restorePosition, 5100);
      } else if (saved) {
        sessionStorage.removeItem(PULL_REFRESH_RESTORE_KEY);
      }
    } catch {
      try { sessionStorage.removeItem(PULL_REFRESH_RESTORE_KEY); } catch {}
    }

    const canStartAtTop = (target: EventTarget | null) => {
      const pageScroller = document.scrollingElement;
      if ((pageScroller?.scrollTop || window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) > 2) return false;

      let element = target instanceof Element ? target : null;
      while (element && element !== document.documentElement) {
        if (element.matches('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="alertdialog"], [aria-modal="true"], .fixed, .crm-scroll-row, [data-theme-crm-order-filters], [data-theme-order-matrix], [data-theme-order-item-matrix], [data-scroll-container]')) return false;
        const style = window.getComputedStyle(element);
        const scrollable = /(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 2;
        if (scrollable && element.scrollTop > 2) return false;
        element = element.parentElement;
      }
      return true;
    };

    const clearHoldTimers = () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
      if (holdQuietTimerRef.current !== null) window.clearTimeout(holdQuietTimerRef.current);
      holdQuietTimerRef.current = null;
      if (holdProgressIntervalRef.current !== null) window.clearInterval(holdProgressIntervalRef.current);
      holdProgressIntervalRef.current = null;
      holdStartedAtRef.current = null;
    };

    const startHoldCountdown = () => {
      if (startYRef.current === null || !pullClaimedRef.current || pullDistanceRef.current < REFRESH_THRESHOLD || refreshingRef.current) return;
      holdCandidateDistanceRef.current = pullDistanceRef.current;
      holdStartedAtRef.current = Date.now();
      setHoldProgress(0);
      holdProgressIntervalRef.current = window.setInterval(() => {
        const startedAt = holdStartedAtRef.current;
        if (startedAt === null) return;
        setHoldProgress(Math.min(1, (Date.now() - startedAt) / HOLD_TO_REFRESH_MS));
      }, 40);
      holdTimerRef.current = window.setTimeout(() => {
        if (startYRef.current !== null && pullClaimedRef.current
          && pullDistanceRef.current >= REFRESH_THRESHOLD
          && Math.abs(pullDistanceRef.current - holdCandidateDistanceRef.current) < HOLD_MOVEMENT_SLOP_PX) {
          beginRefresh();
        }
      }, HOLD_TO_REFRESH_MS);
    };

    const scheduleHoldAfterStablePull = () => {
      if (holdQuietTimerRef.current !== null) window.clearTimeout(holdQuietTimerRef.current);
      holdCandidateDistanceRef.current = pullDistanceRef.current;
      holdQuietTimerRef.current = window.setTimeout(() => {
        holdQuietTimerRef.current = null;
        startHoldCountdown();
      }, HOLD_STABILITY_MS);
    };

    const resetPull = () => {
      startYRef.current = null;
      pullDistanceRef.current = 0;
      pullClaimedRef.current = false;
      clearHoldTimers();
      setHoldProgress(0);
      setPullDistance(0);
    };

    const beginRefresh = () => {
      if (refreshingRef.current || Date.now() - lastRefreshAtRef.current < HOLD_TO_REFRESH_MS) return;
      refreshingRef.current = true;
      lastRefreshAtRef.current = Date.now();
      startYRef.current = null;
      clearHoldTimers();
      setHoldProgress(1);
      pullDistanceRef.current = 0;
      setPullDistance(0);
      setRefreshing(true);
      try {
        const route = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        sessionStorage.setItem(PULL_REFRESH_RESTORE_KEY, JSON.stringify({
          route,
          scrollY: window.scrollY,
          savedAt: Date.now()
        }));
      } catch {
        // The current hash route is still preserved by the browser if storage is unavailable.
      }
      reloadTimerRef.current = window.setTimeout(() => window.location.reload(), RELOAD_DELAY_MS);
    };

    let startX = 0;
    const onTouchStart = (event: TouchEvent) => {
      clearHoldTimers();
      pullClaimedRef.current = false;
      pullDistanceRef.current = 0;
      setHoldProgress(0);
      if (refreshingRef.current || event.touches.length !== 1 || !canStartAtTop(event.target)) {
        startYRef.current = null;
        setPullDistance(0);
        return;
      }
      startX = event.touches[0].clientX;
      startYRef.current = event.touches[0].clientY;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (startYRef.current === null || event.touches.length !== 1 || refreshingRef.current) return;
      const dx = Math.abs(event.touches[0].clientX - startX);
      const distance = event.touches[0].clientY - startYRef.current;
      if (distance <= 0 || dx > distance) {
        resetPull();
        return;
      }
      if ((document.scrollingElement?.scrollTop || window.scrollY || 0) > 2) {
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

      if (boundedDistance >= REFRESH_THRESHOLD) {
        const pullMovedWhileHolding = Math.abs(boundedDistance - holdCandidateDistanceRef.current) >= HOLD_MOVEMENT_SLOP_PX;
        if (holdStartedAtRef.current !== null && pullMovedWhileHolding) {
          clearHoldTimers();
          setHoldProgress(0);
          scheduleHoldAfterStablePull();
        } else if (holdStartedAtRef.current === null) {
          if (holdQuietTimerRef.current === null) {
            scheduleHoldAfterStablePull();
          } else if (pullMovedWhileHolding) {
            scheduleHoldAfterStablePull();
          }
        }
      } else {
        clearHoldTimers();
        setHoldProgress(0);
      }
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (event.changedTouches.length !== 1) {
        resetPull();
        return;
      }
      const distance = pullDistanceRef.current;
      const heldLongEnough = holdStartedAtRef.current !== null && Date.now() - holdStartedAtRef.current >= HOLD_TO_REFRESH_MS;
      const shouldRefresh = pullClaimedRef.current && distance >= REFRESH_THRESHOLD && heldLongEnough;
      clearHoldTimers();
      if (shouldRefresh) beginRefresh();
      else resetPull();
    };

    const onTouchCancel = () => resetPull();

    document.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    document.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    document.addEventListener('touchend', onTouchEnd, { capture: true, passive: true });
    document.addEventListener('touchcancel', onTouchCancel, { capture: true, passive: true });
    return () => {
      document.removeEventListener('touchstart', onTouchStart, true);
      document.removeEventListener('touchmove', onTouchMove, true);
      document.removeEventListener('touchend', onTouchEnd, true);
      document.removeEventListener('touchcancel', onTouchCancel, true);
      clearHoldTimers();
      document.documentElement.style.overscrollBehaviorY = rootOverscroll;
      document.body.style.overscrollBehaviorY = bodyOverscroll;
      restoreObserver?.disconnect();
      if (restoreInterval !== null) window.clearInterval(restoreInterval);
      if (restoreTimeout !== null) window.clearTimeout(restoreTimeout);
      if (reloadTimerRef.current !== null) window.clearTimeout(reloadTimerRef.current);
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (holdProgressIntervalRef.current !== null) window.clearInterval(holdProgressIntervalRef.current);
    };
  }, []);

  const indicatorOpacity = Math.min(1, pullDistance / 24);
  const indicatorOffset = Math.min(72, pullDistance * 0.56);
  const showPullIndicator = pullDistance > 8 && !refreshing;
  const progressCircumference = 2 * Math.PI * 20;

  return (
    <>
      {children}
      {typeof document !== 'undefined' && createPortal(
        <>
          {(showPullIndicator || refreshing) && (
            <div
              role={refreshing ? 'status' : undefined}
              aria-label={refreshing ? 'Refreshing page' : undefined}
              aria-hidden={refreshing ? undefined : true}
              className="pointer-events-none fixed left-1/2 top-[calc(env(safe-area-inset-top)+8px)] z-[11000] grid h-11 w-11 place-items-center rounded-full bg-slate-950 text-white shadow-xl"
              style={{
                opacity: refreshing ? 1 : indicatorOpacity,
                transform: `translate(-50%, ${refreshing ? 8 : indicatorOffset}px)`,
                transition: 'opacity 100ms linear, transform 160ms ease-out'
              }}
            >
              <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r="20" fill="none" stroke="currentColor" strokeOpacity="0.24" strokeWidth="2" />
                <circle
                  cx="22"
                  cy="22"
                  r="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={progressCircumference}
                  strokeDashoffset={progressCircumference * (1 - (refreshing ? 1 : holdProgress))}
                  style={{ transition: 'stroke-dashoffset 40ms linear' }}
                />
              </svg>
              <RefreshCw className={`relative z-10 h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} />
            </div>
          )}
        </>,
        document.body
      )}
    </>
  );
};
