/**
 * Universal sign-in keyboard navigation:
 * User ID + Enter advances to password; Password + Enter submits.
 * Any other key or IME composition is left to the browser.
 */
export type LoginEnterAction = 'focus-password' | 'submit' | 'ignore';

export function getLoginEnterAction(
  key: string,
  field: 'identifier' | 'password' | null,
  isComposing = false
): LoginEnterAction {
  if (isComposing || (key !== 'Enter' && key !== 'NumpadEnter')) return 'ignore';
  if (field === 'identifier') return 'focus-password';
  if (field === 'password') return 'submit';
  return 'ignore';
}
