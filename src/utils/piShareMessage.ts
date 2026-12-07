export type PiSharePaymentBreakdown = {
  paymentMode?: unknown;
  bankAmount?: unknown;
  cashAmount?: unknown;
  totalAmount?: unknown;
  billingComparableTotal?: unknown;
  bankPercent?: unknown;
  cashPercent?: unknown;
  oldBankAmount?: unknown;
  oldCashAmount?: unknown;
  generatorSnapshot?: unknown;
};

function asNonNegativeAmount(value: unknown): number | null {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? Math.round((amount + Number.EPSILON) * 100) / 100 : null;
}

function readGeneratorSnapshot(value: unknown): Record<string, any> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>;
  if (typeof value !== 'string') return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** Format PI payment terms and legacy-balance breakdown for the message shared with its attached image. */
export function formatPiSplitShareMessage(value: PiSharePaymentBreakdown | null | undefined): string | undefined {
  if (!value) return undefined;

  const snapshot = readGeneratorSnapshot(value.generatorSnapshot);
  const bankWithOld = asNonNegativeAmount(value.bankAmount);
  const cashWithOld = asNonNegativeAmount(value.cashAmount);
  const oldBankAmount = asNonNegativeAmount(value.oldBankAmount) ?? asNonNegativeAmount(snapshot.oldBankAmount) ?? 0;
  const oldCashAmount = asNonNegativeAmount(value.oldCashAmount) ?? asNonNegativeAmount(snapshot.oldCashAmount) ?? 0;
  const bankAmount = Math.max(0, Math.round(((bankWithOld ?? 0) - oldBankAmount + Number.EPSILON) * 100) / 100);
  const cashAmount = Math.max(0, Math.round(((cashWithOld ?? 0) - oldCashAmount + Number.EPSILON) * 100) / 100);
  const oldTotal = Math.round((oldBankAmount + oldCashAmount + Number.EPSILON) * 100) / 100;
  const providedCurrentTotal = asNonNegativeAmount(value.billingComparableTotal);
  const currentPiTotal = providedCurrentTotal ?? Math.round((bankAmount + cashAmount + Number.EPSILON) * 100) / 100;
  const totalAmount = asNonNegativeAmount(value.totalAmount) ?? Math.round((currentPiTotal + oldTotal + Number.EPSILON) * 100) / 100;

  const rawMode = String(value.paymentMode || '').trim();
  const isSplit = /split/i.test(rawMode) || (!rawMode && bankAmount > 0 && cashAmount > 0);
  const paymentMode = isSplit ? 'Cash / Bank Split'
    : /cash/i.test(rawMode) ? 'Cash'
      : /bank/i.test(rawMode) ? 'Bank' : rawMode;
  const money = (amount: number) => `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const lines: string[] = [];
  if (paymentMode) lines.push(`Payment Mode: ${paymentMode}`);
  if (bankWithOld !== null && (bankAmount > 0 || /bank/i.test(paymentMode))) lines.push(`Bank Amount: ${money(bankAmount)}`);
  if (cashWithOld !== null && (cashAmount > 0 || /cash/i.test(paymentMode))) lines.push(`Cash Amount: ${money(cashAmount)}`);
  if (oldBankAmount > 0) lines.push(`Old Bank Amount: ${money(oldBankAmount)}`);
  if (oldCashAmount > 0) lines.push(`Old Cash Amount: ${money(oldCashAmount)}`);
  if (oldTotal > 0) lines.push(`Total Old Amount: ${money(oldTotal)}`);
  if (currentPiTotal > 0) lines.push(`Current PI Amount: ${money(currentPiTotal)}`);

  if (isSplit) {
    const rawBankPercent = Number(value.bankPercent);
    const rawCashPercent = Number(value.cashPercent);
    const bankShare = Number.isFinite(rawBankPercent) && rawBankPercent >= 0
      ? rawBankPercent
      : currentPiTotal > 0 ? bankAmount / currentPiTotal * 100 : 0;
    const cashShare = Number.isFinite(rawCashPercent) && rawCashPercent >= 0
      ? rawCashPercent
      : currentPiTotal > 0 ? cashAmount / currentPiTotal * 100 : 0;
    lines.push(`Cash Share: ${cashShare.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`);
    lines.push(`Bank Share: ${bankShare.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`);
  }
  if (totalAmount > 0) lines.push(`Total Amount: ${money(totalAmount)}`);
  return lines.length ? lines.join('\n') : undefined;
}
