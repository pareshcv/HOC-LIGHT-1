export const AUTH_RATE_LIMIT_WINDOW_MS = 60 * 1000;
export const AUTH_RATE_LIMIT_MAX_ATTEMPTS = 15;

export type AuthRateLimitEntry = { count: number; firstAttempt: number };
export type AuthRateLimitDecision = { retryAfterSeconds: number; message: string };

/** Count POST requests per client IP without disguising throttling as bad credentials. */
export function recordAuthRequest(
  attempts: Map<string, AuthRateLimitEntry>,
  ip: string,
  now: number,
  isCredentialLogin: boolean
): AuthRateLimitDecision | null {
  const entry = attempts.get(ip) || { count: 0, firstAttempt: now };
  if (now - entry.firstAttempt > AUTH_RATE_LIMIT_WINDOW_MS) {
    entry.count = 1;
    entry.firstAttempt = now;
  } else {
    entry.count++;
  }
  attempts.set(ip, entry);

  if (entry.count <= AUTH_RATE_LIMIT_MAX_ATTEMPTS) return null;
  return {
    retryAfterSeconds: Math.max(1, Math.ceil((entry.firstAttempt + AUTH_RATE_LIMIT_WINDOW_MS - now) / 1000)),
    message: isCredentialLogin
      ? 'Too many login attempts. Please wait and try again.'
      : 'Too many requests. Please try again later.'
  };
}
