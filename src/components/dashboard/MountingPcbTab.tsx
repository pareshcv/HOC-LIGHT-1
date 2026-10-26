import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardList, Pencil, Plus, RefreshCw, Send, Trash2, Users, X } from 'lucide-react';
import { MountingPcbMovementType, MountingPcbParty, MountingPcbStockItem, MountingPcbTransaction, summarizeMountingPcbJobWork } from '../../utils/mountingPcbUtils';

type MovementLine = { id?: string; type: MountingPcbMovementType; bareItemId: string; finishedItemId: string; quantity: string };
type PcbJobWorkData = { items: MountingPcbStockItem[]; parties: MountingPcbParty[]; transactions: MountingPcbTransaction[] };
type VoucherDraft = { voucherId: string; voucherNo: string; direction: 'OUTWARD' | 'INWARD'; partyId: string; date: string; notes: string; lines: MovementLine[] };
type VoucherGroup = { voucherId: string; voucherNo: string; direction: 'OUTWARD' | 'INWARD'; partyId: string; date: string; notes: string; lines: MountingPcbTransaction[] };
type TabId = 'OVERVIEW' | 'OUTWARD' | 'INWARD' | 'STATISTICS' | 'BARE' | 'PARTIES';
type MasterDraft = { kind: 'party' | 'bare' | 'variant'; id: string; parentId?: string; name: string; phone?: string };
const today = () => { const now = new Date(); return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-'); };
const newLine = (direction: 'OUTWARD' | 'INWARD'): MovementLine => ({ type: direction === 'OUTWARD' ? 'BARE_ISSUE' : 'FINISHED_RETURN', bareItemId: '', finishedItemId: '', quantity: '' });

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
  const [activeTab, setActiveTab] = useState<TabId>('OVERVIEW');
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [bareName, setBareName] = useState('');
  const [variantName, setVariantName] = useState('');
  const [expandedBareId, setExpandedBareId] = useState('');
  const [direction, setDirection] = useState<'OUTWARD' | 'INWARD'>('OUTWARD');
  const [voucherPartyId, setVoucherPartyId] = useState('');
  const [voucherDate, setVoucherDate] = useState(today());
  const [voucherNotes, setVoucherNotes] = useState('');
  const [lines, setLines] = useState<MovementLine[]>([newLine('OUTWARD')]);
  const [editingVoucher, setEditingVoucher] = useState<VoucherDraft | null>(null);
  const [selectedVoucher, setSelectedVoucher] = useState<VoucherGroup | null>(null);
  const [editingMaster, setEditingMaster] = useState<MasterDraft | null>(null);
  const [showDeletedHistory, setShowDeletedHistory] = useState(false);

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
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const balances = useMemo(() => summarizeMountingPcbJobWork(data.items, data.parties, data.transactions), [data]);
  const totalPending = balances.reduce((sum, row) => sum + row.pending, 0);
  const finishLookup = useMemo(() => {
    const map = new Map<string, { bareItemId: string; bareName: string; name: string }>();
    for (const item of data.items) for (const finish of item.finishedItems || []) map.set(finish.id, { bareItemId: item.id, bareName: item.name, name: finish.name });
    return map;
  }, [data.items]);
  const partyLookup = useMemo(() => new Map(data.parties.map(party => [party.id, party.name])), [data.parties]);
  const itemLookup = useMemo(() => new Map(data.items.map(item => [item.id, item.name])), [data.items]);
  const partySummaries = useMemo(() => data.parties.map(party => ({
    partyId: party.id,
    name: party.name,
    pending: balances.filter(row => row.partyId === party.id).reduce((sum, row) => sum + row.pending, 0),
    models: balances.filter(row => row.partyId === party.id && row.pending > 0).length
  })).filter(row => row.pending > 0).sort((a, b) => b.pending - a.pending), [data.parties, balances]);
  const modelSummaries = useMemo(() => data.items.map(item => ({
    bareItemId: item.id,
    name: item.name,
    pending: balances.filter(row => row.bareItemId === item.id).reduce((sum, row) => sum + row.pending, 0),
    parties: balances.filter(row => row.bareItemId === item.id && row.pending > 0).length
  })).filter(row => row.pending > 0).sort((a, b) => b.pending - a.pending), [data.items, balances]);

  const filteredFinishOptions = (partyId: string) => {
    const pendingBareIds = new Set(balances.filter(row => row.partyId === partyId && row.pending > 0).map(row => row.bareItemId));
    return data.items.filter(item => pendingBareIds.has(item.id)).flatMap(item => (item.finishedItems || []).map(finish => ({
      id: finish.id, bareItemId: item.id, label: item.name + ' → ' + finish.name
    })));
  };

  const submit = async (url: string, body: Record<string, unknown>, message: string, reset: () => void, method = 'POST') => {
    setSaving(true); setError(''); setSuccess('');
    try {
      await requestJson(url, { method, body: JSON.stringify(body) });
      reset();
      await loadData();
      setSuccess(message);
    } catch (err: any) { setError(err?.message || 'Could not save the entry.'); }
    finally { setSaving(false); }
  };

  const createParty = (event: React.FormEvent) => {
    event.preventDefault();
    void submit('/api/accounting/mounting-pcb/parties', { name: partyName, phone: partyPhone }, 'Job-work party saved.', () => { setPartyName(''); setPartyPhone(''); });
  };
  const createBare = (event: React.FormEvent) => {
    event.preventDefault();
    void submit('/api/accounting/mounting-pcb/items', { name: bareName, finishedItems: [] }, 'Bare PCB saved. Add its mapped Finish variants below.', () => { setBareName(''); });
  };
  const createVariant = (event: React.FormEvent, bareId: string) => {
    event.preventDefault();
    void submit('/api/accounting/mounting-pcb/items/' + encodeURIComponent(bareId) + '/finished-items', { name: variantName }, 'Finish variant linked to the Bare PCB.', () => setVariantName(''));
  };

  const setLineValue = (index: number, patch: Partial<MovementLine>) => setLines(current => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line));
  const changeTab = (tab: TabId) => {
    setActiveTab(tab);
    if (tab === 'OUTWARD' || tab === 'INWARD') {
      const next = tab;
      setDirection(next);
      setLines([newLine(next)]);
    }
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

  const openVoucherEditor = (voucher: VoucherGroup) => {
    const activeLines = voucher.lines.filter(line => !line.deletedAt);
    if (!activeLines.length) return;
    setEditingVoucher({
      voucherId: voucher.voucherId, voucherNo: voucher.voucherNo, direction: voucher.direction,
      partyId: voucher.partyId, date: voucher.date, notes: voucher.notes,
      lines: activeLines.map(line => ({ id: line.id, type: line.type, bareItemId: line.bareItemId, finishedItemId: line.finishedItemId || '', quantity: String(line.quantity) }))
    });
    setSelectedVoucher(null);
  };
  const setEditingLine = (index: number, patch: Partial<MovementLine>) => {
    setEditingVoucher(current => current ? ({ ...current, lines: current.lines.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line) }) : current);
  };
  const saveEditedVoucher = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingVoucher) return;
    if (!editingVoucher.partyId || !editingVoucher.lines.length || editingVoucher.lines.some(line => !Number.isSafeInteger(Number(line.quantity)) || Number(line.quantity) <= 0)) {
      setError('Select a party and enter a positive whole-number quantity for every line.'); return;
    }
    if (editingVoucher.direction === 'OUTWARD' && editingVoucher.lines.some(line => !line.bareItemId)) {
      setError('Select a Bare PCB model for every outward line.'); return;
    }
    if (editingVoucher.direction === 'INWARD' && editingVoucher.lines.some(line => line.type === 'BARE_RETURN' ? !line.bareItemId : !line.finishedItemId)) {
      setError('Select a Bare PCB or Finish PCB variant for every inward line.'); return;
    }
    const draft = editingVoucher;
    void submit('/api/accounting/mounting-pcb/vouchers/' + encodeURIComponent(draft.voucherId), {
      partyId: draft.partyId, date: draft.date, notes: draft.notes,
      lines: draft.lines.map(line => ({
        id: line.id, type: draft.direction === 'OUTWARD' ? 'BARE_ISSUE' : line.type,
        bareItemId: line.bareItemId || finishLookup.get(line.finishedItemId)?.bareItemId,
        finishedItemId: line.type === 'FINISHED_RETURN' ? line.finishedItemId : undefined,
        quantity: Number(line.quantity)
      }))
    }, 'Voucher updated. Pending balances recalculated.', () => setEditingVoucher(null), 'PUT');
  };
  const deleteVoucher = async (voucher: VoucherGroup) => {
    if (!window.confirm('Delete voucher ' + voucher.voucherNo + '? Its lines will be removed from pending totals and retained in deleted history.')) return;
    setSaving(true); setError(''); setSuccess('');
    try {
      await requestJson('/api/accounting/mounting-pcb/vouchers/' + encodeURIComponent(voucher.voucherId), { method: 'DELETE' });
      await loadData(); setSuccess('Voucher deleted and removed from active pending totals.');
      setSelectedVoucher(null);
    } catch (err: any) { setError(err?.message || 'Could not delete this voucher.'); }
    finally { setSaving(false); }
  };

  const saveMasterEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingMaster) return;
    const draft = editingMaster;
    const url = draft.kind === 'party'
      ? '/api/accounting/mounting-pcb/parties/' + encodeURIComponent(draft.id)
      : draft.kind === 'bare'
        ? '/api/accounting/mounting-pcb/items/' + encodeURIComponent(draft.id)
        : '/api/accounting/mounting-pcb/items/' + encodeURIComponent(draft.parentId || '') + '/finished-items/' + encodeURIComponent(draft.id);
    const body = draft.kind === 'party' ? { name: draft.name, phone: draft.phone || '' } : { name: draft.name };
    void submit(url, body, 'Master record updated.', () => setEditingMaster(null), 'PUT');
  };
  const deleteMaster = async (draft: MasterDraft) => {
    const label = draft.kind === 'party' ? 'party' : draft.kind === 'bare' ? 'Bare PCB' : 'Finish variant';
    if (!window.confirm('Delete this ' + label + '?')) return;
    const url = draft.kind === 'party'
      ? '/api/accounting/mounting-pcb/parties/' + encodeURIComponent(draft.id)
      : draft.kind === 'bare'
        ? '/api/accounting/mounting-pcb/items/' + encodeURIComponent(draft.id)
        : '/api/accounting/mounting-pcb/items/' + encodeURIComponent(draft.parentId || '') + '/finished-items/' + encodeURIComponent(draft.id);
    setSaving(true); setError(''); setSuccess('');
    try { await requestJson(url, { method: 'DELETE' }); await loadData(); setSuccess(label + ' deleted.'); }
    catch (err: any) { setError(err?.message || 'Could not delete this record.'); }
    finally { setSaving(false); }
  };

  const voucherGroups = useMemo(() => {
    const grouped = new Map<string, VoucherGroup>();
    for (const tx of data.transactions) {
      const group = grouped.get(tx.voucherId) || {
        voucherId: tx.voucherId, voucherNo: tx.voucherNo,
        direction: tx.type === 'BARE_ISSUE' ? 'OUTWARD' as const : 'INWARD' as const,
        partyId: tx.partyId, date: tx.date, notes: tx.notes || '', lines: []
      };
      group.lines.push(tx);
      if (!group.notes && tx.notes) group.notes = tx.notes;
      grouped.set(tx.voucherId, group);
    }
    return Array.from(grouped.values()).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.lines[0]?.createdAt || '').localeCompare(String(a.lines[0]?.createdAt || '')));
  }, [data.transactions]);
  const visibleVouchers = voucherGroups.filter(voucher => showDeletedHistory || voucher.lines.some(line => !line.deletedAt));
  const partyRows = (partyId: string) => balances.filter(row => row.partyId === partyId).sort((a, b) => (itemLookup.get(a.bareItemId) || '').localeCompare(itemLookup.get(b.bareItemId) || ''));
  const modelRows = (bareId: string) => balances.filter(row => row.bareItemId === bareId).sort((a, b) => (partyLookup.get(a.partyId) || '').localeCompare(partyLookup.get(b.partyId) || ''));
  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
  const cardClass = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';

  const renderVoucherEntry = (entryDirection: 'OUTWARD' | 'INWARD') => (
    <form onSubmit={saveVoucher} className={cardClass + ' space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Send className="h-5 w-5 text-emerald-700" /><h3 className="font-black text-slate-900">{entryDirection === 'OUTWARD' ? 'New outward challan' : 'New inward receipt'}</h3></div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{entryDirection}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-bold text-slate-700">Party<select required value={voucherPartyId} onChange={e => setVoucherPartyId(e.target.value)} className={fieldClass + ' mt-1'}><option value="">Select party</option>{data.parties.map(party => <option key={party.id} value={party.id}>{party.name}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Voucher date<input required type="date" value={voucherDate} onChange={e => setVoucherDate(e.target.value)} className={fieldClass + ' mt-1'} /></label>
        <label className="text-xs font-bold text-slate-700">Reference / notes<input value={voucherNotes} onChange={e => setVoucherNotes(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Optional challan reference" /></label>
      </div>
      <div className="space-y-3">{lines.map((line, index) => (
        <div key={index} className="grid items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_140px_auto]">
          {entryDirection === 'OUTWARD' ? (
            <label className="text-xs font-bold text-slate-700">Bare PCB<select required value={line.bareItemId} onChange={e => setLineValue(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          ) : <>
            <label className="text-xs font-bold text-slate-700">Received as<select value={line.type} onChange={e => setLineValue(index, { type: e.target.value as 'FINISHED_RETURN' | 'BARE_RETURN', bareItemId: '', finishedItemId: '' })} className={fieldClass + ' mt-1'}><option value="FINISHED_RETURN">Finish PCB variant</option><option value="BARE_RETURN">Bare PCB returned</option></select></label>
            {line.type === 'BARE_RETURN' ? (
              <label className="text-xs font-bold text-slate-700">Bare PCB<select required value={line.bareItemId} onChange={e => setLineValue(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            ) : (
              <label className="text-xs font-bold text-slate-700">Finish variant<select required value={line.finishedItemId} onChange={e => { const option = finishLookup.get(e.target.value); setLineValue(index, { finishedItemId: e.target.value, bareItemId: option?.bareItemId || '' }); }} className={fieldClass + ' mt-1'}><option value="">Select mapped variant</option>{filteredFinishOptions(voucherPartyId).map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
            )}
          </>}
          <label className="text-xs font-bold text-slate-700">Quantity<input required type="number" min="1" step="1" inputMode="numeric" value={line.quantity} onChange={e => setLineValue(index, { quantity: e.target.value })} className={fieldClass + ' mt-1'} /></label>
          <button type="button" disabled={lines.length === 1} onClick={() => setLines(current => current.filter((_, lineIndex) => lineIndex !== index))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-600 disabled:opacity-40"><Trash2 className="mr-1 inline h-4 w-4" />Remove</button>
        </div>
      ))}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setLines(current => [...current, newLine(entryDirection)])} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700"><Plus className="h-4 w-4" />Add another PCB line</button>
        <button disabled={saving || loading || !data.parties.length || (entryDirection === 'OUTWARD' && !data.items.length)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" />{saving ? 'Saving…' : 'Save ' + (entryDirection === 'OUTWARD' ? 'outward challan' : 'inward receipt')}</button>
      </div>
      {entryDirection === 'INWARD' && <p className="text-xs text-amber-800">Finish variant returns map to their parent Bare PCB. Bare returns are recorded here too. Both reduce this party’s pending quantity.</p>}
    </form>
  );

  const renderVoucherList = (listDirection: 'OUTWARD' | 'INWARD') => {
    const records = visibleVouchers.filter(voucher => voucher.direction === listDirection);
    return <section className={cardClass}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-black text-slate-900">{listDirection === 'OUTWARD' ? 'Outward challans' : 'Inward receipt vouchers'}</h3><p className="text-xs text-slate-500">One row per voucher. Select its voucher number to view all PCB lines.</p></div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={showDeletedHistory} onChange={e => setShowDeletedHistory(e.target.checked)} />Show deleted</label>
      </div>
      {loading ? <p className="text-sm text-slate-500">Loading vouchers…</p> : !records.length ? <p className="text-sm text-slate-500">No {listDirection.toLowerCase()} vouchers recorded yet.</p> :
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
          <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Voucher number</th><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Lines</th><th className="py-2 text-right">Total quantity</th><th className="py-2 pl-3">Actions</th></tr></thead>
          <tbody>{records.map(voucher => {
            const activeLines = voucher.lines.filter(line => !line.deletedAt);
            const quantity = activeLines.reduce((sum, line) => sum + Number(line.quantity || 0), 0);
            return <tr key={voucher.voucherId} className={'border-b border-slate-100 ' + (!activeLines.length ? 'text-slate-400' : '')}>
              <td className="whitespace-nowrap py-2 pr-3">{voucher.date}</td>
              <td className="py-2 pr-3"><button type="button" onClick={() => setSelectedVoucher(voucher)} className="font-bold text-indigo-700 underline decoration-indigo-300 underline-offset-2">{voucher.voucherNo}</button></td>
              <td className="py-2 pr-3">{partyLookup.get(voucher.partyId) || 'Party'}</td>
              <td className="py-2 pr-3">{activeLines.length} PCB line(s)</td>
              <td className="py-2 text-right font-black">{quantity.toLocaleString('en-IN')} pcs</td>
              <td className="whitespace-nowrap py-2 pl-3"><button type="button" disabled={saving || !activeLines.length} onClick={() => openVoucherEditor(voucher)} className="mr-2 text-xs font-bold text-indigo-700 disabled:opacity-40"><Pencil className="mr-1 inline h-3.5 w-3.5" />Edit</button><button type="button" disabled={saving || !activeLines.length} onClick={() => void deleteVoucher(voucher)} className="text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Delete</button></td>
            </tr>;
          })}</tbody>
        </table></div>}
    </section>;
  };

  const renderMasters = () => (
    <section className={cardClass + ' space-y-4'}>
      <div className="flex items-center gap-2"><ClipboardList className="h-5 w-5 text-blue-700" /><h3 className="font-black text-slate-900">Bare PCB & Finish variants</h3></div>
      <form onSubmit={createBare} className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="text-xs font-bold text-slate-700">New Bare PCB name<input required value={bareName} onChange={e => setBareName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Example: PCB 102 12V" /></label>
        <button disabled={saving} className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus className="h-4 w-4" />Add Bare PCB</button>
      </form>
      {!data.items.length ? <p className="text-sm text-slate-500">No Bare PCB models added yet.</p> :
        <div className="overflow-hidden rounded-lg border border-slate-200">
          {data.items.map(item => {
            const expanded = expandedBareId === item.id;
            return <article key={item.id} className="border-b border-slate-200 last:border-b-0">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-3">
                <button type="button" onClick={() => setExpandedBareId(expanded ? '' : item.id)} className="text-left font-black text-slate-900">{expanded ? '▾' : '▸'} {item.name}<span className="ml-2 text-xs font-semibold text-slate-500">{(item.finishedItems || []).length} variant(s)</span></button>
                <div className="flex gap-3"><button type="button" onClick={() => setEditingMaster({ kind: 'bare', id: item.id, name: item.name })} className="text-xs font-bold text-indigo-700"><Pencil className="mr-1 inline h-3.5 w-3.5" />Edit</button><button type="button" disabled={saving} onClick={() => void deleteMaster({ kind: 'bare', id: item.id, name: item.name })} className="text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Delete</button></div>
              </div>
              {expanded && <div className="space-y-3 p-3">
                <form onSubmit={event => createVariant(event, item.id)} className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <label className="text-xs font-bold text-slate-700">Add another Finish variant<input required value={variantName} onChange={e => setVariantName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Enter variant name" /></label>
                  <button disabled={saving} className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-300 px-4 py-2 text-sm font-bold text-indigo-800 disabled:opacity-50"><Plus className="h-4 w-4" />Add another</button>
                </form>
                {!item.finishedItems?.length ? <p className="text-sm text-slate-500">No Finish variants linked yet.</p> :
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {item.finishedItems.map(finish => <li key={finish.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"><span>{finish.name}</span><span className="flex gap-3"><button type="button" onClick={() => setEditingMaster({ kind: 'variant', id: finish.id, parentId: item.id, name: finish.name })} className="text-xs font-bold text-indigo-700"><Pencil className="mr-1 inline h-3.5 w-3.5" />Edit</button><button type="button" disabled={saving} onClick={() => void deleteMaster({ kind: 'variant', id: finish.id, parentId: item.id, name: finish.name })} className="text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Delete</button></span></li>)}
                  </ul>}
              </div>}
            </article>;
          })}
        </div>}
    </section>
  );

  const renderParties = () => (
    <section className={cardClass + ' space-y-4'}>
      <div className="flex items-center gap-2"><Users className="h-5 w-5 text-indigo-700" /><h3 className="font-black text-slate-900">Job-work parties</h3></div>
      <form onSubmit={createParty} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className="text-xs font-bold text-slate-700">Party name<input required value={partyName} onChange={e => setPartyName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Enter party name" /></label>
        <label className="text-xs font-bold text-slate-700">Phone / contact (optional)<input value={partyPhone} onChange={e => setPartyPhone(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Optional" /></label>
        <button disabled={saving} className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus className="h-4 w-4" />Add party</button>
      </form>
      {!data.parties.length ? <p className="text-sm text-slate-500">No job-work parties added yet.</p> :
        <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Contact</th><th className="py-2 pr-3">Pending PCB</th><th className="py-2">Actions</th></tr></thead>
          <tbody>{data.parties.map(party => <tr key={party.id} className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold">{party.name}</td><td className="py-2 pr-3">{party.phone || '—'}</td><td className="py-2 pr-3 font-black">{partySummaries.find(row => row.partyId === party.id)?.pending.toLocaleString('en-IN') || '0'}</td><td className="py-2"><button type="button" onClick={() => setEditingMaster({ kind: 'party', id: party.id, name: party.name, phone: party.phone || '' })} className="mr-3 text-xs font-bold text-indigo-700"><Pencil className="mr-1 inline h-3.5 w-3.5" />Edit</button><button type="button" disabled={saving} onClick={() => void deleteMaster({ kind: 'party', id: party.id, name: party.name })} className="text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Delete</button></td></tr>)}</tbody>
        </table></div>}
    </section>
  );

  const tabs: { id: TabId; label: string }[] = [
    { id: 'OVERVIEW', label: 'Overview' }, { id: 'OUTWARD', label: 'Outward' }, { id: 'INWARD', label: 'Inward' },
    { id: 'STATISTICS', label: 'Statistics' }, { id: 'BARE', label: 'Bare PCB & Variants' }, { id: 'PARTIES', label: 'Parties' }
  ];

  return (
    <div className="space-y-4 p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-black text-slate-900">Mounting PCB Records</h2><p className="mt-1 text-sm text-slate-600">Track only PCB issued for job-work and PCB returned by each party. This tracking does not change inventory stock.</p></div>
        <button type="button" onClick={() => void loadData()} disabled={loading || saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 disabled:opacity-50"><RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')} />Refresh</button>
      </div>
      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      {success && <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{success}</div>}
      <nav className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-slate-100 p-1" aria-label="Mounting PCB sections">
        {tabs.map(tab => <button key={tab.id} type="button" onClick={() => changeTab(tab.id)} className={'shrink-0 rounded-lg px-3 py-2 text-sm font-bold ' + (activeTab === tab.id ? 'bg-white text-indigo-800 shadow-sm' : 'text-slate-600 hover:bg-white/70')}>{tab.label}</button>)}
      </nav>

      {editingVoucher && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3" role="presentation">
        <form onSubmit={saveEditedVoucher} className="my-auto max-h-[95vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-xl bg-white p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="edit-pcb-voucher-title">
          <div className="flex items-start justify-between gap-3"><div><h3 id="edit-pcb-voucher-title" className="text-lg font-black text-slate-900">Edit voucher {editingVoucher.voucherNo}</h3><p className="text-xs text-slate-500">Pending balances are revalidated before saving.</p></div><button type="button" onClick={() => setEditingVoucher(null)} className="rounded border px-3 py-1 text-sm font-bold">Close</button></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-bold text-slate-700">Party<select required value={editingVoucher.partyId} onChange={e => setEditingVoucher({ ...editingVoucher, partyId: e.target.value })} className={fieldClass + ' mt-1'}>{data.parties.map(party => <option key={party.id} value={party.id}>{party.name}</option>)}</select></label>
            <label className="text-xs font-bold text-slate-700">Voucher date<input required type="date" value={editingVoucher.date} onChange={e => setEditingVoucher({ ...editingVoucher, date: e.target.value })} className={fieldClass + ' mt-1'} /></label>
            <label className="text-xs font-bold text-slate-700">Reference / notes<input value={editingVoucher.notes} onChange={e => setEditingVoucher({ ...editingVoucher, notes: e.target.value })} className={fieldClass + ' mt-1'} /></label>
          </div>
          <div className="space-y-2">{editingVoucher.lines.map((line, index) => <div key={line.id || index} className="grid items-end gap-2 rounded-lg border bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_120px_auto]">
            {editingVoucher.direction === 'OUTWARD' ? <label className="text-xs font-bold text-slate-700">Bare PCB<select required value={line.bareItemId} onChange={e => setEditingLine(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label> : <>
              <label className="text-xs font-bold text-slate-700">Received as<select value={line.type} onChange={e => setEditingLine(index, { type: e.target.value as 'FINISHED_RETURN' | 'BARE_RETURN', bareItemId: '', finishedItemId: '' })} className={fieldClass + ' mt-1'}><option value="FINISHED_RETURN">Finish PCB variant</option><option value="BARE_RETURN">Bare PCB returned</option></select></label>
              {line.type === 'BARE_RETURN' ? <label className="text-xs font-bold text-slate-700">Bare PCB<select required value={line.bareItemId} onChange={e => setEditingLine(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label> : <label className="text-xs font-bold text-slate-700">Finish variant<select required value={line.finishedItemId} onChange={e => { const option = finishLookup.get(e.target.value); setEditingLine(index, { finishedItemId: e.target.value, bareItemId: option?.bareItemId || '' }); }} className={fieldClass + ' mt-1'}><option value="">Select mapped variant</option>{data.items.flatMap(item => item.finishedItems.map(finish => <option key={finish.id} value={finish.id}>{item.name} → {finish.name}</option>))}</select></label>}
            </>}
            <label className="text-xs font-bold text-slate-700">Quantity<input required type="number" min="1" step="1" inputMode="numeric" value={line.quantity} onChange={e => setEditingLine(index, { quantity: e.target.value })} className={fieldClass + ' mt-1'} /></label>
            <button type="button" disabled={editingVoucher.lines.length <= 1} onClick={() => setEditingVoucher({ ...editingVoucher, lines: editingVoucher.lines.filter((_, lineIndex) => lineIndex !== index) })} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Remove line</button>
          </div>)}</div>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setEditingVoucher({ ...editingVoucher, lines: [...editingVoucher.lines, newLine(editingVoucher.direction)] })} className="rounded-lg border px-3 py-2 text-sm font-bold text-slate-700"><Plus className="mr-1 inline h-4 w-4" />Add line</button><button disabled={saving} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save voucher changes'}</button></div>
        </form>
      </div>}

      {selectedVoucher && <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedVoucher(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="pcb-voucher-detail-title" className="my-auto max-h-[92vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-xl bg-white p-4 shadow-2xl sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h3 id="pcb-voucher-detail-title" className="text-lg font-black text-slate-900">{selectedVoucher.voucherNo}</h3><p className="mt-1 text-sm text-slate-600">{selectedVoucher.date} · {partyLookup.get(selectedVoucher.partyId) || 'Party'} · {selectedVoucher.direction}</p>{selectedVoucher.notes && <p className="mt-1 text-sm text-slate-600">{selectedVoucher.notes}</p>}</div><button type="button" onClick={() => setSelectedVoucher(null)} aria-label="Close voucher details" className="rounded-lg border p-2"><X className="h-4 w-4" /></button></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[540px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Movement</th><th className="py-2 pr-3">Bare PCB / Finish variant</th><th className="py-2 pr-3">Quantity</th><th className="py-2">Record status</th></tr></thead>
            <tbody>{selectedVoucher.lines.map(line => <tr key={line.id} className={'border-b border-slate-100 ' + (line.deletedAt ? 'text-slate-400 line-through' : '')}><td className="py-2 pr-3">{line.type === 'BARE_ISSUE' ? 'Bare PCB issued' : line.type === 'BARE_RETURN' ? 'Bare PCB returned' : 'Finish PCB returned'}</td><td className="py-2 pr-3">{line.type === 'FINISHED_RETURN' ? (itemLookup.get(line.bareItemId) || 'Bare PCB') + ' → ' + (finishLookup.get(line.finishedItemId || '')?.name || 'Finish variant') : itemLookup.get(line.bareItemId) || 'Bare PCB'}</td><td className="py-2 pr-3 font-black">{Number(line.quantity).toLocaleString('en-IN')} pcs</td><td className="py-2">{line.deletedAt ? 'Deleted · ' + (line.deletedByName || 'Accounting') : 'Active'}</td></tr>)}</tbody>
          </table></div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"><p className="font-black">Total active quantity: {selectedVoucher.lines.filter(line => !line.deletedAt).reduce((sum, line) => sum + Number(line.quantity || 0), 0).toLocaleString('en-IN')} pcs</p><div className="flex gap-2"><button type="button" onClick={() => openVoucherEditor(selectedVoucher)} className="rounded-lg border border-indigo-300 px-3 py-2 text-sm font-bold text-indigo-800"><Pencil className="mr-1 inline h-4 w-4" />Edit</button><button type="button" onClick={() => void deleteVoucher(selectedVoucher)} className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-bold text-rose-800"><Trash2 className="mr-1 inline h-4 w-4" />Delete</button></div></div>
          <p className="text-xs text-slate-500">Created by {selectedVoucher.lines[0]?.createdByName || 'Accounting'} · {selectedVoucher.lines[0]?.createdAt ? new Date(selectedVoucher.lines[0].createdAt).toLocaleString('en-IN') : selectedVoucher.date}</p>
        </section>
      </div>}

      {editingMaster && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-3" role="presentation">
        <form onSubmit={saveMasterEdit} role="dialog" aria-modal="true" aria-labelledby="pcb-master-edit-title" className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-2xl">
          <div className="flex items-center justify-between"><h3 id="pcb-master-edit-title" className="font-black text-slate-900">Edit {editingMaster.kind === 'party' ? 'party' : editingMaster.kind === 'bare' ? 'Bare PCB' : 'Finish variant'}</h3><button type="button" onClick={() => setEditingMaster(null)} aria-label="Close" className="rounded border p-1"><X className="h-4 w-4" /></button></div>
          <label className="block text-xs font-bold text-slate-700">Name<input autoFocus required value={editingMaster.name} onChange={e => setEditingMaster({ ...editingMaster, name: e.target.value })} className={fieldClass + ' mt-1'} /></label>
          {editingMaster.kind === 'party' && <label className="block text-xs font-bold text-slate-700">Phone / contact<input value={editingMaster.phone || ''} onChange={e => setEditingMaster({ ...editingMaster, phone: e.target.value })} className={fieldClass + ' mt-1'} /></label>}
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingMaster(null)} className="rounded-lg border px-3 py-2 text-sm font-bold">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save changes</button></div>
        </form>
      </div>}

      {activeTab === 'OVERVIEW' && <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Total Bare PCB pending</div><div className="mt-1 text-2xl font-black text-slate-900">{totalPending.toLocaleString('en-IN')} pcs</div></div>
          <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Parties with pending PCB</div><div className="mt-1 text-2xl font-black text-slate-900">{partySummaries.length}</div></div>
          <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Bare models pending</div><div className="mt-1 text-2xl font-black text-slate-900">{modelSummaries.length}</div></div>
        </div>
        <section className={cardClass}><h3 className="mb-3 font-black text-slate-900">Pending PCB by party and model</h3>
          {!balances.filter(row => row.pending > 0).length ? <p className="text-sm text-slate-500">No Bare PCB is currently pending with any party.</p> :
            <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Bare PCB model</th><th className="py-2 pr-3">Issued</th><th className="py-2 pr-3">Returned</th><th className="py-2 text-right">Pending</th></tr></thead><tbody>{balances.filter(row => row.pending > 0).sort((a, b) => (partyLookup.get(a.partyId) || '').localeCompare(partyLookup.get(b.partyId) || '') || (itemLookup.get(a.bareItemId) || '').localeCompare(itemLookup.get(b.bareItemId) || '')).map(row => <tr key={row.partyId + row.bareItemId} className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold">{partyLookup.get(row.partyId) || row.partyId}</td><td className="py-2 pr-3">{itemLookup.get(row.bareItemId) || row.bareItemId}</td><td className="py-2 pr-3">{row.issued.toLocaleString('en-IN')}</td><td className="py-2 pr-3">{(row.finishedReturned + row.bareReturned).toLocaleString('en-IN')}</td><td className="py-2 text-right font-black text-amber-800">{row.pending.toLocaleString('en-IN')} pcs</td></tr>)}</tbody></table></div>}
        </section>
      </div>}

      {activeTab === 'OUTWARD' && <div className="space-y-4">{renderVoucherEntry('OUTWARD')}{renderVoucherList('OUTWARD')}</div>}
      {activeTab === 'INWARD' && <div className="space-y-4">{renderVoucherEntry('INWARD')}{renderVoucherList('INWARD')}</div>}

      {activeTab === 'STATISTICS' && <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Total pending across parties</div><div className="mt-1 text-2xl font-black">{totalPending.toLocaleString('en-IN')} pcs</div></div><div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Parties with balance</div><div className="mt-1 text-2xl font-black">{partySummaries.length}</div></div><div className={cardClass}><div className="text-xs font-bold uppercase text-slate-500">Bare models with balance</div><div className="mt-1 text-2xl font-black">{modelSummaries.length}</div></div></div>
        <div className="grid gap-4 xl:grid-cols-2">
          <section className={cardClass}><h3 className="mb-3 font-black">Party-wise pending summary</h3>{!partySummaries.length ? <p className="text-sm text-slate-500">No pending PCB.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Pending models</th><th className="py-2 text-right">Pending pcs</th></tr></thead><tbody>{partySummaries.map(row => <tr key={row.partyId} className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold">{row.name}</td><td className="py-2 pr-3">{row.models}</td><td className="py-2 text-right font-black">{row.pending.toLocaleString('en-IN')}</td></tr>)}</tbody></table></div>}</section>
          <section className={cardClass}><h3 className="mb-3 font-black">Bare PCB model-wise pending summary</h3>{!modelSummaries.length ? <p className="text-sm text-slate-500">No pending PCB.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Bare PCB model</th><th className="py-2 pr-3">Parties holding</th><th className="py-2 text-right">Pending pcs</th></tr></thead><tbody>{modelSummaries.map(row => <tr key={row.bareItemId} className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold">{row.name}</td><td className="py-2 pr-3">{row.parties}</td><td className="py-2 text-right font-black">{row.pending.toLocaleString('en-IN')}</td></tr>)}</tbody></table></div>}</section>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <section className={cardClass}><h3 className="mb-3 font-black">Party ledger by Bare PCB</h3>{data.parties.map(party => { const rows = partyRows(party.id); return <div key={party.id} className="mb-3 rounded-lg border border-slate-200 p-3 last:mb-0"><h4 className="mb-2 font-bold">{party.name}</h4>{!rows.length ? <p className="text-xs text-slate-500">No entries yet.</p> : <ul className="space-y-1 text-sm">{rows.map(row => <li key={row.bareItemId} className="flex justify-between gap-3"><span>{itemLookup.get(row.bareItemId) || row.bareItemId}</span><strong>{row.pending.toLocaleString('en-IN')} pending</strong></li>)}</ul>}</div>; })}</section>
          <section className={cardClass}><h3 className="mb-3 font-black">Bare PCB ledger by party</h3>{data.items.map(item => { const rows = modelRows(item.id); return <div key={item.id} className="mb-3 rounded-lg border border-slate-200 p-3 last:mb-0"><h4 className="mb-2 font-bold">{item.name}</h4>{!rows.length ? <p className="text-xs text-slate-500">No entries yet.</p> : <ul className="space-y-1 text-sm">{rows.map(row => <li key={row.partyId} className="flex justify-between gap-3"><span>{partyLookup.get(row.partyId) || row.partyId}</span><strong>{row.pending.toLocaleString('en-IN')} pending</strong></li>)}</ul>}</div>; })}</section>
        </div>
      </div>}

      {activeTab === 'BARE' && renderMasters()}
      {activeTab === 'PARTIES' && renderParties()}
    </div>
  );
};
