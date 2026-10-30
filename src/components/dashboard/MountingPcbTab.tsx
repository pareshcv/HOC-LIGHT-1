import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardList, Eye, EyeOff, KeyRound, Pencil, Plus, RefreshCw, Send, Trash2, Users, X } from 'lucide-react';
import { PhotoUploadInput } from '../common/PhotoUploadInput';
import { MountingPcbMovementType, MountingPcbParty, MountingPcbStockItem, MountingPcbTransaction, summarizeMountingPcbJobWork } from '../../utils/mountingPcbUtils';

type MovementLine = { id?: string; type: MountingPcbMovementType; bareItemId: string; finishedItemId: string; quantity: string };
type PcbJobWorkData = { items: MountingPcbStockItem[]; parties: MountingPcbParty[]; transactions: MountingPcbTransaction[] };
type VoucherDraft = { voucherId: string; voucherNo: string; direction: 'OUTWARD' | 'INWARD'; partyId: string; date: string; notes: string; lines: MovementLine[] };
type VoucherGroup = { voucherId: string; voucherNo: string; direction: 'OUTWARD' | 'INWARD'; partyId: string; date: string; notes: string; lines: MountingPcbTransaction[] };
type TabId = 'OVERVIEW' | 'OUTWARD' | 'INWARD' | 'BARE' | 'PARTIES';
type MasterDraft = { kind: 'party' | 'bare' | 'variant'; id: string; parentId?: string; name: string; phone?: string };
type PartyFormDraft = { mode: 'create' | 'edit' | 'reset'; id?: string; name: string; personName: string; phone: string; address: string; photoUrl: string; password: string };
const today = () => { const now = new Date(); return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-'); };
const newLine = (direction: 'OUTWARD' | 'INWARD'): MovementLine => ({ type: direction === 'OUTWARD' ? 'BARE_ISSUE' : 'FINISHED_RETURN', bareItemId: '', finishedItemId: '', quantity: '' });

type FinishVariantOption = { id: string; bareItemId: string; label: string };

const SearchableFinishVariantPicker: React.FC<{
  options: FinishVariantOption[];
  value: string;
  onChange: (value: string) => void;
}> = ({ options, value, onChange }) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const selectedLabel = options.find(option => option.id === value)?.label || '';

  useEffect(() => {
    if (!open) setQuery(selectedLabel);
  }, [open, value, selectedLabel]);

  const matches = options.filter(option => option.label.toLowerCase().includes(query.trim().toLowerCase()));

  return <div className="relative mt-1">
    <input
      required
      role="combobox"
      aria-autocomplete="list"
      aria-expanded={open}
      value={query}
      onFocus={event => { event.currentTarget.select(); setOpen(true); }}
      onChange={event => { setQuery(event.target.value); setOpen(true); if (value) onChange(''); }}
      onBlur={() => { setOpen(false); setQuery(options.find(option => option.id === value)?.label || ''); }}
      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-black placeholder:text-black outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      placeholder="Type to search Finish PCB"
    />
    {open && <div role="listbox" className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-300 bg-white py-1 shadow-xl">
      {matches.length ? matches.map(option => <button
        key={option.id}
        type="button"
        role="option"
        aria-selected={option.id === value}
        onPointerDown={event => event.preventDefault()}
        onClick={() => { onChange(option.id); setQuery(option.label); setOpen(false); }}
        className="block w-full px-3 py-2 text-left text-sm text-slate-900 hover:bg-indigo-50 focus:bg-indigo-50"
      >{option.label}</button>) : <p className="px-3 py-2 text-sm text-slate-500">No matching Finish PCB in the added list.</p>}
    </div>}
  </div>;
};

async function requestJson(url: string, init?: RequestInit) {
  const token = localStorage.getItem('hoc_member_token') || '';
  const response = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.headers || {}) } });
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
  const [partyFormDraft, setPartyFormDraft] = useState<PartyFormDraft | null>(null);
  const [showPartyPassword, setShowPartyPassword] = useState(false);
  const [issuedCredentials, setIssuedCredentials] = useState<{ partyName: string; mobile: string; password: string; message?: string } | null>(null);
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
      id: finish.id, bareItemId: item.id, label: finish.name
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

  const openPartyForm = (mode: PartyFormDraft['mode'], party?: MountingPcbParty) => {
    setPartyFormDraft({
      mode, id: party?.id, name: party?.name || '', personName: party?.personName || '',
      phone: party?.phone || '', address: party?.address || '', photoUrl: party?.photoUrl || '', password: ''
    });
    setShowPartyPassword(false);
  };

  const submitPartyForm = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!partyFormDraft) return;
    const draft = partyFormDraft;
    setSaving(true); setError(''); setSuccess('');
    const mobile = draft.phone.replace(/\D/g, '').slice(-10);
    try {
      let result: any;
      if (draft.mode === 'create') {
        result = await requestJson('/api/accounting/mounting-pcb/parties', {
          method: 'POST',
          body: JSON.stringify({ name: draft.name, personName: draft.personName, phone: mobile, address: draft.address, photoUrl: draft.photoUrl, password: draft.password })
        });
      } else if (draft.mode === 'edit') {
        result = await requestJson(`/api/accounting/mounting-pcb/parties/${encodeURIComponent(draft.id || '')}`, {
          method: 'PUT',
          body: JSON.stringify({ name: draft.name, personName: draft.personName, phone: mobile, address: draft.address, photoUrl: draft.photoUrl, password: draft.password })
        });
      } else {
        result = await requestJson(`/api/accounting/mounting-pcb/parties/${encodeURIComponent(draft.id || '')}/reset-login`, {
          method: 'POST', body: JSON.stringify({ password: draft.password })
        });
      }
      setPartyFormDraft(null);
      await loadData();
      const nextPassword = result.credentialPassword || (draft.mode === 'create' || draft.mode === 'reset' ? (draft.password.trim() || mobile) : '');
      if (nextPassword) setIssuedCredentials({
        partyName: result.party?.name || draft.name,
        mobile: result.party?.memberId || mobile,
        password: nextPassword
      });
      setSuccess(draft.mode === 'create' ? 'Party account created.' : draft.mode === 'reset' ? 'Party password reset.' : 'Party profile updated.');
    } catch (err: any) { setError(err?.message || 'Could not save the party profile.'); }
    finally { setSaving(false); }
  };

  const viewPartyPassword = async (party: MountingPcbParty) => {
    setSaving(true); setError(''); setSuccess('');
    try {
      const result = await requestJson(`/api/accounting/mounting-pcb/parties/${encodeURIComponent(party.id)}/password`);
      setIssuedCredentials({
        partyName: party.name,
        mobile: party.memberId || party.phone || '',
        password: result.password || '',
        message: result.available ? 'Current password' : (result.message || 'Password is unavailable. Reset it to set a new one.')
      });
    } catch (err: any) { setError(err?.message || 'Could not retrieve the party password.'); }
    finally { setSaving(false); }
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
      setError('Select a Bare PCB or Finish PCB variant for every inward line.'); return;
    }
    const allowedFinishIds = new Set(filteredFinishOptions(voucherPartyId).map(option => option.id));
    if (direction === 'INWARD' && lines.some(line => line.type === 'FINISHED_RETURN' && !allowedFinishIds.has(line.finishedItemId))) {
      setError('Select a Finish PCB from this party’s pending mapped variants.'); return;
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
    const configuredFinishIds = new Set(data.items.flatMap(item => (item.finishedItems || []).map(finish => finish.id)));
    if (editingVoucher.direction === 'INWARD' && editingVoucher.lines.some(line => line.type === 'FINISHED_RETURN' && !configuredFinishIds.has(line.finishedItemId))) {
      setError('Select a Finish PCB variant from the configured list.'); return;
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
  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-black placeholder:text-black outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
  const cardClass = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';

  const renderVoucherEntry = (entryDirection: 'OUTWARD' | 'INWARD') => (
    <form onSubmit={saveVoucher} className={cardClass + ' space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Send className="h-5 w-5 text-emerald-700" /><h3 className="font-black text-black">{entryDirection === 'OUTWARD' ? 'New outward challan' : 'New inward receipt'}</h3></div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-black">{entryDirection}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-bold text-black">Party<select required value={voucherPartyId} onChange={e => { setVoucherPartyId(e.target.value); setLines(current => current.map(line => ({ ...line, bareItemId: '', finishedItemId: '' }))); }} className={fieldClass + ' mt-1'}><option value="">Select party</option>{data.parties.map(party => <option key={party.id} value={party.id}>{party.name}</option>)}</select></label>
        <label className="text-xs font-bold text-black">Voucher date<input required type="date" value={voucherDate} onChange={e => setVoucherDate(e.target.value)} className={fieldClass + ' mt-1'} /></label>
        <label className="text-xs font-bold text-black">Reference / notes<input value={voucherNotes} onChange={e => setVoucherNotes(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Optional challan reference" /></label>
      </div>
      <div className="space-y-3">{lines.map((line, index) => (
        <div key={index} className="grid items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_140px_auto]">
          {entryDirection === 'OUTWARD' ? (
            <label className="text-xs font-bold text-black">Bare PCB<select required value={line.bareItemId} onChange={e => setLineValue(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          ) : <>
            <label className="text-xs font-bold text-black">Received as<select value={line.type} onChange={e => setLineValue(index, { type: e.target.value as 'FINISHED_RETURN' | 'BARE_RETURN', bareItemId: '', finishedItemId: '' })} className={fieldClass + ' mt-1'}><option value="FINISHED_RETURN">Finish PCB variant</option><option value="BARE_RETURN">Bare PCB returned</option></select></label>
            {line.type === 'BARE_RETURN' ? (
              <label className="text-xs font-bold text-black">Bare PCB<select required value={line.bareItemId} onChange={e => setLineValue(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            ) : (
              <label className="block text-xs font-bold text-black">Finish PCB<SearchableFinishVariantPicker options={filteredFinishOptions(voucherPartyId)} value={line.finishedItemId} onChange={value => { const option = finishLookup.get(value); setLineValue(index, { finishedItemId: value, bareItemId: option?.bareItemId || '' }); }} /></label>
            )}
          </>}
          <label className="text-xs font-bold text-black">Quantity<input required type="number" min="1" step="1" inputMode="numeric" value={line.quantity} onChange={e => setLineValue(index, { quantity: e.target.value })} className={fieldClass + ' mt-1'} /></label>
          <button type="button" disabled={lines.length === 1} onClick={() => setLines(current => current.filter((_, lineIndex) => lineIndex !== index))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-black disabled:opacity-40"><Trash2 className="mr-1 inline h-4 w-4" />Remove</button>
        </div>
      ))}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setLines(current => [...current, newLine(entryDirection)])} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-black"><Plus className="h-4 w-4" />Add another PCB line</button>
        <button disabled={saving || loading || !data.parties.length || (entryDirection === 'OUTWARD' && !data.items.length)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" />{saving ? 'Saving…' : 'Save ' + (entryDirection === 'OUTWARD' ? 'outward challan' : 'inward receipt')}</button>
      </div>
      {entryDirection === 'INWARD' && <p className="text-xs text-amber-800">Finish variant returns map to their parent Bare PCB. Bare returns are recorded here too. Both reduce this party’s pending quantity.</p>}
    </form>
  );

  const renderVoucherList = (listDirection: 'OUTWARD' | 'INWARD') => {
    const records = visibleVouchers.filter(voucher => voucher.direction === listDirection);
    return <section className={cardClass}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-black text-black">{listDirection === 'OUTWARD' ? 'Outward challans' : 'Inward receipt vouchers'}</h3><p className="text-xs text-black">One row per voucher. Select its voucher number to view all PCB lines.</p></div>
        <label className="flex items-center gap-2 text-xs font-semibold text-black"><input type="checkbox" checked={showDeletedHistory} onChange={e => setShowDeletedHistory(e.target.checked)} />Show deleted</label>
      </div>
      {loading ? <p className="text-sm text-black">Loading vouchers…</p> : !records.length ? <p className="text-sm text-black">No {listDirection.toLowerCase()} vouchers recorded yet.</p> :
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
          <thead><tr className="border-b border-slate-200 text-xs uppercase text-black"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Voucher number</th><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Lines</th><th className="py-2 text-right">Total quantity</th><th className="py-2 pl-3">Actions</th></tr></thead>
          <tbody>{records.map(voucher => {
            const activeLines = voucher.lines.filter(line => !line.deletedAt);
            const quantity = activeLines.reduce((sum, line) => sum + Number(line.quantity || 0), 0);
            return <tr key={voucher.voucherId} className={'border-b border-slate-100 ' + (!activeLines.length ? 'text-black' : '')}>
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
      <div className="flex items-center gap-2"><ClipboardList className="h-5 w-5 text-blue-700" /><h3 className="font-black text-black">Bare PCB & Finish variants</h3></div>
      <form onSubmit={createBare} className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="text-xs font-bold text-black">New Bare PCB name<input required value={bareName} onChange={e => setBareName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Example: PCB 102 12V" /></label>
        <button disabled={saving} className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus className="h-4 w-4" />Add Bare PCB</button>
      </form>
      {!data.items.length ? <p className="text-sm text-black">No Bare PCB models added yet.</p> :
        <div className="overflow-hidden rounded-lg border border-slate-200">
          {data.items.map(item => {
            const expanded = expandedBareId === item.id;
            return <article key={item.id} className="border-b border-slate-200 last:border-b-0">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-3">
                <button type="button" onClick={() => setExpandedBareId(expanded ? '' : item.id)} className="text-left font-black text-black">{expanded ? '▾' : '▸'} {item.name}<span className="ml-2 text-xs font-semibold text-black">{(item.finishedItems || []).length} variant(s)</span></button>
                <div className="flex gap-3"><button type="button" onClick={() => setEditingMaster({ kind: 'bare', id: item.id, name: item.name })} className="text-xs font-bold text-indigo-700"><Pencil className="mr-1 inline h-3.5 w-3.5" />Edit</button><button type="button" disabled={saving} onClick={() => void deleteMaster({ kind: 'bare', id: item.id, name: item.name })} className="text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Delete</button></div>
              </div>
              {expanded && <div className="space-y-3 p-3">
                <form onSubmit={event => createVariant(event, item.id)} className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <label className="text-xs font-bold text-black">Add another Finish variant<input required value={variantName} onChange={e => setVariantName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Enter variant name" /></label>
                  <button disabled={saving} className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-300 px-4 py-2 text-sm font-bold text-indigo-800 disabled:opacity-50"><Plus className="h-4 w-4" />Add another</button>
                </form>
                {!item.finishedItems?.length ? <p className="text-sm text-black">No Finish variants linked yet.</p> :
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Users className="h-5 w-5 text-indigo-700" /><div><h3 className="font-black text-black">PCB job-work parties</h3><p className="text-xs text-slate-600">Manage party profile, portal access, and password here.</p></div></div>
        <button type="button" onClick={() => openPartyForm('create')} className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white"><Plus className="h-4 w-4" />Add party</button>
      </div>
      {!data.parties.length ? <p className="text-sm text-black">No job-work parties added yet.</p> :
        <div className="overflow-x-auto"><table className="w-full min-w-[1060px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-black"><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Contact person</th><th className="py-2 pr-3">Mobile / Login ID</th><th className="py-2 pr-3">Address</th><th className="py-2 pr-3">Pending PCB</th><th className="py-2">Account actions</th></tr></thead>
          <tbody>{data.parties.map(party => <tr key={party.id} className="border-b border-slate-100 align-top"><td className="py-3 pr-3"><div className="flex items-center gap-2">{party.photoUrl ? <img src={party.photoUrl} alt="" className="h-9 w-9 rounded-lg border object-cover" /> : <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-50 font-black text-indigo-800">{party.name.slice(0, 1).toUpperCase()}</span>}<span className="font-semibold">{party.name}</span></div></td><td className="py-3 pr-3">{party.personName || '—'}</td><td className="py-3 pr-3"><div>{party.phone || '—'}</div><div className="text-[11px] text-slate-500">ID: {party.memberId || party.phone || '—'}</div></td><td className="max-w-[220px] whitespace-normal py-3 pr-3">{party.address || '—'}</td><td className="py-3 pr-3 font-black">{partySummaries.find(row => row.partyId === party.id)?.pending.toLocaleString('en-IN') || '0'}</td><td className="py-3"><div className="flex flex-wrap gap-x-3 gap-y-2">
            <button type="button" disabled={saving} onClick={() => void viewPartyPassword(party)} className="text-xs font-bold text-blue-700 disabled:opacity-40"><Eye className="mr-1 inline h-3.5 w-3.5" />Show password</button>
            <button type="button" onClick={() => openPartyForm('reset', party)} className="text-xs font-bold text-amber-700"><KeyRound className="mr-1 inline h-3.5 w-3.5" />Reset</button>
            <button type="button" onClick={() => openPartyForm('edit', party)} className="text-xs font-bold text-indigo-700"><Pencil className="mr-1 inline h-3.5 w-3.5" />Edit profile</button>
            <button type="button" disabled={saving} onClick={() => void deleteMaster({ kind: 'party', id: party.id, name: party.name })} className="text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Delete</button>
          </div></td></tr>)}</tbody>
        </table></div>}
    </section>
  );

  const tabs: { id: TabId; label: string }[] = [
    { id: 'OVERVIEW', label: 'Overview' }, { id: 'OUTWARD', label: 'Outward' }, { id: 'INWARD', label: 'Inward' },
    { id: 'BARE', label: 'Bare PCB & Variants' }, { id: 'PARTIES', label: 'Parties' }
  ];

  return (
    <div className="space-y-4 p-3 sm:p-5 text-black">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-black text-black">Mounting PCB Records</h2><p className="mt-1 text-sm text-black">Track only PCB issued for job-work and PCB returned by each party. This tracking does not change inventory stock.</p></div>
        <button type="button" onClick={() => void loadData()} disabled={loading || saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-black disabled:opacity-50"><RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')} />Refresh</button>
      </div>
      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      {success && <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{success}</div>}
      <nav className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-slate-100 p-1" aria-label="Mounting PCB sections">
        {tabs.map(tab => <button key={tab.id} type="button" onClick={() => changeTab(tab.id)} aria-current={activeTab === tab.id ? 'page' : undefined} className={'shrink-0 rounded-lg border px-3 py-2 text-sm font-extrabold transition-colors ' + (activeTab === tab.id ? 'border-indigo-700 bg-indigo-700 text-white shadow-sm' : 'border-slate-300 bg-white text-black hover:bg-slate-200')}>{tab.label}</button>)}
      </nav>

      {editingVoucher && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3" role="presentation">
        <form onSubmit={saveEditedVoucher} className="my-auto max-h-[95vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-xl bg-white p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="edit-pcb-voucher-title">
          <div className="flex items-start justify-between gap-3"><div><h3 id="edit-pcb-voucher-title" className="text-lg font-black text-black">Edit voucher {editingVoucher.voucherNo}</h3><p className="text-xs text-black">Pending balances are revalidated before saving.</p></div><button type="button" onClick={() => setEditingVoucher(null)} className="rounded border px-3 py-1 text-sm font-bold">Close</button></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-bold text-black">Party<select required value={editingVoucher.partyId} onChange={e => setEditingVoucher({ ...editingVoucher, partyId: e.target.value, lines: editingVoucher.lines.map(line => ({ ...line, bareItemId: '', finishedItemId: '' })) })} className={fieldClass + ' mt-1'}>{data.parties.map(party => <option key={party.id} value={party.id}>{party.name}</option>)}</select></label>
            <label className="text-xs font-bold text-black">Voucher date<input required type="date" value={editingVoucher.date} onChange={e => setEditingVoucher({ ...editingVoucher, date: e.target.value })} className={fieldClass + ' mt-1'} /></label>
            <label className="text-xs font-bold text-black">Reference / notes<input value={editingVoucher.notes} onChange={e => setEditingVoucher({ ...editingVoucher, notes: e.target.value })} className={fieldClass + ' mt-1'} /></label>
          </div>
          <div className="space-y-2">{editingVoucher.lines.map((line, index) => <div key={line.id || index} className="grid items-end gap-2 rounded-lg border bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_120px_auto]">
            {editingVoucher.direction === 'OUTWARD' ? <label className="text-xs font-bold text-black">Bare PCB<select required value={line.bareItemId} onChange={e => setEditingLine(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label> : <>
              <label className="text-xs font-bold text-black">Received as<select value={line.type} onChange={e => setEditingLine(index, { type: e.target.value as 'FINISHED_RETURN' | 'BARE_RETURN', bareItemId: '', finishedItemId: '' })} className={fieldClass + ' mt-1'}><option value="FINISHED_RETURN">Finish PCB variant</option><option value="BARE_RETURN">Bare PCB returned</option></select></label>
              {line.type === 'BARE_RETURN' ? <label className="text-xs font-bold text-black">Bare PCB<select required value={line.bareItemId} onChange={e => setEditingLine(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label> : <label className="block text-xs font-bold text-black">Finish PCB<SearchableFinishVariantPicker options={data.items.flatMap(item => (item.finishedItems || []).map(finish => ({ id: finish.id, bareItemId: item.id, label: finish.name })))} value={line.finishedItemId || ''} onChange={value => { const option = finishLookup.get(value); setEditingLine(index, { finishedItemId: value, bareItemId: option?.bareItemId || '' }); }} /></label>}
            </>}
            <label className="text-xs font-bold text-black">Quantity<input required type="number" min="1" step="1" inputMode="numeric" value={line.quantity} onChange={e => setEditingLine(index, { quantity: e.target.value })} className={fieldClass + ' mt-1'} /></label>
            <button type="button" disabled={editingVoucher.lines.length <= 1} onClick={() => setEditingVoucher({ ...editingVoucher, lines: editingVoucher.lines.filter((_, lineIndex) => lineIndex !== index) })} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Remove line</button>
          </div>)}</div>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setEditingVoucher({ ...editingVoucher, lines: [...editingVoucher.lines, newLine(editingVoucher.direction)] })} className="rounded-lg border px-3 py-2 text-sm font-bold text-black"><Plus className="mr-1 inline h-4 w-4" />Add line</button><button disabled={saving} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save voucher changes'}</button></div>
        </form>
      </div>}

      {selectedVoucher && <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedVoucher(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="pcb-voucher-detail-title" className="my-auto max-h-[92vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-xl bg-white p-4 shadow-2xl sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h3 id="pcb-voucher-detail-title" className="text-lg font-black text-black">{selectedVoucher.voucherNo}</h3><p className="mt-1 text-sm text-black">{selectedVoucher.date} · {partyLookup.get(selectedVoucher.partyId) || 'Party'} · {selectedVoucher.direction}</p>{selectedVoucher.notes && <p className="mt-1 text-sm text-black">{selectedVoucher.notes}</p>}</div><button type="button" onClick={() => setSelectedVoucher(null)} aria-label="Close voucher details" className="rounded-lg border p-2"><X className="h-4 w-4" /></button></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[540px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-black"><th className="py-2 pr-3">Movement</th><th className="py-2 pr-3">Bare PCB / Finish variant</th><th className="py-2 pr-3">Quantity</th><th className="py-2">Record status</th></tr></thead>
            <tbody>{selectedVoucher.lines.map(line => <tr key={line.id} className={'border-b border-slate-100 ' + (line.deletedAt ? 'text-black line-through' : '')}><td className="py-2 pr-3">{line.type === 'BARE_ISSUE' ? 'Bare PCB issued' : line.type === 'BARE_RETURN' ? 'Bare PCB returned' : 'Finish PCB returned'}</td><td className="py-2 pr-3">{line.type === 'FINISHED_RETURN' ? (itemLookup.get(line.bareItemId) || 'Bare PCB') + ' → ' + (finishLookup.get(line.finishedItemId || '')?.name || 'Finish variant') : itemLookup.get(line.bareItemId) || 'Bare PCB'}</td><td className="py-2 pr-3 font-black">{Number(line.quantity).toLocaleString('en-IN')} pcs</td><td className="py-2">{line.deletedAt ? 'Deleted · ' + (line.deletedByName || 'Accounting') : 'Active'}</td></tr>)}</tbody>
          </table></div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"><p className="font-black">Total active quantity: {selectedVoucher.lines.filter(line => !line.deletedAt).reduce((sum, line) => sum + Number(line.quantity || 0), 0).toLocaleString('en-IN')} pcs</p><div className="flex gap-2"><button type="button" onClick={() => openVoucherEditor(selectedVoucher)} className="rounded-lg border border-indigo-300 px-3 py-2 text-sm font-bold text-indigo-800"><Pencil className="mr-1 inline h-4 w-4" />Edit</button><button type="button" onClick={() => void deleteVoucher(selectedVoucher)} className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-bold text-rose-800"><Trash2 className="mr-1 inline h-4 w-4" />Delete</button></div></div>
          <p className="text-xs text-black">Created by {selectedVoucher.lines[0]?.createdByName || 'Accounting'} · {selectedVoucher.lines[0]?.createdAt ? new Date(selectedVoucher.lines[0].createdAt).toLocaleString('en-IN') : selectedVoucher.date}</p>
        </section>
      </div>}

      {partyFormDraft && <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-3" role="presentation">
        <form onSubmit={submitPartyForm} role="dialog" aria-modal="true" aria-labelledby="pcb-party-form-title" className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-xl bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><h3 id="pcb-party-form-title" className="text-lg font-black text-slate-900">{partyFormDraft.mode === 'create' ? 'Add PCB job-work party' : partyFormDraft.mode === 'edit' ? 'Edit party profile' : 'Reset party password'}</h3><p className="text-sm text-slate-600">Party portal access is managed from Accounting → Mounting PCB.</p></div><button type="button" onClick={() => setPartyFormDraft(null)} aria-label="Close" className="rounded border p-1"><X className="h-4 w-4" /></button></div>
          {partyFormDraft.mode === 'reset' ? <div className="space-y-3"><div className="rounded-lg bg-slate-50 p-3 text-sm"><p><b>Party:</b> {partyFormDraft.name}</p><p className="mt-1"><b>Login ID:</b> {partyFormDraft.phone}</p></div></div> : <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-700">Party name<input autoFocus required value={partyFormDraft.name} onChange={e => setPartyFormDraft({ ...partyFormDraft, name: e.target.value })} className={fieldClass + ' mt-1'} placeholder="Registered party / firm name" /></label>
            <label className="block text-xs font-bold text-slate-700">Contact person name<input required value={partyFormDraft.personName} onChange={e => setPartyFormDraft({ ...partyFormDraft, personName: e.target.value })} className={fieldClass + ' mt-1'} placeholder="Person responsible for PCB job-work" /></label>
            <label className="block text-xs font-bold text-slate-700">Mobile number<input required type="tel" inputMode="numeric" maxLength={10} value={partyFormDraft.phone} onChange={e => setPartyFormDraft({ ...partyFormDraft, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} className={fieldClass + ' mt-1'} placeholder="10-digit mobile number" /></label>
            <label className="block text-xs font-bold text-slate-700">Login ID<input readOnly value={partyFormDraft.phone.replace(/\D/g, '').slice(-10)} className={fieldClass + ' mt-1 bg-slate-100'} /></label>
            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">Single party address<textarea required rows={3} value={partyFormDraft.address} onChange={e => setPartyFormDraft({ ...partyFormDraft, address: e.target.value })} className={fieldClass + ' mt-1'} placeholder="Enter the party's complete address" /></label>
            <PhotoUploadInput className="sm:col-span-2" label="Party photo / logo" subLabel="Upload one party photo or logo" value={partyFormDraft.photoUrl} onChange={photoUrl => setPartyFormDraft({ ...partyFormDraft, photoUrl })} shape="square" />
          </div>}
          <label className="block text-xs font-bold text-slate-700">{partyFormDraft.mode === 'reset' ? 'New password' : 'Password'}<div className="relative mt-1"><input type={showPartyPassword ? 'text' : 'password'} minLength={partyFormDraft.password ? 6 : undefined} maxLength={100} value={partyFormDraft.password} onChange={e => setPartyFormDraft({ ...partyFormDraft, password: e.target.value })} className={fieldClass + ' pr-11'} placeholder={partyFormDraft.mode === 'edit' ? 'Leave blank to keep current password' : 'Optional'} /><button type="button" aria-label={showPartyPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPartyPassword(value => !value)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500">{showPartyPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></label>
          <p className="text-xs text-slate-600">{partyFormDraft.mode === 'create' ? 'Leave blank to use the mobile number as the initial password.' : partyFormDraft.mode === 'reset' ? 'Leave blank to reset the password to the party mobile number.' : 'Leave blank to keep the current password. Enter a new password here to change it.'}</p>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setPartyFormDraft(null)} className="rounded-lg border px-3 py-2 text-sm font-bold">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{partyFormDraft.mode === 'create' ? 'Create party account' : partyFormDraft.mode === 'reset' ? 'Reset password' : 'Save party profile'}</button></div>
        </form>
      </div>}

      {issuedCredentials && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3"><section role="dialog" aria-modal="true" aria-labelledby="pcb-party-credentials-title" className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-2xl"><div className="flex items-start justify-between gap-3"><div><h3 id="pcb-party-credentials-title" className="text-lg font-black text-slate-900">Party login credentials</h3><p className="text-sm text-slate-600">{issuedCredentials.partyName}</p></div><button type="button" onClick={() => setIssuedCredentials(null)} aria-label="Close" className="rounded border p-1"><X className="h-4 w-4" /></button></div><div className="rounded-lg bg-slate-50 p-3 text-sm"><p><b>Login ID:</b> {issuedCredentials.mobile}</p>{issuedCredentials.password ? <p className="mt-2 break-all"><b>Password:</b> {issuedCredentials.password}</p> : <p className="mt-2 text-amber-800">{issuedCredentials.message}</p>}</div>{issuedCredentials.password && <><p className="text-xs text-slate-600">{issuedCredentials.message || 'Password is shown after create, reset, or an authorized Accounting reveal.'}</p><button type="button" onClick={() => { void navigator.clipboard?.writeText(`Login ID: ${issuedCredentials.mobile}\nPassword: ${issuedCredentials.password}`); }} className="w-full rounded-lg bg-emerald-700 px-4 py-2 font-bold text-white">Copy login details</button></>}</section></div>}

      {editingMaster && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-3" role="presentation">
        <form onSubmit={saveMasterEdit} role="dialog" aria-modal="true" aria-labelledby="pcb-master-edit-title" className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-2xl">
          <div className="flex items-center justify-between"><h3 id="pcb-master-edit-title" className="font-black text-black">Edit {editingMaster.kind === 'party' ? 'party' : editingMaster.kind === 'bare' ? 'Bare PCB' : 'Finish variant'}</h3><button type="button" onClick={() => setEditingMaster(null)} aria-label="Close" className="rounded border p-1"><X className="h-4 w-4" /></button></div>
          <label className="block text-xs font-bold text-black">Name<input autoFocus required value={editingMaster.name} onChange={e => setEditingMaster({ ...editingMaster, name: e.target.value })} className={fieldClass + ' mt-1'} /></label>
          {editingMaster.kind === 'party' && <label className="block text-xs font-bold text-black">Phone / contact<input value={editingMaster.phone || ''} onChange={e => setEditingMaster({ ...editingMaster, phone: e.target.value })} className={fieldClass + ' mt-1'} /></label>}
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingMaster(null)} className="rounded-lg border px-3 py-2 text-sm font-bold">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save changes</button></div>
        </form>
      </div>}

      {activeTab === 'OVERVIEW' && <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className={cardClass}><div className="text-xs font-bold uppercase text-black">Total Bare PCB pending</div><div className="mt-1 text-2xl font-black text-black">{totalPending.toLocaleString('en-IN')} pcs</div></div>
          <div className={cardClass}><div className="text-xs font-bold uppercase text-black">Parties with pending PCB</div><div className="mt-1 text-2xl font-black text-black">{partySummaries.length}</div></div>
          <div className={cardClass}><div className="text-xs font-bold uppercase text-black">Bare models pending</div><div className="mt-1 text-2xl font-black text-black">{modelSummaries.length}</div></div>
        </div>
        <section className={cardClass}><h3 className="mb-3 font-black text-black">Pending PCB by party and model</h3>
          {!balances.filter(row => row.pending > 0).length ? <p className="text-sm text-black">No Bare PCB is currently pending with any party.</p> :
            <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-black"><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Bare PCB model</th><th className="py-2 pr-3">Issued</th><th className="py-2 pr-3">Returned</th><th className="py-2 text-right">Pending</th></tr></thead><tbody>{balances.filter(row => row.pending > 0).sort((a, b) => (partyLookup.get(a.partyId) || '').localeCompare(partyLookup.get(b.partyId) || '') || (itemLookup.get(a.bareItemId) || '').localeCompare(itemLookup.get(b.bareItemId) || '')).map(row => <tr key={row.partyId + row.bareItemId} className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold">{partyLookup.get(row.partyId) || row.partyId}</td><td className="py-2 pr-3">{itemLookup.get(row.bareItemId) || row.bareItemId}</td><td className="py-2 pr-3">{row.issued.toLocaleString('en-IN')}</td><td className="py-2 pr-3">{(row.finishedReturned + row.bareReturned).toLocaleString('en-IN')}</td><td className="py-2 text-right font-black text-amber-800">{row.pending.toLocaleString('en-IN')} pcs</td></tr>)}</tbody></table></div>}
        </section>
      </div>}

      {activeTab === 'OUTWARD' && <div className="space-y-4">{renderVoucherEntry('OUTWARD')}{renderVoucherList('OUTWARD')}</div>}
      {activeTab === 'INWARD' && <div className="space-y-4">{renderVoucherEntry('INWARD')}{renderVoucherList('INWARD')}</div>}

      {activeTab === 'BARE' && renderMasters()}
      {activeTab === 'PARTIES' && renderParties()}
    </div>
  );
};
