import React, { useState } from 'react';
import { OrderRecord } from '../../types';
import { getRevisionSummary, RevisionStep, revisionIssueQuantities, findInvalidRevisionIssueLine, returnableMaterial, pendingFinishedReceipt, type MaterialReturnLine } from '../../utils/orderQuantityRevision';
import { canActOnQuantityRevisionBatch, getQuantityRevisionVisibility } from '../../utils/orderQuantityRevisionAccess';
import { fetchOrderWrite } from '../../utils/orderWriteIdempotency';
import { StagePhotoPicker } from './StagePhotoPicker';
import { getDisplayOrderReference } from '../../utils/orderRouteBadge';

type Audience = 'production' | 'store' | 'factory' | 'accounting';
type Action = { kind: 'request' | 'issue' | 'return' | 'propose-return' | 'verify-surplus' | 'advance' | 'post-finished-receipt' | 'post-return-correction'; batchId?: string; step?: RevisionStep };
const labels: Record<RevisionStep, string> = {
  ISSUE: 'Material issue', PRODUCTION: 'Production completion', QC: 'Quality check',
  PACKING: 'Packing', DISPATCH: 'Dispatch', DONE: 'Complete'
};

export function OrderQuantityRevisionPanel({ order, audience, onChanged }: {
  order: OrderRecord; audience: Audience; onChanged: () => void;
}) {
  const revision = order.quantityRevision;
  const [action, setAction] = useState<Action | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [closeShortage, setCloseShortage] = useState(false);
  const [reference, setReference] = useState('');
  const [materials, setMaterials] = useState<MaterialReturnLine[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [biltyPhoto, setBiltyPhoto] = useState('');
  const [localDelivery, setLocalDelivery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [keepers, setKeepers] = useState<Array<{ id: string; name: string }>>([]);
  const [keeperId, setKeeperId] = useState('');
  const visibility = getQuantityRevisionVisibility(revision, audience);
  if (!revision || !visibility.visible) return null;
  const summary = getRevisionSummary(revision);
  function open(next: Action) {
    const batch = revision!.batches.find(b => b.id === next.batchId);
    const values: Record<string, string> = {};
    for (const line of revision!.lines) {
      const entry = batch?.lines.find(l => l.id === line.id);
      const n = next.kind === 'return' ? (revision!.returnProposal?.quantities[line.id] || 0) :
        next.kind === 'propose-return' ? returnableMaterial(line) :
        next.kind === 'post-finished-receipt' ? pendingFinishedReceipt(line) :
        next.kind === 'issue' ? Math.max(0, (entry?.quantity || 0) - (entry?.issued || 0)) : 0;
      values[line.id] = String(n);
    }
    setMaterials(next.kind === 'propose-return' ? revision!.lines.filter(l => l.production && returnableMaterial(l) > 0)
      .map(l => ({ orderLineId: l.id, material: '', quantity: 0, unit: '', issueReference: '' })) : []);
    setAmounts(values); setNotes(''); setCloseShortage(false); setReference(''); setPhotos([]); setBiltyPhoto(''); setLocalDelivery(false);
    setError(''); setAction(next);
    if (next.kind === 'request') {
      setKeeperId(order.materialStoreKeeperId || '');
      setKeepers([]);
      if (!order.materialStoreKeeperId && audience !== 'store') {
        void fetchOrderWrite('/api/orders/assignable-members').then(r => r.json()).then((members: any) => {
          const list = Array.isArray(members) ? members.filter(m => m.role === 'STORE_KEEPER_WAREHOUSE') : [];
          setKeepers(list);
          if (list.length === 1) setKeeperId(String(list[0].id));
        }).catch(() => setError('Unable to load active Storekeepers.'));
      }
    }
  }
  async function submit() {
    if (!action || busy || uploading) return;
    if ((action.kind === 'issue' || ['PACKING', 'DISPATCH'].includes(action.step || '')) && !photos.length) {
      setError('Attach the required photo before continuing.'); return;
    }
    if (action.step === 'DISPATCH' && !localDelivery && !biltyPhoto) {
      setError('Attach a bilty photo or select local delivery.'); return;
    }
    const batch = revision?.batches.find(b => b.id === action.batchId);
    const shouldCloseShortage = action.kind === 'issue' && closeShortage &&
      (batch?.lines || []).some(line => Number(amounts[line.id] || 0) < line.quantity - line.issued);
    if (shouldCloseShortage && notes.trim().length < 5) {
      setError('Enter a shortage reason of at least 5 characters.'); return;
    }
    if (action.kind === 'issue') {
      const invalid = findInvalidRevisionIssueLine(batch, amounts);
      if (invalid) {
        const label = revision?.lines.find(line => line.id === invalid.id)?.label || invalid.id;
        setError(`${label}: enter a quantity between 0 and ${invalid.quantity - invalid.issued}.`); return;
      }
    }
    const submittedAmounts = action.kind === 'issue'
      ? revisionIssueQuantities(batch, amounts)
      : Object.fromEntries(Object.entries(amounts).map(([key, value]) => [key, Number(value)]));
    setBusy(true); setError('');
    try {
      const response = await fetchOrderWrite('/api/orders/' + encodeURIComponent(order.id) + '/quantity-revision', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: Number(order.version) || 1, action: action.kind, batchId: action.batchId,
          step: action.step, quantities: submittedAmounts, closeShortage: shouldCloseShortage,
          notes, photos, biltyPhoto, localDelivery, reference, storeKeeperId: keeperId,
          materials: materials.filter(m => Number(amounts[m.orderLineId]) > 0), correctionId: action.batchId, proposalId: revision?.returnProposal?.id })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'Unable to save this revision.');
      setAction(null); onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save this revision.');
      onChanged();
    } finally { setBusy(false); }
  }
  const currentBatch = revision.batches.find(b => b.id === action?.batchId);
  const relevantLines = revision.lines.filter(l => action?.kind === 'issue'
    ? currentBatch?.lines.some(x => x.id === l.id && x.quantity > x.issued)
    : action?.kind === 'return' ? Boolean(revision.returnProposal?.quantities[l.id]) :
      action?.kind === 'propose-return' ? returnableMaterial(l) > 0 :
      action?.kind === 'post-finished-receipt' ? pendingFinishedReceipt(l) > 0 : true);
  const hasShortageBalance = action?.kind === 'issue' && (currentBatch?.lines || []).some(line => Number(amounts[line.id] || 0) < line.quantity - line.issued);
  const button = 'rounded-lg border border-blue-300 bg-blue-100 px-3 py-2 text-xs font-bold text-blue-950 hover:bg-blue-200';
  const revisionPartyName = order.customerShopName || order.shopName || order.customerName || (order as any).partyName || (order as any).companyName || (order as any).name;
  const revisionCity = order.customerCity || order.city || (order as any).partyCity;
  const revisionOrderReference = getDisplayOrderReference(order as any);
  return <section className="my-2 rounded-xl border border-blue-300 bg-blue-50 p-3 text-slate-950" aria-label="Quantity revision">
    {audience === 'accounting' && <div data-quantity-revision-order-identity className="mb-2 flex flex-wrap items-start justify-between gap-2 border-b border-blue-200 pb-2">
      <div className="min-w-0"><p data-quantity-revision-party className="break-words text-sm font-black">{revisionPartyName || 'Party reference unavailable'}</p>{revisionCity && <p className="text-xs opacity-75">{revisionCity}</p>}</div>
      <p data-quantity-revision-order-id className="shrink-0 text-xs font-bold font-mono">Order #{revisionOrderReference || 'Order reference unavailable'}</p>
    </div>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><p className="text-sm font-bold">Quantity revision · {revision.revision}</p>
      <p className="text-xs">Required {summary.required} · Issued {summary.issued} · Requested balance {summary.pending}{summary.shortage ? ` · Shortage closed ${summary.shortage}` : ''}</p></div>
      <span className="rounded-full bg-blue-200 px-2 py-1 text-xs font-bold">In progress</span>
    </div>
    {(revision.needsRequest || revision.legacyRequestReview || (revision.legacyRequestReview === undefined && !revision.batches.length)) &&
      <div className="mt-2 space-y-1 rounded-lg bg-white p-2 text-xs">
        <p className="font-bold">Material requirement review</p>
        {revision.lines.map(l => <p key={l.id} className="break-words">
          {l.label} · Ordered {l.previousOrdered} → {l.ordered} · Ready {l.ready} · Required {l.required} · Issued {l.issued} {l.unit}
        </p>)}
      </div>}
    {revision.manualReview && <p role="alert" className="mt-2 rounded-lg bg-amber-100 p-2 text-xs font-semibold">{revision.manualReview}</p>}
    <div className="mt-2 flex flex-wrap gap-2">
      {visibility.showRequestButton &&
        <button className={button} onClick={() => open({kind: 'request'})}>
          {revision.lines.every(l => Math.max(l.required, l.produced || 0) <= l.issued) ? 'Cancel / update pending request' : 'Request / update material'}
        </button>}
      {visibility.showWaitingMessage && <p className="text-xs font-semibold">Waiting for the responsible team to update the material request.</p>}
      {visibility.showProposeReturn &&
        <button className={button} onClick={() => open({kind: 'propose-return'})}>Propose material return</button>}
      {visibility.showVerifyReturn &&
        <button className={button} onClick={() => open({kind: 'return'})}>Verify &amp; accept material return</button>}
      {visibility.showVerifySurplus &&
        <button className={button} onClick={() => open({kind: 'verify-surplus'})}>Confirm QC surplus segregation</button>}
      {visibility.showFinishedReceipt &&
        <button className={button} onClick={() => open({kind: 'post-finished-receipt'})}>Post finished stock receipt</button>}
      {visibility.showReturnCorrections && revision.journalCorrections?.filter(c => !c.postedAt).map(c =>
        <button key={c.id} className={button} onClick={() => open({kind: 'post-return-correction', batchId: c.id})}>Correct JV {c.originalJv}</button>)}
      {revision.batches.filter(b => b.step !== 'DONE').map(b => {
        const canAct = canActOnQuantityRevisionBatch(revision, b, audience, order.mixedPartCode);
        return <div key={b.id} className="flex items-center gap-2">
          <span className="text-xs font-semibold">{labels[b.step]}</span>
          {canAct && !revision.manualReview && <button className={button} onClick={() => open({
            kind: b.step === 'ISSUE' ? 'issue' : 'advance', batchId: b.id, step: b.step
          })}>{b.step === 'ISSUE' ? 'Issue material' : 'Complete stage'}</button>}
        </div>;
      })}
    </div>
    {action && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-3" role="dialog" aria-modal="true" aria-label="Quantity revision action">
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white text-slate-950 shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 p-4">
          <div><h2 className="font-bold">{action.kind === 'advance' ? labels[action.step!] : action.kind === 'return' ? 'Verify material return' : action.kind === 'propose-return' ? 'Propose material return' :
            action.kind === 'verify-surplus' ? 'Confirm surplus segregation' : action.kind === 'post-finished-receipt' ? 'Post finished stock receipt' :
            action.kind === 'post-return-correction' ? 'Post return correction JV' : action.kind === 'issue' ? 'Issue outstanding material' : 'Update material request'}</h2>
          <p className="text-xs text-slate-600">Order #{order.id}</p></div>
          <button type="button" aria-label="Close" disabled={busy || uploading} onClick={() => setAction(null)} className="rounded-lg px-3 py-2 text-xl">×</button>
        </header>
        <div className="space-y-3 overflow-y-auto p-4">
          <p className="text-sm text-slate-600">{action.kind === 'request' ? 'The outstanding request will be recalculated. Previously issued material remains recorded.' : 'Review the quantities and record this stage in the order history.'}</p>
          {action.kind === 'request' && !order.materialStoreKeeperId &&
            revision.lines.some(l => Math.max(l.required, l.produced || 0) > l.issued) &&
            <label className="block text-xs font-semibold">Storekeeper
              <select value={keeperId} onChange={e => setKeeperId(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm">
                <option value="">Select Storekeeper</option>
                {keepers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>}
          {action.kind === 'issue' && <label className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-950">
            <input type="checkbox" checked={closeShortage} disabled={!hasShortageBalance} onChange={e => setCloseShortage(e.target.checked)} />
            <span>Close the remaining unissued balance as unavailable stock. This ends the pending request and allows production/billing for the quantity actually issued and manufactured. A reason is required.</span>
          </label>}
          {relevantLines.map(l => <div key={l.id} className="rounded-lg border border-slate-200 p-3">
            <p className="break-words text-sm font-bold">{l.label}</p>
            <p className="text-xs text-slate-600">Ordered {l.ordered} · Required {l.required} · Issued {l.issued} {l.unit}</p>
            {['issue', 'propose-return', 'post-finished-receipt'].includes(action.kind) && <label className="mt-2 block text-xs font-semibold">Quantity
              <input type="number" min="0" step="any" value={amounts[l.id] || ''} onChange={e => setAmounts(v => ({...v, [l.id]: e.target.value}))}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-950" /></label>}
          </div>)}
          {['post-finished-receipt', 'post-return-correction'].includes(action.kind) && <label className="block text-xs font-semibold">Voucher reference
            <input value={reference} onChange={e => setReference(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm" /></label>}
          {action.kind === 'propose-return' && materials.map((m, index) => <fieldset key={index} className="space-y-2 rounded-lg border border-slate-300 p-3">
            <legend className="px-1 text-xs font-bold">Actual raw material · {revision.lines.find(l => l.id === m.orderLineId)?.label}</legend>
            {(['material', 'quantity', 'unit', 'issueReference'] as const).map(field => <label key={field} className="block text-xs font-semibold">
              {field === 'issueReference' ? 'Original issue reference' : field === 'material' ? 'Material name / code' : field === 'quantity' ? 'Physical return quantity' : 'Unit'}
              <input type={field === 'quantity' ? 'number' : 'text'} min={field === 'quantity' ? 0 : undefined} step="any"
                value={m[field] || ''} onChange={e => setMaterials(rows => rows.map((row, i) => i === index ?
                  { ...row, [field]: field === 'quantity' ? Number(e.target.value) : e.target.value } : row))}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm" />
            </label>)}
            <button type="button" className="text-xs font-bold text-blue-800" onClick={() => setMaterials(rows => [...rows, { ...m, material: '', quantity: 0, unit: '', issueReference: '' }])}>Add another material</button>
            <button type="button" className="ml-3 text-xs text-red-800" onClick={() => setMaterials(rows => rows.filter((_, i) => i !== index))}>Remove</button>
          </fieldset>)}
          {action.kind === 'return' && revision.returnProposal?.materials?.map((m, i) =>
            <p key={i} className="text-xs">{m.material} · {m.quantity} {m.unit} · {m.issueReference}</p>)}
          {action.kind === 'return' && <p className="text-sm">Confirm the physical return of the proposed quantities. {revision.returnProposal?.reason}</p>}
          {['issue', 'propose-return', 'verify-surplus', 'advance'].includes(action.kind) && <label className="block text-xs font-semibold">{closeShortage ? 'Shortage reason (required)' : 'Notes'}
            <textarea value={notes} onChange={e => setNotes(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm" /></label>}
          {(action.kind === 'issue' || ['PACKING', 'DISPATCH'].includes(action.step || '')) && <div>
            <p className="mb-2 text-xs font-semibold">Photos attached {photos.length}</p>
            <StagePhotoPicker kind={action.kind === 'issue' ? 'Material' : action.step === 'PACKING' ? 'Packing' : 'Parcel'} onBusy={setUploading} onPhoto={url => setPhotos(p => [...p, url])} />
          </div>}
          {action.step === 'DISPATCH' && <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={localDelivery} onChange={e => setLocalDelivery(e.target.checked)} /> Local delivery</label>
            {!localDelivery && (biltyPhoto ? <p className="text-xs">Bilty photo attached</p> :
              <StagePhotoPicker kind="Bilty" onBusy={setUploading} onPhoto={setBiltyPhoto} />)}
          </div>}
          {error && <p role="alert" className="rounded-lg bg-red-100 p-2 text-sm text-red-900">{error}</p>}
        </div>
        <footer className="flex justify-end gap-2 border-t border-slate-200 p-4">
          <button disabled={busy || uploading} onClick={() => setAction(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
          <button disabled={busy || uploading} onClick={() => void submit()} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Confirm'}</button>
        </footer>
      </div>
    </div>}
  </section>;
}
