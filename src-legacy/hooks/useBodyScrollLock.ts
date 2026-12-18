import { useEffect } from 'react';

let activeLocks = 0;
let savedStyles: {
  htmlOverflow: string;
  htmlOverscrollBehavior: string;
  bodyPosition: string;
  bodyTop: string;
  bodyWidth: string;
  bodyOverflow: string;
  bodyOverscrollBehavior: string;
  scrollY: number;
  containers: Array<{
    element: HTMLElement;
    overflowY: string;
    overscrollBehavior: string;
    scrollTop: number;
  }>;
} | null = null;

export function lockBodyScroll() {
  if (activeLocks === 0) {
    const html = document.documentElement;
    const body = document.body;
    const containerNodes = Array.from(
      document.querySelectorAll<HTMLElement>(
        '#admin-layout > main, #operational-dashboard-layout > main'
      )
    );
    const containers = containerNodes.map((element) => ({
      element,
      overflowY: element.style.overflowY,
      overscrollBehavior: element.style.overscrollBehavior,
      scrollTop: element.scrollTop,
    }));

    savedStyles = {
      htmlOverflow: html.style.overflow,
      htmlOverscrollBehavior: html.style.overscrollBehavior,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
      bodyOverflow: body.style.overflow,
      bodyOverscrollBehavior: body.style.overscrollBehavior,
      scrollY: window.scrollY,
      containers,
    };

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${savedStyles.scrollY}px`;
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';

    for (const item of containers) {
      item.element.style.overflowY = 'hidden';
      item.element.style.overscrollBehavior = 'none';
    }
  }

  activeLocks += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks !== 0 || !savedStyles) return;

    const html = document.documentElement;
    const body = document.body;
    const previous = savedStyles;
    savedStyles = null;
    html.style.overflow = previous.htmlOverflow;
    html.style.overscrollBehavior = previous.htmlOverscrollBehavior;
    body.style.position = previous.bodyPosition;
    body.style.top = previous.bodyTop;
    body.style.width = previous.bodyWidth;
    body.style.overflow = previous.bodyOverflow;
    body.style.overscrollBehavior = previous.bodyOverscrollBehavior;
    window.scrollTo(0, previous.scrollY);

    for (const item of previous.containers) {
      item.element.style.overflowY = item.overflowY;
      item.element.style.overscrollBehavior = item.overscrollBehavior;
      item.element.scrollTop = item.scrollTop;
    }
  };
}

/** Prevents the page behind an open modal from scrolling, including on mobile Safari. */
export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    return lockBodyScroll();
  }, [active]);
}
