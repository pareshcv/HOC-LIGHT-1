import { useLayoutEffect, useRef, type UIEvent } from 'react';

const horizontalScrollPositions = new Map<string, number>();

/**
 * Keeps a horizontal tab strip at its current position while its selected stage
 * changes or its dashboard section is briefly unmounted and mounted again.
 */
export function useHorizontalScrollRetention<T extends HTMLElement>(
  scrollKey: string,
  activeItemKey: string
) {
  const scrollRef = useRef<T | null>(null);

  const rememberScroll = (event: UIEvent<T>) => {
    horizontalScrollPositions.set(scrollKey, event.currentTarget.scrollLeft);
  };

  const preserveScrollOnChange = (changeSelection: () => void) => {
    const element = scrollRef.current;
    if (element) {
      horizontalScrollPositions.set(scrollKey, element.scrollLeft);
    }
    changeSelection();
  };

  useLayoutEffect(() => {
    const element = scrollRef.current;
    const savedScrollLeft = horizontalScrollPositions.get(scrollKey);
    if (element && savedScrollLeft !== undefined && element.scrollLeft !== savedScrollLeft) {
      element.scrollLeft = savedScrollLeft;
    }
  }, [activeItemKey, scrollKey]);

  return {
    scrollRef,
    rememberScroll,
    preserveScrollOnChange
  };
}
