import type { ItemTaxPercentage } from './orderItemTax';
/**
 * PI commercial calculator.
 *
 * The bank percentage scales each entered unit rate before the PI is built.
 * The cash-side balance is retained for internal reconciliation only; it is
 * not rendered into the customer-facing PI.
 */
export type PiTaxMode = 'inclusive' | 'exclusive';
export type PiPaymentMode = 'cash' | 'bank' | 'split';

export interface PiLineInput {
  id: string;
  description: string;
  quantity: number;
  unitRate: number;
  gstRate: ItemTaxPercentage;
  taxMode: PiTaxMode;
}

export interface PiLineResult extends PiLineInput {
  enteredAmount: number;
  taxableAmount: number;
  gstAmount: number;
  payableAmount: number;
  bankUnitRate: number;
  bankBaseAmount: number;
  bankTaxAmount: number;
  bankInvoiceAmount: number;
  cashUnitRate: number;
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
  cashRoundOff: number;
  bankRoundOff: number;
  billingComparableTotal: number;
  grandTotal: number;
}

export interface PiAdjustments {
  transportation?: number;
  roundOff?: number;
  oldBankAmount?: number;
  oldCashAmount?: number;
  cashRoundOff?: number;
  bankRoundOff?: number;
}

const roundPaise = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

function requireMoney(value: number, field: string) {
  if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${field}`);
}

export function calculatePi(
  lines: PiLineInput[],
  paymentMode: PiPaymentMode,
  bankPercent = 100,
  adjustments: PiAdjustments = {},
): PiCalculation {
  if (!Array.isArray(lines)) throw new Error('PI lines must be an array');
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
    if (![0, 5, 12, 18, 28].includes(line.gstRate)) throw new Error('Unsupported tax percentage');
    if (line.taxMode !== 'inclusive' && line.taxMode !== 'exclusive') throw new Error('Unsupported tax mode');

    const enteredAmount = roundPaise(line.quantity * line.unitRate);
    const taxableAmount = line.taxMode === 'inclusive'
      ? roundPaise(enteredAmount / (1 + line.gstRate / 100))
      : enteredAmount;
    const gstAmount = line.taxMode === 'inclusive'
      ? roundPaise(enteredAmount - taxableAmount)
      : roundPaise(taxableAmount * line.gstRate / 100);
    const payableAmount = roundPaise(taxableAmount + gstAmount);

    // The percentage changes the PI unit rate itself. For inclusive-tax
    // prices, the scaled rate already contains tax; for exclusive prices,
    // apply the configured percentage to the scaled taxable portion.
    const bankUnitRate = roundPaise(line.unitRate * bankFraction);
    const bankEnteredAmount = roundPaise(line.quantity * bankUnitRate);
    const bankBaseAmount = line.taxMode === 'inclusive'
      ? roundPaise(bankEnteredAmount / (1 + line.gstRate / 100))
      : bankEnteredAmount;
    const bankTaxAmount = line.taxMode === 'inclusive'
      ? roundPaise(bankEnteredAmount - bankBaseAmount)
      : roundPaise(bankBaseAmount * line.gstRate / 100);
    const bankInvoiceAmount = line.taxMode === 'inclusive'
      ? bankEnteredAmount
      : roundPaise(bankBaseAmount + bankTaxAmount);
    const cashUnitRate = roundPaise(line.unitRate - bankUnitRate);
    const cashEnteredAmount = roundPaise(enteredAmount - bankEnteredAmount);
    // Keep inclusive cash price as the entered gross amount for hidden internal reconciliation.
    const cashBaseAmount = cashEnteredAmount;

    return {
      ...line,
      enteredAmount,
      taxableAmount,
      gstAmount,
      payableAmount,
      bankUnitRate,
      bankBaseAmount,
      bankTaxAmount,
      bankInvoiceAmount,
      cashUnitRate,
      cashBaseAmount,
    };
  });

  const sum = (key: keyof Pick<PiLineResult, 'taxableAmount' | 'bankBaseAmount' | 'cashBaseAmount' | 'bankTaxAmount'>) =>
    roundPaise(computed.reduce((total, line) => total + line[key], 0));
  const taxableTotal = sum('taxableAmount');
  const bankBaseTotal = sum('bankBaseAmount');
  const cashBaseTotal = sum('cashBaseAmount');
  const lineBankTax = sum('bankTaxAmount');
  const transportationBase = roundPaise(adjustments.transportation ?? 0);
  const roundOff = roundPaise(adjustments.roundOff ?? 0);
  const oldBankAmount = roundPaise(adjustments.oldBankAmount ?? 0);
  const oldCashAmount = roundPaise(adjustments.oldCashAmount ?? 0);
  const cashRoundOff = roundPaise(adjustments.cashRoundOff ?? 0);

  for (const [key, value] of Object.entries({ transportationBase, oldBankAmount, oldCashAmount })) {
    requireMoney(value, key);
  }
  const bankRoundOff = paymentMode === 'split' && bankFraction > 0 ? roundPaise(adjustments.bankRoundOff ?? 0) : 0;
  if (![roundOff, cashRoundOff, bankRoundOff].every(Number.isFinite)) throw new Error('Invalid round off');

  // This is a bank-side commercial estimate, not a tax classification by
  // payment method. Cash-side amounts remain separate and are never put on PI.
  const transportationTax = paymentMode === 'cash' ? 0 : roundPaise(transportationBase * 0.18);
  const gstTotal = roundPaise(lineBankTax + transportationTax);
  const bankPayableTotal = roundPaise(
    computed.reduce((total, line) => total + line.bankInvoiceAmount, 0)
      + (paymentMode === 'cash' ? 0 : transportationBase + transportationTax)
      + oldBankAmount
      + (paymentMode === 'cash' ? 0 : roundOff)
      + bankRoundOff,
  );
  const cashPayableTotal = roundPaise(
    cashBaseTotal + oldCashAmount + cashRoundOff
      + (paymentMode === 'cash' ? transportationBase + roundOff : 0),
  );
  const payableTotal = roundPaise(bankPayableTotal + cashPayableTotal);
  const billingComparableTotal = roundPaise(
    bankPayableTotal - oldBankAmount + cashPayableTotal - oldCashAmount,
  );

  return {
    lines: computed,
    taxableTotal,
    gstTotal,
    payableTotal,
    bankBaseTotal,
    cashBaseTotal,
    bankPayableTotal,
    cashPayableTotal,
    transportationBase,
    transportationTax,
    roundOff,
    oldBankAmount,
    oldCashAmount,
    cashRoundOff,
    bankRoundOff,
    billingComparableTotal,
    grandTotal: roundPaise(bankPayableTotal + cashPayableTotal),
  };
}

/**
 * Calculates the customer-facing PI presentation separately from payment and
 * billing records. Force mode shows the full item value and its full tax on
 * the document while the original payment-mode calculation remains the
 * authoritative internal record.
 */
export function calculatePiForDocument(
  lines: PiLineInput[],
  paymentMode: PiPaymentMode,
  bankPercent = 100,
  adjustments: PiAdjustments = {},
  forceFullValue = false,
): PiCalculation {
  const documentAdjustments = { ...adjustments, bankRoundOff: 0 };
  if (forceFullValue && paymentMode === 'cash') {
    // The forced document represents the full taxable PI, including the
    // delivery charge and its 18% tax. The saved cash/payment record remains
    // based on the selected cash calculation.
    const fullDocument = calculatePi(lines, 'bank', 100, documentAdjustments);
    const cashRecord = calculatePi(lines, 'cash', 0, adjustments);
    return {
      ...fullDocument,
      cashPayableTotal: 0,
      payableTotal: fullDocument.bankPayableTotal,
      billingComparableTotal: cashRecord.billingComparableTotal,
      grandTotal: fullDocument.bankPayableTotal,
    };
  }
  if (forceFullValue && paymentMode === 'split') {
    return calculatePi(lines, 'bank', 100, documentAdjustments);
  }
  return calculatePi(lines, paymentMode, bankPercent, documentAdjustments);
}

/** Validate a generated PI before workflows save or approve its revision. */
export function hasTaxableGeneratedPi(snapshot: unknown): boolean {
  if (typeof snapshot !== 'string' || snapshot.length > 100000) return false;
  try {
    const data = JSON.parse(snapshot);
    const { lines, paymentMode, bankPercent, forceGenerate } = data;
    const cashOnly = paymentMode === 'cash' || (paymentMode === 'split' && bankPercent === 0);
    if ((cashOnly && forceGenerate !== true) || !Array.isArray(lines) || !lines.length ||
        lines.some(line => !Number.isFinite(line?.quantity) || line.quantity <= 0 ||
          !Number.isFinite(line?.unitRate) || line.unitRate <= 0)) return false;
    return calculatePiForDocument(lines, paymentMode, bankPercent, data, forceGenerate === true).gstTotal > 0;
  } catch {
    return false;
  }
}
