export type PiShareMessageContext = {
  partyName?: unknown;
  salesRepName?: unknown;
};

export type PiSharePaymentBreakdown = {
  paymentMode?: unknown;
  bankAmount?: unknown;
  cashAmount?: unknown;
  totalAmount?: unknown;
  billingComparableTotal?: unknown;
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

/** Format only applicable current and old PI payment amounts for the image-share caption. */
export function formatPiSplitShareMessage(value: PiSharePaymentBreakdown | null | undefined, context: PiShareMessageContext = {}): string | undefined {
  if (!value) return undefined;

  const snapshot = readGeneratorSnapshot(value.generatorSnapshot);
  const bankWithOld = asNonNegativeAmount(value.bankAmount);
  const cashWithOld = asNonNegativeAmount(value.cashAmount);
  const oldBankAmount = asNonNegativeAmount(value.oldBankAmount) ?? asNonNegativeAmount(snapshot.oldBankAmount) ?? 0;
  const oldCashAmount = asNonNegativeAmount(value.oldCashAmount) ?? asNonNegativeAmount(snapshot.oldCashAmount) ?? 0;
  const bankAmount = bankWithOld === null ? null : Math.max(0, Math.round((bankWithOld - oldBankAmount + Number.EPSILON) * 100) / 100);
  const cashAmount = cashWithOld === null ? null : Math.max(0, Math.round((cashWithOld - oldCashAmount + Number.EPSILON) * 100) / 100);
  const oldTotal = Math.round((oldBankAmount + oldCashAmount + Number.EPSILON) * 100) / 100;
  const currentPiTotal = asNonNegativeAmount(value.billingComparableTotal)
    ?? Math.round((((bankAmount ?? 0) + (cashAmount ?? 0) + Number.EPSILON) * 100)) / 100;
  const totalAmount = asNonNegativeAmount(value.totalAmount)
    ?? Math.round((currentPiTotal + oldTotal + Number.EPSILON) * 100) / 100;

  const rawMode = String(value.paymentMode || '').trim().toLowerCase();
  const isSplit = /split/.test(rawMode) || (!rawMode && (bankAmount ?? 0) > 0 && (cashAmount ?? 0) > 0);
  const isCash = /cash/.test(rawMode);
  const isBank = /bank/.test(rawMode);
  const money = (amount: number) => `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const lines: string[] = [];

  if (isSplit) {
    if ((cashAmount ?? 0) > 0) lines.push(`Cash Amount: ${money(cashAmount ?? 0)}`);
    if ((bankAmount ?? 0) > 0) lines.push(`Bank Amount: ${money(bankAmount ?? 0)}`);
  } else if (isCash) {
    if (cashAmount !== null) lines.push(`Cash Amount: ${money(cashAmount)}`);
  } else if (isBank) {
    if (bankAmount !== null) lines.push(`Bank Amount: ${money(bankAmount)}`);
  } else {
    if ((cashAmount ?? 0) > 0) lines.push(`Cash Amount: ${money(cashAmount ?? 0)}`);
    if ((bankAmount ?? 0) > 0) lines.push(`Bank Amount: ${money(bankAmount ?? 0)}`);
  }

  if (oldCashAmount > 0) lines.push(`Old Cash Amount: ${money(oldCashAmount)}`);
  if (oldBankAmount > 0) lines.push(`Old Bank Amount: ${money(oldBankAmount)}`);
  if (isSplit || oldTotal > 0) lines.push(`Total Amount: ${money(totalAmount)}`);

  const partyName = typeof context.partyName === 'string' ? context.partyName.trim() : '';
  const salesRepName = typeof context.salesRepName === 'string' ? context.salesRepName.trim() : '';
  const message = 'Please find attached Proforma Invoice for your review and approval.';
  const blocks: string[] = [];
  if (partyName) blocks.push(partyName);
  blocks.push(message);
  if (lines.length) blocks.push(lines.join('\n'));
  if (salesRepName) blocks.push(`Regards,\n${salesRepName}`);
  return blocks.join('\n\n');
}
