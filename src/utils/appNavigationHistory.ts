const APP_NAVIGATION_KEY = '__hocAppNavigation';

export interface AppNavigationHistoryState extends Record<string, unknown> {
  [APP_NAVIGATION_KEY]?: true;
  hocDepth?: number;
  hocView?: string;
}

const isBrowser = () => typeof window !== 'undefined';

export function createAppNavigationState(
  previous: unknown,
  view: string | undefined,
  depth: number,
  extra: Record<string, unknown> = {}
): AppNavigationHistoryState {
  return {
    ...(previous && typeof previous === 'object' ? previous as Record<string, unknown> : {}),
    ...extra,
    [APP_NAVIGATION_KEY]: true,
    hocDepth: Math.max(0, Math.floor(Number(depth) || 0)),
    ...(view ? { hocView: view } : {})
  };
}

export function canGoBackFromAppState(value: unknown): boolean {
  return isAppNavigationState(value) && getAppNavigationDepth(value) > 0;
}

export function isAppNavigationState(value: unknown): value is AppNavigationHistoryState {
  return Boolean(value && typeof value === 'object' && (value as AppNavigationHistoryState)[APP_NAVIGATION_KEY] === true);
}

export function getAppNavigationSnapshotValue<T extends string>(
  key: string,
  fallback: T,
  allowedValues?: readonly T[]
): T {
  if (!isBrowser()) return fallback;
  const state = window.history.state;
  if (!isAppNavigationState(state)) return fallback;
  const value = state[key];
  if (typeof value !== 'string') return fallback;
  return !allowedValues || allowedValues.includes(value as T) ? value as T : fallback;
}

export function getAppNavigationDepth(value: unknown = isBrowser() ? window.history.state : undefined): number {
  if (!isAppNavigationState(value)) return 0;
  const depth = Number(value.hocDepth);
  return Number.isFinite(depth) && depth > 0 ? Math.floor(depth) : 0;
}

function notifyNavigationChange() {
  if (isBrowser()) window.dispatchEvent(new Event('hoc-app-navigation-change'));
}

export function ensureAppNavigationRoot(view: string): number {
  if (!isBrowser()) return 0;
  const state = window.history.state;
  if (isAppNavigationState(state)) return getAppNavigationDepth(state);
  window.history.replaceState(
    createAppNavigationState(state, view, 0),
    '',
    window.location.href
  );
  notifyNavigationChange();
  return 0;
}

export function markCurrentAppNavigation(view: string, depth: number): number {
  if (!isBrowser()) return 0;
  const state = window.history.state;
  const currentDepth = getAppNavigationDepth(state);
  const requestedDepth = Number.isFinite(depth) && depth > 0 ? Math.floor(depth) : 1;
  const nextDepth = Math.max(currentDepth, requestedDepth);
  window.history.replaceState(
    createAppNavigationState(state, view, nextDepth),
    '',
    window.location.href
  );
  notifyNavigationChange();
  return nextDepth;
}

export function pushAppNavigation(view: string, url: string, extra: Record<string, unknown> = {}): number {
  if (!isBrowser()) return 0;
  const current = window.history.state;
  const depth = getAppNavigationDepth(current) + 1;
  window.history.pushState(
    createAppNavigationState(current, view, depth, extra),
    '',
    url
  );
  notifyNavigationChange();
  return depth;
}

export function replaceAppNavigationSnapshot(extra: Record<string, unknown>): number {
  if (!isBrowser()) return 0;
  const current = window.history.state;
  const depth = getAppNavigationDepth(current);
  window.history.replaceState(
    createAppNavigationState(current, undefined, depth, extra),
    '',
    window.location.href
  );
  notifyNavigationChange();
  return depth;
}

export function pushAppNavigationSnapshot(extra: Record<string, unknown>): number {
  if (!isBrowser()) return 0;
  const current = window.history.state;
  const depth = getAppNavigationDepth(current) + 1;
  window.history.pushState(
    createAppNavigationState(current, undefined, depth, extra),
    '',
    window.location.href
  );
  notifyNavigationChange();
  return depth;
}

export function replaceAppNavigationRoute(view: string, url: string): number {
  if (!isBrowser()) return 0;
  const current = window.history.state;
  const depth = getAppNavigationDepth(current);
  const next = createAppNavigationState(current, view, depth);
  delete next.hocOrderId;
  window.history.replaceState(next, '', url);
  notifyNavigationChange();
  return depth;
}

export function canGoBackInApp(): boolean {
  return canGoBackFromAppState(isBrowser() ? window.history.state : undefined);
}

/** Never lets an in-app Back control leave the application when no internal entry exists. */
export function goBackInApp(): boolean {
  if (!isBrowser() || !canGoBackInApp()) return false;
  window.history.back();
  return true;
}
