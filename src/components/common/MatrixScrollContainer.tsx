import React, { useRef, useEffect } from 'react';

export interface MatrixScrollContainerProps {
  children: React.ReactNode;
  className?: string;
  maxHeightClass?: string;
  minWidth?: string; // e.g. "min-w-[600px]"
  id?: string;
  itemMatrix?: boolean;
  label?: string;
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
  id,
  itemMatrix = false,
  label = 'Scrollable item matrix'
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

  const hasMaxHeight = Boolean(maxHeightClass && maxHeightClass.trim());

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el || itemMatrix) return;
    if (event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX) && el.scrollWidth > el.clientWidth + 2) {
      el.scrollLeft += event.deltaY;
    }
  };

  return (
    <div
      ref={containerRef}
      id={id}
      data-scroll-container
      data-universal-item-matrix-scroll={itemMatrix ? "true" : undefined}
      data-matrix-height-limited={itemMatrix && hasMaxHeight ? "true" : undefined}
      role={itemMatrix ? "region" : undefined}
      aria-label={itemMatrix ? label : undefined}
      tabIndex={itemMatrix ? 0 : undefined}
      onScroll={handleScroll}
      onWheel={handleWheel}
      className={`
        ${hasMaxHeight ? 'overflow-auto' : 'overflow-x-auto overflow-y-visible'}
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
        WebkitOverflowScrolling: 'touch',
        scrollBehavior: 'auto'
      }}
    >
      <div className={`w-full ${minWidth}`}>
        {children}
      </div>
    </div>
  );
};
