import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { compressImageForUpload } from '../../utils/imageCompression';
import { AlertCircle, CheckCircle2, ClipboardList, Copy, Pencil, Plus, Printer, RefreshCw, Send, Trash2, X } from 'lucide-react';
import { ThermalPrintModal } from './ThermalPrintModal';
import { ProductGalleryModal } from '../ProductGalleryModal';
import { MountingPcbLedgerExplorer } from './MountingPcbLedgerExplorer';
import { MountingPcbMovementType, MountingPcbParty, MountingPcbSmdItem, MountingPcbStockItem, MountingPcbTransaction, getAvailableMountingPcbFinishVariants, summarizeMountingPcbAutomaticUsage, summarizeMountingPcbJobWork, summarizeMountingPcbSmdStock } from '../../utils/mountingPcbUtils';

type MovementLine = { id?: string; type: MountingPcbMovementType; bareItemId: string; finishedItemId: string; smdItemId: string; quantity: string };
type PartyReturnLine = { id: string; returnType?: 'BARE_RETURN' | 'FINISHED_RETURN' | 'SMD_RETURN'; bareItemId: string; finishedItemId?: string; smdItemId?: string; submittedQuantity: number; acceptedQuantity?: number };
type PartyReturnSubmission = { id: string; voucherNo: string; partyId: string; date: string; notes?: string; amount?: number; verifiedAmount?: number; acceptedVoucherId?: string; acceptedVoucherNo?: string; acceptedTotal?: number; voucherPhotoUrl?: string; voucherPhotoName?: string; status: string; createdAt: string; lines: PartyReturnLine[]; accountingNotes?: string };
type MountingPayable = { id: string; partyId: string; partyName: string; voucherNo: string; amount: number; paidAmount: number; pendingAmount: number; creditAmount?: number; status: string; cancelledAt?: string };
type MountingPayment = { id: string; payableId: string; paymentVoucherNo: string; date: string; amount: number; sourceVoucherNo: string };
type MountingJournal = { id: string; recordType: 'PCB_MOUNTING_USAGE'; status: 'PENDING' | 'POSTED' | 'CANCELLED' | 'REVERSAL_PENDING' | 'REVERSED'; sourceVoucherNo: string; acceptedVoucherNo?: string; partyName: string; date: string; lines: { type: string; bareItemId?: string; finishedItemId?: string; smdItemId?: string; quantity: number }[]; createdAt: string; postedAt?: string };
type PcbJobWorkData = { items: MountingPcbStockItem[]; smdItems: MountingPcbSmdItem[]; parties: MountingPcbParty[]; transactions: MountingPcbTransaction[]; returnSubmissions: PartyReturnSubmission[]; mountingPcbPayables: MountingPayable[]; mountingPcbPayments: MountingPayment[]; mountingPcbStockJournals: MountingJournal[]; summary?: { bareBalances: any[]; smdBalances: any[]; automaticUsage: any[]; totalPendingJobWorkAmount: number; cancelledVoucherCredit: number }; pendingReturnSubmissionCount?: number; pagination?: Record<string, { totalMatches: number; hasMore: boolean; nextCursor: string | null }> };
type VoucherDraft = { voucherId: string; voucherNo: string; direction: 'OUTWARD' | 'INWARD'; partyId: string; date: string; notes: string; lines: MovementLine[] };
type VoucherGroup = { voucherId: string; voucherNo: string; direction: 'OUTWARD' | 'INWARD'; partyId: string; date: string; notes: string; lines: MountingPcbTransaction[] };
type TabId = 'OVERVIEW' | 'OUTWARD' | 'INWARD' | 'BARE';
type MasterDraft = { kind: 'bare' | 'variant'; id: string; parentId?: string; name: string };
const today = () => { const now = new Date(); return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-'); };
const newLine = (direction: 'OUTWARD' | 'INWARD'): MovementLine => ({ type: direction === 'OUTWARD' ? 'BARE_ISSUE' : 'FINISHED_RETURN', bareItemId: '', finishedItemId: '', smdItemId: '', quantity: '' });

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
      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      placeholder="Type to search Finish PCB"
    />
    {open && <div role="listbox" data-suggestion-dropdown="true" className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-300 bg-white py-1 shadow-xl">
      {matches.length ? matches.map(option => <button
        key={option.id}
        type="button"
        role="option"
        data-suggestion-option="true"
        aria-selected={option.id === value}
        onPointerDown={event => event.preventDefault()}
        onClick={() => { onChange(option.id); setQuery(option.label); setOpen(false); }}
        className="block w-full px-3 py-2 text-left text-sm text-slate-900 transition-colors cursor-pointer"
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

export interface MountingPcbTabProps { hideJobWorkPaymentTracking?: boolean }

export const MountingPcbTab: React.FC<MountingPcbTabProps> = ({ hideJobWorkPaymentTracking = false }) => {
  const [data, setData] = useState<PcbJobWorkData>({ items: [], smdItems: [], parties: [], transactions: [], returnSubmissions: [], mountingPcbPayables: [], mountingPcbPayments: [], mountingPcbStockJournals: [] });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [historyFilters, setHistoryFilters] = useState<Record<string, string>>({});
  const filterRequestRef = useRef(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeTab, setActiveTab] = useState<TabId>('OVERVIEW');
  const [bareName, setBareName] = useState('');
  const [smdName, setSmdName] = useState('');
  const [editingSmdMapping, setEditingSmdMapping] = useState<{ bareItemId: string; finishItemId: string; oldSmdItemId: string; smdItemId: string; quantity: string } | null>(null);
  const [copyingMaster, setCopyingMaster] = useState<MountingPcbStockItem | null>(null);
  const [copyBareName, setCopyBareName] = useState('');
  const [copyVariantNames, setCopyVariantNames] = useState<Record<string, string>>({});
  const [variantName, setVariantName] = useState('');
  const [expandedBareId, setExpandedBareId] = useState('');
  const [direction, setDirection] = useState<'OUTWARD' | 'INWARD'>('OUTWARD');
  const [voucherPartyId, setVoucherPartyId] = useState('');
  const [voucherDate, setVoucherDate] = useState(today());
  const [voucherNotes, setVoucherNotes] = useState('');
  const [lines, setLines] = useState<MovementLine[]>([newLine('OUTWARD')]);
  const [editingVoucher, setEditingVoucher] = useState<VoucherDraft | null>(null);
  const [selectedVoucher, setSelectedVoucher] = useState<VoucherGroup | null>(null);
  const [printingVoucher, setPrintingVoucher] = useState<VoucherGroup | null>(null);
  const [editingMaster, setEditingMaster] = useState<MasterDraft | null>(null);
  const [showDeletedHistory, setShowDeletedHistory] = useState(false);
  const [reviewSubmission, setReviewSubmission] = useState<PartyReturnSubmission | null>(null);
  const [reviewLines, setReviewLines] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState('');
  const [verifiedAmount, setVerifiedAmount] = useState('');
  const [voucherAmount, setVoucherAmount] = useState('');
  const [voucherPhotoUrl, setVoucherPhotoUrl] = useState('');
  const [voucherPhotoName, setVoucherPhotoName] = useState('');
  const [optimizingVoucherPhoto, setOptimizingVoucherPhoto] = useState(false);
  const [selectedVoucherGalleryImage, setSelectedVoucherGalleryImage] = useState<{ url: string; name: string } | null>(null);
  const [paymentDraft, setPaymentDraft] = useState<{ amount: string; voucherNo: string; date: string; reference: string } | null>(null);

  const loadData = useCallback(async () => {
    filterRequestRef.current += 1;
    setHistoryFilters({});
    setError('');
    try {
      const result = await requestJson('/api/accounting/mounting-pcb?limit=50');
      setData({
        items: Array.isArray(result.items) ? result.items : [],
        smdItems: Array.isArray(result.smdItems) ? result.smdItems : [],
        parties: Array.isArray(result.parties) ? result.parties : [],
        transactions: Array.isArray(result.transactions) ? result.transactions : [],
        returnSubmissions: Array.isArray(result.returnSubmissions) ? result.returnSubmissions : [],
        mountingPcbPayables: Array.isArray(result.mountingPcbPayables) ? result.mountingPcbPayables : [],
        mountingPcbPayments: Array.isArray(result.mountingPcbPayments) ? result.mountingPcbPayments : [],
        mountingPcbStockJournals: Array.isArray(result.mountingPcbStockJournals) ? result.mountingPcbStockJournals : [],
        summary: result.mountingPcbSummary,
        pendingReturnSubmissionCount: Number(result.pendingReturnSubmissionCount || 0),
        pagination: result.pagination || {}
      });
    } catch (err: any) {
      setError(err?.message || 'Could not load PCB job-work records.');
    } finally { setLoading(false); }
  }, []);

  const applyHistoryFilters = useCallback(async (filters: Record<string, string>) => {
    setHistoryFilters(filters);
    const requestId = ++filterRequestRef.current;
    const query = new URLSearchParams({ limit: '50' });
    Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
    setLoadingMore(true);
    try {
      const result = await requestJson(`/api/accounting/mounting-pcb?${query.toString()}`);
      if (requestId !== filterRequestRef.current) return;
      setData(current => ({
        ...current,
        transactions: Array.isArray(result.transactions) ? result.transactions : [],
        summary: result.mountingPcbSummary || current.summary,
        pagination: { ...(current.pagination || {}), ...(result.pagination || {}) }
      }));
    } catch (err: any) {
      if (requestId === filterRequestRef.current) setError(err?.message || 'Could not search the PCB ledger.');
    } finally {
      if (requestId === filterRequestRef.current) setLoadingMore(false);
    }
  }, []);

  const loadNextHistoryPage = async () => {
    if (loadingMore) return;
    const pagination = data.pagination || {};
    const query = new URLSearchParams({ limit: '50' });
    Object.entries(historyFilters).forEach(([key, value]) => { if (value) query.set(key, value); });
    const keyByParam: Array<[string, string]> = [
      ['transactionCursor', 'transaction'],
      ['payableCursor', 'payable'],
      ['paymentCursor', 'payment'],
      ['stockJournalCursor', 'stockJournal'],
      ['returnSubmissionCursor', 'returnSubmission']
    ];
    const requested: string[] = [];
    for (const [param, key] of keyByParam) {
      const page = pagination[key];
      if (page?.hasMore && page.nextCursor) {
        query.set(param, page.nextCursor);
        requested.push(key);
      }
    }
    if (!requested.length) return;
    const requestId = filterRequestRef.current;
    setLoadingMore(true);
    try {
      const result = await requestJson(`/api/accounting/mounting-pcb?${query.toString()}`);
      if (requestId !== filterRequestRef.current) return;
      const appendUnique = (current: any[], page: any[]) => {
        const ids = new Set(current.map(row => row.id));
        return [...current, ...page.filter(row => !ids.has(row.id))];
      };
      setData(current => ({
        ...current,
        transactions: appendUnique(current.transactions, result.transactions || []),
        returnSubmissions: appendUnique(current.returnSubmissions, result.returnSubmissions || []),
        mountingPcbPayables: appendUnique(current.mountingPcbPayables, result.mountingPcbPayables || []),
        mountingPcbPayments: appendUnique(current.mountingPcbPayments, result.mountingPcbPayments || []),
        mountingPcbStockJournals: appendUnique(current.mountingPcbStockJournals, result.mountingPcbStockJournals || []),
        pagination: result.pagination || current.pagination
      }));
    } catch (err: any) {
      setError(err?.message || 'Could not load the next PCB history page.');
    } finally {
      if (requestId === filterRequestRef.current) setLoadingMore(false);
    }
  };

  useEffect(() => { void loadData(); }, [loadData]);

  const balances = useMemo(() => data.summary?.bareBalances || summarizeMountingPcbJobWork(data.items, data.parties, data.transactions), [data]);
  const totalPending = balances.reduce((sum, row) => sum + row.pending, 0);
  const totalPendingJobWorkAmount = data.summary?.totalPendingJobWorkAmount ?? data.mountingPcbPayables.filter(payable => payable.status !== 'CANCELLED').reduce((sum, payable) => sum + Math.max(0, Number(payable.amount || 0) - Number(payable.paidAmount || 0)), 0);
  const cancelledVoucherCredit = data.summary?.cancelledVoucherCredit ?? data.mountingPcbPayables.filter(payable => payable.status === 'CANCELLED').reduce((sum, payable) => sum + Math.max(0, Number(payable.creditAmount || payable.paidAmount || 0)), 0);
  const smdBalances = useMemo(() => data.summary?.smdBalances || summarizeMountingPcbSmdStock(data.smdItems, data.parties, data.transactions), [data]);
  const automaticUsage = useMemo(() => data.summary?.automaticUsage || summarizeMountingPcbAutomaticUsage(data.transactions), [data]);
  const totalSmdPending = smdBalances.reduce((sum, row) => sum + row.pending, 0);
  const smdModelsWithPending = new Set(smdBalances.filter(row => row.pending > 0).map(row => row.smdItemId)).size;
  const smdPartiesWithPending = new Set(smdBalances.filter(row => row.pending > 0).map(row => row.partyId)).size;
  const finishLookup = useMemo(() => {
    const map = new Map<string, { bareItemId: string; bareName: string; name: string }>();
    for (const item of data.items) for (const finish of item.finishedItems || []) map.set(finish.id, { bareItemId: item.id, bareName: item.name, name: finish.name });
    return map;
  }, [data.items]);
  const partyLookup = useMemo(() => new Map(data.parties.map(party => [party.id, [party.name, party.phone || party.memberId].filter(Boolean).join(' · ')])), [data.parties]);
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

  const filteredBareOptions = (partyId: string) => data.items.filter(item => balances.some(row => row.partyId === partyId && row.bareItemId === item.id && row.pending > 0));
  const filteredSmdOptions = (partyId: string) => data.smdItems.filter(item => smdBalances.some(row => row.partyId === partyId && row.smdItemId === item.id && row.pending > 0));
  const filteredFinishOptions = (partyId: string) => getAvailableMountingPcbFinishVariants(data.items, partyId, balances, smdBalances).map(finish => ({
    id: finish.finishedItemId, bareItemId: finish.bareItemId, label: finish.name
  }));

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

  const savePayment = async (event: React.FormEvent) => {
    event.preventDefault(); if (!paymentDraft) return;
    await submit('/api/accounting/mounting-pcb/payments/consolidated', { amount: Number(paymentDraft.amount), paymentVoucherNo: paymentDraft.voucherNo, date: paymentDraft.date, reference: paymentDraft.reference }, 'Job-work payment recorded and allocated against pending vouchers.', () => setPaymentDraft(null));
  };

  const beginReview = (submission: PartyReturnSubmission) => {
    setReviewSubmission(submission);
    setReviewNotes('');
    setVerifiedAmount(String(submission.amount || ''));
    setReviewLines(Object.fromEntries(submission.lines.map(line => [line.id, String(line.submittedQuantity)])));
  };
  const reviewPartyReturn = async (action: 'ACCEPT' | 'NEEDS_CORRECTION') => {
    if (!reviewSubmission) return;
    const entered = reviewSubmission.lines.map(line => ({ id: line.id, acceptedQuantity: Number(reviewLines[line.id]) }));
    if (action === 'ACCEPT' && (!Number.isFinite(Number(verifiedAmount)) || Number(verifiedAmount) <= 0)) { setError('Enter the Accounting-verified total voucher amount.'); return; }
    if (action === 'ACCEPT' && reviewSubmission.lines.some(line => String(reviewLines[line.id] ?? '').trim() === '' || !Number.isSafeInteger(Number(reviewLines[line.id])) || Number(reviewLines[line.id]) < 0)) { setError('Enter a non-negative whole-number received quantity for every PCB line. Use zero if none was received.'); return; }
    if (action === 'NEEDS_CORRECTION' && !reviewNotes.trim()) { setError('Add a note explaining what the party needs to correct.'); return; }
    if (action === 'ACCEPT' && reviewSubmission.lines.some(line => Number(reviewLines[line.id]) !== line.submittedQuantity) && !reviewNotes.trim()) { setError('Add an Accounting note when received quantity differs from submitted quantity.'); return; }
    setSaving(true); setError(''); setSuccess('');
    try {
      await requestJson(`/api/accounting/mounting-pcb/party-return-submissions/${encodeURIComponent(reviewSubmission.id)}/review`, {
        method: 'POST', body: JSON.stringify({ action, accountingNotes: reviewNotes, amount: Number(verifiedAmount), lines: entered })
      });
      setReviewSubmission(null);
      await loadData();
      setSuccess(action === 'ACCEPT' ? 'Party return reviewed and accepted quantities added to the inward ledger.' : 'Return sent back to the party with a correction note.');
    } catch (err: any) { setError(err?.message || 'Could not review the party return.'); }
    finally { setSaving(false); }
  };

  const createBare = (event: React.FormEvent) => {
    event.preventDefault();
    void submit('/api/accounting/mounting-pcb/items', { name: bareName, finishedItems: [] }, 'Bare PCB saved. Add its mapped Finish variants below.', () => { setBareName(''); });
  };
  const createSmd = (event: React.FormEvent) => {
    event.preventDefault();
    void submit('/api/accounting/mounting-pcb/smd-items', { name: smdName }, 'SMD model saved.', () => { setSmdName(''); });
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
    if (direction === 'INWARD' && (!Number.isFinite(Number(voucherAmount)) || Number(voucherAmount) <= 0)) { setError('Enter the total Inward voucher amount.'); return; }
    if (!lines.length || lines.some(line => !Number.isSafeInteger(Number(line.quantity)) || Number(line.quantity) <= 0)) {
      setError('Enter a positive whole-number quantity for every line.'); return;
    }
    if (direction === 'OUTWARD' && lines.some(line => line.type === 'SMD_ISSUE' ? !line.smdItemId : !line.bareItemId)) { setError('Select a Bare PCB or SMD model for every outward line.'); return; }
    if (direction === 'INWARD' && lines.some(line => line.type === 'BARE_RETURN' ? !line.bareItemId : line.type === 'SMD_RETURN' ? !line.smdItemId : !line.finishedItemId)) {
      setError('Select a Bare PCB or Finish PCB variant for every inward line.'); return;
    }
    const allowedFinishIds = new Set(filteredFinishOptions(voucherPartyId).map(option => option.id));
    if (direction === 'INWARD' && lines.some(line => line.type === 'FINISHED_RETURN' && !allowedFinishIds.has(line.finishedItemId))) {
      setError('Select a Finish PCB from this party’s pending mapped variants.'); return;
    }
    void submit('/api/accounting/mounting-pcb/transactions', {
      direction, partyId: voucherPartyId, date: voucherDate, notes: voucherNotes,
      ...(direction === 'INWARD' ? { amount: Number(voucherAmount), voucherPhotoUrl: voucherPhotoUrl || undefined, voucherPhotoName: voucherPhotoName || undefined } : {}),
      lines: lines.map(line => ({
        type: direction === 'OUTWARD' ? line.type : line.type,
        bareItemId: line.bareItemId || finishLookup.get(line.finishedItemId)?.bareItemId,
        finishedItemId: line.type === 'FINISHED_RETURN' ? line.finishedItemId : undefined,
        smdItemId: line.smdItemId || undefined,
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
      lines: activeLines.map(line => ({ id: line.id, type: line.type, bareItemId: line.bareItemId, finishedItemId: line.finishedItemId || '', smdItemId: line.smdItemId || '', quantity: String(line.quantity) }))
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
    if (editingVoucher.direction === 'OUTWARD' && editingVoucher.lines.some(line => line.type === 'SMD_ISSUE' ? !line.smdItemId : !line.bareItemId)) {
      setError('Select a Bare PCB model for every outward line.'); return;
    }
    if (editingVoucher.direction === 'INWARD' && editingVoucher.lines.some(line => line.type === 'BARE_RETURN' ? !line.bareItemId : line.type === 'SMD_RETURN' ? !line.smdItemId : !line.finishedItemId)) {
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
        id: line.id, type: line.type,
        bareItemId: line.bareItemId || finishLookup.get(line.finishedItemId)?.bareItemId,
        finishedItemId: line.type === 'FINISHED_RETURN' ? line.finishedItemId : undefined,
        smdItemId: line.smdItemId || undefined,
        quantity: Number(line.quantity)
      }))
    }, 'Voucher updated. Pending balances recalculated.', () => setEditingVoucher(null), 'PUT');
  };
  const deleteVoucher = async (voucher: VoucherGroup) => {
    if (!window.confirm('Delete voucher ' + voucher.voucherNo + '? Its amount will be removed from active payables. Pending stock usage will be cancelled; already posted usage will require stock correction. The voucher will remain in deleted history.')) return;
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
    const url = draft.kind === 'bare'
      ? '/api/accounting/mounting-pcb/items/' + encodeURIComponent(draft.id)
      : '/api/accounting/mounting-pcb/items/' + encodeURIComponent(draft.parentId || '') + '/finished-items/' + encodeURIComponent(draft.id);
    const body = { name: draft.name };
    void submit(url, body, 'Master record updated.', () => setEditingMaster(null), 'PUT');
  };
  const saveSmdMappingEdit = (event: React.FormEvent, item: MountingPcbStockItem, finish: MountingPcbStockItem['finishedItems'][number], oldSmdItemId: string) => {
    event.preventDefault();
    if (!editingSmdMapping || editingSmdMapping.bareItemId !== item.id || editingSmdMapping.finishItemId !== finish.id || editingSmdMapping.oldSmdItemId !== oldSmdItemId) return;
    const draft = editingSmdMapping;
    const mappings = (finish.smdMappings || []).map(mapping => mapping.smdItemId === oldSmdItemId
      ? { smdItemId: draft.smdItemId, quantity: Number(draft.quantity) }
      : mapping);
    void submit('/api/accounting/mounting-pcb/items/' + encodeURIComponent(item.id) + '/finished-items/' + encodeURIComponent(finish.id) + '/smd-mappings', { mappings }, 'SMD mapping updated.', () => setEditingSmdMapping(null), 'PUT');
  };

  const beginCopyMaster = (item: MountingPcbStockItem) => {
    const newBareName = item.name + ' Copy';
    setCopyingMaster(item);
    setCopyBareName(newBareName);
    setCopyVariantNames(Object.fromEntries((item.finishedItems || []).map(finish => [finish.id, finish.name.includes(item.name) ? finish.name.replace(item.name, newBareName) : finish.name])));
  };

  const saveCopyMaster = (event: React.FormEvent) => {
    event.preventDefault();
    if (!copyingMaster) return;
    const variants = (copyingMaster.finishedItems || []).map(finish => ({ sourceFinishId: finish.id, name: String(copyVariantNames[finish.id] || '').trim() }));
    if (!copyBareName.trim() || variants.some(variant => !variant.name)) { setError('Enter a new Bare PCB name and a name for every copied Finish PCB variant.'); return; }
    void submit('/api/accounting/mounting-pcb/items/' + encodeURIComponent(copyingMaster.id) + '/duplicate', { name: copyBareName.trim(), variants }, 'Bare PCB model copied with Finish variants and SMD mappings.', () => {
      setCopyingMaster(null); setCopyBareName(''); setCopyVariantNames({});
    });
  };

  const deleteMaster = async (draft: MasterDraft) => {
    const label = draft.kind === 'bare' ? 'Bare PCB' : 'Finish variant';
    if (!window.confirm('Delete this ' + label + '?')) return;
    const url = draft.kind === 'bare'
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
        direction: tx.type === 'BARE_ISSUE' || tx.type === 'SMD_ISSUE' ? 'OUTWARD' as const : 'INWARD' as const,
        partyId: tx.partyId, date: tx.date, notes: tx.notes || '', lines: []
      };
      group.lines.push(tx);
      if (!group.notes && tx.notes) group.notes = tx.notes;
      grouped.set(tx.voucherId, group);
    }
    return Array.from(grouped.values()).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.lines[0]?.createdAt || '').localeCompare(String(a.lines[0]?.createdAt || '')));
  }, [data.transactions]);
  const visibleVouchers = voucherGroups.filter(voucher => showDeletedHistory || voucher.lines.some(line => !line.deletedAt));
  const selectedVoucherTransaction = selectedVoucher?.lines.find(line => !line.deletedAt) || selectedVoucher?.lines[0];
  const selectedVoucherSubmission = selectedVoucher && selectedVoucherTransaction ? data.returnSubmissions.find(submission =>
    submission.id === selectedVoucherTransaction.sourceSubmissionId ||
    submission.acceptedVoucherId === selectedVoucher.voucherId ||
    submission.acceptedVoucherNo === selectedVoucher.voucherNo
  ) : undefined;
  const selectedVoucherEnteredAmount = selectedVoucherSubmission?.amount ?? selectedVoucherTransaction?.voucherAmount;
  const selectedVoucherAcceptedAmount = selectedVoucherSubmission?.verifiedAmount;
  const selectedVoucherPhotoUrl = selectedVoucherSubmission?.voucherPhotoUrl || selectedVoucherTransaction?.voucherPhotoUrl;
  const selectedVoucherPhotoName = selectedVoucherSubmission?.voucherPhotoName || selectedVoucherTransaction?.voucherPhotoName || 'Voucher photo';
  const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
  const cardClass = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';

  const renderVoucherEntry = (entryDirection: 'OUTWARD' | 'INWARD') => (
    <form onSubmit={saveVoucher} className={cardClass + ' space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Send className="h-5 w-5 text-emerald-700" /><h3 className="font-black text-slate-900">{entryDirection === 'OUTWARD' ? 'New outward challan' : 'New inward receipt'}</h3></div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-900">{entryDirection}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-bold text-slate-900">Party<select required value={voucherPartyId} onChange={e => { setVoucherPartyId(e.target.value); setLines(current => current.map(line => ({ ...line, bareItemId: '', finishedItemId: '', smdItemId: '' }))); }} className={fieldClass + ' mt-1'}><option value="">Select party</option>{data.parties.map(party => <option key={party.id} value={party.id}>{party.name} · {party.phone || party.memberId}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-900">Voucher date<input required type="date" value={voucherDate} onChange={e => setVoucherDate(e.target.value)} className={fieldClass + ' mt-1'} /></label>
        <label className="text-xs font-bold text-slate-900">Reference / notes<input value={voucherNotes} onChange={e => setVoucherNotes(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Optional challan reference" /></label>
      </div>
      <div className="space-y-3">{entryDirection === 'INWARD' && <div className="grid gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 sm:grid-cols-2"><label className="text-xs font-bold text-slate-900">Total voucher amount (₹)<input required type="number" min="0.01" step="0.01" inputMode="decimal" value={voucherAmount} onChange={e => setVoucherAmount(e.target.value)} className={fieldClass + ' mt-1'} /></label><label className="text-xs font-bold text-slate-900">Voucher photo (optional)<input type="file" accept="image/*" onChange={async e => { const file = e.target.files?.[0]; e.currentTarget.value = ''; if (!file) return; setOptimizingVoucherPhoto(true); setError(''); try { const dataUrl = (await compressImageForUpload(file, { preset: 'document' })).dataUrl; const response = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dataUrl, name: `pcb_inward_${Date.now()}_${file.name}` }) }); const result = await response.json().catch(() => ({})); if (!response.ok || !result.url) throw new Error(result.error || 'Upload failed.'); setVoucherPhotoName(file.name); setVoucherPhotoUrl(result.url); } catch (error: any) { setError(error?.message || 'Could not upload voucher photo.'); } finally { setOptimizingVoucherPhoto(false); } }} className={fieldClass + ' mt-1'} />{optimizingVoucherPhoto && <span className="mt-1 block text-xs text-slate-500">Optimizing photo…</span>}{voucherPhotoName && !optimizingVoucherPhoto && <span className="mt-1 block text-xs text-emerald-800">Attached: {voucherPhotoName}</span>}</label></div>}{lines.map((line, index) => (
        <div key={index} className="grid items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_140px_auto]">
          {entryDirection === 'OUTWARD' ? <>
            <label className="text-xs font-bold text-slate-900">Issued item<select value={line.type} onChange={e => setLineValue(index, { type: e.target.value as MountingPcbMovementType, bareItemId: '', smdItemId: '' })} className={fieldClass + ' mt-1'}><option value="BARE_ISSUE">Bare PCB</option><option value="SMD_ISSUE">SMD</option></select></label>
            {line.type === 'SMD_ISSUE'
              ? <label className="text-xs font-bold text-slate-900">SMD model<select required value={line.smdItemId} onChange={e => setLineValue(index, { smdItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select SMD model</option>{data.smdItems.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              : <label className="text-xs font-bold text-slate-900">Bare PCB<select required value={line.bareItemId} onChange={e => setLineValue(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
          </> : <>
            <label className="text-xs font-bold text-slate-900">Received as<select value={line.type} onChange={e => setLineValue(index, { type: e.target.value as MountingPcbMovementType, bareItemId: '', finishedItemId: '', smdItemId: '' })} className={fieldClass + ' mt-1'}><option value="FINISHED_RETURN">Finish PCB variant</option><option value="BARE_RETURN">Bare PCB returned</option><option value="SMD_RETURN">SMD returned</option></select></label>
            {line.type === 'BARE_RETURN' ? (
              <label className="text-xs font-bold text-slate-900">Bare PCB<select required value={line.bareItemId} onChange={e => setLineValue(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{filteredBareOptions(voucherPartyId).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            ) : line.type === 'SMD_RETURN' ? (
              <label className="text-xs font-bold text-slate-900">SMD model<select required value={line.smdItemId} onChange={e => setLineValue(index, { smdItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select SMD model</option>{filteredSmdOptions(voucherPartyId).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            ) : (
              <label className="block text-xs font-bold text-slate-900">Finish PCB<SearchableFinishVariantPicker options={filteredFinishOptions(voucherPartyId)} value={line.finishedItemId} onChange={value => { const option = finishLookup.get(value); setLineValue(index, { finishedItemId: value, bareItemId: option?.bareItemId || '' }); }} /></label>
            )}
          </>}
          <label className="text-xs font-bold text-slate-900">Quantity<input required type="number" min="1" step="1" inputMode="numeric" value={line.quantity} onChange={e => setLineValue(index, { quantity: e.target.value })} className={fieldClass + ' mt-1'} /></label>
          <button type="button" disabled={lines.length === 1} onClick={() => setLines(current => current.filter((_, lineIndex) => lineIndex !== index))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 disabled:opacity-40"><Trash2 className="mr-1 inline h-4 w-4" />Remove</button>
        </div>
      ))}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setLines(current => [...current, newLine(entryDirection)])} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"><Plus className="h-4 w-4" />Add another PCB line</button>
        <button disabled={saving || loading || !data.parties.length || (entryDirection === 'OUTWARD' && !data.items.length)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" />{saving ? 'Saving…' : 'Save ' + (entryDirection === 'OUTWARD' ? 'outward challan' : 'inward receipt')}</button>
      </div>
      {entryDirection === 'INWARD' && <p className="text-xs text-amber-800">Finish variant returns map to their parent Bare PCB. Bare returns are recorded here too. Both reduce this party’s pending quantity.</p>}
    </form>
  );

  const renderVoucherList = (listDirection: 'OUTWARD' | 'INWARD') => {
    const records = visibleVouchers.filter(voucher => voucher.direction === listDirection);
    return <section className={cardClass}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-black text-slate-900">{listDirection === 'OUTWARD' ? 'Outward challans' : 'Inward receipt vouchers'}</h3><p className="text-xs text-slate-600">One row per voucher. Select its voucher number to view all PCB lines.</p></div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-900"><input type="checkbox" checked={showDeletedHistory} onChange={e => setShowDeletedHistory(e.target.checked)} />Show deleted</label>
      </div>
      {loading ? <p className="text-sm text-slate-900">Loading vouchers…</p> : !records.length ? <p className="text-sm text-slate-900">No {listDirection.toLowerCase()} vouchers recorded yet.</p> :
        <div className="overflow-x-auto"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[760px] text-left text-sm">
          <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-900"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Voucher number</th><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Lines</th><th className="py-2 text-right">Quantity by type</th><th className="py-2 pl-3">Actions</th></tr></thead>
          <tbody>{records.map(voucher => {
            const activeLines = voucher.lines.filter(line => !line.deletedAt);
            const quantityGroups = voucher.direction === 'OUTWARD'
              ? [
                  { label: 'Bare PCB', quantity: activeLines.filter(line => line.type === 'BARE_ISSUE').reduce((sum, line) => sum + Number(line.quantity || 0), 0) },
                  { label: 'SMD', quantity: activeLines.filter(line => line.type === 'SMD_ISSUE').reduce((sum, line) => sum + Number(line.quantity || 0), 0) }
                ]
              : [
                  { label: 'Bare PCB returned', quantity: activeLines.filter(line => line.type === 'BARE_RETURN').reduce((sum, line) => sum + Number(line.quantity || 0), 0) },
                  { label: 'Finish PCB', quantity: activeLines.filter(line => line.type === 'FINISHED_RETURN').reduce((sum, line) => sum + Number(line.quantity || 0), 0) },
                  { label: 'SMD returned', quantity: activeLines.filter(line => line.type === 'SMD_RETURN').reduce((sum, line) => sum + Number(line.quantity || 0), 0) }
                ].filter(row => row.quantity > 0);
            return <tr key={voucher.voucherId} className={'border-b border-slate-100 ' + (!activeLines.length ? 'text-slate-900' : '')}>
              <td className="whitespace-nowrap py-2 pr-3">{voucher.date}</td>
              <td className="py-2 pr-3"><button type="button" onClick={() => setSelectedVoucher(voucher)} className="font-bold text-indigo-700 underline decoration-indigo-300 underline-offset-2">{voucher.voucherNo}</button></td>
              <td className="py-2 pr-3">{partyLookup.get(voucher.partyId) || 'Party'}</td>
              <td className="py-2 pr-3">{activeLines.length} movement line(s)</td>
              <td className="py-2 text-right"><div className="flex flex-col items-end gap-1">{quantityGroups.length ? quantityGroups.map(row => <span key={row.label} className="whitespace-nowrap text-xs font-bold">{row.label}: {row.quantity.toLocaleString('en-IN')} pcs</span>) : <span className="text-xs text-slate-500">—</span>}</div></td>
              <td className="whitespace-nowrap py-2 pl-3">{listDirection === 'OUTWARD' && <button type="button" disabled={saving || !activeLines.some(line => line.type === 'BARE_ISSUE' || line.type === 'SMD_ISSUE')} onClick={() => setPrintingVoucher(voucher)} className="mr-2 text-xs font-bold text-emerald-700 disabled:opacity-40"><Printer className="mr-1 inline h-3.5 w-3.5" />Print Slip</button>}<button type="button" disabled={saving || !activeLines.length} onClick={() => openVoucherEditor(voucher)} className="mr-2 text-xs font-bold text-indigo-700 disabled:opacity-40"><Pencil className="mr-1 inline h-3.5 w-3.5" />Edit</button><button type="button" disabled={saving || !activeLines.length} onClick={() => void deleteVoucher(voucher)} className="text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Delete</button></td>
            </tr>;
          })}</tbody>
        </table></div>}
    </section>;
  };

  const renderMasters = () => (
    <section className={cardClass + ' space-y-4'}>
      <div className="flex items-center gap-2"><ClipboardList className="h-5 w-5 text-blue-700" /><h3 className="font-black text-slate-900">Bare PCB, Finish PCB & SMD mapping</h3></div>
      <form onSubmit={createBare} className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="text-xs font-bold text-slate-900">New Bare PCB name<input required value={bareName} onChange={e => setBareName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Example: PCB 102 12V" /></label>
        <button disabled={saving} className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus className="h-4 w-4" />Add Bare PCB</button>
      </form>
      {!data.items.length ? <p className="text-sm text-slate-900">No Bare PCB models added yet.</p> :
        <div className="overflow-hidden rounded-lg border border-slate-200">
          {data.items.map(item => {
            const expanded = expandedBareId === item.id;
            return <article key={item.id} className="border-b border-slate-200 last:border-b-0">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-3">
                <button type="button" onClick={() => setExpandedBareId(expanded ? '' : item.id)} className="text-left font-black text-slate-900">{expanded ? '▾' : '▸'} {item.name}<span className="ml-2 text-xs font-semibold text-slate-900">{(item.finishedItems || []).length} variant(s)</span></button>
                <div className="flex flex-wrap gap-3"><button type="button" onClick={() => beginCopyMaster(item)} className="text-xs font-bold text-emerald-700"><Copy className="mr-1 inline h-3.5 w-3.5" />Copy model</button><button type="button" onClick={() => setEditingMaster({ kind: 'bare', id: item.id, name: item.name })} className="text-xs font-bold text-indigo-700"><Pencil className="mr-1 inline h-3.5 w-3.5" />Edit</button><button type="button" disabled={saving} onClick={() => void deleteMaster({ kind: 'bare', id: item.id, name: item.name })} className="text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Delete</button></div>
              </div>
              {expanded && <div className="space-y-3 p-3">
                <form onSubmit={event => createVariant(event, item.id)} className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <label className="text-xs font-bold text-slate-900">Add another Finish variant<input required value={variantName} onChange={e => setVariantName(e.target.value)} className={fieldClass + ' mt-1'} placeholder="Enter variant name" /></label>
                  <button disabled={saving} className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-300 px-4 py-2 text-sm font-bold text-indigo-800 disabled:opacity-50"><Plus className="h-4 w-4" />Add another</button>
                </form>
                {!item.finishedItems?.length ? <p className="text-sm text-slate-900">No Finish variants linked yet.</p> :
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {item.finishedItems.map(finish => <li key={finish.id} className="space-y-2 px-3 py-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-bold">{finish.name}</span><span className="flex gap-3"><button type="button" onClick={() => setEditingMaster({ kind: 'variant', id: finish.id, parentId: item.id, name: finish.name })} className="text-xs font-bold text-indigo-700"><Pencil className="mr-1 inline h-3.5 w-3.5" />Edit</button><button type="button" disabled={saving} onClick={() => void deleteMaster({ kind: 'variant', id: finish.id, parentId: item.id, name: finish.name })} className="text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Delete</button></span></div>
                      <div className="space-y-1 rounded-lg bg-slate-50 p-2"><p className="text-xs font-bold text-slate-900">SMD mapping</p>{(finish.smdMappings || []).length ? (finish.smdMappings || []).map(mapping => {
                        const isEditing = editingSmdMapping?.bareItemId === item.id && editingSmdMapping.finishItemId === finish.id && editingSmdMapping.oldSmdItemId === mapping.smdItemId;
                        return <div key={mapping.smdItemId} className="flex flex-wrap items-center gap-2 text-xs">
                          {isEditing ? <form onSubmit={event => saveSmdMappingEdit(event, item, finish, mapping.smdItemId)} className="flex w-full flex-wrap items-center gap-2">
                            <select required value={editingSmdMapping.smdItemId} onChange={event => setEditingSmdMapping(current => current ? { ...current, smdItemId: event.target.value } : current)} className="min-w-[180px] flex-1 rounded border bg-white px-2 py-1">{data.smdItems.filter(smd => smd.id === mapping.smdItemId || !(finish.smdMappings || []).some(other => other.smdItemId === smd.id)).map(smd => <option key={smd.id} value={smd.id}>{smd.name}</option>)}</select>
                            <input required type="number" min="1" step="1" value={editingSmdMapping.quantity} onChange={event => setEditingSmdMapping(current => current ? { ...current, quantity: event.target.value } : current)} className="w-24 rounded border bg-white px-2 py-1" aria-label="SMD quantity per Finish PCB" />
                            <button disabled={saving} className="rounded bg-indigo-700 px-2 py-1 font-bold text-white disabled:opacity-50">Save</button>
                            <button type="button" onClick={() => setEditingSmdMapping(null)} className="rounded border px-2 py-1 font-bold">Cancel</button>
                          </form> : <>
                            <span className="font-semibold">{data.smdItems.find(smd => smd.id === mapping.smdItemId)?.name || 'Unknown SMD'} × {mapping.quantity} / PCB</span>
                            <button type="button" onClick={() => setEditingSmdMapping({ bareItemId: item.id, finishItemId: finish.id, oldSmdItemId: mapping.smdItemId, smdItemId: mapping.smdItemId, quantity: String(mapping.quantity) })} className="font-bold text-indigo-700"><Pencil className="mr-1 inline h-3 w-3" />Edit</button>
                          </>}
                        </div>;
                      }) : <p className="text-xs text-slate-600">No SMD mapped.</p>}</div>
                      <form onSubmit={event => { event.preventDefault(); const form = event.currentTarget; const values = new FormData(form); const smdItemId = String(values.get('smdItemId') || ''); const quantity = Number(values.get('quantity')); const mappings = [...(finish.smdMappings || []).filter(row => row.smdItemId !== smdItemId), { smdItemId, quantity }]; void submit('/api/accounting/mounting-pcb/items/' + encodeURIComponent(item.id) + '/finished-items/' + encodeURIComponent(finish.id) + '/smd-mappings', { mappings }, 'SMD mapping saved for ' + finish.name + '.', () => form.reset(), 'PUT'); }} className="grid gap-2 sm:grid-cols-[1fr_120px_auto]">
                        <select name="smdItemId" required className={fieldClass}><option value="">Select SMD model</option>{data.smdItems.map(smd => <option key={smd.id} value={smd.id}>{smd.name}</option>)}</select>
                        <input name="quantity" type="number" min="1" step="1" required placeholder="Qty / PCB" className={fieldClass} />
                        <button disabled={saving || !data.smdItems.length} className="rounded-lg border border-indigo-300 px-3 py-2 text-xs font-bold text-indigo-800 disabled:opacity-40">Add / update SMD</button>
                      </form>
                    </li>)}
                  </ul>}
              </div>}
            </article>;
          })}
        </div>}
      {copyingMaster && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-3" role="dialog" aria-modal="true" aria-labelledby="copy-bare-title">
        <form onSubmit={saveCopyMaster} className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><h3 id="copy-bare-title" className="text-lg font-black">Copy Bare PCB model</h3><p className="text-sm text-slate-600">The copy includes all Finish PCB variants and their SMD model quantities. Edit the copied names before saving.</p></div><button type="button" onClick={() => setCopyingMaster(null)} className="rounded border p-2" aria-label="Close copy dialog"><X className="h-4 w-4" /></button></div>
          <label className="block text-sm font-bold">New Bare PCB name<input required value={copyBareName} onChange={event => { const next = event.target.value; const previous = copyBareName; setCopyBareName(next); setCopyVariantNames(current => Object.fromEntries(Object.entries(current).map(([id, name]) => [id, previous && name.includes(previous) ? name.replace(previous, next) : name]))); }} className={fieldClass + ' mt-1'} /></label>
          <div className="space-y-2">{(copyingMaster.finishedItems || []).map(finish => <label key={finish.id} className="block text-xs font-bold">New Finish PCB variant name<input required value={copyVariantNames[finish.id] || ''} onChange={event => setCopyVariantNames(current => ({ ...current, [finish.id]: event.target.value }))} className={fieldClass + ' mt-1'} /><span className="mt-1 block font-normal text-slate-500">Copied SMD mapping: {(finish.smdMappings || []).map(row => (data.smdItems.find(smd => smd.id === row.smdItemId)?.name || 'SMD') + ' × ' + row.quantity).join(', ') || 'None'}</span></label>)}</div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setCopyingMaster(null)} className="rounded-lg border px-4 py-2 text-sm font-bold">Cancel</button><button disabled={saving} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Copying…' : 'Copy model and mappings'}</button></div>
        </form>
      </div>}
      <div className="space-y-3 rounded-lg border border-indigo-200 bg-indigo-50 p-3">
        <h4 className="font-black text-slate-900">SMD models</h4>
        <form onSubmit={createSmd} className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <label className="text-xs font-bold text-slate-900">New SMD model<input required value={smdName} onChange={event => setSmdName(event.target.value)} className={fieldClass + ' mt-1'} placeholder="Enter SMD model name" /></label>
          <button disabled={saving} className="mt-auto rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Plus className="mr-1 inline h-4 w-4" />Add SMD</button>
        </form>
        {!data.smdItems.length ? <p className="text-xs text-slate-900">No SMD models added yet.</p> : <ul className="divide-y divide-indigo-100 rounded-lg border border-indigo-100 bg-white">{data.smdItems.map(smd => <li key={smd.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"><span className="font-semibold">{smd.name}</span><span className="text-xs text-slate-900">Party balance: {smdBalances.filter(row => row.smdItemId === smd.id).reduce((sum, row) => sum + row.pending, 0)} pending</span></li>)}</ul>}
      </div>
    </section>
  );

  const tabs: { id: TabId; label: string; compactLabel: string }[] = [
    { id: 'OVERVIEW', label: 'Overview', compactLabel: 'Overview' },
    { id: 'OUTWARD', label: 'Outward', compactLabel: 'Outward' },
    { id: 'INWARD', label: 'Inward', compactLabel: 'Inward' },
    { id: 'BARE', label: 'Bare PCB & Variants', compactLabel: 'PCB Setup' }
  ];

  return (
    <div data-mounting-pcb-root="true" className="space-y-4 p-3 sm:p-5 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900">Mounting PCB Records</h2>
          <p className="mt-1 text-sm text-slate-700">Track only PCB issued for job-work and PCB returned by each party. This tracking does not change inventory stock.</p>
          <p className="mt-0.5 text-[11px] font-medium opacity-75">PCB history loaded: {data.transactions.length}/{data.pagination?.transaction?.totalMatches || data.transactions.length} transaction lines</p>
        </div>
        <button type="button" onClick={() => void loadData()} disabled={loading || saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 disabled:opacity-50"><RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')} />Refresh</button>
      </div>
      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      {success && <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{success}</div>}
      <nav className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1" aria-label="Mounting PCB sections">
        {tabs.map(tab => <button key={tab.id} type="button" onClick={() => changeTab(tab.id)} aria-current={activeTab === tab.id ? 'page' : undefined} className={'flex min-w-0 items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[10px] font-extrabold leading-tight transition-colors sm:px-3 sm:text-sm ' + (activeTab === tab.id ? 'border-indigo-700 bg-indigo-700 text-white shadow-sm' : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-200')}><span className="truncate sm:hidden">{tab.compactLabel}</span><span className="hidden truncate sm:inline">{tab.label}</span>{tab.id === 'INWARD' && (data.pendingReturnSubmissionCount ?? data.returnSubmissions.filter(row => row.status === 'SUBMITTED').length) > 0 && <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-black leading-none text-white sm:h-5 sm:min-w-5 sm:px-1.5 sm:text-[10px]">{data.pendingReturnSubmissionCount ?? data.returnSubmissions.filter(row => row.status === 'SUBMITTED').length}</span>}</button>)}
      </nav>

      {editingVoucher && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3" role="presentation">
        <form onSubmit={saveEditedVoucher} className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-3xl space-y-4 overflow-y-auto rounded-xl bg-white p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="edit-pcb-voucher-title">
          <div className="flex items-start justify-between gap-3"><div><h3 id="edit-pcb-voucher-title" className="text-lg font-black text-slate-900">Edit voucher {editingVoucher.voucherNo}</h3><p className="text-xs text-slate-600">Pending balances are revalidated before saving.</p></div><button type="button" onClick={() => setEditingVoucher(null)} className="rounded border px-3 py-1 text-sm font-bold">Close</button></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-bold text-slate-900">Party<select required value={editingVoucher.partyId} onChange={e => setEditingVoucher({ ...editingVoucher, partyId: e.target.value, lines: editingVoucher.lines.map(line => ({ ...line, bareItemId: '', finishedItemId: '' })) })} className={fieldClass + ' mt-1'}>{data.parties.map(party => <option key={party.id} value={party.id}>{party.name} · {party.phone || party.memberId}</option>)}</select></label>
            <label className="text-xs font-bold text-slate-900">Voucher date<input required type="date" value={editingVoucher.date} onChange={e => setEditingVoucher({ ...editingVoucher, date: e.target.value })} className={fieldClass + ' mt-1'} /></label>
            <label className="text-xs font-bold text-slate-900">Reference / notes<input value={editingVoucher.notes} onChange={e => setEditingVoucher({ ...editingVoucher, notes: e.target.value })} className={fieldClass + ' mt-1'} /></label>
          </div>
          <div className="space-y-2">{editingVoucher.lines.map((line, index) => <div key={line.id || index} className="grid items-end gap-2 rounded-lg border bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_120px_auto]">
            {editingVoucher.direction === 'OUTWARD' ? <label className="text-xs font-bold text-slate-900">Bare PCB<select required value={line.bareItemId} onChange={e => setEditingLine(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label> : <>
              <label className="text-xs font-bold text-slate-900">Received as<select value={line.type} onChange={e => setEditingLine(index, { type: e.target.value as 'FINISHED_RETURN' | 'BARE_RETURN', bareItemId: '', finishedItemId: '' })} className={fieldClass + ' mt-1'}><option value="FINISHED_RETURN">Finish PCB variant</option><option value="BARE_RETURN">Bare PCB returned</option></select></label>
              {line.type === 'BARE_RETURN' ? <label className="text-xs font-bold text-slate-900">Bare PCB<select required value={line.bareItemId} onChange={e => setEditingLine(index, { bareItemId: e.target.value })} className={fieldClass + ' mt-1'}><option value="">Select Bare PCB</option>{data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label> : <label className="block text-xs font-bold text-slate-900">Finish PCB<SearchableFinishVariantPicker options={data.items.flatMap(item => (item.finishedItems || []).map(finish => ({ id: finish.id, bareItemId: item.id, label: finish.name })))} value={line.finishedItemId || ''} onChange={value => { const option = finishLookup.get(value); setEditingLine(index, { finishedItemId: value, bareItemId: option?.bareItemId || '' }); }} /></label>}
            </>}
            <label className="text-xs font-bold text-slate-900">Quantity<input required type="number" min="1" step="1" inputMode="numeric" value={line.quantity} onChange={e => setEditingLine(index, { quantity: e.target.value })} className={fieldClass + ' mt-1'} /></label>
            <button type="button" disabled={editingVoucher.lines.length <= 1} onClick={() => setEditingVoucher({ ...editingVoucher, lines: editingVoucher.lines.filter((_, lineIndex) => lineIndex !== index) })} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" />Remove line</button>
          </div>)}</div>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setEditingVoucher({ ...editingVoucher, lines: [...editingVoucher.lines, newLine(editingVoucher.direction)] })} className="rounded-lg border px-3 py-2 text-sm font-bold text-slate-900"><Plus className="mr-1 inline h-4 w-4" />Add line</button><button disabled={saving} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save voucher changes'}</button></div>
        </form>
      </div>}

      {reviewSubmission && <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setReviewSubmission(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="party-return-review-title" className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-3xl space-y-4 overflow-y-auto rounded-xl bg-white p-4 shadow-2xl sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h3 id="party-return-review-title" className="text-lg font-black">Verify party return {reviewSubmission.voucherNo}</h3><p className="text-sm text-slate-600">{partyLookup.get(reviewSubmission.partyId) || 'Party'} · {reviewSubmission.date}</p>{reviewSubmission.notes && <p className="mt-1 text-xs text-slate-500">Party reference: {reviewSubmission.notes}</p>}</div><button type="button" onClick={() => setReviewSubmission(null)} className="rounded border px-3 py-1 text-sm font-bold">Close</button></div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3"><p className="text-sm font-bold">Party voucher amount: ₹{Number(reviewSubmission.amount || 0).toLocaleString('en-IN')}</p>{reviewSubmission.voucherPhotoUrl && <button type="button" onClick={() => setSelectedVoucherGalleryImage({ url: reviewSubmission.voucherPhotoUrl!, name: reviewSubmission.voucherPhotoName || "Voucher photo" })} className="mt-1 inline-block text-left text-sm font-bold text-blue-700 underline">View manual voucher photo{reviewSubmission.voucherPhotoName ? ` · ${reviewSubmission.voucherPhotoName}` : ""}</button>}</div>
          <label className="block text-sm font-bold">Accounting-verified total amount (₹)<input required type="number" min="0.01" step="0.01" value={verifiedAmount} onChange={e => setVerifiedAmount(e.target.value)} className={fieldClass + ' mt-1'} /></label>
          <div className="overflow-x-auto"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[560px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">PCB type / model</th><th className="py-2 pr-3">Party submitted</th><th className="py-2">Actually received</th></tr></thead><tbody>{reviewSubmission.lines.map(line => { const isBareReturn = line.returnType === 'BARE_RETURN'; const isSmdReturn = line.returnType === 'SMD_RETURN'; const label = isSmdReturn ? data.smdItems.find(item => item.id === line.smdItemId)?.name || 'SMD item' || 'SMD' : isBareReturn ? itemLookup.get(line.bareItemId) || 'Bare PCB' : finishLookup.get(line.finishedItemId || '')?.name || line.finishedItemId || 'Finish PCB'; return <tr key={line.id} className="border-b"><td className="py-3 pr-3"><span className="font-semibold">{label}</span><span className="block text-xs text-slate-500">{isBareReturn ? 'Bare PCB' : isSmdReturn ? 'SMD model' : `Finish PCB · ${itemLookup.get(line.bareItemId) || line.bareItemId}`}</span></td><td className="py-3 pr-3 font-bold">{line.submittedQuantity} pcs</td><td className="py-3"><input aria-label={`Actual received quantity for ${label}`} type="number" min="0" step="1" inputMode="numeric" value={reviewLines[line.id] ?? ''} onChange={event => setReviewLines(current => ({ ...current, [line.id]: event.target.value }))} className="w-32 rounded-lg border px-3 py-2" /></td></tr>; })}</tbody></table></div>
          <label className="block text-sm font-semibold">Accounting note<textarea maxLength={1000} value={reviewNotes} onChange={event => setReviewNotes(event.target.value)} rows={3} className="mt-1 w-full rounded-lg border px-3 py-2" placeholder="Required if quantity differs or if returning for correction" /></label>
          <div className="flex flex-wrap justify-end gap-2"><button type="button" disabled={saving} onClick={() => void reviewPartyReturn('NEEDS_CORRECTION')} className="rounded-lg border border-amber-300 px-4 py-2 text-sm font-bold text-amber-900 disabled:opacity-50">Send back for correction</button><button type="button" disabled={saving} onClick={() => void reviewPartyReturn('ACCEPT')} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Accept actual quantity'}</button></div>
        </section>
      </div>}

      {selectedVoucher && <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedVoucher(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="pcb-voucher-detail-title" className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-3xl space-y-4 overflow-y-auto rounded-xl bg-white p-4 shadow-2xl sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h3 id="pcb-voucher-detail-title" className="text-lg font-black text-slate-900">{selectedVoucher.voucherNo}</h3><p className="mt-1 text-sm text-slate-700">{selectedVoucher.date} · {partyLookup.get(selectedVoucher.partyId) || 'Party'} · {selectedVoucher.direction}</p>{selectedVoucher.notes && <p className="mt-1 text-sm text-slate-700">{selectedVoucher.notes}</p>}</div><button type="button" onClick={() => setSelectedVoucher(null)} aria-label="Close voucher details" className="rounded-lg border p-2"><X className="h-4 w-4" /></button></div>
          {selectedVoucher.lines.every(line => Boolean(line.deletedAt)) && <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm font-bold text-rose-900">This voucher is deleted. Its amount and quantities are excluded from active payable and stock totals.</p>}
          {selectedVoucher.direction === 'INWARD' && (selectedVoucherEnteredAmount !== undefined || selectedVoucherPhotoUrl) && <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              {selectedVoucherEnteredAmount !== undefined && <p className="font-semibold text-emerald-950">{selectedVoucherSubmission ? 'Party voucher amount' : 'Inward voucher amount'}: ₹{Number(selectedVoucherEnteredAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
              {selectedVoucherAcceptedAmount !== undefined && <p className="font-semibold text-emerald-950">Accounting accepted amount: ₹{Number(selectedVoucherAcceptedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
            </div>
            {selectedVoucherPhotoUrl && <button type="button" onClick={() => setSelectedVoucherGalleryImage({ url: selectedVoucherPhotoUrl, name: selectedVoucherPhotoName })} className="mt-2 text-left text-sm font-bold text-blue-700 underline">View voucher photo · {selectedVoucherPhotoName}</button>}
          </section>}
          <div className="overflow-x-auto"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[540px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-900"><th className="py-2 pr-3">Movement</th><th className="py-2 pr-3">PCB / SMD item</th><th className="py-2 pr-3">Quantity</th><th className="py-2">Record status</th></tr></thead>
            <tbody>{selectedVoucher.lines.filter(line => line.type !== 'SMD_CONSUMED').map(line => { const itemName = line.type === 'FINISHED_RETURN' && line.finishedItemId ? finishLookup.get(line.finishedItemId)?.name || 'Finish PCB' : line.smdItemId ? data.smdItems.find(item => item.id === line.smdItemId)?.name || 'SMD' : itemLookup.get(line.bareItemId) || 'Bare PCB'; const movement = line.type === 'BARE_ISSUE' ? 'Bare PCB issued' : line.type === 'SMD_ISSUE' ? 'SMD issued' : line.type === 'SMD_RETURN' ? 'SMD returned' : line.type === 'BARE_RETURN' ? 'Bare PCB returned' : 'Finish PCB returned'; return <tr key={line.id} className={'border-b border-slate-100 ' + (line.deletedAt ? 'text-slate-500 line-through' : '')}><td className="py-2 pr-3">{movement}</td><td className="py-2 pr-3">{itemName}</td><td className="py-2 pr-3 font-black">{Number(line.quantity).toLocaleString('en-IN')} pcs</td><td className="py-2">{line.deletedAt ? 'Deleted · ' + (line.deletedByName || 'Accounting') : 'Active'}</td></tr>; })}</tbody>
          </table></div>
          {(() => { const usageRows = automaticUsage.filter(row => row.voucherId === selectedVoucher.voucherId); return usageRows.length ? <section className="rounded-xl border border-violet-200 bg-violet-50 p-3"><h3 className="font-black text-violet-950">Automatic PCB & SMD stock usage</h3><p className="mb-2 text-xs text-violet-900">System-calculated deductions are shown separately from physical return entries.</p><div className="max-h-[45vh] max-w-full overflow-auto overscroll-contain"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b border-violet-200 text-xs uppercase text-violet-900"><th className="whitespace-nowrap py-2 pr-3">Finish PCB</th><th className="py-2 pr-3">Bare PCB used automatically</th><th className="whitespace-nowrap py-2">SMD used automatically</th></tr></thead><tbody>{usageRows.map(row => <tr key={row.finishedItemId + row.bareItemId} className="border-b border-violet-100 last:border-0"><td className="whitespace-nowrap py-2 pr-3">{finishLookup.get(row.finishedItemId)?.name || row.finishedItemId} · Returned: {row.finishedQuantity.toLocaleString('en-IN')} pcs</td><td className="whitespace-nowrap py-2 pr-3">{itemLookup.get(row.bareItemId) || row.bareItemId} × {row.bareQuantity.toLocaleString('en-IN')} pcs</td><td className="whitespace-nowrap py-2"><div className="flex min-w-max items-center gap-4">{row.smdConsumptions.length ? row.smdConsumptions.map(smd => <span key={smd.smdItemId} className="inline-flex whitespace-nowrap">{data.smdItems.find(item => item.id === smd.smdItemId)?.name || smd.smdItemId} × {smd.quantity.toLocaleString('en-IN')} pcs</span>) : '—'}</div></td></tr>)}</tbody></table></div></section> : null; })()}
          <div className="grid gap-2 border-t pt-3 sm:grid-cols-2"><p className="rounded-lg bg-slate-50 p-3 font-black">Total PCB: {selectedVoucher.lines.filter(line => !line.deletedAt && ['BARE_ISSUE', 'BARE_RETURN', 'FINISHED_RETURN'].includes(line.type)).reduce((sum, line) => sum + Number(line.quantity || 0), 0).toLocaleString('en-IN')} pcs</p><p className="rounded-lg bg-slate-50 p-3 font-black">Total SMD: {selectedVoucher.lines.filter(line => !line.deletedAt && ['SMD_ISSUE', 'SMD_RETURN'].includes(line.type)).reduce((sum, line) => sum + Number(line.quantity || 0), 0).toLocaleString('en-IN')} pcs</p></div>
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-600">Created by {selectedVoucher.lines[0]?.createdByName || 'Accounting'} · {selectedVoucher.lines[0]?.createdAt ? new Date(selectedVoucher.lines[0].createdAt).toLocaleString('en-IN') : selectedVoucher.date}</p><div className="flex gap-2"><button type="button" disabled={!selectedVoucher.lines.some(line => !line.deletedAt)} onClick={() => openVoucherEditor(selectedVoucher)} className="rounded-lg border border-indigo-300 px-3 py-2 text-sm font-bold text-indigo-800 disabled:opacity-40"><Pencil className="mr-1 inline h-4 w-4" />Edit</button><button type="button" disabled={!selectedVoucher.lines.some(line => !line.deletedAt)} onClick={() => void deleteVoucher(selectedVoucher)} className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-bold text-rose-800 disabled:opacity-40"><Trash2 className="mr-1 inline h-4 w-4" />Delete</button></div></div>
        </section>
      </div>}
      {editingMaster && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-3" role="presentation">
        <form onSubmit={saveMasterEdit} role="dialog" aria-modal="true" aria-labelledby="pcb-master-edit-title" className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain space-y-4 rounded-xl bg-white p-5 shadow-2xl">
          <div className="flex items-center justify-between"><h3 id="pcb-master-edit-title" className="font-black text-slate-900">Edit {editingMaster.kind === 'bare' ? 'Bare PCB' : 'Finish variant'}</h3><button type="button" onClick={() => setEditingMaster(null)} aria-label="Close" className="rounded border p-1"><X className="h-4 w-4" /></button></div>
          <label className="block text-xs font-bold text-slate-900">Name<input autoFocus required value={editingMaster.name} onChange={e => setEditingMaster({ ...editingMaster, name: e.target.value })} className={fieldClass + ' mt-1'} /></label>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingMaster(null)} className="rounded-lg border px-3 py-2 text-sm font-bold">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save changes</button></div>
        </form>
      </div>}

      {activeTab === 'OVERVIEW' && <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-600">Bare PCB pending</div><div className="mt-1 text-2xl font-black text-slate-900">{totalPending.toLocaleString('en-IN')} pcs</div></div>
          <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-600">SMD pending</div><div className="mt-1 text-2xl font-black text-slate-900">{totalSmdPending.toLocaleString('en-IN')} pcs</div></div>
          <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-600">Bare models pending</div><div className="mt-1 text-2xl font-black text-slate-900">{modelSummaries.length}</div></div>
          <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-600">SMD models pending</div><div className="mt-1 text-2xl font-black text-slate-900">{smdModelsWithPending}</div></div>
          <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-600">Parties with Bare PCB pending</div><div className="mt-1 text-2xl font-black text-slate-900">{partySummaries.length}</div></div>
          <div className={cardClass}><div className="text-xs font-bold uppercase text-slate-600">Parties with SMD pending</div><div className="mt-1 text-2xl font-black text-slate-900">{smdPartiesWithPending}</div></div>
        </div>
{!hideJobWorkPaymentTracking && (
                <section className="w-full rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
          <div>
            <h3 className="font-black text-emerald-950">Job-work amount tracking</h3>
            <p className="mt-1 text-sm font-semibold text-emerald-900">Total pending amount</p>
            <p className="text-2xl font-black text-emerald-950">₹{totalPendingJobWorkAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>{cancelledVoucherCredit > 0 && <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">Cancelled voucher payment credit: ₹{cancelledVoucherCredit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
            <button type="button" disabled={saving || totalPendingJobWorkAmount <= 0} onClick={() => setPaymentDraft(current => current ? null : { amount: '', voucherNo: '', date: today(), reference: '' })} className="mt-3 w-full rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
              {paymentDraft ? 'Cancel' : 'Make Payment'}
            </button>
          </div>
          {paymentDraft && <form onSubmit={savePayment} className="mt-4 grid gap-3 border-t border-emerald-200 pt-4 sm:grid-cols-2">
            <label className="text-xs font-bold text-emerald-950">Payment amount (₹)<input required type="number" min="0.01" max={totalPendingJobWorkAmount} step="0.01" inputMode="decimal" value={paymentDraft.amount} onChange={event => setPaymentDraft({ ...paymentDraft, amount: event.target.value })} className={fieldClass + ' mt-1'} /></label>
            <label className="text-xs font-bold text-emerald-950">Payment voucher number<input required value={paymentDraft.voucherNo} onChange={event => setPaymentDraft({ ...paymentDraft, voucherNo: event.target.value })} className={fieldClass + ' mt-1'} /></label>
            <label className="text-xs font-bold text-emerald-950">Payment date<input required type="date" value={paymentDraft.date} onChange={event => setPaymentDraft({ ...paymentDraft, date: event.target.value })} className={fieldClass + ' mt-1'} /></label>
            <label className="text-xs font-bold text-emerald-950">Reference (optional)<input value={paymentDraft.reference} onChange={event => setPaymentDraft({ ...paymentDraft, reference: event.target.value })} className={fieldClass + ' mt-1'} /></label>
            <button type="submit" disabled={saving} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">{saving ? 'Recording payment…' : 'Record Payment'}</button>
          </form>}
        </section>
        )}
        <section className={cardClass}><h3 className="mb-3 font-black text-slate-900">Bare PCB by party and model</h3>
          {!balances.some(row => row.issued || row.finishedReturned || row.bareReturned) ? <p className="text-sm text-slate-700">No Bare PCB movements are recorded.</p> :
            <div className="overflow-x-auto"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-900"><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Bare PCB model</th><th className="py-2 pr-3">Issued</th><th className="py-2 pr-3">Used in accepted Finish PCB</th><th className="py-2 pr-3">Bare PCB returned</th><th className="py-2 text-right">Balance</th></tr></thead><tbody>{balances.filter(row => row.issued || row.finishedReturned || row.bareReturned).sort((a, b) => (partyLookup.get(a.partyId) || '').localeCompare(partyLookup.get(b.partyId) || '') || (itemLookup.get(a.bareItemId) || '').localeCompare(itemLookup.get(b.bareItemId) || '')).map(row => <tr key={row.partyId + row.bareItemId} className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold">{partyLookup.get(row.partyId) || row.partyId}</td><td className="py-2 pr-3">{itemLookup.get(row.bareItemId) || row.bareItemId}</td><td className="py-2 pr-3">{row.issued.toLocaleString('en-IN')}</td><td className="py-2 pr-3">{row.finishedReturned.toLocaleString('en-IN')}</td><td className="py-2 pr-3">{row.bareReturned.toLocaleString('en-IN')}</td><td className="py-2 text-right font-black text-amber-800">{row.pending.toLocaleString('en-IN')} pcs</td></tr>)}</tbody></table></div>}
        </section>
        <section className={cardClass}><h3 className="mb-3 font-black text-slate-900">SMD by party and model</h3>
          {!smdBalances.some(row => row.issued || row.returned || row.consumed) ? <p className="text-sm text-slate-700">No SMD movements are recorded.</p> :
            <div className="overflow-x-auto"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-900"><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">SMD model</th><th className="py-2 pr-3">Issued</th><th className="py-2 pr-3">Used in accepted Finish PCB</th><th className="py-2 pr-3">SMD returned</th><th className="py-2 text-right">Balance</th></tr></thead><tbody>{smdBalances.filter(row => row.issued || row.returned || row.consumed).sort((a, b) => (partyLookup.get(a.partyId) || '').localeCompare(partyLookup.get(b.partyId) || '') || (data.smdItems.find(item => item.id === a.smdItemId)?.name || '').localeCompare(data.smdItems.find(item => item.id === b.smdItemId)?.name || '')).map(row => <tr key={row.partyId + row.smdItemId} className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold">{partyLookup.get(row.partyId) || row.partyId}</td><td className="py-2 pr-3">{data.smdItems.find(item => item.id === row.smdItemId)?.name || row.smdItemId}</td><td className="py-2 pr-3">{row.issued.toLocaleString('en-IN')}</td><td className="py-2 pr-3">{row.consumed.toLocaleString('en-IN')}</td><td className="py-2 pr-3">{row.returned.toLocaleString('en-IN')}</td><td className="py-2 text-right font-black text-amber-800">{row.pending.toLocaleString('en-IN')} pcs</td></tr>)}</tbody></table></div>}
        </section>
        <MountingPcbLedgerExplorer
          transactions={data.transactions}
          items={data.items}
          smdItems={data.smdItems}
          parties={data.parties}
          showRecentHistory
          summaryBareBalances={data.summary?.bareBalances}
          summarySmdBalances={data.summary?.smdBalances}
          summaryAutomaticUsage={data.summary?.automaticUsage}
          onHistoryFiltersChange={applyHistoryFilters}
          onLoadMore={() => void loadNextHistoryPage()}
          historyHasMore={Boolean(data.pagination?.transaction?.hasMore)}
          historyTotal={data.pagination?.transaction?.totalMatches || data.transactions.length}
          loadingMore={loadingMore}
        />
      </div>}

      {activeTab === 'OUTWARD' && <div className="space-y-4">{renderVoucherEntry('OUTWARD')}{renderVoucherList('OUTWARD')}</div>}
      {activeTab === 'INWARD' && <div className="space-y-4">
        <section className={cardClass}><div className="mb-3 flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-black text-slate-900">Party returns awaiting verification</h3><p className="text-xs text-slate-600">These submitted quantities do not reduce pending PCB until you accept the actual quantity.</p></div><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-900">{data.pendingReturnSubmissionCount ?? data.returnSubmissions.filter(row => row.status === 'SUBMITTED').length} pending</span></div>
          {!data.returnSubmissions.some(row => row.status === 'SUBMITTED') ? <p className="text-sm text-slate-600">No party return vouchers are waiting for verification.</p> : <div className="space-y-2">{data.returnSubmissions.filter(row => row.status === 'SUBMITTED').map(submission => <article key={submission.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3"><div><p className="font-black text-slate-900">{submission.voucherNo} · {partyLookup.get(submission.partyId) || 'Party'}</p><p className="text-xs text-slate-600">{submission.date} · {submission.lines.reduce((sum, line) => sum + Number(line.submittedQuantity || 0), 0).toLocaleString('en-IN')} pcs · {submission.lines.length} line(s)</p>{submission.notes && <p className="text-xs text-slate-500">{submission.notes}</p>}</div><button type="button" disabled={saving} onClick={() => beginReview(submission)} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Open and verify</button></article>)}</div>}
        </section>
        {renderVoucherEntry('INWARD')}{renderVoucherList('INWARD')}
      </div>}

      {activeTab === 'BARE' && renderMasters()}
      {printingVoucher && <ThermalPrintModal
        orders={[]}
        mountingPcbVoucher={{
          voucherNo: printingVoucher.voucherNo,
          date: printingVoucher.date,
          partyName: data.parties.find(party => party.id === printingVoucher.partyId)?.name || 'Party',
          lines: printingVoucher.lines
            .filter(line => !line.deletedAt && (line.type === 'BARE_ISSUE' || line.type === 'SMD_ISSUE'))
            .map(line => ({
              id: line.id,
              itemType: line.type === 'SMD_ISSUE' ? 'SMD' : 'Bare PCB',
              itemName: line.type === 'SMD_ISSUE'
                ? data.smdItems.find(item => item.id === line.smdItemId)?.name || line.smdItemId
                : itemLookup.get(line.bareItemId) || line.bareItemId,
              quantity: Number(line.quantity || 0)
            }))
        }}
        onClose={() => setPrintingVoucher(null)}
      />}
      {selectedVoucherGalleryImage && <ProductGalleryModal product={{ name: selectedVoucherGalleryImage.name, mainImage: selectedVoucherGalleryImage.url, images: [selectedVoucherGalleryImage.url] }} onClose={() => setSelectedVoucherGalleryImage(null)} />}
    </div>
  );
};
