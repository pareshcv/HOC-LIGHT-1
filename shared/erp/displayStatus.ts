const labels: Record<string, string> = {
  PI_NOT_REQUIRED: 'PI not required', PI_REQUIRED: 'PI required', PI_APPROVED: 'PI approved',
  PI_CREATED: 'PI created', PI_VERIFICATION_PENDING: 'PI verification pending',
  BILLING_PENDING: 'Billing pending', BILLING_COMPLETED: 'Billing completed',
  ORDER_ON_HOLD: 'Order on hold', ORDER_RESUMED: 'Order resumed',
  STOCK_JV_POSTED: 'Stock JV posted'
};
const acronyms = new Set(['PI', 'QC', 'JV', 'SKD', 'PCB', 'ID', 'QTY', 'GST', 'SSE']);
/** Format machine codes for display while leaving stored values untouched. */
export function displayStatus(value?: string | null): string {
  const text = String(value || '').trim();
  if (!text) return '';
  const key = text.toUpperCase();
  if (labels[key]) return labels[key];
  if (!/^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(key)) return text;
  return key.split('_').map((word, i) => acronyms.has(word) ? word :
    i === 0 ? word[0] + word.slice(1).toLowerCase() : word.toLowerCase()).join(' ');
}
export function displayStatusInText(value?: string | null): string {
  return String(value || '').replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, code => displayStatus(code));
}
