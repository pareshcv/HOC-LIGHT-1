import { useEffect } from 'react';

const MODAL_HISTORY_STACK_KEY = '__hocModalBackStack';
const MODAL_SELECTOR = '.fixed.inset-0, [role="dialog"], [role="alertdialog"], [aria-modal="true"]';

function readStack(state: unknown): string[] {
  if (!state || typeof state !== 'object') return [];
  const value = (state as Record<string, unknown>)[MODAL_HISTORY_STACK_KEY];
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

function isVisibleModal(element: HTMLElement): boolean {
  if (element.hidden || element.getAttribute('aria-hidden') === 'true') return false;
  const style = window.getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  if (element.matches('[role="dialog"], [role="alertdialog"], [aria-modal="true"], .fixed.inset-0')) return true;
  return rect.width * rect.height >= window.innerWidth * window.innerHeight * 0.12
    && Number.parseInt(style.zIndex, 10) >= 40;
}

function closeTopModal(element: HTMLElement): void {
  const buttons = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).filter(button => {
    const style = window.getComputedStyle(button);
    return style.display !== 'none' && style.visibility !== 'hidden' && !button.disabled;
  });
  const closeButton = buttons.find(button => /close|dismiss|cancel/i.test(`${button.getAttribute('aria-label') || ''} ${button.title}`))
    || buttons.find(button => Array.from(button.querySelectorAll('svg')).some(svg => /(^|\s)lucide-x(\s|$)/.test(String(svg.getAttribute('class') || ''))))
    || buttons.find(button => /^[×✕✖x]$/i.test((button.textContent || '').trim()));

  if (closeButton) {
    closeButton.click();
    return;
  }

  element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
}

/** Keep device Back inside the top app modal before allowing route navigation. */
export function useGlobalModalHistoryBack(): void {
  useEffect(() => {
    let tokenSequence = 0;
    let lastKnownStack = readStack(window.history.state);
    const active = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(MODAL_SELECTOR)).filter(isVisibleModal);
    const writeState = (stack: string[], push: boolean) => {
      const state = window.history.state && typeof window.history.state === 'object'
        ? window.history.state as Record<string, unknown>
        : {};
      const nextState = { ...state, [MODAL_HISTORY_STACK_KEY]: stack };
      if (push) window.history.pushState(nextState, '', window.location.href);
      else window.history.replaceState(nextState, '', window.location.href);
    };

    const syncHistory = () => {
      const modals = active();
      const activeTokens = modals.map(modal => {
        if (!modal.dataset.hocModalHistoryToken) {
          modal.dataset.hocModalHistoryToken = `hoc-modal-${Date.now()}-${++tokenSequence}`;
        }
        return modal.dataset.hocModalHistoryToken;
      });
      const stack = readStack(window.history.state);
      const newest = activeTokens.filter(token => !stack.includes(token));
      if (newest.length) {
        lastKnownStack = [...stack.filter(token => activeTokens.includes(token)), ...newest];
        writeState(lastKnownStack, true);
        return;
      }
      const pruned = stack.filter(token => activeTokens.includes(token));
      if (pruned.length !== stack.length) {
        lastKnownStack = pruned;
        writeState(pruned, false);
      } else {
        lastKnownStack = stack;
      }
    };

    const handlePopState = (event: PopStateEvent) => {
      const previousStack = readStack(event.state);
      if (lastKnownStack.length === 0 && previousStack.length === 0) return;
      event.stopImmediatePropagation();
      const removedTokens = lastKnownStack.filter(token => !previousStack.includes(token));
      lastKnownStack = previousStack;
      const top = active().reverse().find(modal => removedTokens.includes(modal.dataset.hocModalHistoryToken || ''));
      if (top) closeTopModal(top);
    };

    const observer = new MutationObserver(syncHistory);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'aria-modal', 'role']
    });
    window.addEventListener('popstate', handlePopState, true);
    syncHistory();
    return () => {
      observer.disconnect();
      window.removeEventListener('popstate', handlePopState, true);
    };
  }, []);
}
