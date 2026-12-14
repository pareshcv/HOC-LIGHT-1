/** Preserve an in-progress decimal rate while keeping PI rate input bounded. */
export function sanitizePiRateDraft(value: string): string {
  const raw = String(value ?? '').replace(/[^0-9.]/g, '');
  const decimalIndex = raw.indexOf('.');
  const whole = (decimalIndex < 0 ? raw : raw.slice(0, decimalIndex)).slice(0, 4);
  const fraction = decimalIndex < 0 ? '' : raw.slice(decimalIndex + 1).replace(/\./g, '').slice(0, 2);
  return `${whole}${decimalIndex < 0 ? '' : `.${fraction}`}`;
}
