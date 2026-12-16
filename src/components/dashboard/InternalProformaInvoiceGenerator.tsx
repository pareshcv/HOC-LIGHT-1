import React, { useEffect, useMemo, useRef, useState } from 'react';
import { calculatePi, calculatePiForDocument, type PiLineInput, type PiPaymentMode } from '../../utils/proformaInvoiceCalculator';
import { parseSignedMoneyDraft, sanitizeSignedMoneyDraft } from '../../utils/signedMoneyInput';
import { sanitizePiRateDraft } from '../../utils/piRateInput';
import { getDefaultItemTaxPercentage, parseItemTaxPercentage, type ItemTaxPercentage } from '../../utils/orderItemTax';
import { compressImageDataUrlForUpload } from '../../utils/imageCompression';
import { PiPaymentSummary } from './PiPaymentSummary';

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
  layout?: 'default' | 'accounting';
  referenceId: string;
  party: string;
  mobile?: string;
  customerState?: string;
  customerCity?: string;
  items: any[];
  initialSnapshot?: Record<string, any> | null;
  onGenerated: (image: string, filename: string, paymentBreakdown?: Record<string, number | string>, photo?: File) => void;
};

const asMoney = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const isRejectedPiItem = (item: any) => Boolean(item?.isRejected || item?.status === 'rejected' || item?.rejected);

const initialLines = (items: any[]): PiLineInput[] => items
  .filter(i => !isRejectedPiItem(i))
  .map((item, index) => ({
    id: String(item.id || index),
    description: String(item.productName || item.itemName || item.description || item.modelNumber || 'Item'),
    quantity: Number(item.quantity || 0),
    unitRate: Number(item.quotedPrice ?? item.rate ?? item.unitRate ?? item.price ?? 0) || 0,
    gstRate: parseItemTaxPercentage(item.taxPercentage ?? item.gstRate ?? item.taxPercent) ?? getDefaultItemTaxPercentage(item.productName || item.modelNumber || item.description),
    taxMode: item.taxMode === 'inclusive' ? 'inclusive' : 'exclusive',
  }));

const initialPiLines = (items: any[], snapshot?: Record<string, any> | null): PiLineInput[] => {
  if (!Array.isArray(snapshot?.lines)) return initialLines(items);

  const rejected = items.filter(isRejectedPiItem);
  const rejectedIds = new Set(rejected.flatMap((item: any) => item?.id ? [String(item.id)] : []));
  const rejectedSignatures = new Map<string, number>();
  for (const item of rejected) {
    const description = String(item.productName || item.itemName || item.description || item.modelNumber || '').trim().toLowerCase();
    const quantity = Number(item.quantity) || 0;
    const unitRate = Number(item.quotedPrice ?? item.rate ?? item.unitRate ?? item.price ?? 0) || 0;
    const signature = `${description}|${quantity}|${unitRate}`;
    rejectedSignatures.set(signature, (rejectedSignatures.get(signature) || 0) + 1);
  }

  return (snapshot.lines as PiLineInput[]).filter(line => {
    const lineId = String(line?.id ?? '');
    const description = String(line?.description || '').trim().toLowerCase();
    const signature = `${description}|${Number(line?.quantity) || 0}|${Number(line?.unitRate) || 0}`;
    const remainingMatches = rejectedSignatures.get(signature) || 0;
    if (rejectedIds.has(lineId)) {
      if (remainingMatches > 0) rejectedSignatures.set(signature, remainingMatches - 1);
      return false;
    }
    if (remainingMatches > 0) {
      rejectedSignatures.set(signature, remainingMatches - 1);
      return false;
    }
    return true;
  });
};

const GUJARAT_CITY_NAMES = ['Ahmedabad','Surat','Vadodara','Baroda','Rajkot','Bhavnagar','Jamnagar','Junagadh','Gandhinagar','Anand','Bharuch','Navsari','Valsad','Morbi','Mehsana','Surendranagar','Porbandar','Amreli','Nadiad','Vapi','Dahod','Godhra','Palanpur','Veraval','Gondal','Botad','Patan','Bardoli','Jetpur'];
const isGujaratParty = (state: string, city: string) =>
  /\bgujarat\b/i.test(state) || GUJARAT_CITY_NAMES.some(name => new RegExp(`\\b${name}\\b`, 'i').test(city));

export const InternalProformaInvoiceGenerator: React.FC<Props> = ({ layout = 'default', referenceId, party, mobile, customerState = '', customerCity = '', items, initialSnapshot, onGenerated }) => {
  const [lines, setLines] = useState<PiLineInput[]>(() => initialPiLines(items, initialSnapshot));
  // Keep the editable text separately from numeric calculation values so a
  // trailing decimal (for example, "6.") survives React rerenders as typed.
  const [rateDrafts, setRateDrafts] = useState<string[]>(() => lines.map(line => line.unitRate ? String(line.unitRate) : ''));
  const [paymentMode, setPaymentMode] = useState<PiPaymentMode>(() => initialSnapshot?.paymentMode || 'bank');
  const [forceGenerate, setForceGenerate] = useState(() => initialSnapshot?.forceGenerate === true || Number(initialSnapshot?.forceGenerate) === 1);
  const [needTaxChange, setNeedTaxChange] = useState(() => initialSnapshot?.needTaxChange === true);
  const [bankPercent, setBankPercent] = useState(Number(initialSnapshot?.bankPercent ?? 50));
  const [transportation, setTransportation] = useState(Number(initialSnapshot?.transportation ?? 0));
  const [roundOff, setRoundOff] = useState(() => Number(initialSnapshot?.roundOff) ? String(initialSnapshot?.roundOff) : '');
  const [oldBankAmount, setOldBankAmount] = useState(Number(initialSnapshot?.oldBankAmount ?? 0));
  const [oldCashAmount, setOldCashAmount] = useState(Number(initialSnapshot?.oldCashAmount ?? 0));
  const [bankRoundOff, setBankRoundOff] = useState(() => Number(initialSnapshot?.bankRoundOff) ? String(initialSnapshot?.bankRoundOff) : '');
  const [cashRoundOff, setCashRoundOff] = useState(() => Number(initialSnapshot?.cashRoundOff) ? String(initialSnapshot?.cashRoundOff) : '');
  const [bankDetails, setBankDetails] = useState<BankDetails | null>(null);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showCharges, setShowCharges] = useState(() => ['transportation', 'roundOff', 'oldBankAmount', 'oldCashAmount', 'bankRoundOff', 'cashRoundOff'].some(key => Number(initialSnapshot?.[key]) !== 0 && Number.isFinite(Number(initialSnapshot?.[key]))));
  const previewRef = useRef<HTMLDivElement>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);

  const hasBankPayment = paymentMode === 'bank' || (paymentMode === 'split' && bankPercent > 0);

  useEffect(() => {
    if (!hasBankPayment) return;
    let active = true;
    fetch('/api/accounting/bank-details')
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (active) setBankDetails(data?.bankDetails || null); })
      .catch(() => { if (active) setBankDetails(null); });
    return () => { active = false; };
  }, [hasBankPayment]);

  const roundOffAmount = parseSignedMoneyDraft(roundOff);
  const bankRoundOffAmount = parseSignedMoneyDraft(bankRoundOff);
  const calculationLines = useMemo(() => paymentMode === 'bank' ? lines : lines.map(line => ({ ...line, taxMode: 'exclusive' as const })), [lines, paymentMode]);
  const cashRoundOffAmount = parseSignedMoneyDraft(cashRoundOff);
  const totals = useMemo(() => {
    try {
      return calculatePi(calculationLines, paymentMode, bankPercent, {
        transportation, roundOff: roundOffAmount, oldBankAmount, oldCashAmount, bankRoundOff: bankRoundOffAmount, cashRoundOff: cashRoundOffAmount
      });
    } catch {
      return null;
    }
  }, [calculationLines, paymentMode, bankPercent, transportation, roundOffAmount, oldBankAmount, oldCashAmount, bankRoundOffAmount, cashRoundOffAmount]);

  const invoiceTotals = useMemo(() => {
    try {
      return calculatePiForDocument(calculationLines, paymentMode, bankPercent, {
        transportation, roundOff: roundOffAmount, oldBankAmount, oldCashAmount, bankRoundOff: bankRoundOffAmount, cashRoundOff: cashRoundOffAmount
      }, forceGenerate);
    } catch {
      return null;
    }
  }, [calculationLines, paymentMode, bankPercent, transportation, roundOffAmount, oldBankAmount, oldCashAmount, bankRoundOffAmount, cashRoundOffAmount, forceGenerate]);

  const updateLine = (index: number, patch: Partial<PiLineInput>) =>
    setLines(current => current.map((line, i) => i === index ? { ...line, ...patch } : line));
  const needsForce = !hasBankPayment && !forceGenerate;
  const documentTotal = invoiceTotals?.bankPayableTotal;
  const canGenerateDocument = !needsForce && (invoiceTotals?.gstTotal ?? 0) > 0;
  const documentBlockReason = needsForce
    ? 'Select Force to Generate to create a PI with GST for a cash-only payment.'
    : 'A generated PI must include GST. Check the item tax rates.';

  const saveImage = async () => {
    if (!canGenerateDocument) { setError(documentBlockReason); return; }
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
      if (hasBankPayment) {
        const qr = previewRef.current.querySelector<HTMLImageElement>('[data-pi-bank-qr]');
        if (!qr || !(await qr.decode().then(() => true, () => false))) {
          setError('Could not load the bank QR image. Check the Accounting bank settings and retry.');
          return;
        }
      }
      const renderWithCanvasFallback = async (scale: number) => {
        const { default: html2canvas } = await import('html2canvas');
        const canvas = await html2canvas(previewRef.current!, {
          backgroundColor: '#ffffff',
          scale,
          useCORS: true,
          allowTaint: false,
          logging: false
        });
        return canvas.toDataURL('image/png');
      };
      let image: string;
      try {
        const { toPng } = await import('html-to-image');
        image = await toPng(previewRef.current, { backgroundColor: '#ffffff', pixelRatio: 2, cacheBust: true });
      } catch {
        image = await renderWithCanvasFallback(1.6);
      }
      const base64Payload = image.slice(image.indexOf(',') + 1);
      if (Math.ceil(base64Payload.length * 0.75) > 14 * 1024 * 1024) {
        image = await renderWithCanvasFallback(1.2);
      }
      if (Math.ceil(image.slice(image.indexOf(',') + 1).length * 0.75) > 15 * 1024 * 1024) {
        throw new Error('PI image is larger than the 15 MB upload limit. Reduce the invoice content and try again.');
      }
      const preparedImage = await compressImageDataUrlForUpload(image, { preset: 'document', maxDimension: 2560 });
      image = preparedImage.dataUrl;
      const extension = preparedImage.mimeType === 'image/webp' ? '.webp' : preparedImage.mimeType === 'image/jpeg' ? '.jpg' : '.png';
      const filename = `PI-${referenceId.replace(/[^a-zA-Z0-9-]/g, '-')}${extension}`;
      const token = ['hoc_admin_token', 'hoc_member_token', 'hoc_rep_token', 'hoc_customer_token']
        .map(key => { try { return localStorage.getItem(key); } catch { return null; } })
        .find(Boolean);
      const uploadResponse = await fetch('/api/upload/generated-pi', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}`, 'x-auth-token': token } : {})
        },
        body: JSON.stringify({ dataUrl: image, name: filename }),
      });
      const uploadData = await uploadResponse.json().catch(() => null);
      if (!uploadResponse.ok || !uploadData?.url) {
        setError(uploadData?.error || `PI image upload failed (HTTP ${uploadResponse.status}). Please retry.`);
        return;
      }
      // Do not report a PI as attached until the persisted URL can be rendered.
      // A completed storage write can briefly precede availability through the
      // public upload path on shared hosting, so retry the image read briefly.
      let previewReady = false;
      for (let attempt = 0; attempt < 3 && !previewReady; attempt += 1) {
        previewReady = await new Promise<boolean>(resolve => {
          const uploadedPreview = new Image();
          const timeout = window.setTimeout(() => resolve(false), 5000);
          uploadedPreview.onload = () => {
            window.clearTimeout(timeout);
            resolve(uploadedPreview.naturalWidth > 0 && uploadedPreview.naturalHeight > 0);
          };
          uploadedPreview.onerror = () => {
            window.clearTimeout(timeout);
            resolve(false);
          };
          const separator = String(uploadData.url).includes('?') ? '&' : '?';
          uploadedPreview.src = `${uploadData.url}${separator}pi-preview=${Date.now()}-${attempt}`;
        });
        if (!previewReady && attempt < 2) await new Promise(resolve => window.setTimeout(resolve, 250 * (attempt + 1)));
      }
      if (!previewReady) throw new Error('The generated PI was saved, but its preview is not available yet. Please retry before submitting.');
      const photo = new File([preparedImage.blob], filename, { type: preparedImage.mimeType });
      onGenerated(uploadData.url, filename, {
        paymentMode, bankPercent: paymentMode === 'bank' ? 100 : paymentMode === 'cash' ? 0 : bankPercent,
        bankAmount: totals.bankPayableTotal, cashAmount: totals.cashPayableTotal,
        totalAmount: totals.grandTotal, piDisplayTotal: documentTotal ?? 0, billingComparableTotal: totals.billingComparableTotal,
        oldBankAmount: totals.oldBankAmount, oldCashAmount: totals.oldCashAmount,
        forceGenerate: forceGenerate ? 1 : 0,
        transportationAmount: totals.transportationBase + totals.transportationTax,
        bankRoundOff: totals.bankRoundOff,
        cashRoundOff: totals.cashRoundOff,
        generatorSnapshot: JSON.stringify({
          lines: calculationLines, paymentMode, bankPercent, transportation, roundOff: roundOffAmount, needTaxChange,
          oldBankAmount, oldCashAmount, bankRoundOff: bankRoundOffAmount, cashRoundOff: cashRoundOffAmount, forceGenerate, totals, invoiceTotals
        })
      }, photo);
    } catch (error: any) {
      setError(error?.message || 'Could not render or upload the PI image. Please retry.');
    } finally {
      setWorking(false);
    }
  };

  return <section className={layout === 'accounting' ? "min-w-0 space-y-3 rounded-xl border border-current/20 p-3" : "min-w-0 space-y-1.5 rounded-xl border p-1.5 sm:space-y-2 sm:p-2"} data-theme-surface-level="3">
    <h4 className="text-sm font-bold">{layout === 'accounting' ? 'PI items and payment' : 'Generate PI – Editable Lines'}</h4>
    {layout === 'accounting' && <div className="space-y-2 sm:hidden">
      <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={needTaxChange} onChange={event => setNeedTaxChange(event.target.checked)} /> Edit tax rates</label>
      {lines.map((line, index) => <div key={line.id + '-' + index} className="space-y-2 rounded-xl border border-current/20 p-2.5">
        <label className="block text-xs font-semibold">Item {index + 1}
          <input className="mt-1 w-full rounded-lg border bg-white px-2 py-2 text-sm text-slate-900" value={line.description} onChange={event => updateLine(index, { description: event.target.value })}/>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold">Quantity
            <input type="text" inputMode="numeric" maxLength={4} className="mt-1 w-full rounded-lg border bg-white px-2 py-2 text-sm text-slate-900" value={line.quantity || ''} onChange={event => updateLine(index, { quantity: Number(event.target.value.replace(/\D/g, '').slice(0, 4)) || 0 })}/>
          </label>
          <label className="text-xs font-semibold">Rate (₹)
            <input type="text" inputMode="decimal" className="mt-1 w-full rounded-lg border bg-white px-2 py-2 text-sm text-slate-900" value={rateDrafts[index] ?? (line.unitRate || '')} onChange={event => { const draft = sanitizePiRateDraft(event.target.value); setRateDrafts(current => current.map((value, i) => i === index ? draft : value)); updateLine(index, { unitRate: Number(draft) || 0 }); }}/>
          </label>
          <label className="text-xs font-semibold">Tax
            {needTaxChange ? <select className="mt-1 w-full rounded-lg border bg-white px-2 py-2 text-sm text-slate-900" value={line.gstRate} onChange={event => updateLine(index, { gstRate: Number(event.target.value) as ItemTaxPercentage })}>{[0, 5, 12, 18, 28].map(rate => <option key={rate} value={rate}>{rate}%</option>)}</select> : <span className="mt-1 block py-2">{line.gstRate}%</span>}
          </label>
          {paymentMode === 'bank' && <label className="text-xs font-semibold">Tax mode
            <select className="mt-1 w-full rounded-lg border bg-white px-2 py-2 text-sm text-slate-900" value={line.taxMode} onChange={event => updateLine(index, { taxMode: event.target.value as PiLineInput['taxMode'] })}><option value="exclusive">Excluding</option><option value="inclusive">Including</option></select>
          </label>}
        </div>
      </div>)}
    </div>}
    <div className={layout === 'accounting' ? "hidden overflow-x-auto touch-pan-x sm:block" : "overflow-x-auto touch-pan-x"}>
      <table className="min-w-[480px] w-full table-fixed text-xs text-left">
        <thead>
          <tr>
            <th className="p-0.5 align-middle">Item</th>
            <th className="w-[9%] p-0.5 align-middle">Qty</th>
            <th className="w-[15%] p-0.5 align-middle">Rate</th>
            <th className="w-14 p-0.5 align-middle">
              <label className="inline-flex items-center gap-1 whitespace-nowrap"><input type="checkbox" aria-label="Edit line tax rates" checked={needTaxChange} onChange={event => setNeedTaxChange(event.target.checked)} />Tax</label>
            </th>
            <th className="w-24 p-0.5 align-middle">
                <select aria-label="Apply tax mode to all lines" className="h-6 w-full rounded border px-1 py-0.5 text-[10px] text-slate-900 bg-white" disabled={paymentMode !== 'bank'} value=""
                  onChange={event => setLines(current => current.map(line => ({ ...line, taxMode: event.target.value as PiLineInput['taxMode'] })))}>
                  <option value="" disabled>Mode</option><option value="exclusive">Excluding</option><option value="inclusive">Including</option>
                </select>
            </th>
          </tr>
        </thead>
        <tbody>{lines.map((line, index) => <tr key={line.id + '-' + index}>
          <td className="p-0.5"><input aria-label="Item" className="h-6 w-full min-w-0 rounded border px-1.5 py-0.5 text-[11px] text-slate-900 bg-white" value={line.description} onChange={event => updateLine(index, { description: event.target.value })}/></td>
          <td className="p-0.5"><input aria-label="Quantity" type="text" inputMode="numeric" maxLength={4} className="h-6 w-full rounded border px-1 py-0.5 text-[11px] text-slate-900 bg-white" value={line.quantity || ''} onChange={event => updateLine(index, { quantity: Number(event.target.value.replace(/\D/g, '').slice(0, 4)) || 0 })}/></td>
          <td className="p-0.5"><input aria-label="Rate" type="text" inputMode="decimal" className="h-6 w-full rounded border px-1 py-0.5 text-[11px] text-slate-900 bg-white" value={rateDrafts[index] ?? (line.unitRate || '')} onChange={event => { const draft = sanitizePiRateDraft(event.target.value); setRateDrafts(current => current.map((value, i) => i === index ? draft : value)); updateLine(index, { unitRate: Number(draft) || 0 }); }}/></td>
          <td className="p-0.5 text-center">{needTaxChange ? <select aria-label="Tax percentage" className="h-6 w-full rounded border px-0.5 py-0.5 text-[10px] text-slate-900 bg-white" value={line.gstRate} onChange={event => updateLine(index, { gstRate: Number(event.target.value) as ItemTaxPercentage })}>{[0, 5, 12, 18, 28].map(rate => <option key={rate} value={rate}>{rate}%</option>)}</select> : <span aria-label={`Tax percentage ${line.gstRate}%`}>{line.gstRate}%</span>}</td>
          <td className="p-0.5"><select aria-label="Tax mode" disabled={paymentMode !== 'bank'} className="h-6 w-full rounded border px-0.5 py-0.5 text-[10px] text-slate-900 bg-white" value={paymentMode === 'bank' ? line.taxMode : 'exclusive'} onChange={event => updateLine(index, { taxMode: event.target.value as PiLineInput['taxMode'] })}><option value="exclusive">Excluding</option><option value="inclusive">Including</option></select></td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className={layout === 'accounting' ? "flex flex-wrap items-end gap-3 text-xs" : "grid grid-cols-[minmax(0,1fr)_minmax(82px,0.65fr)_auto] items-end gap-2 text-[11px] sm:flex sm:flex-wrap sm:text-xs"}>
      <label className="flex min-w-0 flex-col gap-0.5">Payment <select aria-label="Payment method" className="h-7 w-full min-w-0 rounded border bg-white px-1.5 text-[10px] text-slate-900 sm:w-auto sm:px-2 sm:text-[11px]" value={paymentMode} onChange={event => setPaymentMode(event.target.value as PiPaymentMode)}><option value="cash">Cash</option><option value="bank">Bank</option><option value="split">Bank / Cash Split</option></select></label>
      {paymentMode === 'split' && <label className="flex min-w-0 flex-col gap-0.5">Bank % <input aria-label="Bank percentage" className="h-7 w-full rounded border bg-white px-1.5 text-[11px] text-slate-900 sm:w-20 sm:px-2" type="number" min="0" max="100" value={bankPercent || ''} onChange={event => setBankPercent(event.target.value === '' ? 0 : Number(event.target.value))}/></label>}
      <label className="inline-flex items-center gap-1 rounded-md border border-slate-400 px-1 py-1 font-semibold whitespace-nowrap"><input aria-label="Force to Generate" type="checkbox" checked={forceGenerate} onChange={event => setForceGenerate(event.target.checked)} /><span>Force to Generate</span></label>
    </div>
    {layout === 'accounting' && <button type="button" aria-expanded={showCharges} onClick={() => setShowCharges(value => !value)} className="text-xs font-bold underline underline-offset-2">Charges, old balances and rounding</button>}
    <div className={layout === 'accounting' ? (showCharges ? "grid grid-cols-2 gap-2 rounded-lg border border-current/20 p-2 text-xs sm:grid-cols-3" : "hidden") : "grid grid-cols-3 gap-1 rounded-lg border p-1 sm:gap-1.5 sm:p-2 text-[10px] sm:text-[11px]"}>
      {([
        { label: 'Delivery Charge', value: transportation, update: (value: string) => setTransportation(value === '' ? 0 : Number(value)), signed: false },
        { label: 'Add Old Bank Amount', compactLabel: 'Add Bank Amt', value: oldBankAmount, update: (value: string) => setOldBankAmount(value === '' ? 0 : Number(value)), signed: false },
        { label: 'Add Old Cash Amount', compactLabel: 'Add Cash Amt', value: oldCashAmount, update: (value: string) => setOldCashAmount(value === '' ? 0 : Number(value)), signed: false },
        { label: 'Round Off', value: roundOff, update: (value: string) => setRoundOff(sanitizeSignedMoneyDraft(value)), signed: true },
        { label: 'B. Round Off', value: bankRoundOff, update: (value: string) => setBankRoundOff(sanitizeSignedMoneyDraft(value)), signed: true },
        { label: 'C. Round Off', value: cashRoundOff, update: (value: string) => setCashRoundOff(sanitizeSignedMoneyDraft(value)), signed: true }
      ] as Array<{ label: string; compactLabel?: string; value: string | number; update: (value: string) => void; signed: boolean }>).map(({ label, compactLabel, value, update, signed }, fieldIndex) => (
        <label key={label} title={label} className="flex min-w-0 flex-col gap-0.5">
          {layout === 'accounting' ? <span className="leading-tight">{label}</span> : <><span className="truncate sm:hidden">{compactLabel || label}</span><span className="hidden truncate sm:inline">{label}</span></>}
          <input
            type={signed ? 'text' : 'number'}
            inputMode="decimal"
            step={signed ? undefined : '0.01'}
            min={signed ? undefined : 0}
            value={String(value || '')}
            onChange={event => update(signed ? event.target.value : event.target.value === '' ? '' : event.target.value)}
            disabled={label === 'B. Round Off' && !(paymentMode === 'split' && hasBankPayment)}
            className="h-7 w-full min-w-0 rounded border px-1.5 py-0.5 bg-white text-slate-900 sm:px-2"
          />
        </label>
      ))}
    </div>
    {layout === 'accounting' && canGenerateDocument && <button type="button" aria-expanded={showPreview} onClick={() => setShowPreview(value => !value)} className="text-xs font-bold underline underline-offset-2">{showPreview ? 'Hide PI preview' : 'Show PI preview'}</button>}
    {canGenerateDocument ? <div ref={previewScrollRef} aria-hidden={layout === 'accounting' && !showPreview ? true : undefined} style={layout === 'accounting' && !showPreview ? { position: 'absolute', left: '-10000px', top: 0, width: 760, pointerEvents: 'none' } : undefined} className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain touch-pan-x">
      <div ref={previewRef} data-pi-document-canvas="true" className="w-full min-w-[760px] max-w-none box-border px-2 pt-2 pb-[2px] text-xs font-sans border border-black sm:px-3 sm:text-sm" style={{ backgroundColor: '#ffffff', color: '#000000' }}>
        <h2 className="text-center font-bold text-base mb-2 sm:text-xl sm:mb-3">PROFORMA INVOICE</h2>
        <div className="flex min-w-0 justify-between gap-2 mb-2 text-[11px] sm:gap-4 sm:mb-3 sm:text-sm">
          <span><strong>Party:</strong> <strong style={{ fontSize: '1.2em' }}>{party}</strong><br/><strong>Mobile:</strong> {mobile || '-'}</span>
          <span className="text-right"><strong>Order:</strong> {referenceId}<br/><strong>Date:</strong> {new Date().toLocaleDateString('en-IN')}</span>
        </div>
        <table className="w-full border-collapse border border-black text-left table-fixed" style={{ backgroundColor: '#ffffff', color: '#000000' }}>
          <colgroup><col style={{ width: '5%' }}/><col style={{ width: '42%' }}/><col style={{ width: '9%' }}/><col style={{ width: '15%' }}/><col style={{ width: '9%' }}/><col style={{ width: '20%' }}/></colgroup>
          <thead><tr>{['Sr.', 'Item Description', 'Qty', 'Rate', 'Tax', 'Amount'].map(title => <th key={title} className="border border-black px-1 py-0.5" style={{ backgroundColor: '#dedede', color: '#000000', fontSize: '0.8rem', fontWeight: 800 }}>{title}</th>)}</tr></thead>
          <tbody style={{ backgroundColor: '#ffffff', color: '#000000', WebkitTextFillColor: '#000000', borderColor: '#000000' }}>{invoiceTotals?.lines.map((line, index) => <tr key={line.id + '-' + index}>
            <td className="border border-black px-1 py-0.5" style={{ backgroundColor: '#ffffff', color: '#000000', WebkitTextFillColor: '#000000', borderColor: '#000000' }}>{index + 1}</td>
            <td className="border border-black px-1 py-0.5 whitespace-nowrap" style={{ backgroundColor: '#ffffff', color: '#000000', WebkitTextFillColor: '#000000', borderColor: '#000000' }}>{line.description}</td>
            <td className="border border-black px-1 py-0.5" style={{ backgroundColor: '#ffffff', color: '#000000', WebkitTextFillColor: '#000000', borderColor: '#000000' }}>{line.quantity}</td>
            <td className="border border-black px-1 py-0.5" style={{ backgroundColor: '#ffffff', color: '#000000', WebkitTextFillColor: '#000000', borderColor: '#000000' }}>{asMoney(line.taxMode === 'inclusive' && line.quantity > 0 ? line.bankBaseAmount / line.quantity : line.bankUnitRate)}</td>
            <td className="border border-black px-1 py-0.5" style={{ backgroundColor: '#ffffff', color: '#000000', WebkitTextFillColor: '#000000', borderColor: '#000000' }}>{line.gstRate}%</td>
            <td className="border border-black px-1 py-0.5" style={{ backgroundColor: '#ffffff', color: '#000000', WebkitTextFillColor: '#000000', borderColor: '#000000' }}>{asMoney(line.bankBaseAmount)}</td>
          </tr>)}</tbody>
        </table>
        <div className={`mt-2 pt-0 ${hasBankPayment && bankDetails ? 'grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2' : 'flex justify-end'}`}>
          {hasBankPayment && bankDetails && (
            <div className="min-w-0 space-y-0.5 text-xs">
              <strong>Bank Payment Details</strong>
              <div>{bankDetails.accountHolder}</div>
              <div>
                {bankDetails.bankName} · {bankDetails.branch.replace(/,\s*[^,]+$/, '')}
                <br />
                {[bankDetails.branch.match(/,\s*([^,]+)$/)?.[1], bankDetails.bankAddress].filter(Boolean).join(', ')}
              </div>
              <div>Account No: {bankDetails.accountNumber}</div>
              <div>IFSC: {bankDetails.ifsc}</div>
            </div>
          )}
          {hasBankPayment && bankDetails?.qrCodeUrl && (
            <img data-pi-bank-qr crossOrigin="anonymous" src={bankDetails.qrCodeUrl} alt="Bank payment QR code" className="h-20 w-20 justify-self-center self-center object-contain border border-black p-0 sm:h-28 sm:w-28"/>
          )}
          <div className={`space-y-0.5 text-right ${hasBankPayment && bankDetails ? 'min-w-0' : 'min-w-64'}`}>
            {(invoiceTotals?.transportationBase || 0) > 0 && <div>Transportation: {asMoney(invoiceTotals?.transportationBase || 0)}</div>}
            <div>Taxable Amount: {asMoney((invoiceTotals?.bankBaseTotal || 0) + (invoiceTotals?.transportationBase || 0))}</div>
            <div>{isGujaratParty(customerState, customerCity) ? 'CGST' : 'IGST'}: {asMoney(isGujaratParty(customerState, customerCity) ? (invoiceTotals?.gstTotal || 0) / 2 : invoiceTotals?.gstTotal || 0)}</div>
            {isGujaratParty(customerState, customerCity) && <div>SGST: {asMoney((invoiceTotals?.gstTotal || 0) / 2)}</div>}
            {(invoiceTotals?.roundOff || 0) !== 0 && <div>Round Off: {asMoney(invoiceTotals?.roundOff || 0)}</div>}
            <strong className="break-words" style={{ fontSize: '1rem', fontWeight: 700 }}>Total Amount: {asMoney(documentTotal || 0)}</strong>
          </div>
        </div>
      </div>
    </div>
    : <p role="status" className="text-xs font-semibold">{documentBlockReason}</p>}
    {totals && layout === 'accounting' && <PiPaymentSummary payment={{ paymentMode, cashAmount: totals.cashPayableTotal, bankAmount: totals.bankPayableTotal, billingComparableTotal: totals.billingComparableTotal }} />}
    {totals && layout !== 'accounting' && <div className="grid grid-cols-2 gap-2 rounded-lg border p-2 text-xs font-semibold" aria-label="Internal bank and cash calculation">
      <span>Bank Amount: {asMoney(totals.bankPayableTotal)}</span><span>Cash Amount: {asMoney(totals.cashPayableTotal)}</span>
      <span>PI and order value for billing check: {asMoney(totals.billingComparableTotal)}</span>
    </div>}
    {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    <button type="button" disabled={working || !canGenerateDocument} onClick={() => void saveImage()} className="rounded-lg bg-amber-600 px-4 py-2 text-white font-bold disabled:opacity-50">{working ? 'Generating…' : layout === 'accounting' ? 'Generate and attach PI' : 'Generate PI Image & Attach'}</button>
  </section>;
};
