import { useCallback, useEffect, useRef } from 'react';

const MODAL_HISTORY_STACK_KEY = '__hocModalBackStack';
let nextModalEntryId = 0;

/**
 * Adds one same-URL history entry while a modal is open. Browser/device Back
 * consumes that entry and dismisses only the top modal, keeping the page route
 * and its scroll position intact.
 */
export function useModalHistoryBack(isOpen: boolean, onBack: () => void): () => void {
  const entryIdRef = useRef<string>(`hoc-modal-${++nextModalEntryId}`);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const entryId = entryIdRef.current;
    const currentState = window.history.state && typeof window.history.state === 'object'
      ? window.history.state as Record<string, unknown>
      : {};
    const stack = Array.isArray(currentState[MODAL_HISTORY_STACK_KEY])
      ? currentState[MODAL_HISTORY_STACK_KEY] as string[]
      : [];

    // React Strict Mode may set up this effect twice during development.
    // Reuse its existing entry instead of leaving duplicate Back steps.
    if (!stack.includes(entryId)) {
      window.history.pushState(
        { ...currentState, [MODAL_HISTORY_STACK_KEY]: [...stack, entryId] },
        '',
        window.location.href
      );
    }

    const handlePopState = (event: PopStateEvent) => {
      const nextState = event.state as Record<string, unknown> | null;
      const nextStack = Array.isArray(nextState?.[MODAL_HISTORY_STACK_KEY])
        ? nextState[MODAL_HISTORY_STACK_KEY] as string[]
        : [];
      if (!nextStack.includes(entryId)) onBackRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isOpen]);

  return useCallback(() => {
    if (!isOpen) return;
    const currentState = window.history.state as Record<string, unknown> | null;
    const stack = Array.isArray(currentState?.[MODAL_HISTORY_STACK_KEY])
      ? currentState[MODAL_HISTORY_STACK_KEY] as string[]
      : [];
    if (stack[stack.length - 1] === entryIdRef.current) window.history.back();
    onBackRef.current();
  }, [isOpen]);
}
