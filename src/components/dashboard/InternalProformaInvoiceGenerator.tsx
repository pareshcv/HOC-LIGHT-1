import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { calculatePi, calculatePiForDocument, type PiLineInput, type PiPaymentMode } from '../../utils/proformaInvoiceCalculator';
import { parseSignedMoneyDraft, sanitizeSignedMoneyDraft } from '../../utils/signedMoneyInput';
import { getDefaultItemTaxPercentage, parseItemTaxPercentage, type ItemTaxPercentage } from '../../utils/orderItemTax';

type BankDetails = {
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  bankAddress: string;
  branch: string;
  qrCodeUrl: string;
};

type Props = {
  referenceId: string;
  party: string;
  mobile?: string;
  customerState?: string;
  customerCity?: string;
  items: any[];
  initialSnapshot?: Record<string, any> | null;
  onGenerated: (image: string, filename: string, paymentBreakdown?: Record<string, number | string>) => void;
};

const asMoney = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const initialLines = (items: any[]): PiLineInput[] => items
  .filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected)
  .map((item, index) => ({
    id: String(item.id || index),
    description: String(item.productName || item.modelNumber || item.description || item.itemName || 'Item'),
    quantity: Number(item.quantity || 0),
    unitRate: Number(item.quotedPrice ?? item.rate ?? item.unitRate ?? item.price ?? 0) || 0,
    gstRate: parseItemTaxPercentage(item.taxPercentage ?? item.gstRate ?? item.taxPercent) ?? getDefaultItemTaxPercentage(item.productName || item.modelNumber || item.description),
    taxMode: item.taxMode === 'inclusive' ? 'inclusive' : 'exclusive',
  }));

const GUJARAT_CITY_NAMES = ['Ahmedabad','Surat','Vadodara','Baroda','Rajkot','Bhavnagar','Jamnagar','Junagadh','Gandhinagar','Anand','Bharuch','Navsari','Valsad','Morbi','Mehsana','Surendranagar','Porbandar','Amreli','Nadiad','Vapi','Dahod','Godhra','Palanpur','Veraval','Gondal','Botad','Patan','Bardoli','Jetpur'];
const isGujaratParty = (state: string, city: string) =>
  /\bgujarat\b/i.test(state) || GUJARAT_CITY_NAMES.some(name => new RegExp(`\\b${name}\\b`, 'i').test(city));

export const InternalProformaInvoiceGenerator: React.FC<Props> = ({ referenceId, party, mobile, customerState = '', customerCity = '', items, initialSnapshot, onGenerated }) => {
  const [lines, setLines] = useState<PiLineInput[]>(() => Array.isArray(initialSnapshot?.lines) ? initialSnapshot.lines as PiLineInput[] : initialLines(items));
  const [paymentMode, setPaymentMode] = useState<PiPaymentMode>(() => initialSnapshot?.paymentMode || 'bank');
  const [forceGenerate, setForceGenerate] = useState(() => initialSnapshot?.forceGenerate === true || Number(initialSnapshot?.forceGenerate) === 1);
  const [needTaxChange, setNeedTaxChange] = useState(() => initialSnapshot?.needTaxChange === true);
  const [bankPercent, setBankPercent] = useState(Number(initialSnapshot?.bankPercent ?? 50));
  const [transportation, setTransportation] = useState(Number(initialSnapshot?.transportation ?? 0));
  const [roundOff, setRoundOff] = useState(() => Number(initialSnapshot?.roundOff) ? String(initialSnapshot?.roundOff) : '');
  const [oldBankAmount, setOldBankAmount] = useState(Number(initialSnapshot?.oldBankAmount ?? 0));
  const [oldCashAmount, setOldCashAmount] = useState(Number(initialSnapshot?.oldCashAmount ?? 0));
  const [cashRoundOff, setCashRoundOff] = useState(() => Number(initialSnapshot?.cashRoundOff) ? String(initialSnapshot?.cashRoundOff) : '');
  const [bankDetails, setBankDetails] = useState<BankDetails | null>(null);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/accounting/bank-details')
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (active) setBankDetails(data?.bankDetails || null); })
      .catch(() => { if (active) setBankDetails(null); });
    return () => { active = false; };
  }, []);

  const roundOffAmount = parseSignedMoneyDraft(roundOff);
  const cashRoundOffAmount = parseSignedMoneyDraft(cashRoundOff);
  const totals = useMemo(() => {
    try {
      return calculatePi(lines, paymentMode, bankPercent, {
        transportation, roundOff: roundOffAmount, oldBankAmount, oldCashAmount, cashRoundOff: cashRoundOffAmount
      });
    } catch {
      return null;
    }
  }, [lines, paymentMode, bankPercent, transportation, roundOff, roundOffAmount, oldBankAmount, oldCashAmount, cashRoundOff, cashRoundOffAmount]);

  const invoiceTotals = useMemo(() => {
    try {
      return calculatePiForDocument(lines, paymentMode, bankPercent, {
        transportation, roundOff: roundOffAmount, oldBankAmount, oldCashAmount, cashRoundOff: cashRoundOffAmount
      }, forceGenerate);
    } catch {
      return null;
    }
  }, [lines, paymentMode, bankPercent, transportation, roundOff, roundOffAmount, oldBankAmount, oldCashAmount, cashRoundOff, cashRoundOffAmount, forceGenerate]);

  const updateLine = (index: number, patch: Partial<PiLineInput>) =>
    setLines(current => current.map((line, i) => i === index ? { ...line, ...patch } : line));
  const allTaxRatesMatch = lines.length > 0 && lines.every(line => line.gstRate === lines[0].gstRate);
  const sharedTaxRate = allTaxRatesMatch ? String(lines[0].gstRate) : '';
  const allTaxModesMatch = lines.length > 0 && lines.every(line => line.taxMode === lines[0].taxMode);
  const sharedTaxMode = allTaxModesMatch ? lines[0].taxMode : '';
  const hasBankPayment = paymentMode === 'bank' || (paymentMode === 'split' && bankPercent > 0);
  const invoiceIncludesTax = paymentMode !== 'cash' || forceGenerate;

  const saveImage = async () => {
    if (!previewRef.current || !totals || !invoiceTotals || lines.length === 0 || lines.some(line => line.quantity <= 0 || line.unitRate <= 0)) {
      setError('Enter a quantity and rate for every item before generating the PI.');
      return;
    }
    if (hasBankPayment && (!bankDetails?.accountHolder || !bankDetails?.accountNumber || !bankDetails?.ifsc || !bankDetails?.bankName || !bankDetails?.branch || !bankDetails?.bankAddress || !bankDetails?.qrCodeUrl)) {
      setError('Add the Accounting bank details before generating a PI that includes a bank payment.');
      return;
    }

    setWorking(true);
    setError('');
    try {
      if (previewScrollRef.current) previewScrollRef.current.scrollLeft = 0;
      const image = await toPng(previewRef.current, { backgroundColor: '#ffffff', pixelRatio: 2, cacheBust: true });
      const filename = `PI-${referenceId.replace(/[^a-zA-Z0-9-]/g, '-')}.png`;
      const uploadResponse = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl: image, name: filename }),
      });
      const uploadData = await uploadResponse.json();
      if (!uploadResponse.ok || !uploadData.url) {
        throw new Error(uploadData.error || 'PI image upload failed.');
      }
      onGenerated(uploadData.url, filename, {
        paymentMode, bankPercent: paymentMode === 'bank' ? 100 : paymentMode === 'cash' ? 0 : bankPercent,
        bankAmount: totals.bankPayableTotal, cashAmount: totals.cashPayableTotal,
        totalAmount: totals.grandTotal, piDisplayTotal: invoiceTotals.bankPayableTotal, billingComparableTotal: totals.billingComparableTotal,
        forceGenerate: forceGenerate ? 1 : 0,
        transportationAmount: totals.transportationBase + totals.transportationTax,
        cashRoundOff: totals.cashRoundOff,
        generatorSnapshot: JSON.stringify({
          lines, paymentMode, bankPercent, transportation, roundOff: roundOffAmount,
          oldBankAmount, oldCashAmount, cashRoundOff: cashRoundOffAmount, forceGenerate, totals, invoiceTotals
        })
      });
    } catch {
      setError('Could not generate the complete PI image. Please check the bank QR image and retry.');
    } finally {
      setWorking(false);
    }
  };

  return <section className="space-y-2 rounded-xl border p-2 sm:space-y-3 sm:p-3" data-theme-surface-level="3">
    <h4 className="text-sm font-bold">Generate PI – Editable Lines</h4>
    <div className="overflow-x-auto touch-pan-x">
      <table className="min-w-[520px] w-full table-fixed text-xs text-left">
        <thead>
          <tr>
            <th className="w-[42%] p-0.5 align-bottom">Item</th>
            <th className="w-[9%] p-0.5 align-bottom">Qty</th>
            <th className="w-[15%] p-0.5 align-bottom">Rate</th>
            <th className="w-[12%] p-0.5">
              <label className="flex flex-col gap-1">Tax %
                <span className="inline-flex items-center gap-1"><input type="checkbox" aria-label="Need Change tax rates" checked={needTaxChange} onChange={event => setNeedTaxChange(event.target.checked)} /><span>Need Change</span></span>
                {needTaxChange && <select aria-label="Apply tax percentage to all lines" className="h-6 w-full rounded border px-1 py-0.5 text-[11px] text-slate-900 bg-white" value={sharedTaxRate}
                  onChange={event => setLines(current => current.map(line => ({ ...line, gstRate: Number(event.target.value) as ItemTaxPercentage })))}>
                  <option value="" disabled>Mixed</option>{[0, 5, 12, 18, 28].map(rate => <option key={rate} value={rate}>{rate}%</option>)}
                </select>}
              </label>
            </th>
            <th className="w-[22%] p-0.5">
              <label className="flex flex-col gap-1">Mode
                <select aria-label="Apply tax mode to all lines" className="h-6 w-full rounded border px-1 py-0.5 text-[10px] text-slate-900 bg-white" value={sharedTaxMode}
                  onChange={event => setLines(current => current.map(line => ({ ...line, taxMode: event.target.value as PiLineInput['taxMode'] })))}>
                  <option value="" disabled>Mixed</option><option value="exclusive">Excluding</option><option value="inclusive">Including</option>
                </select>
              </label>
            </th>
          </tr>
        </thead>
        <tbody>{lines.map((line, index) => <tr key={line.id + '-' + index}>
          <td className="p-0.5"><input aria-label="Item" className="h-6 w-full min-w-0 rounded border px-1.5 py-0.5 text-[11px] text-slate-900 bg-white" value={line.description} onChange={event => updateLine(index, { description: event.target.value })}/></td>
          <td className="p-0.5"><input aria-label="Quantity" type="text" inputMode="numeric" maxLength={4} className="h-6 w-full rounded border px-1 py-0.5 text-[11px] text-slate-900 bg-white" value={line.quantity || ''} onChange={event => updateLine(index, { quantity: Number(event.target.value.replace(/\D/g, '').slice(0, 4)) || 0 })}/></td>
          <td className="p-0.5"><input aria-label="Rate" type="text" inputMode="decimal" className="h-6 w-full rounded border px-1 py-0.5 text-[11px] text-slate-900 bg-white" value={line.unitRate || ''} onChange={event => { const raw = event.target.value.replace(/[^0-9.]/g, ''); const [whole = '', ...fractionParts] = raw.split('.'); const fraction = fractionParts.join('').slice(0, 2); const clean = whole.slice(0, 4) + (raw.includes('.') ? '.' + fraction : ''); updateLine(index, { unitRate: Number(clean) || 0 }); }}/></td>
          <td className="p-0.5 text-center">{needTaxChange ? <select aria-label="Tax percentage" className="h-6 w-full rounded border px-0.5 py-0.5 text-[10px] text-slate-900 bg-white" value={line.gstRate} onChange={event => updateLine(index, { gstRate: Number(event.target.value) as ItemTaxPercentage })}>{[0, 5, 12, 18, 28].map(rate => <option key={rate} value={rate}>{rate}%</option>)}</select> : <span aria-label={`Tax percentage ${line.gstRate}%`}>{line.gstRate}%</span>}</td>
          <td className="p-0.5"><select aria-label="Tax mode" className="h-6 w-full rounded border px-0.5 py-0.5 text-[10px] text-slate-900 bg-white" value={line.taxMode} onChange={event => updateLine(index, { taxMode: event.target.value as PiLineInput['taxMode'] })}><option value="exclusive">Excluding</option><option value="inclusive">Including</option></select></td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(82px,0.65fr)_auto] items-end gap-2 text-[11px] sm:flex sm:flex-wrap sm:text-xs">
      <label className="flex min-w-0 flex-col gap-0.5">Payment <select aria-label="Payment method" className="h-7 w-full min-w-0 rounded border bg-white px-1.5 text-[10px] text-slate-900 sm:w-auto sm:px-2 sm:text-[11px]" value={paymentMode} onChange={event => setPaymentMode(event.target.value as PiPaymentMode)}><option value="cash">Cash</option><option value="bank">Bank</option><option value="split">Bank / Cash Split</option></select></label>
      {paymentMode === 'split' && <label className="flex min-w-0 flex-col gap-0.5">Bank % <input aria-label="Bank percentage" className="h-7 w-full rounded border bg-white px-1.5 text-[11px] text-slate-900 sm:w-20 sm:px-2" type="number" min="0" max="100" value={bankPercent || ''} onChange={event => setBankPercent(event.target.value === '' ? 0 : Number(event.target.value))}/></label>}
      <label className="inline-flex items-center gap-1 rounded-md border border-slate-400 px-1 py-1 font-semibold whitespace-nowrap"><input aria-label="Force to Generate" type="checkbox" checked={forceGenerate} onChange={event => setForceGenerate(event.target.checked)} /><span>Force to Generate</span></label>
    </div>
    <div className="grid grid-cols-6 gap-1 rounded-lg border p-1 sm:grid-cols-5 sm:gap-1.5 sm:p-2 text-[10px] sm:text-[11px]">
      {([
        { label: 'Delivery Charge', value: transportation, update: (value: string) => setTransportation(value === '' ? 0 : Number(value)), signed: false },
        { label: 'Round Off (+ / -)', value: roundOff, update: (value: string) => setRoundOff(sanitizeSignedMoneyDraft(value)), signed: true },
        { label: 'C. Round Off (+ / -)', value: cashRoundOff, update: (value: string) => setCashRoundOff(sanitizeSignedMoneyDraft(value)), signed: true },
        { label: 'Add Old Bank Amount', value: oldBankAmount, update: (value: string) => setOldBankAmount(value === '' ? 0 : Number(value)), signed: false },
        { label: 'Add Old Cash Amount', value: oldCashAmount, update: (value: string) => setOldCashAmount(value === '' ? 0 : Number(value)), signed: false }
      ] as Array<{ label: string; value: string | number; update: (value: string) => void; signed: boolean }>).map(({ label, value, update, signed }, fieldIndex) => (
        <label key={label} className={`flex min-w-0 flex-col gap-0.5 ${fieldIndex < 3 ? 'col-span-2 sm:col-span-1' : 'col-span-3 sm:col-span-1'}`}>{label}
          <input
            type={signed ? 'text' : 'number'}
            inputMode="decimal"
            step={signed ? undefined : '0.01'}
            min={signed || label === 'Transportation Charges' ? undefined : 0}
            value={String(value || '')}
            onChange={event => update(signed ? event.target.value : event.target.value === '' ? '' : event.target.value)}
            className="h-7 w-full rounded border px-1.5 py-0.5 bg-white text-slate-900 sm:px-2"
          />
        </label>
      ))}
    </div>
    <div ref={previewScrollRef} className="overflow-x-auto touch-pan-x">
      <div ref={previewRef} className="w-[760px] min-w-[760px] box-border px-3 pt-3 pb-[2px] text-sm font-sans border border-black" style={{ backgroundColor: '#ffffff', color: '#000000' }}>
        <h2 className="text-center font-bold text-xl mb-5">PROFORMA INVOICE</h2>
        <div className="flex justify-between gap-6 mb-4">
          <span><strong>Party:</strong> <strong style={{ fontSize: '1.2em' }}>{party}</strong><br/><strong>Mobile:</strong> {mobile || '-'}</span>
          <span className="text-right"><strong>Order:</strong> {referenceId}<br/><strong>Date:</strong> {new Date().toLocaleDateString('en-IN')}</span>
        </div>
        <table className="w-full border-collapse border border-black text-left table-fixed" style={{ backgroundColor: '#ffffff', color: '#000000' }}>
          <colgroup><col style={{ width: '5%' }}/><col style={{ width: '46%' }}/><col style={{ width: '8%' }}/><col style={{ width: '14%' }}/><col style={{ width: '9%' }}/><col style={{ width: '18%' }}/></colgroup>
          <thead><tr>{['Sr.', 'Item Description', 'Qty', 'Rate', 'Tax', 'Amount'].map(title => <th key={title} className="border border-black px-1 py-0.5" style={{ backgroundColor: '#dedede', color: '#000000', fontSize: '1rem', fontWeight: 800 }}>{title}</th>)}</tr></thead>
          <tbody style={{ backgroundColor: '#ffffff' }}>{invoiceTotals?.lines.map((line, index) => <tr key={line.id + '-' + index}>
            <td className="border border-black px-1 py-0.5" style={{ backgroundColor: '#ffffff' }}>{index + 1}</td>
            <td className="border border-black px-1 py-0.5 break-words" style={{ backgroundColor: '#ffffff' }}>{line.description}</td>
            <td className="border border-black px-1 py-0.5" style={{ backgroundColor: '#ffffff' }}>{line.quantity}</td>
            <td className="border border-black px-1 py-0.5" style={{ backgroundColor: '#ffffff' }}>{asMoney(line.taxMode === 'inclusive' && line.quantity > 0 ? line.bankBaseAmount / line.quantity : line.bankUnitRate)}</td>
            <td className="border border-black px-1 py-0.5" style={{ backgroundColor: '#ffffff' }}>{line.gstRate}%</td>
            <td className="border border-black px-1 py-0.5" style={{ backgroundColor: '#ffffff' }}>{asMoney(line.bankBaseAmount)}</td>
          </tr>)}</tbody>
        </table>
        <div className={`mt-2 pt-0 ${hasBankPayment && bankDetails ? 'grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2' : 'flex justify-end'}`}>
          {hasBankPayment && bankDetails && (
            <div className="min-w-0 space-y-1 text-xs">
              <strong>Bank Payment Details</strong>
              <div>{bankDetails.accountHolder}</div>
              <div>{bankDetails.bankName} · {bankDetails.branch}</div>
              <div>Account No: {bankDetails.accountNumber}</div>
              <div>IFSC: {bankDetails.ifsc}</div>
              <div>{bankDetails.bankAddress}</div>
            </div>
          )}
          {hasBankPayment && bankDetails?.qrCodeUrl && (
            <img crossOrigin="anonymous" src={bankDetails.qrCodeUrl} alt="Bank payment QR code" className="h-48 w-48 justify-self-center self-center object-contain border border-black p-0"/>
          )}
          <div className={`space-y-1 text-right ${hasBankPayment && bankDetails ? 'min-w-0' : 'min-w-64'}`}>
            {(invoiceTotals?.transportationBase || 0) > 0 && <div>Transportation: {asMoney(invoiceTotals?.transportationBase || 0)}</div>}
            <div>Taxable Amount: {asMoney((invoiceTotals?.bankBaseTotal || 0) + (paymentMode === 'cash' && !forceGenerate ? 0 : (invoiceTotals?.transportationBase || 0)))}</div>
            {invoiceIncludesTax && <div>{isGujaratParty(customerState, customerCity) ? 'CGST' : 'IGST'}: {asMoney(isGujaratParty(customerState, customerCity) ? (invoiceTotals?.gstTotal || 0) / 2 : invoiceTotals?.gstTotal || 0)}</div>}
            {invoiceIncludesTax && isGujaratParty(customerState, customerCity) && <div>SGST: {asMoney((invoiceTotals?.gstTotal || 0) / 2)}</div>}
            {(invoiceTotals?.roundOff || 0) !== 0 && <div>Round Off: {asMoney(invoiceTotals?.roundOff || 0)}</div>}
            <strong style={{ fontSize: '1.25rem', fontWeight: 700 }}>Total Amount: {asMoney(invoiceTotals?.bankPayableTotal || 0)}</strong>
          </div>
        </div>
      </div>
    </div>
    {totals && <div className="grid grid-cols-2 gap-2 rounded-lg border p-2 text-xs font-semibold" aria-label="Internal bank and cash calculation">
      <span>Bank Amount: {asMoney(totals.bankPayableTotal)}</span><span>Cash Amount: {asMoney(totals.cashPayableTotal)}</span>
      <span>PI and order value for billing check: {asMoney(totals.billingComparableTotal)}</span>
    </div>}
    {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    <button type="button" disabled={working} onClick={() => void saveImage()} className="rounded-lg bg-amber-600 px-4 py-2 text-white font-bold disabled:opacity-50">{working ? 'Generating…' : 'Generate PI Image & Attach'}</button>
  </section>;
};
