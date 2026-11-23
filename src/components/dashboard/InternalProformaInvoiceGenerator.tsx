import React, { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { calculatePi, PiLineInput, PiPaymentMode } from '../../utils/proformaInvoiceCalculator';
import { makePiShareCaption } from '../../utils/piOrderLineMetadata';

type Props = {
  referenceId: string;
  party: string;
  mobile?: string;
  items: any[];
  onGenerated: (image: string, filename: string) => void;
};
const asMoney = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const initialLines = (items: any[]): PiLineInput[] => items.filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected).map((item, index) => ({
  id: String(item.id || index),
  description: String(item.productName || item.modelNumber || item.description || item.itemName || 'Item'),
  quantity: Number(item.quantity || 0),
  unitRate: Number(item.quotedPrice ?? item.rate ?? item.unitRate ?? item.price ?? 0),
  gstRate: Number(item.gstRate ?? item.taxPercent) === 5 ? 5 : 18,
  taxMode: 'exclusive'
}));
export const InternalProformaInvoiceGenerator: React.FC<Props> = ({ referenceId, party, mobile, items, onGenerated }) => {
  const [lines, setLines] = useState<PiLineInput[]>(() => initialLines(items));
  const [paymentMode, setPaymentMode] = useState<PiPaymentMode>('bank');
  const [bankPercent, setBankPercent] = useState(50);
  const [bankDetails, setBankDetails] = useState('');
  const [transportation, setTransportation] = useState(0);
  const [roundOff, setRoundOff] = useState(0);
  const [oldBankAmount, setOldBankAmount] = useState(0);
  const [oldCashAmount, setOldCashAmount] = useState(0);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const totals = useMemo(() => {
    try { return calculatePi(lines, paymentMode, bankPercent, { transportation, roundOff, oldBankAmount, oldCashAmount }); }
    catch { return null; }
  }, [lines, paymentMode, bankPercent, transportation, roundOff, oldBankAmount, oldCashAmount]);
  const updateLine = (index: number, patch: Partial<PiLineInput>) =>
    setLines(current => current.map((line, i) => i === index ? { ...line, ...patch } : line));
  const saveImage = async () => {
    if (!previewRef.current || !totals || lines.length === 0 || lines.some(l => l.quantity <= 0 || l.unitRate <= 0)) {
      setError('Enter valid quantities and rates for every line before generating PI.');
      return;
    }
    setWorking(true); setError('');
    try {
      const image = await toPng(previewRef.current, { backgroundColor: '#ffffff', pixelRatio: 2 });
      const filename = `PI-${referenceId.replace(/[^a-zA-Z0-9-]/g, '-')}.png`;
      onGenerated(image, filename);
      const anchor = document.createElement('a');
      anchor.href = image; anchor.download = filename; anchor.click();
    } catch (e) { setError('Could not generate the PI image. Please retry.'); }
    finally { setWorking(false); }
  };
  return <section className="space-y-3 rounded-xl border p-3" data-theme-surface-level="3">
    <h4 className="text-sm font-bold">Generate PI – Editable Lines</h4>
    <div className="overflow-x-auto touch-pan-x">
      <table className="min-w-[560px] w-full text-xs text-left">
        <thead><tr><th className="p-1">Item</th><th className="p-1">Qty</th><th className="p-1">Rate</th><th className="p-1">Tax %</th><th className="p-1">Mode</th></tr></thead>
        <tbody>{lines.map((line, index) => <tr key={line.id + '-' + index}>
          <td className="p-1"><input aria-label="Item" className="w-44 rounded border p-2 text-slate-900 bg-white" value={line.description} onChange={e => updateLine(index, { description: e.target.value })}/></td>
          <td className="p-1"><input aria-label="Quantity" type="number" min="0" className="w-20 rounded border p-2 text-slate-900 bg-white" value={line.quantity} onChange={e => updateLine(index, { quantity: Number(e.target.value) })}/></td>
          <td className="p-1"><input aria-label="Rate" type="number" min="0" step="0.01" className="w-24 rounded border p-2 text-slate-900 bg-white" value={line.unitRate} onChange={e => updateLine(index, { unitRate: Number(e.target.value) })}/></td>
          <td className="p-1"><select aria-label="Tax percentage" className="rounded border p-2 text-slate-900 bg-white" value={line.gstRate} onChange={e => updateLine(index, { gstRate: Number(e.target.value) as 5 | 18 })}><option value={18}>18%</option><option value={5}>5%</option></select></td>
          <td className="p-1"><select aria-label="Tax mode" className="rounded border p-2 text-slate-900 bg-white" value={line.taxMode} onChange={e => updateLine(index, { taxMode: e.target.value as PiLineInput['taxMode'] })}><option value="exclusive">Extra</option><option value="inclusive">Included</option></select></td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="flex flex-wrap gap-2 items-center text-xs">
      <label>Payment <select className="rounded border bg-white text-slate-900 p-2" value={paymentMode} onChange={e => setPaymentMode(e.target.value as PiPaymentMode)}><option value="cash">Cash</option><option value="bank">Bank</option><option value="split">Bank / Cash Split</option></select></label>
      {paymentMode === 'split' && <label>Bank % <input className="w-20 rounded border bg-white text-slate-900 p-2" type="number" min="0" max="100" value={bankPercent} onChange={e => setBankPercent(Number(e.target.value))}/></label>}
      {paymentMode !== 'cash' && <label>Bank Details <input className="rounded border bg-white text-slate-900 p-2" value={bankDetails} onChange={e => setBankDetails(e.target.value)} placeholder="Bank / account / IFSC"/></label>}
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
      {([
        ['Transportation Charges', transportation, setTransportation],
        ['Round Off (+ / -)', roundOff, setRoundOff],
        ['Add Old Bank Amount', oldBankAmount, setOldBankAmount],
        ['Add Old Cash Amount', oldCashAmount, setOldCashAmount]
      ] as const).map(([label, value, setter]) => (
        <label key={label} className="flex flex-col gap-1">{label}
          <input type="number" step="0.01" min={label.startsWith('Round') ? undefined : 0}
            value={value} onChange={e => setter(Number(e.target.value))}
            className="w-full rounded border p-2 bg-white text-slate-900" />
        </label>
      ))}
    </div>
    <div className="overflow-x-auto">
      <div ref={previewRef} className="min-w-[550px] bg-white text-black p-5 text-xs font-sans border border-slate-300">
        <h2 className="text-center font-bold text-lg mb-4">PROFORMA INVOICE</h2>
        <div className="flex justify-between mb-3"><span><strong>Party:</strong> {party}<br/><strong>Mobile:</strong> {mobile || '-'}</span><span><strong>Order:</strong> {referenceId}<br/><strong>Date:</strong> {new Date().toLocaleDateString('en-IN')}</span></div>
        <table className="w-full border-collapse border border-black text-left">
          <thead><tr>{['Sr.','Item Description','Qty','Rate','Tax','Amount'].map(x => <th key={x} className="border border-black p-1">{x}</th>)}</tr></thead>
          <tbody>{totals?.lines.map((line,i) => <tr key={i}><td className="border border-black p-1">{i+1}</td><td className="border border-black p-1">{line.description}</td><td className="border border-black p-1">{line.quantity}</td><td className="border border-black p-1">{asMoney(line.unitRate)}</td><td className="border border-black p-1">{line.gstRate}%</td><td className="border border-black p-1">{asMoney(line.enteredAmount)}</td></tr>)}</tbody>
        </table>
        <div className="text-right mt-3 space-y-1">
          <div>Items Total: {asMoney(totals?.taxableTotal || 0)}</div>
          <div>Bank Base: {asMoney(totals?.bankBaseTotal || 0)}</div>
          <div>Cash Base: {asMoney(totals?.cashBaseTotal || 0)}</div>
          <div>Transportation: {asMoney(totals?.transportationBase || 0)}</div>
          <div>Transportation Tax: {asMoney(totals?.transportationTax || 0)}</div>
          <div>Calculated Bank-Portion Tax: {asMoney(totals?.gstTotal || 0)}</div>
          <div>Round Off: {asMoney(totals?.roundOff || 0)}</div>
          <div>Old Bank: {asMoney(totals?.oldBankAmount || 0)}</div>
          <div>Old Cash: {asMoney(totals?.oldCashAmount || 0)}</div>
          <div>Bank Amount: {asMoney(totals?.bankPayableTotal || 0)}</div>
          <div>Cash Amount: {asMoney(totals?.cashPayableTotal || 0)}</div>
          <div className="font-bold">Grand Total: {asMoney(totals?.grandTotal || 0)}</div>
        </div>
        {paymentMode !== 'cash' && bankDetails && <p className="mt-2">Bank Details: {bankDetails}</p>}
      </div>
    </div>
    {totals && <p className="text-xs font-semibold whitespace-pre-line">{makePiShareCaption(totals.bankPayableTotal, totals.cashPayableTotal)}</p>}
    {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    <button type="button" disabled={working} onClick={() => void saveImage()} className="rounded-lg bg-amber-600 px-4 py-2 text-white font-bold disabled:opacity-50">{working ? 'Generating…' : 'Generate PI Image & Attach'}</button>
  </section>;
};
