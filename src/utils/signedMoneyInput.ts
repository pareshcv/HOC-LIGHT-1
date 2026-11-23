/** Keep an in-progress signed decimal intact while the user is typing. */
export function sanitizeSignedMoneyDraft(value: string): string {
  const raw = String(value ?? '').replace(/[^0-9.-]/g, '');
  const negative = raw.startsWith('-');
  const unsigned = raw.replace(/-/g, '');
  const decimalIndex = unsigned.indexOf('.');
  const whole = (decimalIndex < 0 ? unsigned : unsigned.slice(0, decimalIndex)).replace(/\D/g, '');
  const fraction = decimalIndex < 0 ? '' : unsigned.slice(decimalIndex + 1).replace(/\D/g, '').slice(0, 2);
  return `${negative ? '-' : ''}${whole}${decimalIndex < 0 ? '' : `.${fraction}`}`;
}

/** Convert only completed, valid drafts to a numeric amount for calculation. */
export function parseSignedMoneyDraft(value: string): number {
  const draft = String(value ?? '').trim();
  if (!draft || draft === '-' || draft === '.' || draft === '-.') return 0;
  const parsed = Number(draft);
  return Number.isFinite(parsed) ? Math.round((parsed + Number.EPSILON) * 100) / 100 : 0;
}
