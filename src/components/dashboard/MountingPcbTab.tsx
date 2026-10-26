import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Layers, Package, Plus, RefreshCw, Send } from 'lucide-react';

type FinishedPcb = { id: string; name: string; stock?: number };
type BarePcb = { id: string; name: string; finishedItems: FinishedPcb[]; bareBalance: number };
type MountingTransaction = {
  id: string;
  type: 'BARE_RECEIPT' | 'FINISHED_RECEIPT';
  bareItemId: string;
  finishedItemId?: string;
  quantity: number;
  date: string;
  notes?: string;
  createdAt: string;
  createdByName: string;
};
type InventoryData = { items: BarePcb[]; transactions: MountingTransaction[] };

const today = () => { const now = new Date(); return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-'); };

async function requestJson(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || 'Could not save mounting PCB data.');
  return data;
}

export const MountingPcbTab: React.FC = () => {
  const [data, setData] = useState<InventoryData>({ items: [], transactions: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [bareName, setBareName] = useState('');
  const [finishNames, setFinishNames] = useState('');
  const [appendBareId, setAppendBareId] = useState('');
  const [appendFinishName, setAppendFinishName] = useState('');
  const [transactionType, setTransactionType] = useState<'BARE_RECEIPT' | 'FINISHED_RECEIPT'>('BARE_RECEIPT');
  const [transactionBareId, setTransactionBareId] = useState('');
  const [transactionFinishId, setTransactionFinishId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [transactionDate, setTransactionDate] = useState(today());
  const [notes, setNotes] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const result = await requestJson('/api/accounting/mounting-pcb');
      setData({ items: Array.isArray(result.items) ? result.items : [], transactions: Array.isArray(result.transactions) ? result.transactions : [] });
    } catch (err: any) {
      setError(err?.message || 'Could not load mounting PCB records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const selectedBare = data.items.find(item => item.id === transactionBareId) || data.items[0];
  const availableFinishItems = selectedBare?.finishedItems || [];
  const totalBare = data.items.reduce((sum, item) => sum + Number(item.bareBalance || 0), 0);
  const totalFinished = data.items.reduce((sum, item) => sum + item.finishedItems.reduce((subtotal, finish) => subtotal + Number(finish.stock || 0), 0), 0);
  const finishNameById = useMemo(() => {
    const names = new Map<string, string>();
    for (const item of data.items) for (const finish of item.finishedItems) names.set(finish.id, finish.name);
    return names;
  }, [data.items]);
  const bareNameById = useMemo(() => new Map(data.items.map(item => [item.id, item.name])), [data.items]);

  const submit = async (url: string, body: Record<string, unknown>, successText: string, reset: () => void) => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await requestJson(url, { method: 'POST', body: JSON.stringify(body) });
      reset();
      await loadData();
      setSuccess(successText);
    } catch (err: any) {
      setError(err?.message || 'Could not save the record.');
    } finally {
      setSaving(false);
    }
  };

  const createMapping = (event: React.FormEvent) => {
    event.preventDefault();
    const variants = finishNames.split(/[\n,;]/).map(value => value.trim()).filter(Boolean);
    void submit('/api/accounting/mounting-pcb/items', { name: bareName, finishedItems: variants }, 'Bare PCB and finish mapping saved.', () => { setBareName(''); setFinishNames(''); });
  };

  const appendVariant = (event: React.FormEvent) => {
    event.preventDefault();
    if (!appendBareId) return;
    void submit('/api/accounting/mounting-pcb/items/' + encodeURIComponent(appendBareId) + '/finished-items', { name: appendFinishName }, 'Finish PCB type added to the mapping.', () => setAppendFinishName(''));
  };

  const recordMovement = (event: React.FormEvent) => {
    event.preventDefault();
    void submit('/api/accounting/mounting-pcb/transactions', {
      type: transactionType,
      bareItemId: transactionBareId || data.items[0]?.id,
      finishedItemId: transactionType === 'FINISHED_RECEIPT' ? transactionFinishId : undefined,
      quantity: Number(quantity),
      date: transactionDate,
      notes
    }, transactionType === 'BARE_RECEIPT' ? 'Bare PCB stock receipt recorded.' : 'Finished PCB receipt recorded and bare PCB balance reduced.', () => {
      setQuantity('');
      setNotes('');
      setTransactionDate(today());
    });
  };

  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
  const cardClass = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';
  const visibleTransactions = data.transactions.slice(0, 100);

  return (
    <div className="space-y-4 p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900">Mounting PCB Records</h2>
          <p className="mt-1 text-sm text-slate-600">Track Bare PCB receipts, finish PCB mappings, and PCB returned from mounting.</p>
        </div>
        <button type="button" onClick={() => void loadData()} disabled={loading || saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">
          <RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')} /> Refresh
        </button>
      </div>

      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      {success && <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{success}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Bare PCB balance</div><div className="mt-1 text-2xl font-black text-slate-900">{totalBare.toLocaleString('en-IN')}</div><div className="text-xs text-slate-500">pieces available</div></div>
        <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Finished PCB stock</div><div className="mt-1 text-2xl font-black text-slate-900">{totalFinished.toLocaleString('en-IN')}</div><div className="text-xs text-slate-500">pieces received</div></div>
        <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Bare PCB types</div><div className="mt-1 text-2xl font-black text-slate-900">{data.items.length}</div><div className="text-xs text-slate-500">mapped items</div></div>
        <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Transactions</div><div className="mt-1 text-2xl font-black text-slate-900">{data.transactions.length}</div><div className="text-xs text-slate-500">stock movements</div></div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <form onSubmit={createMapping} className={cardClass + ' space-y-3'}>
          <div className="flex items-center gap-2"><Layers className="h-5 w-5 text-blue-700" /><h3 className="font-black text-slate-900">Add Bare PCB and finish types</h3></div>
          <label className="block text-xs font-bold text-slate-700">Bare PCB item name<input required value={bareName} onChange={e => setBareName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Example: BARE PCB 102 12W" /></label>
          <label className="block text-xs font-bold text-slate-700">Finish PCB types<textarea required value={finishNames} onChange={e => setFinishNames(e.target.value)} className={fieldClass + ' mt-1 min-h-20'} placeholder={'One type per line, or separate with commas\nPCB 102 12W 3K\nPCB 102 12W 4K\nPCB 102 12W 3in1'} /></label>
          <button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus className="h-4 w-4" />Save mapping</button>
        </form>

        <form onSubmit={appendVariant} className={cardClass + ' space-y-3'}>
          <div className="flex items-center gap-2"><Plus className="h-5 w-5 text-indigo-700" /><h3 className="font-black text-slate-900">Append finish type</h3></div>
          <label className="block text-xs font-bold text-slate-700">Bare PCB item<select required value={appendBareId} onChange={e => setAppendBareId(e.target.value)} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="block text-xs font-bold text-slate-700">New Finish PCB type<input required value={appendFinishName} onChange={e => setAppendFinishName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Example: PCB 102 12W 5K" /></label>
          <button disabled={saving || !data.items.length} className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus className="h-4 w-4" />Append type</button>
        </form>
      </div>

      <form onSubmit={recordMovement} className={cardClass + ' space-y-3'}>
        <div className="flex items-center gap-2"><Package className="h-5 w-5 text-emerald-700" /><h3 className="font-black text-slate-900">Record PCB stock movement</h3></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <label className="text-xs font-bold text-slate-700">Movement<select value={transactionType} onChange={e => { setTransactionType(e.target.value as 'BARE_RECEIPT' | 'FINISHED_RECEIPT'); setTransactionFinishId(''); }} className={fieldClass + ' mt-1'}><option value="BARE_RECEIPT">Bare PCB received</option><option value="FINISHED_RECEIPT">Finished PCB received from mounting</option></select></label>
          <label className="text-xs font-bold text-slate-700">Bare PCB<select required value={transactionBareId} onChange={e => { setTransactionBareId(e.target.value); setTransactionFinishId(''); }} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name} (balance {item.bareBalance})</option>)}</select></label>
          {transactionType === 'FINISHED_RECEIPT' && <label className="text-xs font-bold text-slate-700">Finish PCB type<select required value={transactionFinishId} onChange={e => setTransactionFinishId(e.target.value)} className={fieldClass + ' mt-1'}><option value="">Select Finish PCB</option>{availableFinishItems.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
          <label className="text-xs font-bold text-slate-700">Quantity<input required min="1" step="1" type="number" inputMode="numeric" value={quantity} onChange={e => setQuantity(e.target.value)} className={fieldClass + ' mt-1'} /></label>
          <label className="text-xs font-bold text-slate-700">Date<input required type="date" value={transactionDate} onChange={e => setTransactionDate(e.target.value)} className={fieldClass + ' mt-1'} /></label>
          <label className="text-xs font-bold text-slate-700">Notes<input value={notes} onChange={e => setNotes(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Optional reference" /></label>
        </div>
        {transactionType === 'FINISHED_RECEIPT' && selectedBare && <p className="text-xs font-semibold text-amber-800">Available Bare PCB: {selectedBare.bareBalance.toLocaleString('en-IN')} pcs. Receiving finish PCB deducts the same quantity from this Bare PCB balance.</p>}
        <button disabled={saving || loading || !data.items.length} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" />{saving ? 'Saving…' : 'Save stock movement'}</button>
      </form>

      <div className={cardClass}>
        <h3 className="mb-3 font-black text-slate-900">Bare PCB balance and finish mapping</h3>
        {loading ? <p className="text-sm text-slate-500">Loading mounting PCB records…</p> : !data.items.length ? <p className="text-sm text-slate-500">No Bare PCB mappings yet. Add the first item above.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th className="py-2 pr-3">Bare PCB</th><th className="py-2 pr-3">Finish PCB types</th><th className="py-2 text-right">Bare balance</th><th className="py-2 text-right">Finish stock</th></tr></thead><tbody>{data.items.map(item => <tr key={item.id} className="border-b border-slate-100 align-top"><td className="py-3 pr-3 font-bold text-slate-900">{item.name}</td><td className="py-3 pr-3"><div className="flex flex-wrap gap-1.5">{item.finishedItems.map(finish => <span key={finish.id} className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700">{finish.name}</span>)}</div></td><td className="py-3 text-right font-black">{item.bareBalance.toLocaleString('en-IN')}</td><td className="py-3 text-right font-black">{item.finishedItems.reduce((sum, finish) => sum + Number(finish.stock || 0), 0).toLocaleString('en-IN')}</td></tr>)}</tbody></table></div>
        )}
      </div>

      <div className={cardClass}>
        <h3 className="mb-3 font-black text-slate-900">Recent stock movements</h3>
        {loading ? <p className="text-sm text-slate-500">Loading transactions…</p> : !visibleTransactions.length ? <p className="text-sm text-slate-500">No PCB stock movements recorded yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Movement</th><th className="py-2 pr-3">Bare PCB</th><th className="py-2 pr-3">Finish PCB</th><th className="py-2 text-right">Quantity</th><th className="py-2 pl-3">Recorded by</th></tr></thead><tbody>{visibleTransactions.map(tx => <tr key={tx.id} className="border-b border-slate-100"><td className="py-2 pr-3 whitespace-nowrap">{tx.date}</td><td className="py-2 pr-3">{tx.type === 'BARE_RECEIPT' ? 'Bare PCB received' : 'Finish PCB received'}</td><td className="py-2 pr-3">{bareNameById.get(tx.bareItemId) || 'Removed item'}</td><td className="py-2 pr-3">{tx.finishedItemId ? finishNameById.get(tx.finishedItemId) || 'Removed type' : '—'}</td><td className="py-2 text-right font-bold">{tx.quantity.toLocaleString('en-IN')}</td><td className="py-2 pl-3">{tx.createdByName || 'Accounting'}</td></tr>)}</tbody></table></div>
        )}
      </div>
    </div>
  );
};
