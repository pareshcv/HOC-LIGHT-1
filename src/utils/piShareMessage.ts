export type PiSharePaymentBreakdown = {
  paymentMode?: unknown;
  bankAmount?: unknown;
  cashAmount?: unknown;
  totalAmount?: unknown;
};

/** Format a caption from the recorded payment amounts. */
export function formatPiSplitShareMessage(value: PiSharePaymentBreakdown | null | undefined): string | undefined {
  const bank = Number(value?.bankAmount);
  const cash = Number(value?.cashAmount);
  const hasBank = Number.isFinite(bank) && bank > 0;
  const hasCash = Number.isFinite(cash) && cash > 0;
  const total = Number(value?.totalAmount);
  const rawMode = String(value?.paymentMode || '').trim();
  const paymentMode = /split/i.test(rawMode) ? 'Bank / Cash Split'
    : /cash/i.test(rawMode) ? 'Cash'
      : /bank/i.test(rawMode) ? 'Bank' : rawMode;
  const money = (amount: number) => `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return [
    paymentMode && `Payment Mode: ${paymentMode}`,
    hasBank && `Bank Amount: ${money(bank)}`,
    hasCash && `Cash Amount: ${money(cash)}`,
    hasBank && hasCash && `Total Amount: ${money(Number.isFinite(total) && total > 0 ? total : bank + cash)}`,
  ].filter(Boolean).join('\n') || undefined;
}
