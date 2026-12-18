import React, { useRef, useState } from 'react';
import { InternalProformaInvoiceGenerator } from './InternalProformaInvoiceGenerator';
import { formatPiSplitShareMessage } from '../../utils/piShareMessage';
import { useDocumentViewer } from '../../context/DocumentViewerContext';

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

export const GenerateHerePIFlow: React.FC<Props> = ({ target, actorName = 'Order Creator', onComplete, onDismiss }) => {
  const { openDocumentViewer } = useDocumentViewer();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<{ url: string; filename: string; breakdown?: Record<string, any>; photo?: File } | null>(null);
  const inFlight = useRef(false);

  const attachGeneratedPi = async (url: string, filename: string, breakdown?: Record<string, any>, photo?: File) => {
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
      const token = ['hoc_admin_token', 'hoc_member_token', 'hoc_rep_token', 'hoc_customer_token']
        .map(key => { try { return localStorage.getItem(key); } catch { return null; } })
        .find(Boolean);
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}`, 'x-auth-token': token } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not save and approve the generated PI.');
      setSaved({ url, filename, breakdown, photo });
      window.dispatchEvent(new CustomEvent('pi-generated-here', { detail: { target, data } }));
      onComplete?.();
    } catch (err: any) {
      setError(err?.message || 'Could not save the generated PI.');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const openPi = () => {
    if (!saved) return;
    openDocumentViewer({
      url: saved.url,
      title: 'Proforma Invoice',
      documentType: 'PI',
      fileName: saved.filename,
      orderNumber: target.referenceId,
      customerName: target.party,
      customerPhone: target.mobile,
      shareMessage: formatPiSplitShareMessage(saved.breakdown),
      shareFile: saved.photo,
    });
  };

  const shareGeneratedPi = async () => {
    if (!saved) return;
    const files = saved.photo ? [saved.photo] : [];
    const payload = { files, text: formatPiSplitShareMessage(saved.breakdown) };
    if (files.length && navigator.share && navigator.canShare?.(payload)) {
      try {
        await navigator.share(payload);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    openPi();
  };

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/75 p-2 pt-10 backdrop-blur-sm sm:p-6">
      <div data-theme-generate-here-pi="true" data-theme-surface-level="1" className="mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border shadow-2xl">
        <div data-theme-pi-titlebar="true" className="flex w-full items-start justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-lg font-bold">Generate PI here</h2>
            <p className="text-sm opacity-85">{target.party} · {target.referenceId}</p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close"
            title="Close"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-red-600 text-white shadow-sm transition hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5" fill="none">
              <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="p-3 sm:p-5">
          {saved ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
                PI saved, approved, and attached to {target.kind} #{target.referenceId}.
              </div>
              <img src={saved.url} alt="Generated proforma invoice" className="mx-auto max-h-[60vh] max-w-full rounded border border-slate-200 object-contain" />
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" onClick={openPi} data-theme-surface-level="4" className="rounded-lg border px-4 py-2 text-sm font-bold shadow-sm transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">Open PI</button>
                <button type="button" onClick={shareGeneratedPi} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white">Share with customer</button>
                <button type="button" onClick={onDismiss} data-theme-surface-level="5" className="rounded-lg border px-4 py-2 text-sm font-bold shadow-sm transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">Done</button>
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
                onGenerated={(url, filename, breakdown, photo) => { void attachGeneratedPi(url, filename, breakdown, photo); }}
              />
              {saving && <p className="rounded bg-amber-50 p-2 text-sm font-semibold text-amber-900">Saving PI as an approved revision…</p>}
              {error && <p role="alert" className="rounded bg-rose-50 p-2 text-sm font-semibold text-rose-800">{error}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
