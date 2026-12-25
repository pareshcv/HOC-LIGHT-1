import assert from 'node:assert/strict';
import { calculatePi, calculatePiForDocument, hasTaxableGeneratedPi, type PiLineInput } from '../src/utils/proformaInvoiceCalculator';
import { searchSuggestionCandidates } from '../server/orderItemSuggestionUtils';
import { getDefaultItemTaxPercentage, parseItemTaxPercentage } from '../src/utils/orderItemTax';
import { calculateSplitBillingProgress, compareFinalInvoiceToPi, compareBillingSplitToInvoice, validateBillingSplit, getPiBillingPaymentExpectation } from '../src/utils/billingReconciliation';
import { parseSignedMoneyDraft, sanitizeSignedMoneyDraft } from '../src/utils/signedMoneyInput';
import { sanitizePiRateDraft } from '../src/utils/piRateInput';
import { formatPiSplitShareMessage } from '../src/utils/piShareMessage';

assert.deepEqual(
  searchSuggestionCandidates(['COB BOX', 'DOB BOX', '12W COB BOX'], '12W COB BOX', 5)[0],
  '12W COB BOX',
);
assert.deepEqual(
  searchSuggestionCandidates(['COB BOX', 'DOB BOX', '12W COB BOX'], 'BOX COB 12W', 5),
  ['12W COB BOX'],
);

const finishSuggestions = [
  '213 12W BK G.BK 4K', '213 12W BK G.BK 3K', '213 12W BK G.BK 5K',
  '213 12W BK G.BK 6K', '213 12W BK CP 4K', '213 12W BK WH 4K',
  '213 12W WH G.BK 4K', '213 18W BK G.BK 4K', '210 12W BK G.BK 4K',
  '210 IP 12W BK G.BK 4K', '217 12W BK G.BK 4K',
];
for (const query of ['213 12w bk bk 4k', 'Bk 12w bk 4k 213', '213 12w bk g.bk 4k']) {
  assert.deepEqual(searchSuggestionCandidates(finishSuggestions, query), ['213 12W BK G.BK 4K']);
}

assert.deepEqual(
  getPiBillingPaymentExpectation({
    cashAmount: 2990, bankAmount: 5509, oldCashAmount: 540, oldBankAmount: 2500, billingComparableTotal: 5459,
  }),
  { cashAmount: 2450, bankAmount: 3009 },
);
assert.deepEqual(
  getPiBillingPaymentExpectation({
    cashAmount: 2990, bankAmount: 5509, generatorSnapshot: JSON.stringify({ oldCashAmount: 540, oldBankAmount: 2500 }),
    billingComparableTotal: 5459,
  }),
  { cashAmount: 2450, bankAmount: 3009 },
);

assert.equal(getDefaultItemTaxPercentage('12W COB BOX'), 5);
assert.equal(getDefaultItemTaxPercentage('DOB EMPTY PACKAGING BOX'), 5);
assert.equal(getDefaultItemTaxPercentage('PANEL CARTON'), 5);
assert.equal(getDefaultItemTaxPercentage('DOWNLIGHT BOX'), 5);
assert.equal(getDefaultItemTaxPercentage('Driver Enclosure Box'), 18);
assert.equal(getDefaultItemTaxPercentage('Driver Dabbis'), 18);
assert.equal(getDefaultItemTaxPercentage('COB Light'), 18);
assert.equal(getDefaultItemTaxPercentage('Downlight'), 18);
assert.equal(parseItemTaxPercentage('5'), 5);
assert.equal(parseItemTaxPercentage(19), null);
assert.equal(sanitizeSignedMoneyDraft('0.'), '0.');
assert.equal(sanitizeSignedMoneyDraft('-0.05'), '-0.05');
assert.equal(parseSignedMoneyDraft('0.01'), 0.01);
assert.equal(parseSignedMoneyDraft('0.06'), 0.06);
assert.equal(parseSignedMoneyDraft('-0.05'), -0.05);
assert.equal(parseSignedMoneyDraft('-0.06'), -0.06);
assert.equal(sanitizePiRateDraft('6.'), '6.');
assert.equal(sanitizePiRateDraft('6.5'), '6.5');
assert.equal(sanitizePiRateDraft('.5'), '.5');
assert.equal(sanitizePiRateDraft('1.2.3'), '1.23');
assert.equal(sanitizePiRateDraft('12345.678'), '1234.67');
assert.equal(sanitizePiRateDraft(''), '');

const shareContext = { partyName: 'RADMEV LIGHTING', salesRepName: 'Dishant' };
const approvalMessage = 'Please find attached PI for your review and approval.';
const expectedCaption = (...blocks: string[]) => blocks.join('\n\n');
assert.equal(
  formatPiSplitShareMessage({ paymentMode: 'cash', bankAmount: 0, cashAmount: 417, totalAmount: 417, billingComparableTotal: 417 }, shareContext),
  expectedCaption('Cash Amount: ₹417.00\nTotal Amount: ₹417.00', approvalMessage),
);
assert.equal(
  formatPiSplitShareMessage({ paymentMode: 'bank', bankAmount: 1232, cashAmount: 0, totalAmount: 1232, billingComparableTotal: 1232 }, shareContext),
  expectedCaption('Bank Amount: ₹1,232.00\nTotal Amount: ₹1,232.00', approvalMessage),
);
assert.equal(
  formatPiSplitShareMessage({ paymentMode: 'split', bankAmount: 740, cashAmount: 417, totalAmount: 1157, billingComparableTotal: 1157 }, shareContext),
  expectedCaption('Cash Amount: ₹417.00\nBank Amount: ₹740.00\nTotal Amount: ₹1,157.00', approvalMessage),
);
assert.equal(
  formatPiSplitShareMessage({
    paymentMode: 'cash', bankAmount: 2500, cashAmount: 5540, oldBankAmount: 2500, oldCashAmount: 540,
    billingComparableTotal: 5000, totalAmount: 8040,
  }, shareContext),
  expectedCaption('Cash Amount: ₹5,000.00\nOld Cash Amount: ₹540.00\nOld Bank Amount: ₹2,500.00\nTotal Amount: ₹8,040.00', approvalMessage),
);
assert.equal(
  formatPiSplitShareMessage({
    paymentMode: 'bank', bankAmount: 7500, cashAmount: 540, oldBankAmount: 2500, oldCashAmount: 540,
    billingComparableTotal: 5000, totalAmount: 8040,
  }, shareContext),
  expectedCaption('Bank Amount: ₹5,000.00\nOld Cash Amount: ₹540.00\nOld Bank Amount: ₹2,500.00\nTotal Amount: ₹8,040.00', approvalMessage),
);
assert.equal(
  formatPiSplitShareMessage({
    paymentMode: 'split', bankAmount: 5509, cashAmount: 2990, oldBankAmount: 2500, oldCashAmount: 540,
    billingComparableTotal: 5459, totalAmount: 8499,
  }, shareContext),
  expectedCaption('Cash Amount: ₹2,450.00\nBank Amount: ₹3,009.00\nOld Cash Amount: ₹540.00\nOld Bank Amount: ₹2,500.00\nTotal Amount: ₹8,499.00', approvalMessage),
);
assert.equal(
  formatPiSplitShareMessage({
    paymentMode: 'split', bankAmount: 5509, cashAmount: 2990, billingComparableTotal: 5459, totalAmount: 8499,
    generatorSnapshot: JSON.stringify({ oldBankAmount: 2500, oldCashAmount: 540 }),
  }, shareContext),
  expectedCaption('Cash Amount: ₹2,450.00\nBank Amount: ₹3,009.00\nOld Cash Amount: ₹540.00\nOld Bank Amount: ₹2,500.00\nTotal Amount: ₹8,499.00', approvalMessage),
);
assert.equal(formatPiSplitShareMessage(undefined, shareContext), approvalMessage);
assert.equal(
  formatPiSplitShareMessage(JSON.stringify({ paymentMode: 'split', cashAmount: 417, bankAmount: 740, totalAmount: 1157, billingComparableTotal: 1157 }), shareContext),
  expectedCaption('Cash Amount: ₹417.00\nBank Amount: ₹740.00\nTotal Amount: ₹1,157.00', approvalMessage),
);


const forceExample = [{ id: 'force', description: 'Test item', quantity: 10, unitRate: 50, gstRate: 18 as const, taxMode: 'exclusive' as const }];
const splitForceRecord = calculatePi(forceExample, 'split', 50);
const splitForceDocument = calculatePiForDocument(forceExample, 'split', 50, {}, true);
assert.equal(splitForceRecord.bankPayableTotal, 295);
assert.equal(splitForceRecord.cashPayableTotal, 250);
assert.equal(splitForceRecord.billingComparableTotal, 545);
assert.equal(splitForceDocument.bankBaseTotal, 500);
assert.equal(splitForceDocument.gstTotal, 90);
assert.equal(splitForceDocument.bankPayableTotal, 590);
assert.equal(splitForceDocument.grandTotal, 590);
const cashForceRecord = calculatePi(forceExample, 'cash', 0);
const cashSnapshot = { lines: forceExample, paymentMode: 'cash', bankPercent: 0 };
assert.equal(hasTaxableGeneratedPi(JSON.stringify(cashSnapshot)), false);
assert.equal(hasTaxableGeneratedPi(JSON.stringify({ ...cashSnapshot, forceGenerate: true })), true);
assert.equal(hasTaxableGeneratedPi(JSON.stringify({ ...cashSnapshot, paymentMode: 'bank', bankPercent: 100 })), true);
assert.equal(hasTaxableGeneratedPi(JSON.stringify({ ...cashSnapshot, forceGenerate: true, lines: forceExample.map(line => ({ ...line, gstRate: 0 })) })), false);

const cashForceDocument = calculatePiForDocument(forceExample, 'cash', 0, {}, true);
assert.equal(cashForceRecord.cashPayableTotal, 500);
assert.equal(cashForceRecord.billingComparableTotal, 500);
assert.equal(cashForceDocument.gstTotal, 90);
assert.equal(cashForceDocument.bankPayableTotal, 590);
assert.equal(calculatePiForDocument(forceExample, 'split', 50, {}, false).grandTotal, 545);

const forceCashTransportRecord = calculatePi(forceExample, 'cash', 0, { transportation: 100 });
const forceCashTransport = calculatePiForDocument(forceExample, 'cash', 0, { transportation: 100 }, true);
assert.equal(forceCashTransportRecord.cashPayableTotal, 600);
assert.equal(forceCashTransport.transportationBase, 100);
assert.equal(forceCashTransport.transportationTax, 18);
assert.equal(forceCashTransport.gstTotal, 108);
assert.equal(forceCashTransport.bankBaseTotal, 500);
assert.equal(forceCashTransport.billingComparableTotal, 600);
assert.equal(forceCashTransport.bankPayableTotal, 708);

const splitPending = calculateSplitBillingProgress([
  { quantity: 3, invoiceAmount: 300, status: 'billed' }
], 10);
assert.deepEqual(splitPending, { billedQuantity: 3, totalInvoiceAmount: 300, complete: false });
const splitComplete = calculateSplitBillingProgress([
  { quantity: 3, invoiceAmount: 300, status: 'billed' },
  { quantity: 7, invoiceAmount: 720, status: 'billed' },
  { quantity: 2, invoiceAmount: 200, status: 'pending' }
], 10);
assert.deepEqual(splitComplete, { billedQuantity: 10, totalInvoiceAmount: 1020, complete: true });
assert.deepEqual(compareFinalInvoiceToPi(1020, 1021.25), {
  expected: 1020, actual: 1021.25, difference: 1.25, matched: false
});

const billingSplitFixture = compareBillingSplitToInvoice(2443, { cashAmount: 2160, bankAmount: 283.2 });
assert.deepEqual(billingSplitFixture, {
  valid: true, matched: false, invoicePaise: 244300, cashPaise: 216000,
  bankPaise: 28320, splitPaise: 244320, differencePaise: 20
});
const roundingNeedsConfirmation = validateBillingSplit(2443, { cashAmount: 2160, bankAmount: 283.2 }, true, false);
assert.equal(roundingNeedsConfirmation.ok, false);
assert.equal(roundingNeedsConfirmation.status, 409);
assert.equal(roundingNeedsConfirmation.split.differencePaise, 20);
const forcedRounding = validateBillingSplit(2443, { cashAmount: 2160, bankAmount: 283.2 }, true, true);
assert.equal(forcedRounding.ok, true);
assert.equal(forcedRounding.split.cashPaise, 216000);
assert.equal(forcedRounding.split.bankPaise, 28320);
assert.equal(forcedRounding.split.invoicePaise, 244300);
assert.equal(validateBillingSplit(0.3, { cashAmount: 0.1, bankAmount: 0.2 }, true, false).ok, true);
assert.equal(validateBillingSplit(2443, { cashAmount: 2000, bankAmount: 200 }, true, true).status, 400);
assert.equal(validateBillingSplit(2443, { cashAmount: '', bankAmount: 283.2 }, true, true).message, 'Enter valid non-negative Cash and Bank amounts.');
assert.equal(validateBillingSplit(2443, { cashAmount: -1, bankAmount: 2444 }, true, true).status, 400);


const mixedLines: PiLineInput[] = [
  { id: '1', description: 'Box', quantity: 500, unitRate: 10, gstRate: 5, taxMode: 'exclusive' },
  { id: '2', description: 'Item 2', quantity: 100, unitRate: 30, gstRate: 18, taxMode: 'exclusive' },
  { id: '3', description: 'Item 3', quantity: 200, unitRate: 38, gstRate: 18, taxMode: 'exclusive' },
  { id: '4', description: 'Item 4', quantity: 200, unitRate: 50, gstRate: 18, taxMode: 'exclusive' },
];

const split = calculatePi(mixedLines, 'split', 50);
assert.equal(split.taxableTotal, 25_600);
assert.equal(split.bankBaseTotal, 12_800);
assert.equal(split.cashBaseTotal, 12_800);
assert.equal(split.gstTotal, 1_979);
assert.equal(split.lines[0].bankUnitRate, 5);
assert.equal(split.lines[0].bankInvoiceAmount, 2_625);
assert.equal(split.bankPayableTotal, 14_779);
assert.equal(split.cashPayableTotal, 12_800);
assert.equal(split.grandTotal, 27_579);
assert.equal(split.lines[1].bankBaseAmount, 1_500);
assert.equal(split.billingComparableTotal, 27_579);

const inclusiveSplit = calculatePi(
  [{ id: 'incl', description: 'Inclusive item', quantity: 100, unitRate: 10, gstRate: 18, taxMode: 'inclusive' }],
  'split',
  50,
);
assert.equal(inclusiveSplit.lines[0].bankUnitRate, 5);
assert.equal(inclusiveSplit.lines[0].bankBaseAmount, 423.73);
assert.equal(inclusiveSplit.lines[0].bankInvoiceAmount, 500);
assert.equal(inclusiveSplit.gstTotal, 76.27);
assert.equal(inclusiveSplit.bankPayableTotal, 500);
assert.equal(inclusiveSplit.cashPayableTotal, 500);

const bankTransport = calculatePi([], 'bank', 100, { transportation: 100 });
assert.equal(bankTransport.transportationTax, 18);
assert.equal(bankTransport.bankPayableTotal, 118);
assert.equal(bankTransport.grandTotal, 118);

const splitTransport = calculatePi([], 'split', 50, { transportation: 100 });
assert.equal(splitTransport.transportationTax, 18);
assert.equal(splitTransport.bankPayableTotal, 118);
assert.equal(splitTransport.cashPayableTotal, 0);

const cashTransport = calculatePi([], 'cash', 0, { transportation: 120 });
assert.equal(cashTransport.transportationTax, 0);
assert.equal(cashTransport.cashPayableTotal, 120);

const adjustments = calculatePi(
  [{ id: 'x', description: 'Test', quantity: 1, unitRate: 100, gstRate: 18, taxMode: 'exclusive' }],
  'split',
  50,
  { roundOff: 2.25, oldBankAmount: 10.5, oldCashAmount: 20.75 },
);
assert.equal(adjustments.bankPayableTotal, 71.75);
assert.equal(adjustments.cashPayableTotal, 70.75);
assert.equal(adjustments.grandTotal, 142.5);
assert.equal(adjustments.billingComparableTotal, 111.25);
const cashRounded = calculatePi(
  [{ id: 'cash', description: 'Cash item', quantity: 1, unitRate: 10.25, gstRate: 18, taxMode: 'exclusive' }],
  'split',
  40,
  { oldBankAmount: 100, oldCashAmount: 50, cashRoundOff: -0.25 },
);
assert.equal(cashRounded.cashPayableTotal, 55.9);
assert.equal(cashRounded.billingComparableTotal, 10.74);

assert.throws(() => calculatePi(mixedLines, 'split', 101), /Bank percentage/);
assert.throws(() => calculatePi(mixedLines, 'unknown' as never, 50), /Unsupported payment mode/);

const bankRoundOffLines: PiLineInput[] = [
  { id: 'bank-rounding', description: 'Bank rounding', quantity: 1, unitRate: 100, gstRate: 18, taxMode: 'exclusive' },
];
const roundedSplit = calculatePi(bankRoundOffLines, 'split', 50, { bankRoundOff: -0.09, cashRoundOff: 0.5 });
assert.equal(roundedSplit.bankPayableTotal, 58.91);
assert.equal(roundedSplit.cashPayableTotal, 50.5);
assert.equal(roundedSplit.billingComparableTotal, 109.41);
assert.equal(calculatePiForDocument(bankRoundOffLines, 'split', 50, { bankRoundOff: -0.09 }).bankPayableTotal, 59);
assert.equal(calculatePi(bankRoundOffLines, 'cash', 0, { bankRoundOff: -0.09 }).cashPayableTotal, 100);
assert.equal(calculatePi(bankRoundOffLines, 'split', 0, { bankRoundOff: -0.09 }).bankPayableTotal, 0);

assert.equal(calculatePi(bankRoundOffLines, 'bank', 100, { bankRoundOff: -0.09 }).bankPayableTotal, 118);

console.log('PI calculator regression checks passed.');
