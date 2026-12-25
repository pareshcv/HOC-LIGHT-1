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

export function moneyToPaise(value: unknown): number | null {
  if (value == null || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

export function compareFinalInvoiceToPi(expectedPiAmount: number, finalInvoiceAmount: number) {
  const expectedPaise = moneyToPaise(expectedPiAmount) ?? 0;
  const actualPaise = moneyToPaise(finalInvoiceAmount) ?? 0;
  const expected = expectedPaise / 100;
  const actual = actualPaise / 100;
  const differencePaise = actualPaise - expectedPaise;
  return { expected, actual, difference: differencePaise / 100, matched: differencePaise === 0 };
}

export function compareBillingSplitToInvoice(invoiceAmount: unknown, paymentAmounts: any) {
  const invoicePaise = moneyToPaise(invoiceAmount);
  const cashPaise = moneyToPaise(paymentAmounts?.cashAmount);
  const bankPaise = moneyToPaise(paymentAmounts?.bankAmount);
  if (invoicePaise == null || cashPaise == null || bankPaise == null || cashPaise < 0 || bankPaise < 0) {
    return { valid: false, matched: false, invoicePaise, cashPaise, bankPaise, splitPaise: null, differencePaise: null };
  }
  const splitPaise = cashPaise + bankPaise;
  const differencePaise = splitPaise - invoicePaise;
  return { valid: true, matched: differencePaise === 0, invoicePaise, cashPaise, bankPaise, splitPaise, differencePaise };
}

export function describeBillingSplitMismatch(invoiceAmount: unknown, paymentAmounts: any): string {
  const split = compareBillingSplitToInvoice(invoiceAmount, paymentAmounts);
  if (!split.valid) return 'Enter valid non-negative Cash and Bank amounts.';
  const format = (paise: number) => (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const difference = Math.abs(Number(split.differencePaise));
  return `Cash (₹${format(Number(split.cashPaise))}) + Bank (₹${format(Number(split.bankPaise))}) = ₹${format(Number(split.splitPaise))}, which differs from Invoice Amount ₹${format(Number(split.invoicePaise))} by ₹${format(difference)}.`;
}

export function validateBillingSplit(invoiceAmount: unknown, paymentAmounts: any, required: boolean, forceToSave: boolean) {
  const split = compareBillingSplitToInvoice(invoiceAmount, paymentAmounts);
  if (!required) return { ok: true as const, split };
  if (!split.valid) return { ok: false as const, status: 400 as const, code: 'INVALID_BILLING_SPLIT', message: 'Enter valid non-negative Cash and Bank amounts.', split };
  if (Math.abs(Number(split.differencePaise)) > 100) {
    return { ok: false as const, status: 400 as const, code: 'BILLING_SPLIT_MISMATCH', message: describeBillingSplitMismatch(invoiceAmount, paymentAmounts), split };
  }
  if (Number(split.differencePaise) !== 0 && !forceToSave) {
    return { ok: false as const, status: 409 as const, code: 'BILLING_SPLIT_ROUNDING_CONFIRMATION_REQUIRED', message: describeBillingSplitMismatch(invoiceAmount, paymentAmounts), split };
  }
  return { ok: true as const, split };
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
