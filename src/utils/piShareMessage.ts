export type PiSharePaymentBreakdown = {
  paymentMode?: unknown;
  bankAmount?: unknown;
  cashAmount?: unknown;
  totalAmount?: unknown;
  bankPercent?: unknown;
  cashPercent?: unknown;
};

/** Format PI payment terms as the single caption shared with the attached image. */
export function formatPiSplitShareMessage(value: PiSharePaymentBreakdown | null | undefined): string | undefined {
  if (!value) return undefined;
  const bank = Number(value.bankAmount);
  const cash = Number(value.cashAmount);
  const total = Number(value.totalAmount);
  const hasBank = Number.isFinite(bank) && bank >= 0;
  const hasCash = Number.isFinite(cash) && cash >= 0;
  const rawMode = String(value.paymentMode || '').trim();
  const isSplit = /split/i.test(rawMode) || (hasBank && hasCash && bank > 0 && cash > 0);
  const paymentMode = isSplit ? 'Cash / Bank Split'
    : /cash/i.test(rawMode) ? 'Cash'
      : /bank/i.test(rawMode) ? 'Bank' : rawMode;
  const money = (amount: number) => `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const lines = [paymentMode && `Payment Mode: ${paymentMode}`];
  if (hasCash && (cash > 0 || /cash/i.test(paymentMode))) lines.push(`Cash Amount: ${money(cash)}`);
  if (hasBank && (bank > 0 || /bank/i.test(paymentMode))) lines.push(`Bank Amount: ${money(bank)}`);
  if (isSplit) {
    const computedTotal = Number.isFinite(total) && total > 0 ? total : hasBank && hasCash ? bank + cash : 0;
    const cashPercent = Number(value.cashPercent);
    const bankPercent = Number(value.bankPercent);
    const resolvedCashPercent = Number.isFinite(cashPercent) && cashPercent >= 0 ? cashPercent
      : computedTotal > 0 ? (cash / computedTotal) * 100 : 0;
    const resolvedBankPercent = Number.isFinite(bankPercent) && bankPercent >= 0 ? bankPercent
      : computedTotal > 0 ? (bank / computedTotal) * 100 : 0;
    lines.push(`Cash Share: ${resolvedCashPercent.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`);
    lines.push(`Bank Share: ${resolvedBankPercent.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`);
    if (computedTotal > 0) lines.push(`Total Amount: ${money(computedTotal)}`);
  } else {
    const singleAmount = Number.isFinite(total) && total > 0 ? total
      : /cash/i.test(paymentMode) && hasCash ? cash
        : /bank/i.test(paymentMode) && hasBank ? bank : 0;
    if (singleAmount > 0) lines.push(`Total Amount: ${money(singleAmount)}`);
  }
  return lines.filter(Boolean).join('\n') || undefined;
}
