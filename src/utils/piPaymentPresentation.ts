export type PiPaymentDisplayRow = { label: 'Cash' | 'Bank' | 'Billing check'; amount: number };

/** Present recorded amounts only. Billing check excludes old balances when supplied by the PI. */
export function getPiPaymentDisplayRows(payment: Record<string, any> | null | undefined): PiPaymentDisplayRow[] {
  if (!payment) return [];
  const mode = String(payment.paymentMode || '').toLowerCase();
  const fields: Array<[PiPaymentDisplayRow['label'], string]> = [];
  if (mode === 'cash' || mode === 'split') fields.push(['Cash', 'cashAmount']);
  if (mode === 'bank' || mode === 'split') fields.push(['Bank', 'bankAmount']);
  fields.push(['Billing check', 'billingComparableTotal']);
  return fields.flatMap(([label, field]) => {
    const value = payment[field];
    if (value == null || value === '' || !Number.isFinite(Number(value))) return [];
    return [{ label, amount: Number(value) }];
  });
}

export const formatPiPaymentAmount = (amount: number) =>
  '₹' + amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
