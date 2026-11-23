/**
 * Proforma invoice calculation primitives.
 *
 * Payment allocation is not a GST exemption. GST is computed on the full
 * taxable line value; the resulting payable amount can then be allocated
 * across bank/cash according to the selected collection percentage.
 * Rates are explicitly supplied per line after HSN verification.
 */
export type PiTaxMode = 'inclusive' | 'exclusive';
export type PiPaymentMode = 'cash' | 'bank' | 'split';
export interface PiLineInput {
  id: string;
  description: string;
  quantity: number;
  unitRate: number;
  gstRate: 5 | 18;
  taxMode: PiTaxMode;
}
export interface PiLineResult extends PiLineInput {
  enteredAmount: number;
  taxableAmount: number;
  gstAmount: number;
  payableAmount: number;
  bankBaseAmount: number;
  cashBaseAmount: number;
}
export interface PiCalculation {
  lines: PiLineResult[];
  taxableTotal: number;
  gstTotal: number;
  payableTotal: number;
  bankBaseTotal: number;
  cashBaseTotal: number;
  bankPayableTotal: number;
  cashPayableTotal: number;
  transportationBase: number;
  transportationTax: number;
  roundOff: number;
  oldBankAmount: number;
  oldCashAmount: number;
  grandTotal: number;
}
const roundPaise = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;
function requireMoney(value: number, field: string) {
  if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${field}`);
}
export interface PiAdjustments {
  transportation?: number;
  roundOff?: number;
  oldBankAmount?: number;
  oldCashAmount?: number;
}

export function calculatePi(lines: PiLineInput[], paymentMode: PiPaymentMode, bankPercent = 100, adjustments: PiAdjustments = {}): PiCalculation {
  if (!['cash', 'bank', 'split'].includes(paymentMode)) {
    throw new Error('Unsupported payment mode');
  }
  if (!Number.isFinite(bankPercent) || bankPercent < 0 || bankPercent > 100) {
    throw new Error('Bank percentage must be between 0 and 100');
  }
  const bankFraction = paymentMode === 'cash' ? 0 : paymentMode === 'bank' ? 1 : bankPercent / 100;
  const computed = lines.map((line): PiLineResult => {
    requireMoney(line.quantity, 'quantity');
    requireMoney(line.unitRate, 'unit rate');
    if (line.gstRate !== 5 && line.gstRate !== 18) throw new Error('Unsupported GST rate');
    if (line.taxMode !== 'inclusive' && line.taxMode !== 'exclusive') {
      throw new Error('Unsupported tax mode');
    }
    const enteredAmount = roundPaise(line.quantity * line.unitRate);
    const taxableAmount = line.taxMode === 'inclusive'
      ? roundPaise(enteredAmount / (1 + line.gstRate / 100))
      : enteredAmount;
    const gstAmount = line.taxMode === 'inclusive'
      ? roundPaise(enteredAmount - taxableAmount)
      : roundPaise(taxableAmount * line.gstRate / 100);
    const payableAmount = roundPaise(taxableAmount + gstAmount);
    const bankBaseAmount = roundPaise(taxableAmount * bankFraction);
    const cashBaseAmount = roundPaise(taxableAmount - bankBaseAmount);
    return { ...line, enteredAmount, taxableAmount, gstAmount, payableAmount, bankBaseAmount, cashBaseAmount };
  });
  const sum = (key: keyof Pick<PiLineResult, 'taxableAmount' | 'gstAmount' | 'payableAmount' | 'bankBaseAmount' | 'cashBaseAmount'>) =>
    roundPaise(computed.reduce((total, line) => total + line[key], 0));
  const taxableTotal = sum('taxableAmount');
  const fraction = bankFraction;
  const transportationBase = roundPaise(adjustments.transportation ?? 0);
  const roundOff = roundPaise(adjustments.roundOff ?? 0);
  const oldBankAmount = roundPaise(adjustments.oldBankAmount ?? 0);
  const oldCashAmount = roundPaise(adjustments.oldCashAmount ?? 0);
  for (const [key, value] of Object.entries({ transportationBase, oldBankAmount, oldCashAmount })) requireMoney(value, key);
  if (!Number.isFinite(roundOff)) throw new Error('Invalid round off');
  // Commercial payment estimate. The cash portion must not be represented as
  // legally GST-exempt merely because it is paid in cash.
  // Sum the rounded line allocations so the totals always reconcile exactly
  // with the amounts shown for each item.
  const bankBaseTotal = sum('bankBaseAmount');
  const cashBaseTotal = sum('cashBaseAmount');
  const lineBankTax = roundPaise(computed.reduce((total, line) =>
    total + roundPaise(line.bankBaseAmount * line.gstRate / 100), 0));
  const transportationTax = paymentMode === 'cash' ? 0 : roundPaise(transportationBase * 0.18);
  const gstTotal = roundPaise(lineBankTax + transportationTax);
  const bankPayableTotal = roundPaise(bankBaseTotal + lineBankTax
    + (paymentMode === 'cash' ? 0 : transportationBase + transportationTax)
    + oldBankAmount + (paymentMode === 'cash' ? 0 : roundOff));
  const cashPayableTotal = roundPaise(cashBaseTotal + oldCashAmount
    + (paymentMode === 'cash' ? transportationBase + roundOff : 0));
  const payableTotal = roundPaise(taxableTotal + gstTotal + transportationBase);
  return {
    lines: computed, taxableTotal, gstTotal, payableTotal,
    bankBaseTotal, cashBaseTotal, bankPayableTotal, cashPayableTotal,
    transportationBase, transportationTax, roundOff, oldBankAmount, oldCashAmount,
    grandTotal: roundPaise(bankPayableTotal + cashPayableTotal)
  };
}
