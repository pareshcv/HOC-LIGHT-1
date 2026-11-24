import React, { useRef, useState } from 'react';
import { InternalProformaInvoiceGenerator } from './InternalProformaInvoiceGenerator';
import { shareWhatsAppUrl } from '../../utils/universalShare';

export type GenerateHerePiTarget = {
  kind: 'order' | 'inquiry';
  id: string;
  referenceId: string;
  party: string;
  mobile?: string;
  customerState?: string;
  customerCity?: string;
  items: any[];
};

type Props = {
  target: GenerateHerePiTarget;
  actorName?: string;
  onComplete?: () => void;
  onDismiss: () => void;
};

const money = (value: unknown) => `₹${(Number(value) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const GenerateHerePIFlow: React.FC<Props> = ({ target, actorName = 'Order Creator', onComplete, onDismiss }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<{ url: string; filename: string; breakdown?: Record<string, any> } | null>(null);
  const inFlight = useRef(false);

  const attachGeneratedPi = async (url: string, filename: string, breakdown?: Record<string, any>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      const endpoint = target.kind === 'order'
        ? `/api/orders/${encodeURIComponent(target.id)}/pi`
        : `/api/crm/enquiries/${encodeURIComponent(target.id)}/pi`;
      const payload = target.kind === 'order'
        ? { piFileUrl: url, accountingMessage: '', createdBy: actorName, paymentBreakdown: breakdown, generateHere: true }
        : { fileUrl: url, fileName: filename, notes: '', accountantName: actorName, paymentBreakdown: breakdown, generateHere: true };
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not save and approve the generated PI.');
      setSaved({ url, filename, breakdown });
      window.dispatchEvent(new CustomEvent('pi-generated-here', { detail: { target, data } }));
      onComplete?.();
    } catch (err: any) {
      setError(err?.message || 'Could not save the generated PI.');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const shareGeneratedPi = () => {
    if (!saved) return;
    const digits = String(target.mobile || '').replace(/\\D/g, '');
    const phone = digits ? (digits.length > 10 ? digits : `91${digits}`) : '';
    const bank = Number(saved.breakdown?.bankAmount || 0);
    const cash = Number(saved.breakdown?.cashAmount || 0);
    const isMixed = saved.breakdown?.paymentMode === 'split' && bank > 0 && cash > 0;
    const text = [
      `Proforma Invoice ${target.referenceId}`,
      saved.url,
      isMixed ? `Bank Amount: ${money(bank)}` : '',
      isMixed ? `Cash Amount: ${money(cash)}` : '',
      isMixed ? `Total Amount: ${money(Number(saved.breakdown?.totalAmount || bank + cash))}` : ''
    ].filter(Boolean).join('\\n');
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    void shareWhatsAppUrl(url, 'Share approved proforma invoice');
  };

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/75 p-2 pt-10 backdrop-blur-sm sm:p-6">
      <div className="mx-auto w-full max-w-5xl rounded-2xl border border-slate-300 bg-white p-3 shadow-2xl sm:p-5">
        <div className="mb-3 flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Generate PI here</h2>
            <p className="text-sm text-slate-600">{target.party} · {target.referenceId}</p>
          </div>
          <button type="button" onClick={onDismiss} className="rounded-lg bg-rose-700 px-3 py-2 text-sm font-bold text-white">Close</button>
        </div>
        {saved ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
              PI saved, approved, and attached to {target.kind} #{target.referenceId}.
            </div>
            <img src={saved.url} alt="Generated proforma invoice" className="mx-auto max-h-[60vh] max-w-full rounded border border-slate-200 object-contain" />
            <div className="flex flex-wrap justify-end gap-2">
              <a href={saved.url} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-800">Open PI</a>
              <button type="button" onClick={shareGeneratedPi} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white">Share with customer</button>
              <button type="button" onClick={onDismiss} className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-bold text-white">Done</button>
            </div>
          </div>
        ) : (
          <>
            <InternalProformaInvoiceGenerator
              referenceId={target.referenceId}
              party={target.party}
              mobile={target.mobile}
              customerState={target.customerState}
              customerCity={target.customerCity}
              items={target.items || []}
              onGenerated={(url, filename, breakdown) => { void attachGeneratedPi(url, filename, breakdown); }}
            />
            {saving && <p className="rounded bg-amber-50 p-2 text-sm font-semibold text-amber-900">Saving PI as an approved revision…</p>}
            {error && <p role="alert" className="rounded bg-rose-50 p-2 text-sm font-semibold text-rose-800">{error}</p>}
          </>
        )}
      </div>
    </div>
  );
};
