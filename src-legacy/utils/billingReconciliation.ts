export type SplitInvoicePart = {
  quantity: number;
  invoiceAmount: number;
  status?: string;
};

export type SplitBillingProgress = {
  billedQuantity: number;
  totalInvoiceAmount: number;
  complete: boolean;
};

/** Aggregate only recorded split invoices; old receivables are intentionally excluded. */
export function calculateSplitBillingProgress(
  parts: SplitInvoicePart[],
  targetQuantity: number,
): SplitBillingProgress {
  const included = (Array.isArray(parts) ? parts : []).filter(part =>
    ['billed', 'dispatched'].includes(String(part?.status || 'billed').toLowerCase())
  );
  const billedQuantity = Math.round(included.reduce(
    (sum, part) => sum + Math.max(0, Number(part.quantity) || 0), 0
  ) * 1000) / 1000;
  const totalInvoiceAmount = Math.round(included.reduce(
    (sum, part) => sum + Math.max(0, Number(part.invoiceAmount) || 0), 0
  ) * 100) / 100;
  const target = Math.max(0, Number(targetQuantity) || 0);
  return { billedQuantity, totalInvoiceAmount, complete: target > 0 && billedQuantity >= target };
}

export function compareFinalInvoiceToPi(expectedPiAmount: number, finalInvoiceAmount: number) {
  const expected = Math.round((Number(expectedPiAmount) + Number.EPSILON) * 100) / 100;
  const actual = Math.round((Number(finalInvoiceAmount) + Number.EPSILON) * 100) / 100;
  const difference = Math.round((actual - expected + Number.EPSILON) * 100) / 100;
  return { expected, actual, difference, matched: Math.abs(difference) < 0.01 };
}

export type BillingPaymentAmounts = { cashAmount: number; bankAmount: number };

/** Compare only payment amounts for this order, excluding old balances shown on the PI. */
export function getPiBillingPaymentExpectation(pi: Record<string, any> | null): BillingPaymentAmounts | null {
  if (!pi || pi.cashAmount == null || pi.bankAmount == null) return null;
  let snapshot = pi.generatorSnapshot;
  if (typeof snapshot === 'string') {
    try { snapshot = JSON.parse(snapshot); } catch { snapshot = {}; }
  }
  const oldCashAmount = Number(pi.oldCashAmount ?? snapshot?.oldCashAmount ?? 0);
  const oldBankAmount = Number(pi.oldBankAmount ?? snapshot?.oldBankAmount ?? 0);
  if (![oldCashAmount, oldBankAmount].every(value => Number.isFinite(value) && value >= 0)) return null;
  const cashAmount = Math.round((Number(pi.cashAmount) - oldCashAmount) * 100) / 100;
  const bankAmount = Math.round((Number(pi.bankAmount) - oldBankAmount) * 100) / 100;
  if (![cashAmount, bankAmount].every(value => Number.isFinite(value) && value >= 0)) return null;
  if (!compareFinalInvoiceToPi(Number(pi.billingComparableTotal), cashAmount + bankAmount).matched) return null;
  return { cashAmount, bankAmount };
}

export function getBillingPaymentAmounts(value: any): BillingPaymentAmounts | null {
  if (!value || value.cashAmount == null || value.bankAmount == null ||
      value.cashAmount === '' || value.bankAmount === '') return null;
  const cashAmount = Number(value.cashAmount);
  const bankAmount = Number(value.bankAmount);
  return [cashAmount, bankAmount].every(amount => Number.isFinite(amount) && amount >= 0)
    ? { cashAmount: Math.round(cashAmount * 100) / 100, bankAmount: Math.round(bankAmount * 100) / 100 }
    : null;
}

export function compareBillingPaymentAmounts(expected: BillingPaymentAmounts | null, actual: BillingPaymentAmounts | null) {
  if (!expected || !actual) return undefined;
  const cash = compareFinalInvoiceToPi(expected.cashAmount, actual.cashAmount);
  const bank = compareFinalInvoiceToPi(expected.bankAmount, actual.bankAmount);
  return { cash, bank, matched: cash.matched && bank.matched };
}
