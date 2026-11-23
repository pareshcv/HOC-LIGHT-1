export type PiSharePaymentBreakdown = {
  paymentMode?: unknown;
  bankAmount?: unknown;
  cashAmount?: unknown;
  totalAmount?: unknown;
};

/** Only mixed bank/cash PI payments need the separate WhatsApp summary. */
export function formatPiSplitShareMessage(value: PiSharePaymentBreakdown | null | undefined): string | undefined {
  if (String(value?.paymentMode || '').toLowerCase() !== 'split') return undefined;
  const bankAmount = Number(value?.bankAmount);
  const cashAmount = Number(value?.cashAmount);
  if (!Number.isFinite(bankAmount) || !Number.isFinite(cashAmount) || bankAmount <= 0 || cashAmount <= 0) return undefined;
  const totalAmount = Number(value?.totalAmount);
  const total = Number.isFinite(totalAmount) ? totalAmount : bankAmount + cashAmount;
  const money = (amount: number) => `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return [
    `Bank Amount: ${money(bankAmount)}`,
    `Cash Amount: ${money(cashAmount)}`,
    `Total Amount: ${money(total)}`,
  ].join('\n');
}
