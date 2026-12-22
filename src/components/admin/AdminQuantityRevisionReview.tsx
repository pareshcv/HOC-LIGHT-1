import React, { useState } from 'react';
import { fetchOrderWrite } from '../../utils/orderWriteIdempotency';

export function AdminQuantityRevisionReview({ order, onChanged }: { order: any; onChanged: () => void }) {
  const revision = order?.quantityRevision;
  const needsAdminReview = Boolean(revision?.manualReview || revision?.legacyRequestReview ||
    (revision?.legacyRequestReview === undefined && (!Array.isArray(revision?.batches) || revision.batches.length === 0)));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!revision || !needsAdminReview) return null;

  const submit = async () => {
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 10) {
      setError('Enter a reason of at least 10 characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetchOrderWrite('/api/orders/' + encodeURIComponent(String(order.id)) + '/quantity-revision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: Number(order.version) || 1, action: 'admin-clear-review', reason: normalizedReason })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || payload.message || 'Admin review could not be cleared.');
      setReason('');
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Admin review could not be cleared.');
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950" aria-label="Admin quantity revision review">
      <div className="font-bold">Admin review required · {order.mixedPartCode ? `Part ${order.mixedPartCode}` : 'Order'}</div>
      {revision.manualReview && <p className="mt-1">{revision.manualReview}</p>}
      <p className="mt-1 text-amber-900">The override clears only legacy/manual review flags. It is blocked while material requests, active batches, physical reconciliation, returns, finished receipts, or journal corrections remain outstanding. Stock and billability are never force-posted.</p>
      <label className="mt-2 block font-semibold" htmlFor={`admin-revision-reason-${order.id}`}>Mandatory Admin reason</label>
      <textarea
        id={`admin-revision-reason-${order.id}`}
        value={reason}
        onChange={event => setReason(event.target.value)}
        rows={2}
        maxLength={500}
        placeholder="Explain the verified reason for clearing this legacy review…"
        className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900"
        disabled={busy}
      />
      {error && <p className="mt-2 font-semibold text-red-700" role="alert">{error}</p>}
      <button type="button" onClick={() => void submit()} disabled={busy || reason.trim().length < 10}
        className="mt-2 inline-flex min-h-9 items-center justify-center rounded-lg border border-amber-700 bg-amber-700 px-3 py-2 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? 'Saving audited override…' : 'Clear Legacy Review'}
      </button>
    </section>
  );
}
