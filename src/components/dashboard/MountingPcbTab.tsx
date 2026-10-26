import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardList, Plus, RefreshCw, Send, Users } from 'lucide-react';
import { MountingPcbMovementType, MountingPcbParty, MountingPcbStockItem, MountingPcbTransaction, summarizeMountingPcbJobWork } from '../../utils/mountingPcbUtils';

type MovementLine = { type: MountingPcbMovementType; bareItemId: string; finishedItemId: string; quantity: string };
type PcbJobWorkData = { items: MountingPcbStockItem[]; parties: MountingPcbParty[]; transactions: MountingPcbTransaction[] };
const today = () => { const now = new Date(); return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-'); };
const newLine = (direction: 'OUTWARD' | 'INWARD'): MovementLine => ({
  type: direction === 'OUTWARD' ? 'BARE_ISSUE' : 'FINISHED_RETURN',
  bareItemId: '', finishedItemId: '', quantity: ''
});

async function requestJson(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || 'Could not save PCB job-work data.');
  return data;
}

export const MountingPcbTab: React.FC = () => {
  const [data, setData] = useState<PcbJobWorkData>({ items: [], parties: [], transactions: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [bareName, setBareName] = useState('');
  const [finishNames, setFinishNames] = useState('');
  const [appendBareId, setAppendBareId] = useState('');
  const [appendFinishName, setAppendFinishName] = useState('');
  const [direction, setDirection] = useState<'OUTWARD' | 'INWARD'>('OUTWARD');
  const [voucherPartyId, setVoucherPartyId] = useState('');
  const [voucherDate, setVoucherDate] = useState(today());
  const [voucherNotes, setVoucherNotes] = useState('');
  const [lines, setLines] = useState<MovementLine[]>([newLine('OUTWARD')]);
  const [reportMode, setReportMode] = useState<'PARTY' | 'PCB'>('PARTY');
  const [reportPartyId, setReportPartyId] = useState('');
  const [reportBareId, setReportBareId] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const result = await requestJson('/api/accounting/mounting-pcb');
      setData({
        items: Array.isArray(result.items) ? result.items : [],
        parties: Array.isArray(result.parties) ? result.parties : [],
        transactions: Array.isArray(result.transactions) ? result.transactions : []
      });
    } catch (err: any) {
      setError(err?.message || 'Could not load PCB job-work records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const balances = useMemo(() => summarizeMountingPcbJobWork(data.items, data.parties, data.transactions), [data]);
  const totalPending = balances.reduce((sum, row) => sum + row.pending, 0);
  const partiesWithPending = new Set(balances.filter(row => row.pending > 0).map(row => row.partyId)).size;
  const pcbModelsWithPending = new Set(balances.filter(row => row.pending > 0).map(row => row.bareItemId)).size;
  const finishLookup = useMemo(() => {
    const map = new Map<string, { bareItemId: string; bareName: string; name: string }>();
    for (const item of data.items) for (const finish of item.finishedItems || []) map.set(finish.id, { bareItemId: item.id, bareName: item.name, name: finish.name });
    return map;
  }, [data.items]);
  const partyLookup = useMemo(() => new Map(data.parties.map(party => [party.id, party.name])), [data.parties]);
  const itemLookup = useMemo(() => new Map(data.items.map(item => [item.id, item.name])), [data.items]);

  const filteredFinishOptions = (partyId: string) => {
    const pendingBareIds = new Set(balances.filter(row => row.partyId === partyId && row.pending > 0).map(row => row.bareItemId));
    return data.items.filter(item => pendingBareIds.has(item.id)).flatMap(item => (item.finishedItems || []).map(finish => ({
      id: finish.id, bareItemId: item.id, label: item.name + ' → ' + finish.name
    })));
  };

  const submit = async (url: string, body: Record<string, unknown>, message: string, reset: () => void) => {
    setSaving(true); setError(''); setSuccess('');
    try {
      await requestJson(url, { method: 'POST', body: JSON.stringify(body) });
      reset();
      await loadData();
      setSuccess(message);
    } catch (err: any) {
      setError(err?.message || 'Could not save the entry.');
    } finally {
      setSaving(false);
    }
  };

  const createParty = (event: React.FormEvent) => {
    event.preventDefault();
    void submit('/api/accounting/mounting-pcb/parties', { name: partyName, phone: partyPhone }, 'Job-work party saved.', () => { setPartyName(''); setPartyPhone(''); });
  };

  const createMapping = (event: React.FormEvent) => {
    event.preventDefault();
    const variants = finishNames.split(/[\n,;]/).map(value => value.trim()).filter(Boolean);
    void submit('/api/accounting/mounting-pcb/items', { name: bareName, finishedItems: variants }, 'Bare PCB and its finish variants saved.', () => { setBareName(''); setFinishNames(''); });
  };

  const appendVariant = (event: React.FormEvent) => {
    event.preventDefault();
    if (!appendBareId) return;
    void submit('/api/accounting/mounting-pcb/items/' + encodeURIComponent(appendBareId) + '/finished-items', { name: appendFinishName }, 'Finish variant linked to the Bare PCB.', () => setAppendFinishName(''));
  };

  const setLineValue = (index: number, patch: Partial<MovementLine>) => {
    setLines(current => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line));
  };

  const changeDirection = (next: 'OUTWARD' | 'INWARD') => {
    setDirection(next);
    setLines([newLine(next)]);
  };

  const saveVoucher = (event: React.FormEvent) => {
    event.preventDefault();
    if (!voucherPartyId) { setError('Select a job-work party.'); return; }
    if (!lines.length || lines.some(line => !Number.isSafeInteger(Number(line.quantity)) || Number(line.quantity) <= 0)) {
      setError('Enter a positive whole-number quantity for every line.'); return;
    }
    if (direction === 'OUTWARD' && lines.some(line => !line.bareItemId)) { setError('Select a Bare PCB for every outward line.'); return; }
    if (direction === 'INWARD' && lines.some(line => line.type === 'BARE_RETURN' ? !line.bareItemId : !line.finishedItemId)) {
      setError('Select a Bare PCB or mapped Finish PCB variant for every inward line.'); return;
    }
    void submit('/api/accounting/mounting-pcb/transactions', {
      direction, partyId: voucherPartyId, date: voucherDate, notes: voucherNotes,
      lines: lines.map(line => ({
        type: direction === 'OUTWARD' ? 'BARE_ISSUE' : line.type,
        bareItemId: line.bareItemId || finishLookup.get(line.finishedItemId)?.bareItemId,
        finishedItemId: line.type === 'FINISHED_RETURN' ? line.finishedItemId : undefined,
        quantity: Number(line.quantity)
      }))
    }, direction === 'OUTWARD' ? 'Bare PCB outward challan recorded.' : 'PCB inward receipt recorded; party pending balances updated.', () => {
      setVoucherNotes(''); setVoucherDate(today()); setLines([newLine(direction)]);
    });
  };

  const selectedPartyRows = balances.filter(row => row.partyId === reportPartyId).sort((a, b) => (itemLookup.get(a.bareItemId) || '').localeCompare(itemLookup.get(b.bareItemId) || ''));
  const selectedPcbRows = balances.filter(row => row.bareItemId === reportBareId).sort((a, b) => (partyLookup.get(a.partyId) || '').localeCompare(partyLookup.get(b.partyId) || ''));
  const recentTransactions = [...data.transactions].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 200);
  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
  const cardClass = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';

  return (
    <div className="space-y-4 p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900">PCB Job-Work Tracking</h2>
          <p className="mt-1 text-sm text-slate-600">Track only Bare PCB issued to parties and PCB returned from mounting. This does not change inventory stock.</p>
        </div>
        <button type="button" onClick={() => void loadData()} disabled={loading || saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">
          <RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')} /> Refresh
        </button>
      </div>

      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      {success && <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{success}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Total PCB pending with parties</div><div className="mt-1 text-2xl font-black text-slate-900">{totalPending.toLocaleString('en-IN')}</div><div className="text-xs text-slate-500">tracking balance only</div></div>
        <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Parties with pending PCB</div><div className="mt-1 text-2xl font-black text-slate-900">{partiesWithPending}</div><div className="text-xs text-slate-500">job-work parties</div></div>
        <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Bare PCB models pending</div><div className="mt-1 text-2xl font-black text-slate-900">{pcbModelsWithPending}</div><div className="text-xs text-slate-500">models with party balance</div></div>
      </div>

      <section className={cardClass}>
        <div className="mb-3 flex items-center gap-2"><Users className="h-5 w-5 text-indigo-700" /><h3 className="font-black text-slate-900">Job-work party master</h3></div>
        <form onSubmit={createParty} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-xs font-bold text-slate-700">Party name<input required value={partyName} onChange={e => setPartyName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Enter party name" /></label>
          <label className="text-xs font-bold text-slate-700">Phone / contact (optional)<input value={partyPhone} onChange={e => setPartyPhone(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Optional" /></label>
          <button disabled={saving} className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus className="h-4 w-4" />Add party</button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">{data.parties.map(party => <span key={party.id} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{party.name}</span>)}</div>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <form onSubmit={createMapping} className={cardClass + ' space-y-3'}>
          <div className="flex items-center gap-2"><ClipboardList className="h-5 w-5 text-blue-700" /><h3 className="font-black text-slate-900">Bare PCB and Finish variant mapping</h3></div>
          <label className="block text-xs font-bold text-slate-700">Bare PCB model / specification<input required value={bareName} onChange={e => setBareName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Example: PCB 102 12V" /></label>
          <label className="block text-xs font-bold text-slate-700">Add Finish variants manually<textarea required value={finishNames} onChange={e => setFinishNames(e.target.value)} className={fieldClass + ' mt-1 min-h-24'} placeholder={'One variant per line\nPCB 102 12V 3K\nPCB 102 12V 4K\nPCB 102 12V 5K\nPCB 102 12V 6K'} /></label>
          <button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus className="h-4 w-4" />Save Bare PCB mapping</button>
        </form>

        <form onSubmit={appendVariant} className={cardClass + ' space-y-3'}>
          <div className="flex items-center gap-2"><Plus className="h-5 w-5 text-indigo-700" /><h3 className="font-black text-slate-900">Add another Finish variant</h3></div>
          <label className="block text-xs font-bold text-slate-700">Bare PCB model<select required value={appendBareId} onChange={e => setAppendBareId(e.target.value)} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="block text-xs font-bold text-slate-700">Finish variant name<input required value={appendFinishName} onChange={e => setAppendFinishName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Example: PCB 102 12V 6K" /></label>
          <button disabled={saving || !data.items.length} className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus className="h-4 w-4" />Link variant</button>
        </form>
      </div>

      <form onSubmit={saveVoucher} className={cardClass + ' space-y-4'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><Send className="h-5 w-5 text-emerald-700" /><h3 className="font-black text-slate-900">PCB outward / inward voucher</h3></div>
          <select value={direction} onChange={e => changeDirection(e.target.value as 'OUTWARD' | 'INWARD')} className={fieldClass + ' max-w-xs'}>
            <option value="OUTWARD">Outward — Bare PCB given for job-work</option>
            <option value="INWARD">Inward — PCB received from party</option>
          </select>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-bold text-slate-700">Party<select required value={voucherPartyId} onChange={e => setVoucherPartyId(e.target.value)} className={fieldClass + ' mt-1'}><option value="">Select party</option>{data.parties.map(party => <option key={party.id} value={party.id}>{party.name}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Voucher date<input required type="date" value={voucherDate} onChange={e => setVoucherDate(e.target.value)} className={fieldClass + ' mt-1'} /></label>
          <label className="text-xs font-bold text-slate-700">Reference / notes<input value={voucherNotes} onChange={e => setVoucherNotes(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Optional challan reference" /></label>
        </div>
        <div className="space-y-3">
          {lines.map((line, index) => (
            <div key={index} className="grid items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_140px_auto]">
              {direction === 'OUTWARD' ? (
                <label className="text-xs font-bold text-slate-700">Bare PCB<select required value={line.bareItemId} onChange={e => setLineValue(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              ) : (
                <>
                  <label className="text-xs font-bold text-slate-700">Received as<select value={line.type} onChange={e => setLineValue(index, { type: e.target.value as 'FINISHED_RETURN' | 'BARE_RETURN', bareItemId: '', finishedItemId: '' })} className={fieldClass + ' mt-1'}><option value="FINISHED_RETURN">Finish PCB variant</option><option value="BARE_RETURN">Bare PCB returned</option></select></label>
                  {line.type === 'BARE_RETURN' ? (
                    <label className="text-xs font-bold text-slate-700">Bare PCB<select required value={line.bareItemId} onChange={e => setLineValue(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  ) : (
                    <label className="text-xs font-bold text-slate-700">Finish variant<select required value={line.finishedItemId} onChange={e => { const option = finishLookup.get(e.target.value); setLineValue(index, { finishedItemId: e.target.value, bareItemId: option?.bareItemId || '' }); }} className={fieldClass + ' mt-1'}><option value="">Select mapped variant</option>{filteredFinishOptions(voucherPartyId).map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
                  )}
                </>
              )}
              <label className="text-xs font-bold text-slate-700">Quantity<input required type="number" min="1" step="1" inputMode="numeric" value={line.quantity} onChange={e => setLineValue(index, { quantity: e.target.value })} className={fieldClass + ' mt-1'} /></label>
              <button type="button" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines(current => current.filter((_, lineIndex) => lineIndex !== index))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-600 disabled:opacity-40">Remove</button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setLines(current => [...current, newLine(direction)])} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700"><Plus className="h-4 w-4" />Add another PCB line</button>
          <button disabled={saving || loading || !data.parties.length || (direction === 'OUTWARD' && !data.items.length)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" />{saving ? 'Saving…' : 'Save ' + (direction === 'OUTWARD' ? 'outward challan' : 'inward receipt')}</button>
        </div>
        {direction === 'INWARD' && <p className="text-xs text-amber-800">Finish PCB variant automatically maps back to its Bare PCB model. Both Finish and Bare PCB returns reduce that party’s pending job-work quantity.</p>}
      </form>

      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-black text-slate-900">Job-work statement</h3>
          <div className="flex flex-wrap gap-2">
            <select value={reportMode} onChange={e => setReportMode(e.target.value as 'PARTY' | 'PCB')} className={fieldClass + ' w-auto'}>
              <option value="PARTY">Party-wise report</option><option value="PCB">Bare PCB-wise report</option>
            </select>
            {reportMode === 'PARTY' ? (
              <select value={reportPartyId} onChange={e => setReportPartyId(e.target.value)} className={fieldClass + ' min-w-52'}>
                <option value="">Select party</option>{data.parties.map(party => <option key={party.id} value={party.id}>{party.name}</option>)}
              </select>
            ) : (
              <select value={reportBareId} onChange={e => setReportBareId(e.target.value)} className={fieldClass + ' min-w-52'}>
                <option value="">Select Bare PCB model</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            )}
          </div>
        </div>
        {reportMode === 'PARTY' ? (
          !reportPartyId ? <p className="mt-3 text-sm text-slate-500">Select a party to see pending quantities across its Bare PCB models.</p> :
          !selectedPartyRows.length ? <p className="mt-3 text-sm text-slate-500">No job-work entries for this party yet.</p> :
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th className="py-2 pr-3">Bare PCB model</th><th className="py-2 pr-3">Issued</th><th className="py-2 pr-3">Finish returned</th><th className="py-2 pr-3">Bare returned</th><th className="py-2 text-right">Pending with party</th></tr></thead><tbody>{selectedPartyRows.map(row => <tr key={row.bareItemId} className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold">{itemLookup.get(row.bareItemId) || row.bareItemId}<div className="text-xs font-normal text-slate-500">{Object.entries(row.finishReturns).map(([id, qty]) => (finishLookup.get(id)?.name || 'Variant') + ': ' + qty).join(' • ') || 'No Finish PCB received yet'}</div></td><td className="py-2 pr-3">{row.issued.toLocaleString('en-IN')}</td><td className="py-2 pr-3">{row.finishedReturned.toLocaleString('en-IN')}</td><td className="py-2 pr-3">{row.bareReturned.toLocaleString('en-IN')}</td><td className="py-2 text-right font-black">{row.pending.toLocaleString('en-IN')}</td></tr>)}</tbody><tfoot><tr className="font-black"><td className="py-2 pr-3">Total</td><td className="py-2 pr-3">{selectedPartyRows.reduce((sum, row) => sum + row.issued, 0).toLocaleString('en-IN')}</td><td className="py-2 pr-3">{selectedPartyRows.reduce((sum, row) => sum + row.finishedReturned, 0).toLocaleString('en-IN')}</td><td className="py-2 pr-3">{selectedPartyRows.reduce((sum, row) => sum + row.bareReturned, 0).toLocaleString('en-IN')}</td><td className="py-2 text-right">{selectedPartyRows.reduce((sum, row) => sum + row.pending, 0).toLocaleString('en-IN')}</td></tr></tfoot></table></div>
        ) : (
          !reportBareId ? <p className="mt-3 text-sm text-slate-500">Select a Bare PCB model to see each party’s pending quantity.</p> :
          !selectedPcbRows.length ? <p className="mt-3 text-sm text-slate-500">No job-work entries for this Bare PCB model yet.</p> :
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Issued</th><th className="py-2 pr-3">Finish returned</th><th className="py-2 pr-3">Bare returned</th><th className="py-2 text-right">Pending with party</th></tr></thead><tbody>{selectedPcbRows.map(row => <tr key={row.partyId} className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold">{partyLookup.get(row.partyId) || row.partyId}<div className="text-xs font-normal text-slate-500">{Object.entries(row.finishReturns).map(([id, qty]) => (finishLookup.get(id)?.name || 'Variant') + ': ' + qty).join(' • ') || 'No Finish PCB received yet'}</div></td><td className="py-2 pr-3">{row.issued.toLocaleString('en-IN')}</td><td className="py-2 pr-3">{row.finishedReturned.toLocaleString('en-IN')}</td><td className="py-2 pr-3">{row.bareReturned.toLocaleString('en-IN')}</td><td className="py-2 text-right font-black">{row.pending.toLocaleString('en-IN')}</td></tr>)}</tbody><tfoot><tr className="font-black"><td className="py-2 pr-3">Total</td><td className="py-2 pr-3">{selectedPcbRows.reduce((sum, row) => sum + row.issued, 0).toLocaleString('en-IN')}</td><td className="py-2 pr-3">{selectedPcbRows.reduce((sum, row) => sum + row.finishedReturned, 0).toLocaleString('en-IN')}</td><td className="py-2 pr-3">{selectedPcbRows.reduce((sum, row) => sum + row.bareReturned, 0).toLocaleString('en-IN')}</td><td className="py-2 text-right">{selectedPcbRows.reduce((sum, row) => sum + row.pending, 0).toLocaleString('en-IN')}</td></tr></tfoot></table></div>
        )}
      </section>

      <section className={cardClass}>
        <h3 className="mb-3 font-black text-slate-900">Outward and inward history</h3>
        {loading ? <p className="text-sm text-slate-500">Loading vouchers…</p> : !recentTransactions.length ? <p className="text-sm text-slate-500">No job-work vouchers recorded yet.</p> :
          <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Voucher</th><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Movement</th><th className="py-2 pr-3">PCB item</th><th className="py-2 text-right">Qty</th><th className="py-2 pl-3">Recorded by</th></tr></thead><tbody>{recentTransactions.map(tx => <tr key={tx.id} className="border-b border-slate-100"><td className="py-2 pr-3 whitespace-nowrap">{tx.date}</td><td className="py-2 pr-3">{tx.voucherNo}</td><td className="py-2 pr-3">{partyLookup.get(tx.partyId) || 'Party'}</td><td className="py-2 pr-3">{tx.type === 'BARE_ISSUE' ? 'Bare issued' : tx.type === 'BARE_RETURN' ? 'Bare returned' : 'Finish returned'}</td><td className="py-2 pr-3">{tx.type === 'FINISHED_RETURN' ? finishLookup.get(tx.finishedItemId || '')?.name || 'Finish PCB' : itemLookup.get(tx.bareItemId) || 'Bare PCB'}</td><td className="py-2 text-right font-bold">{tx.quantity.toLocaleString('en-IN')}</td><td className="py-2 pl-3">{tx.createdByName || 'Accounting'}</td></tr>)}</tbody></table></div>
        }
      </section>
    </div>
  );
};
