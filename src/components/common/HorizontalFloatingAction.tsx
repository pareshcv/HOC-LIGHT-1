import React, { useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'hoc-place-action-horizontal-position-v1';
const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Drag the placement action along the bottom edge. Vertical position stays fixed. */
export function HorizontalFloatingAction({ bottomNavigation, children }: { bottomNavigation: boolean; children: React.ReactNode }) {
  const element = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; left: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [position, setPosition] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === null) return null;
      const value = Number(saved);
      return Number.isFinite(value) ? clamp(value) : null;
    } catch { return null; }
  });
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [navigationInset, setNavigationInset] = useState<number | null>(null);
  const save = (value: number) => {
    const next = clamp(value);
    setPosition(next);
    try { localStorage.setItem(STORAGE_KEY, String(next)); } catch { /* storage may be disabled */ }
  };
  useEffect(() => {
    if (!element.current) return;
    const observer = new ResizeObserver(() => setWidth(element.current?.offsetWidth || 0));
    observer.observe(element.current);
    setWidth(element.current.offsetWidth);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const nav = bottomNavigation ? document.getElementById('mobile-bottom-nav') : null;
    const measure = () => {
      const rect = nav?.getBoundingClientRect();
      setNavigationInset(rect && rect.height > 0 ? Math.max(0, window.innerHeight - rect.top) + 8 : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (nav) observer.observe(nav);
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [bottomNavigation]);
  return <div ref={element} data-floating-placement="true" data-mobile-floating-dock="order-placement"
    className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] sm:bottom-6 z-30 select-none"
    style={{
      ...(navigationInset !== null ? { bottom: navigationInset } : {}),
      ...(position === null ? { right: 'max(8px, env(safe-area-inset-right))' } :
        { left: `calc(${position * 100}% - ${position * width}px)` })
    }}
    onPointerDown={event => {
      if (event.button !== 0 || window.innerWidth <= 767) return;
      const target = event.target as HTMLElement;
      const button = target.closest('button');
      if (!button) return;
      suppressClick.current = false;
      drag.current = { id: event.pointerId, x: event.clientX, left: element.current?.getBoundingClientRect().left || 0, moved: false };
      button.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      const current = drag.current;
      if (!current || current.id !== event.pointerId) return;
      const delta = event.clientX - current.x;
      if (Math.abs(delta) > 6) { current.moved = true; setDragging(true); }
      if (!current.moved) return;
      const range = Math.max(1, window.innerWidth - (element.current?.offsetWidth || 0));
      setPosition(clamp((current.left + delta) / range));
    }}
    onPointerUp={event => {
      if (!drag.current || drag.current.id !== event.pointerId) return;
      if (drag.current.moved) {
        suppressClick.current = true;
        const range = Math.max(1, window.innerWidth - (element.current?.offsetWidth || 0));
        save((drag.current.left + event.clientX - drag.current.x) / range);
      }
      drag.current = null; setDragging(false);
    }}
    onPointerCancel={() => { drag.current = null; setDragging(false); }}
    onClickCapture={event => { if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; } }}
    onKeyDown={event => {
      if (window.innerWidth <= 767 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
      event.preventDefault();
      const range = Math.max(1, window.innerWidth - (element.current?.offsetWidth || 0));
      const current = (element.current?.getBoundingClientRect().left || 0) / range;
      save(current + (event.key === 'ArrowLeft' ? -24 : 24) / range);
    }}
    data-dragging={dragging || undefined}
  >{children}</div>;
}
