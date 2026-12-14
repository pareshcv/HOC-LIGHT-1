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

function readPaymentBreakdown(value: PiSharePaymentBreakdown | string | null | undefined): PiSharePaymentBreakdown {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value !== 'string') return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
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
export function formatPiSplitShareMessage(value: PiSharePaymentBreakdown | string | null | undefined, _context?: PiShareMessageContext): string {
  const message = 'Please find attached PI for your review and approval.';
  if (!value) return message;

  const payment = readPaymentBreakdown(value);
  const snapshot = readGeneratorSnapshot(payment.generatorSnapshot);
  const bankWithOld = asNonNegativeAmount(payment.bankAmount);
  const cashWithOld = asNonNegativeAmount(payment.cashAmount);
  const oldBankAmount = asNonNegativeAmount(payment.oldBankAmount) ?? asNonNegativeAmount(snapshot.oldBankAmount) ?? 0;
  const oldCashAmount = asNonNegativeAmount(payment.oldCashAmount) ?? asNonNegativeAmount(snapshot.oldCashAmount) ?? 0;
  const bankAmount = bankWithOld === null ? null : Math.max(0, Math.round((bankWithOld - oldBankAmount + Number.EPSILON) * 100) / 100);
  const cashAmount = cashWithOld === null ? null : Math.max(0, Math.round((cashWithOld - oldCashAmount + Number.EPSILON) * 100) / 100);
  const oldTotal = Math.round((oldBankAmount + oldCashAmount + Number.EPSILON) * 100) / 100;
  const currentPiTotal = asNonNegativeAmount(payment.billingComparableTotal)
    ?? Math.round((((bankAmount ?? 0) + (cashAmount ?? 0) + Number.EPSILON) * 100)) / 100;
  const totalAmount = asNonNegativeAmount(payment.totalAmount)
    ?? Math.round((currentPiTotal + oldTotal + Number.EPSILON) * 100) / 100;

  const rawMode = String(payment.paymentMode || '').trim().toLowerCase();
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
  if (lines.length > 0 || oldTotal > 0) lines.push(`Total Amount: ${money(totalAmount)}`);

  const blocks: string[] = [];
  if (lines.length) blocks.push(lines.join('\n'));
  blocks.push(message);
  return blocks.join('\n\n');
}
