import React, { useRef, useEffect } from 'react';

export interface MatrixScrollContainerProps {
  children: React.ReactNode;
  className?: string;
  maxHeightClass?: string;
  minWidth?: string; // e.g. "min-w-[600px]"
  id?: string;
}

/** Native two-axis scrolling, with a boundary handoff for nested modal tables.
 * Cancel the native gesture before moving an ancestor, so a swipe is never
 * applied twice by both the browser and a passive touch handler.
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
    let startX = 0;
    let startY = 0;
    let lastY = 0;
    const start = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      startX = event.touches[0].clientX;
      startY = lastY = event.touches[0].clientY;
    };
    const move = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      const delta = lastY - touch.clientY;
      lastY = touch.clientY;
      if (Math.abs(touch.clientY - startY) < 5 || Math.abs(touch.clientY - startY) <= Math.abs(touch.clientX - startX)) return;
      const atEdge = delta > 0 ? el.scrollTop + el.clientHeight >= el.scrollHeight - 1 : el.scrollTop <= 1;
      if (!atEdge || !event.cancelable) return;
      // Prefer the modal's scroll body, then the dashboard pane, then document.
      let parent = el.parentElement;
      while (parent) {
        const overflow = getComputedStyle(parent).overflowY;
        const hasRoom = delta > 0 ? parent.scrollTop + parent.clientHeight < parent.scrollHeight - 1 : parent.scrollTop > 0;
        if (/(auto|scroll)/.test(overflow) && hasRoom) break;
        parent = parent.parentElement;
      }
      const target = parent || document.scrollingElement;
      if (target && target.scrollHeight > target.clientHeight) {
        event.preventDefault();
        target.scrollTop += delta;
      }
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      id={id}
      onScroll={handleScroll}
      className={`
        overflow-auto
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
