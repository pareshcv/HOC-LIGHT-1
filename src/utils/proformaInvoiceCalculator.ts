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
}
const roundPaise = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;
function requireMoney(value: number, field: string) {
  if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${field}`);
}
export function calculatePi(lines: PiLineInput[], paymentMode: PiPaymentMode, bankPercent = 100): PiCalculation {
  if (!Number.isFinite(bankPercent) || bankPercent < 0 || bankPercent > 100) {
    throw new Error('Bank percentage must be between 0 and 100');
  }
  const bankFraction = paymentMode === 'cash' ? 0 : paymentMode === 'bank' ? 1 : bankPercent / 100;
  const computed = lines.map((line): PiLineResult => {
    requireMoney(line.quantity, 'quantity');
    requireMoney(line.unitRate, 'unit rate');
    if (line.gstRate !== 5 && line.gstRate !== 18) throw new Error('Unsupported GST rate');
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
  const gstTotal = sum('gstAmount');
  const payableTotal = sum('payableAmount');
  const bankBaseTotal = sum('bankBaseAmount');
  const cashBaseTotal = sum('cashBaseAmount');
  // Allocation of tax follows the same payment ratio. Never omit tax on cash.
  const bankPayableTotal = roundPaise(payableTotal * bankFraction);
  return {
    lines: computed, taxableTotal, gstTotal, payableTotal,
    bankBaseTotal, cashBaseTotal, bankPayableTotal,
    cashPayableTotal: roundPaise(payableTotal - bankPayableTotal)
  };
}
