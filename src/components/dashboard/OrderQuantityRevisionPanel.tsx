import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMobileViewport } from '../../hooks/useMobileViewport';
import { OrderRecord } from '../../types';
import { getRevisionSummary, RevisionStep, revisionBillingBlocked, revisionIssueQuantities, returnableMaterial, pendingFinishedReceipt, unverifiedSurplus, type MaterialReturnLine } from '../../utils/orderQuantityRevision';
import { fetchOrderWrite } from '../../utils/orderWriteIdempotency';
import { StagePhotoPicker } from './StagePhotoPicker';
import { MobileRevisionIssueMatrix } from './RevisionIssueMatrix';
import { Send, X } from 'lucide-react';
import { MaterialActionButton } from './MaterialActionButton';
import { OrderActionIcon } from '../common/OrderActionPresentation';

type Audience = 'production' | 'store' | 'factory' | 'accounting';
type Action = { kind: 'request' | 'issue' | 'return' | 'propose-return' | 'verify-surplus' | 'advance' | 'post-finished-receipt' | 'post-return-correction'; batchId?: string; step?: RevisionStep };
const labels: Record<RevisionStep, string> = {
  ISSUE: 'Material issue', PRODUCTION: 'Production completion', QC: 'Quality check',
  PACKING: 'Packing', DISPATCH: 'Dispatch', DONE: 'Complete'
};

function useMaterialRequestDialog(open: boolean, close: () => void, busy: boolean) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open || !window.matchMedia('(min-width: 1024px)').matches) return;
    const previous = document.activeElement;
    const dialog = document.querySelector<HTMLElement>('[data-material-request-dialog]');
    dialog?.querySelector<HTMLElement>('button, select, input')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) { event.preventDefault(); closeRef.current(); }
      if (event.key !== 'Tab' || !dialog) return;
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), input:not(:disabled), a[href]'));
      if (!controls.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open, busy]);
}

function LegacyRequestReview({ order, audience, onChanged, compact = false }: {
  order: OrderRecord; audience: Audience; onChanged: () => void; compact?: boolean;
}) {
  const mobile = useMobileViewport();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [keeperId, setKeeperId] = useState(order.materialStoreKeeperId || '');
  const [keepers, setKeepers] = useState<Array<{ id: string; name: string }>>([]);
  useMaterialRequestDialog(!mobile && open, () => setOpen(false), busy);
  const skd = order.factoryDivision === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD';
  const allowed = audience === 'factory' || (skd ? audience === 'store' : audience === 'production');
  if (!allowed || ['cancelled', 'canceled', 'completed'].includes(String(order.orderStatus).toLowerCase()) ||
      !['material_requested', 'material_skd'].includes(String(order.factoryStage).toLowerCase())) return null;
  async function show() {
    setOpen(true); setError('');
    if (!keeperId && audience !== 'store') {
      try {
        const response = await fetchOrderWrite('/api/orders/assignable-members');
        const members = await response.json();
        const list = Array.isArray(members) ? members.filter(m => m.role === 'STORE_KEEPER_WAREHOUSE') : [];
        setKeepers(list);
        if (list.length === 1) setKeeperId(String(list[0].id));
      } catch { setError('Unable to load active Storekeepers.'); }
    }
  }
  async function confirm() {
    setBusy(true); setError('');
    try {
      const response = await fetchOrderWrite('/api/orders/' + encodeURIComponent(order.id) + '/quantity-revision', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: Number(order.version) || 1, action: 'request', storeKeeperId: keeperId })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || 'Unable to update request.');
      setOpen(false); onChanged();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update request.'); }
    finally { setBusy(false); }
  }
  const btn = 'rounded-lg border border-blue-300 bg-blue-100 px-3 py-2 text-xs font-bold text-blue-950';
  return <div className={compact ? "quantity-revision-inline" : "my-2 rounded-xl border border-blue-300 bg-blue-50 p-3 text-slate-950"}>
    {audience === 'production'
      ? <button type="button" data-material-request-action className={btn} onClick={() => void show()}><OrderActionIcon kind="edit" /> <span>Update Mat Req</span></button>
      : <MaterialActionButton kind="update" onClick={() => void show()} />}
    {mobile ? <>
    {open && (compact ? createPortal(<div role="dialog" aria-modal="true" aria-label="Review material request" className="quantity-revision-dialog">
      <p className="text-xs">Recalculate the outstanding request from current order quantities and preserve previously issued material.</p>
      {!order.materialStoreKeeperId && audience !== "store" && <select aria-label="Storekeeper" value={keeperId} onChange={e => setKeeperId(e.target.value)} className="rounded-lg border bg-white p-2 text-sm"><option value="">Select Storekeeper</option>{keepers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>}
      <div className="flex gap-2"><button className={btn} disabled={busy} onClick={() => void confirm()}>Confirm update</button><button className={btn} disabled={busy} onClick={() => setOpen(false)}>Cancel</button></div>
      {error && <p role="alert" className="text-xs text-red-900">{error}</p>}
    </div>, document.body) : <div role={compact ? "dialog" : undefined} aria-modal={compact || undefined} aria-label="Review material request" className={compact ? "quantity-revision-dialog" : "mt-2 space-y-2"}>
      <p className="text-xs">Recalculate the outstanding request from current order quantities and preserve previously issued material.</p>
      {!order.materialStoreKeeperId && audience !== 'store' && <select value={keeperId} onChange={e => setKeeperId(e.target.value)} className="rounded-lg border bg-white p-2 text-sm">
        <option value="">Select Storekeeper</option>{keepers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>}
      <div className="flex gap-2"><button className={btn} disabled={busy} onClick={() => void confirm()}>Confirm update</button>
        <button className={btn} disabled={busy} onClick={() => setOpen(false)}>Cancel</button></div>
      {error && <p role="alert" className="text-xs text-red-900">{error}</p>}
    </div>)}
    </> : <>
    {open && createPortal(<div data-material-request-overlay className="fixed inset-0 z-[100] flex items-center justify-center p-3"
      onMouseDown={event => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
      <div role="dialog" aria-modal="true" aria-label="Update material request" data-material-request-dialog
        className="w-full max-w-md overflow-y-auto rounded-2xl border p-4 shadow-2xl">
        <header className="mb-3 flex items-start justify-between gap-3 border-b pb-3">
          <div><h2 className="font-bold">Update material request</h2><p className="text-xs">Order #{order.id}</p></div>
          <button type="button" aria-label="Close" disabled={busy} onClick={() => setOpen(false)} className="rounded-lg border p-1.5"><X size={18}/></button>
        </header>
        <p className="text-sm">The outstanding request will be recalculated. Previously issued material remains recorded.</p>
        {!order.materialStoreKeeperId && audience !== 'store' && <label className="mt-3 block text-xs font-semibold">Storekeeper
          <select aria-label="Storekeeper" value={keeperId} onChange={e => setKeeperId(e.target.value)} className="mt-1 block w-full rounded-lg border p-2 text-sm">
            <option value="">Select Storekeeper</option>{keepers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select></label>}
        {error && <p role="alert" className="mt-2 text-xs">{error}</p>}
        <footer className="mt-4 flex justify-end gap-2 border-t pt-3">
          <button type="button" className="rounded-lg border px-3 py-2 text-xs font-bold" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
          <button type="button" className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white" disabled={busy} onClick={() => void confirm()}>Confirm update</button>
        </footer>
      </div>
    </div>, document.body)}
    </>}
  </div>;
}

export function OrderQuantityRevisionPanel({ order, audience, onChanged, compact = false }: {
  order: OrderRecord; audience: Audience; onChanged: () => void; compact?: boolean;
}) {
  const revision = order.quantityRevision;
  const [action, setAction] = useState<Action | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [issueMode, setIssueMode] = useState<'FULL' | 'PARTIAL'>('FULL');
  const [notes, setNotes] = useState('');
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
  useMaterialRequestDialog(action?.kind === 'request', () => setAction(null), busy || uploading);
  if (!revision) return <LegacyRequestReview order={order} audience={audience} onChanged={onChanged} compact={compact} />;
  if (!revisionBillingBlocked(revision)) return null;
  const summary = getRevisionSummary(revision);
  const requester = audience === 'factory' || (revision.skd ? audience === 'store' : audience === 'production');
  const store = audience === 'store' || audience === 'factory';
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
    setAmounts(values); setIssueMode('FULL'); setNotes(''); setReference(''); setPhotos([]); setBiltyPhoto(''); setLocalDelivery(false);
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
    if (action.kind === 'issue') {
      const invalid = batch?.lines.find(line => {
        const amount = Number(amounts[line.id] || 0);
        return !Number.isFinite(amount) || amount < 0 || amount > line.quantity - line.issued;
      });
      if (invalid) {
        const label = revision?.lines.find(line => line.id === invalid.id)?.label || invalid.id;
        setError(`${label}: enter a quantity between 0 and ${invalid.quantity - invalid.issued}.`); return;
      }
    }
    // An issue batch can contain only a subset of the order's lines.
    const submittedAmounts = action.kind === 'issue'
      ? revisionIssueQuantities(batch, amounts)
      : Object.fromEntries(Object.entries(amounts).map(([k,v]) => [k, Number(v)]));
    setBusy(true); setError('');
    try {
      const response = await fetchOrderWrite('/api/orders/' + encodeURIComponent(order.id) + '/quantity-revision', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: Number(order.version) || 1, action: action.kind, batchId: action.batchId,
          step: action.step, quantities: submittedAmounts,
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
  const balances = Object.fromEntries((currentBatch?.lines || []).map(line => [line.id, Math.max(0, line.quantity - line.issued)]));
  const relevantLines = revision.lines.filter(l => action?.kind === 'issue'
    ? currentBatch?.lines.some(x => x.id === l.id && x.quantity > x.issued)
    : action?.kind === 'return' ? Boolean(revision.returnProposal?.quantities[l.id]) :
      action?.kind === 'propose-return' ? returnableMaterial(l) > 0 :
      action?.kind === 'post-finished-receipt' ? pendingFinishedReceipt(l) > 0 : true);
  const button = 'rounded-lg border border-blue-300 bg-blue-100 px-3 py-2 text-xs font-bold text-blue-950 hover:bg-blue-200';
  return <section data-quantity-revision-compact={compact || undefined} className={compact ? "quantity-revision-inline" : "my-2 rounded-xl border border-blue-300 bg-blue-50 p-3 text-slate-950"} aria-label="Quantity revision">
    {!compact && <><div className="flex flex-wrap items-center justify-between gap-2">
      <div><p className="text-sm font-bold">Quantity revision · {revision.revision}</p>
      <p className="text-xs">Required {summary.required} · Issued {summary.issued} · Requested balance {summary.pending}</p></div>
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
    </>}
    <div className={compact ? "quantity-revision-inline-actions" : "mt-2 flex flex-wrap gap-2"}>
      {!revision.manualReview && (revision.needsRequest || revision.legacyRequestReview ||
        (revision.legacyRequestReview === undefined && !revision.batches.length)) && !revision.returnRequired && requester &&
        (revision.lines.every(l => Math.max(l.required, l.produced || 0) <= l.issued)
          ? <button className={button} onClick={() => open({kind: 'request'})}>Cancel / update pending request</button>
          : audience === 'production'
            ? <button className={button} onClick={() => open({kind: 'request'})}>Request / update material</button>
            : <MaterialActionButton kind="update" onClick={() => open({kind: 'request'})} />)}
      {!compact && revision.needsRequest && !requester && <p className="text-xs font-semibold">Waiting for the responsible team to update the material request.</p>}
      {!revision.manualReview && revision.returnRequired && requester &&
        <button className={button} onClick={() => open({kind: 'propose-return'})}>Propose material return</button>}
      {!revision.manualReview && revision.returnProposal && store &&
        <button className={button} onClick={() => open({kind: 'return'})}>Verify &amp; accept material return</button>}
      {!revision.manualReview && ['production', 'factory'].includes(audience) && !revision.surplusConfirmed &&
        revision.lines.some(l => pendingFinishedReceipt(l) > 0) && !revision.lines.some(l => unverifiedSurplus(l) > 0) &&
        <button className={button} onClick={() => open({kind: 'verify-surplus'})}>Confirm QC surplus segregation</button>}
      {audience === 'accounting' && revision.surplusConfirmed && revision.lines.some(l => pendingFinishedReceipt(l) > 0) &&
        <button className={button} onClick={() => open({kind: 'post-finished-receipt'})}>Post finished stock receipt</button>}
      {audience === 'accounting' && revision.journalCorrections?.filter(c => !c.postedAt).map(c =>
        <button key={c.id} className={button} onClick={() => open({kind: 'post-return-correction', batchId: c.id})}>Correct JV {c.originalJv}</button>)}
      {revision.batches.filter(b => b.step !== 'DONE').map(b => {
        const canAct = audience === 'accounting' ? false : b.step === 'ISSUE' ? store && !revision.needsRequest :
          ['PRODUCTION', 'QC'].includes(b.step) ? audience !== 'store' :
          b.step === 'DISPATCH' && order.mixedPartCode ? store : revision.skd ? store : audience !== 'store';
        return <div key={b.id} className="flex items-center gap-2">
          {!compact && <span className="text-xs font-semibold">{labels[b.step]}</span>}
          {canAct && !revision.manualReview && (b.step === 'ISSUE'
            ? <MaterialActionButton kind="issue" onClick={() => open({ kind: 'issue', batchId: b.id, step: b.step })} />
            : <button className={button} onClick={() => open({ kind: 'advance', batchId: b.id, step: b.step })}>Complete stage</button>)}
        </div>;
      })}
    </div>
    {action && createPortal(<div onMouseDown={event => {
      if (action.kind === 'request' && event.target === event.currentTarget && !busy && !uploading && window.matchMedia('(min-width: 1024px)').matches) setAction(null);
    }} data-material-request-overlay={action.kind === 'request' || undefined} data-quantity-action-dialog={action.kind} className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-3" role="dialog" aria-modal="true" aria-label="Quantity revision action">
      <div data-material-request-dialog={action.kind === 'request' || undefined} className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white text-slate-950 shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 p-4">
          <div><h2 className="font-bold">{action.kind === 'advance' ? labels[action.step!] : action.kind === 'return' ? 'Verify material return' : action.kind === 'propose-return' ? 'Propose material return' :
            action.kind === 'verify-surplus' ? 'Confirm surplus segregation' : action.kind === 'post-finished-receipt' ? 'Post finished stock receipt' :
            action.kind === 'post-return-correction' ? 'Post return correction JV' : action.kind === 'issue' ? 'Issue outstanding material' : 'Update material request'}</h2>
          <p className="text-xs text-slate-600">Order #{order.id}</p></div>
          <button type="button" aria-label="Close" disabled={busy || uploading} onClick={() => setAction(null)} data-material-dialog-close={action.kind === 'issue' || undefined} data-theme-button="close" className="p-1.5 rounded-lg shrink-0"><X className="h-5 w-5" /></button>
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

          {action.kind === 'issue' && <MobileRevisionIssueMatrix lines={relevantLines} balances={balances} amounts={amounts} mode={issueMode}
            onAmountChange={(id, value) => setAmounts(current => ({ ...current, [id]: value }))}
            onModeChange={mode => {
              setIssueMode(mode);
              if (mode === 'FULL') setAmounts(current => ({ ...current, ...Object.fromEntries(Object.entries(balances).map(([id, value]) => [id, String(value)])) }));
            }} />}
          <div data-revision-line-cards={action.kind === 'issue' ? 'true' : undefined} className="space-y-3">
          {relevantLines.map(l => <div key={l.id} className="rounded-lg border border-slate-200 p-3">
            <p className="break-words text-sm font-bold">{l.label}</p>
            <p className="text-xs text-slate-600">Ordered {l.ordered} · Required {l.required} · Issued {l.issued} {l.unit}</p>
            {['issue', 'propose-return', 'post-finished-receipt'].includes(action.kind) && <label className="mt-2 block text-xs font-semibold">Quantity
              <input type="number" min="0" step="any" value={amounts[l.id] || ''} onChange={e => setAmounts(v => ({...v, [l.id]: e.target.value}))}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-950" /></label>}
          </div>)}
          </div>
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
          {['issue', 'propose-return', 'verify-surplus', 'advance'].includes(action.kind) && <label className="block text-xs font-semibold">Notes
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
          <button disabled={busy || uploading} data-material-forward-submit={action.kind === 'issue' || undefined} onClick={() => void submit()} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{action.kind === 'issue' && <Send size={16} aria-hidden="true" />}{busy ? 'Saving…' : action.kind === 'issue' ? 'Forward Material' : 'Confirm'}</button>
        </footer>
      </div>
    </div>, document.body)}
  </section>;
}

/** Read-only revision information shown with the expanded order details. */
export function QuantityRevisionSummary({ order }: { order: OrderRecord }) {
  const revision = order.quantityRevision;
  if (!revision || !revisionBillingBlocked(revision)) return null;
  const summary = getRevisionSummary(revision);
  return <section className="quantity-revision-summary" aria-label="Quantity revision details">
    <strong>Quantity revision · {revision.revision}</strong>
    <p>Required {summary.required} · Issued {summary.issued} · Requested balance {summary.pending}</p>
    {revision.manualReview && <p role="alert">{revision.manualReview}</p>}
    {(revision.needsRequest || revision.legacyRequestReview || (revision.legacyRequestReview === undefined && !revision.batches.length)) &&
      revision.lines.map(l => <p key={l.id}>{l.label} · Ordered {l.previousOrdered} → {l.ordered} · Ready {l.ready} · Required {l.required} · Issued {l.issued} {l.unit}</p>)}
    {revision.batches.filter(b => b.step !== 'DONE').map(b => <p key={b.id}>{labels[b.step]} · In progress</p>)}
  </section>;
}
