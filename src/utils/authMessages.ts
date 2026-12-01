export const INVALID_LOGIN_MESSAGE = 'Invalid Login Credentials';
export const LOGIN_SUCCESS_MESSAGE = 'Login Successful';

export const LOGIN_TEMPORARILY_UNAVAILABLE_MESSAGE = 'Sign-in is temporarily unavailable. Please try again shortly.';
export const SESSION_STORAGE_UNAVAILABLE_MESSAGE = 'Sign-in storage is temporarily unavailable. Please try again shortly.';
export const LOGIN_RATE_LIMITED_MESSAGE = 'Too many login attempts. Please wait before trying again.';

/** Keep authentication failures distinct from server and session-storage outages. */
export function getLoginFailureMessage(status: number, responseBody?: unknown): string {
  const body = responseBody && typeof responseBody === 'object'
    ? responseBody as { code?: unknown; error?: unknown; retryable?: unknown }
    : {};
  const code = String(body.code || body.error || '');

  if (status === 429 || code === 'AUTH_RATE_LIMITED') return LOGIN_RATE_LIMITED_MESSAGE;
  if (code === 'SESSION_STORE_UNAVAILABLE' || (status === 503 && body.retryable === true)) {
    return SESSION_STORAGE_UNAVAILABLE_MESSAGE;
  }
  if (status === 0 || status >= 500) return LOGIN_TEMPORARILY_UNAVAILABLE_MESSAGE;
  return INVALID_LOGIN_MESSAGE;
}
