import React, { useRef, useEffect } from 'react';

export interface MatrixScrollContainerProps {
  children: React.ReactNode;
  className?: string;
  maxHeightClass?: string;
  minWidth?: string; // e.g. "min-w-[600px]"
  id?: string;
}

/**
 * MatrixScrollContainer - Unified Mobile Scroll-Fix Component
 * 
 * Solves the mobile stuck-page issue across all product matrix tables:
 * 1. Sets CSS `touch-action: pan-y pan-x` so vertical finger swipes seamlessly scroll the page.
 * 2. Sets `overscroll-behavior-y: auto` so vertical scrolling chains smoothly to the document.
 * 3. Sets `overscroll-behavior-x: contain` to prevent horizontal table drag from triggering browser back/forward swipes.
 * 4. Active Touch Edge Propagation: When swiping vertically at the top/bottom boundary of the matrix,
 *    smoothly scrolls the parent document so the user never gets stuck on mobile.
 */
export const MatrixScrollContainer: React.FC<MatrixScrollContainerProps> = ({
  children,
  className = '',
  maxHeightClass = '',
  minWidth = '',
  id
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollLeftRef = useRef<number>(0);
  const touchStartRef = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });
  const lastTouchYRef = useRef<number>(0);
  const isVerticalSwipeRef = useRef<boolean | null>(null);

  const handleScroll = () => {
    if (containerRef.current) {
      scrollLeftRef.current = containerRef.current.scrollLeft;
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (scrollLeftRef.current > 0) {
      el.scrollLeft = scrollLeftRef.current;
    }
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // Helper to find the nearest scrollable ancestor (e.g., scrollable modal dialog body or window)
    const findScrollableParent = (startEl: HTMLElement | null): HTMLElement | Window => {
      let curr = startEl?.parentElement;
      while (curr && curr !== document.body && curr !== document.documentElement) {
        try {
          const style = window.getComputedStyle(curr);
          const overflowY = style.overflowY;
          if ((overflowY === 'auto' || overflowY === 'scroll') && curr.scrollHeight > curr.clientHeight) {
            return curr;
          }
        } catch {
          // ignore
        }
        curr = curr.parentElement;
      }
      return window;
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        time: Date.now()
      };
      lastTouchYRef.current = touch.clientY;
      isVerticalSwipeRef.current = null;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      const deltaX = touch.clientX - touchStartRef.current.x;
      const deltaY = touch.clientY - touchStartRef.current.y;
      const stepY = touch.clientY - lastTouchYRef.current;
      lastTouchYRef.current = touch.clientY;

      // Determine initial direction if not yet decided (threshold: 5px)
      if (isVerticalSwipeRef.current === null && (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5)) {
        isVerticalSwipeRef.current = Math.abs(deltaY) >= Math.abs(deltaX);
      }

      // If user is swiping vertically
      if (isVerticalSwipeRef.current === true) {
        const atTop = el.scrollTop <= 1;
        const atBottom = Math.ceil(el.scrollTop + el.clientHeight) >= el.scrollHeight - 1;
        const hasInternalVerticalScroll = el.scrollHeight > el.clientHeight + 4;

        // If matrix has no internal vertical scroll, or is at vertical boundary:
        // Seamlessly transfer the vertical scroll step to the parent container / window!
        if (!hasInternalVerticalScroll || (atTop && stepY > 0) || (atBottom && stepY < 0)) {
          const scrollParent = findScrollableParent(el);
          if (scrollParent === window) {
            window.scrollBy({
              top: -stepY,
              behavior: 'auto'
            });
          } else if (scrollParent instanceof HTMLElement) {
            scrollParent.scrollBy({
              top: -stepY,
              behavior: 'auto'
            });
          }
        }
      }
    };

    const handleTouchEnd = () => {
      isVerticalSwipeRef.current = null;
    };

    // Use passive event listeners for high 60fps scroll performance
    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: true });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, []);


  return (
    <div
      ref={containerRef}
      id={id}
      onScroll={handleScroll}
      className={`
        overflow-x-auto
        w-full
        max-w-full
        scrollbar-thin
        ${maxHeightClass}
        ${className}
      `}
      style={{
        touchAction: 'pan-x pan-y pinch-zoom',
        overscrollBehaviorX: 'contain',
        overscrollBehaviorY: 'auto',
        WebkitOverflowScrolling: 'touch'
      }}
    >
      <div className={`w-full ${minWidth}`}>
        {children}
      </div>
    </div>
  );
};
