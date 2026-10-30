import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, KeyRound, LogOut, RefreshCw, X } from 'lucide-react';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { MountingPcbParty, MountingPcbSmdItem, MountingPcbStockItem, MountingPcbTransaction, getAvailableMountingPcbFinishVariants, groupMountingPcbTransactionsByVoucher, summarizeMountingPcbAutomaticUsage, summarizeMountingPcbJobWork, summarizeMountingPcbSmdStock } from '../utils/mountingPcbUtils';

type PartyDashboardData = {
  party: MountingPcbParty & { memberId?: string };
  items: MountingPcbStockItem[];
  smdItems: MountingPcbSmdItem[];
  transactions: MountingPcbTransaction[];
  returnSubmissions: PartyReturnSubmission[];
  notifications: { id: string; title: string; message: string; createdAt: string; read: boolean }[];
};
type PartyReturnLine = { id: string; returnType?: 'BARE_RETURN' | 'FINISHED_RETURN' | 'SMD_RETURN'; bareItemId: string; finishedItemId?: string; smdItemId?: string; submittedQuantity: number; acceptedQuantity?: number };
type PartyReturnSubmission = { id: string; voucherNo: string; date: string; notes?: string; amount?: number; voucherPhotoUrl?: string; voucherPhotoName?: string; status: string; lines: PartyReturnLine[]; accountingNotes?: string; acceptedVoucherNo?: string; createdAt: string; reviewedAt?: string };
type ReturnDraftLine = { returnType: 'BARE_RETURN' | 'FINISHED_RETURN' | 'SMD_RETURN'; itemId: string; quantity: string };
type SummaryKind = 'BARE_ISSUED' | 'BARE_PENDING' | 'SMD_ISSUED' | 'SMD_PENDING';

async function loadPartyDashboard(): Promise<PartyDashboardData> {
  const token = localStorage.getItem('hoc_member_token') || '';
  const response = await fetch('/api/mounting-pcb/party-dashboard', {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || 'Could not load your PCB job-work records.');
  return data;
}

const formatDate = (value: string) => {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
const currentDateInput = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };

export const MountingPcbPartyDashboardPage: React.FC<{ setCurrentView: (view: string) => void }> = ({ setCurrentView }) => {
  const { memberUser, logout } = useCustomerAuth();
  const [data, setData] = useState<PartyDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnDate, setReturnDate] = useState(currentDateInput());
  const [returnNotes, setReturnNotes] = useState('');
  const [returnAmount, setReturnAmount] = useState('');
  const [returnVoucherPhotoUrl, setReturnVoucherPhotoUrl] = useState('');
  const [returnVoucherPhotoName, setReturnVoucherPhotoName] = useState('');
  const [uploadingVoucherPhoto, setUploadingVoucherPhoto] = useState(false);
  const galleryVoucherInputRef = useRef<HTMLInputElement>(null);
  const cameraVoucherInputRef = useRef<HTMLInputElement>(null);
  const [returnLines, setReturnLines] = useState<ReturnDraftLine[]>([{ returnType: 'FINISHED_RETURN', itemId: '', quantity: '' }]);
  const [editingReturnId, setEditingReturnId] = useState('');
  const [savingReturn, setSavingReturn] = useState(false);
  const [returnError, setReturnError] = useState('');
  const [summaryKind, setSummaryKind] = useState<SummaryKind | null>(null);
  const [selectedMovementVoucher, setSelectedMovementVoucher] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setData(await loadPartyDashboard()); }
    catch (err: any) { setError(err?.message || 'Could not load your PCB job-work records.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const balances = useMemo(() => data ? summarizeMountingPcbJobWork(data.items, [data.party], data.transactions) : [], [data]);
  const smdBalances = useMemo(() => data ? summarizeMountingPcbSmdStock(data.smdItems, [data.party], data.transactions) : [], [data]);
  const availableFinishOptions = useMemo(() => data ? getAvailableMountingPcbFinishVariants(data.items, data.party.id, balances, smdBalances) : [], [data, balances, smdBalances]);
  const movementVoucherGroups = useMemo(() => groupMountingPcbTransactionsByVoucher(data?.transactions || []), [data?.transactions]);
  const recentNotifications = useMemo(() => (data?.notifications || []).filter(notification => {
    const createdAt = Date.parse(notification.createdAt);
    return Number.isFinite(createdAt) && createdAt >= Date.now() - 30 * 24 * 60 * 60 * 1000;
  }), [data?.notifications]);
  const automaticUsage = useMemo(() => summarizeMountingPcbAutomaticUsage(data?.transactions || []), [data?.transactions]);
  const itemNames = useMemo(() => new Map((data?.items || []).map(item => [item.id, item.name])), [data]);
  const finishNames = useMemo(() => new Map((data?.items || []).flatMap(item => (item.finishedItems || []).map(finish => [finish.id, finish.name] as const))), [data]);
  const bareIssuedTotal = balances.reduce((sum, row) => sum + row.issued, 0);
  const barePendingTotal = balances.reduce((sum, row) => sum + row.pending, 0);
  const smdIssuedTotal = smdBalances.reduce((sum, row) => sum + row.issued, 0);
  const smdPendingTotal = smdBalances.reduce((sum, row) => sum + row.pending, 0);
  const openReturnForm = (submission?: PartyReturnSubmission) => {
    setEditingReturnId(submission?.id || '');
    setReturnDate(submission?.date || currentDateInput());
    setReturnNotes(submission?.notes || '');
    setReturnAmount(submission?.amount ? String(submission.amount) : '');
    setReturnVoucherPhotoUrl(submission?.voucherPhotoUrl || '');
    setReturnVoucherPhotoName(submission?.voucherPhotoName || '');
    setReturnLines(submission?.lines?.map(line => {
      const returnType = line.returnType || 'FINISHED_RETURN';
      return { returnType, itemId: returnType === 'BARE_RETURN' ? line.bareItemId : returnType === 'SMD_RETURN' ? line.smdItemId || '' : line.finishedItemId || '', quantity: String(line.submittedQuantity) };
    }) || [{ returnType: 'FINISHED_RETURN', itemId: '', quantity: '' }]);
    setReturnError('');
    setShowReturnForm(true);
  };

  const handleVoucherPhotoSelection = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setReturnError('Choose an image file for the voucher.'); return; }

    setReturnVoucherPhotoUrl('');
    setReturnVoucherPhotoName('');
    setUploadingVoucherPhoto(true);
    setReturnError('');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const token = localStorage.getItem('hoc_member_token') || '';
        const response = await fetch('/api/mounting-pcb/party-return-photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ dataUrl: reader.result, name: `pcb_return_${Date.now()}_${file.name}` })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.url) throw new Error(result.message || result.error || 'Could not upload voucher photo.');
        setReturnVoucherPhotoUrl(result.url);
        setReturnVoucherPhotoName(file.name);
      } catch (error: any) {
        setReturnError(error?.message || 'Could not upload voucher photo.');
      } finally {
        setUploadingVoucherPhoto(false);
      }
    };
    reader.onerror = () => {
      setReturnError('Could not read voucher photo.');
      setUploadingVoucherPhoto(false);
    };
    reader.readAsDataURL(file);
  };

  const saveReturn = async (event: React.FormEvent) => {
    event.preventDefault();
    setReturnError('');
    const cleanAmount = Number(returnAmount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) { setReturnError('Enter the full voucher amount.'); return; }
    if (!returnVoucherPhotoUrl) { setReturnError('Upload a photo of the manual voucher.'); return; }
    if (!returnLines.length || returnLines.some(line => !line.itemId || !Number.isSafeInteger(Number(line.quantity)) || Number(line.quantity) <= 0)) {
      setReturnError('Choose a Bare PCB model, Finish PCB variant, or SMD model and enter a positive whole-number quantity for every line.'); return;
    }
    setSavingReturn(true);
    try {
      const token = localStorage.getItem('hoc_member_token') || '';
      const response = await fetch(editingReturnId ? `/api/mounting-pcb/party-return-submissions/${encodeURIComponent(editingReturnId)}` : '/api/mounting-pcb/party-return-submissions', {
        method: editingReturnId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ date: returnDate, notes: returnNotes, amount: cleanAmount, voucherPhotoUrl: returnVoucherPhotoUrl, voucherPhotoName: returnVoucherPhotoName, lines: returnLines.map(line => ({ returnType: line.returnType, ...(line.returnType === 'BARE_RETURN' ? { bareItemId: line.itemId } : line.returnType === 'SMD_RETURN' ? { smdItemId: line.itemId } : { finishedItemId: line.itemId }), quantity: Number(line.quantity) })) })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || result.error || 'Could not submit the PCB return.');
      setShowReturnForm(false);
      setEditingReturnId('');
      await load();
    } catch (err: any) { setReturnError(err?.message || 'Could not submit the PCB return.'); }
    finally { setSavingReturn(false); }
  };

  const handleLogout = async () => {
    await logout();
    window.location.hash = '';
    setCurrentView('home');
  };

  return <main id="mounting-pcb-party-dashboard" className="min-h-screen bg-slate-100 px-1.5 py-5 text-slate-900 sm:px-6">
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950 px-5 py-4 text-white shadow">
        <div className="flex min-w-0 items-center gap-3"><div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg bg-white p-1"><DynamicBrandLogo type="hoc" className="h-full w-full" variant="compact" showSubtitle={false} /></div><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wider text-emerald-300">HOC Light · PCB job-work</p><h1 className="text-xl font-black">{data?.party.name || memberUser?.name || 'Party dashboard'}</h1><p className="text-sm text-slate-300">Login ID: {data?.party.memberId || memberUser?.memberId || memberUser?.mobile || '—'}</p></div></div>
        <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setShowNotifications(true)} aria-label="Notifications" className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold hover:bg-slate-700"><Bell className="h-4 w-4" />Notifications</button><button type="button" onClick={() => setShowPasswordForm(true)} className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold hover:bg-slate-700"><KeyRound className="h-4 w-4" />Change password</button><button type="button" onClick={() => { setLoading(true); void load(); }} className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold hover:bg-slate-700"><RefreshCw className="h-4 w-4" />Refresh</button><button type="button" onClick={() => void handleLogout()} className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold hover:bg-slate-700"><LogOut className="h-4 w-4" />Sign out</button></div>
      </header>

      {showNotifications && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 sm:p-5" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setShowNotifications(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="party-notifications-title" className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b p-4 sm:p-5"><div><h2 id="party-notifications-title" className="text-lg font-black">HOC notifications</h2><p className="text-sm text-slate-500">Notifications from the last 30 days.</p></div><button type="button" onClick={() => setShowNotifications(false)} aria-label="Close notifications" className="rounded-lg border p-2 text-slate-700 hover:bg-slate-50"><X className="h-4 w-4" /></button></div>
          <div className="overflow-y-auto p-4 sm:p-5">
            {!recentNotifications.length ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No notifications in the last 30 days.</p> : <div className="space-y-3">{recentNotifications.map(notification => <article key={notification.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="font-bold text-slate-900">{notification.title}</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{notification.message}</p><p className="mt-2 text-xs text-slate-500">{new Date(notification.createdAt).toLocaleString('en-IN')}</p></article>)}</div>}
          </div>
        </section>
      </div>}

      {data && <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {data.party.photoUrl ? <img src={data.party.photoUrl} alt={data.party.name} className="h-16 w-16 rounded-xl border object-cover" /> : <div className="grid h-16 w-16 place-items-center rounded-xl bg-indigo-50 text-2xl font-black text-indigo-800">{data.party.name.slice(0, 1).toUpperCase()}</div>}
        <div className="min-w-0 flex-1"><h2 className="font-black">{data.party.name}</h2><p className="text-sm text-slate-600">Contact person: {data.party.personName || '—'} · Mobile: {data.party.phone || '—'}</p><p className="mt-1 text-sm text-slate-600">Address: {data.party.address || '—'}</p></div>
        <button type="button" onClick={() => openReturnForm()} className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white sm:w-auto">Create return voucher</button>
      </section>}

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">{error}</div>}
      {loading && <div className="rounded-xl bg-white p-8 text-center text-slate-600 shadow-sm">Loading your PCB ledger…</div>}
      {!loading && data && <>
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button type="button" onClick={() => setSummaryKind('BARE_ISSUED')} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm sm:p-4"><span className="text-xs font-bold uppercase text-slate-500">Bare PCB issued</span><span className="mt-1 block text-xl font-black text-blue-800 sm:text-2xl">{bareIssuedTotal.toLocaleString('en-IN')} pcs</span><span className="mt-1 block text-xs text-slate-500">Tap for issue history</span></button>
          <button type="button" onClick={() => setSummaryKind('BARE_PENDING')} className="min-w-0 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left shadow-sm sm:p-4"><span className="text-xs font-bold uppercase text-amber-800">Bare PCB pending</span><span className="mt-1 block text-xl font-black text-amber-900 sm:text-2xl">{barePendingTotal.toLocaleString('en-IN')} pcs</span><span className="mt-1 block text-xs text-amber-800">Tap for model-wise balance</span></button>
          <button type="button" onClick={() => setSummaryKind('SMD_ISSUED')} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm sm:p-4"><span className="text-xs font-bold uppercase text-slate-500">SMD issued</span><span className="mt-1 block text-xl font-black text-blue-800 sm:text-2xl">{smdIssuedTotal.toLocaleString('en-IN')} pcs</span><span className="mt-1 block text-xs text-slate-500">Tap for issue history</span></button>
          <button type="button" onClick={() => setSummaryKind('SMD_PENDING')} className="min-w-0 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left shadow-sm sm:p-4"><span className="text-xs font-bold uppercase text-amber-800">SMD pending</span><span className="mt-1 block text-xl font-black text-amber-900 sm:text-2xl">{smdPendingTotal.toLocaleString('en-IN')} pcs</span><span className="mt-1 block text-xs text-amber-800">Tap for model-wise balance</span></button>
        </section>
        <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-black">SMD balance by model</h2>
          {!data.smdItems.length ? <p className="mt-2 text-sm text-slate-500">No SMD models have been issued.</p> : <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2">SMD model</th><th className="py-2 text-right">Issued</th><th className="py-2 text-right">Used in accepted Finish PCB</th><th className="py-2 text-right">Returned</th><th className="py-2 text-right">Balance</th></tr></thead><tbody>{smdBalances.filter(row => row.issued || row.returned || row.consumed).map(row => <tr key={row.smdItemId} className="border-b last:border-0"><td className="py-2 font-semibold">{data.smdItems.find(item => item.id === row.smdItemId)?.name || row.smdItemId}</td><td className="py-2 text-right">{row.issued}</td><td className="py-2 text-right">{row.consumed}</td><td className="py-2 text-right">{row.returned}</td><td className="py-2 text-right font-black">{row.pending}</td></tr>)}</tbody></table></div>}
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-black">Bare PCB balance by model</h2>
          <p className="mb-3 text-sm text-slate-500">Bare PCB issue, Finish PCB usage, direct Bare PCB return, and remaining balance are shown separately.</p>
          {!balances.some(row => row.issued || row.finishedReturned || row.bareReturned) ? <p className="rounded-lg bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">No Bare PCB movement is recorded yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Bare PCB model</th><th className="py-2 text-right">Issued</th><th className="py-2 text-right">Used in accepted Finish PCB</th><th className="py-2 text-right">Bare PCB returned</th><th className="py-2 text-right">Balance</th></tr></thead><tbody>{balances.filter(row => row.issued || row.finishedReturned || row.bareReturned).map(row => <tr key={row.bareItemId} className="border-b last:border-0"><td className="py-3 pr-3 font-semibold">{itemNames.get(row.bareItemId) || row.bareItemId}</td><td className="py-3 text-right">{row.issued.toLocaleString('en-IN')}</td><td className="py-3 text-right">{row.finishedReturned.toLocaleString('en-IN')}</td><td className="py-3 text-right">{row.bareReturned.toLocaleString('en-IN')}</td><td className="py-3 text-right font-black text-amber-800">{row.pending.toLocaleString('en-IN')} pcs</td></tr>)}</tbody></table></div>}
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-black">PCB & SMD movement history</h2>
          <p className="mb-3 text-sm text-slate-500">One row per voucher. PCB and SMD quantities are shown separately; tap the voucher number for return details.</p>
          {!movementVoucherGroups.length ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No PCB or SMD movement records are available yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Voucher</th><th className="py-2 pr-3">Movement</th><th className="py-2 text-right">Total PCB</th><th className="py-2 text-right">Total SMD</th></tr></thead><tbody>{movementVoucherGroups.map(voucher => {
            const activeLines = voucher.lines.filter(line => !line.deletedAt);
            const hasIssue = activeLines.some(line => line.type === 'BARE_ISSUE' || line.type === 'SMD_ISSUE');
            const pcbQuantity = activeLines.filter(line => ['BARE_ISSUE', 'BARE_RETURN', 'FINISHED_RETURN'].includes(line.type)).reduce((sum, line) => sum + Number(line.quantity || 0), 0);
            const smdQuantity = activeLines.filter(line => line.type === 'SMD_ISSUE' || line.type === 'SMD_RETURN').reduce((sum, line) => sum + Number(line.quantity || 0), 0);
            return <tr key={voucher.voucherId} className="border-b last:border-0"><td className="py-3 pr-3 whitespace-nowrap">{formatDate(voucher.date)}</td><td className="py-3 pr-3"><button type="button" onClick={() => setSelectedMovementVoucher(voucher.voucherNo)} className="font-semibold text-indigo-700 underline underline-offset-2">{voucher.voucherNo}</button></td><td className="py-3 pr-3"><span className={'rounded-full px-2 py-1 text-xs font-bold ' + (hasIssue ? 'bg-blue-50 text-blue-800' : 'bg-emerald-50 text-emerald-800')}>{hasIssue ? 'Inward / received' : 'Outward / returned'}</span></td><td className="py-3 text-right font-black">{pcbQuantity.toLocaleString('en-IN')} pcs</td><td className="py-3 text-right font-black">{smdQuantity.toLocaleString('en-IN')} pcs</td></tr>;
          })}</tbody></table></div>}
        </section>
      </>}
      {summaryKind && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSummaryKind(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="party-summary-title" className="my-auto max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3"><div><h2 id="party-summary-title" className="text-lg font-black">{summaryKind === 'BARE_ISSUED' ? 'Bare PCB issue history' : summaryKind === 'BARE_PENDING' ? 'Bare PCB pending by model' : summaryKind === 'SMD_ISSUED' ? 'SMD issue history' : 'SMD pending by model'}</h2><p className="text-sm text-slate-500">{summaryKind.endsWith('ISSUED') ? 'Issue date, voucher, model, and quantity.' : 'Model-wise issued, used, returned, and pending quantities.'}</p></div><button type="button" onClick={() => setSummaryKind(null)} aria-label="Close details" className="rounded-lg border px-3 py-1.5 text-sm font-bold">Close</button></div>
          <div className="overflow-x-auto">
            {(summaryKind === 'BARE_ISSUED' || summaryKind === 'SMD_ISSUED') ? (() => { const smd = summaryKind === 'SMD_ISSUED'; const rows = data.transactions.filter(tx => tx.type === (smd ? 'SMD_ISSUE' : 'BARE_ISSUE')).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt))); return rows.length ? <table className="w-full min-w-[560px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Voucher</th><th className="py-2 pr-3">{smd ? 'SMD model' : 'Bare PCB model'}</th><th className="py-2 text-right">Quantity</th></tr></thead><tbody>{rows.map(tx => <tr key={tx.id} className="border-b last:border-0"><td className="py-2 pr-3 whitespace-nowrap">{formatDate(tx.date)}</td><td className="py-2 pr-3">{tx.voucherNo}</td><td className="py-2 pr-3">{smd ? data.smdItems.find(item => item.id === tx.smdItemId)?.name || 'SMD' : itemNames.get(tx.bareItemId) || tx.bareItemId}</td><td className="py-2 text-right font-bold">{Number(tx.quantity).toLocaleString('en-IN')} pcs</td></tr>)}</tbody></table> : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No issue records found.</p>; })() : summaryKind === 'BARE_PENDING' ? (balances.filter(row => row.pending > 0).length ? <table className="w-full min-w-[580px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Bare PCB model</th><th className="py-2 pr-3 text-right">Issued</th><th className="py-2 pr-3 text-right">Used / returned</th><th className="py-2 text-right">Pending</th></tr></thead><tbody>{balances.filter(row => row.pending > 0).map(row => <tr key={row.bareItemId} className="border-b last:border-0"><td className="py-2 pr-3 font-semibold">{itemNames.get(row.bareItemId) || row.bareItemId}</td><td className="py-2 pr-3 text-right">{row.issued.toLocaleString('en-IN')}</td><td className="py-2 pr-3 text-right">{(row.finishedReturned + row.bareReturned).toLocaleString('en-IN')}</td><td className="py-2 text-right font-black text-amber-900">{row.pending.toLocaleString('en-IN')} pcs</td></tr>)}</tbody></table> : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No Bare PCB balance is pending.</p>) : (smdBalances.filter(row => row.pending > 0).length ? <table className="w-full min-w-[600px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">SMD model</th><th className="py-2 pr-3 text-right">Issued</th><th className="py-2 pr-3 text-right">Used in Finish PCB</th><th className="py-2 pr-3 text-right">Returned</th><th className="py-2 text-right">Pending</th></tr></thead><tbody>{smdBalances.filter(row => row.pending > 0).map(row => <tr key={row.smdItemId} className="border-b last:border-0"><td className="py-2 pr-3 font-semibold">{data.smdItems.find(item => item.id === row.smdItemId)?.name || row.smdItemId}</td><td className="py-2 pr-3 text-right">{row.issued.toLocaleString('en-IN')}</td><td className="py-2 pr-3 text-right">{row.consumed.toLocaleString('en-IN')}</td><td className="py-2 pr-3 text-right">{row.returned.toLocaleString('en-IN')}</td><td className="py-2 text-right font-black text-amber-900">{row.pending.toLocaleString('en-IN')} pcs</td></tr>)}</tbody></table> : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No SMD balance is pending.</p>)}
          </div>
        </section>
      </div>}
      {selectedMovementVoucher && <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedMovementVoucher(''); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="movement-voucher-title" className="my-auto max-h-[92vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3"><div><h2 id="movement-voucher-title" className="text-lg font-black">{selectedMovementVoucher}</h2><p className="text-sm text-slate-500">Physical PCB and SMD entries submitted or returned on this voucher.</p></div><button type="button" onClick={() => setSelectedMovementVoucher('')} aria-label="Close voucher details" className="rounded-lg border px-3 py-1.5 text-sm font-bold">Close</button></div>
          {(() => { const voucherLines = data.transactions.filter(tx => tx.voucherNo === selectedMovementVoucher && !tx.deletedAt && tx.type !== 'SMD_CONSUMED'); return voucherLines.length ? <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Movement</th><th className="py-2 pr-3">PCB / SMD model</th><th className="py-2 text-right">Quantity</th></tr></thead><tbody>{voucherLines.map(tx => { const smd = tx.type === 'SMD_ISSUE' || tx.type === 'SMD_RETURN'; const model = smd ? data.smdItems.find(item => item.id === tx.smdItemId)?.name || 'SMD' : tx.type === 'FINISHED_RETURN' && tx.finishedItemId ? finishNames.get(tx.finishedItemId) || 'Finish PCB' : itemNames.get(tx.bareItemId) || tx.bareItemId; const movement = tx.type === 'BARE_ISSUE' ? 'Bare PCB issued' : tx.type === 'SMD_ISSUE' ? 'SMD issued' : tx.type === 'BARE_RETURN' ? 'Bare PCB returned' : tx.type === 'SMD_RETURN' ? 'SMD returned' : 'Finish PCB returned'; return <tr key={tx.id} className="border-b last:border-0"><td className="py-2 pr-3 whitespace-nowrap">{formatDate(tx.date)}</td><td className="py-2 pr-3">{movement}</td><td className="py-2 pr-3">{model}</td><td className="py-2 text-right font-black">{Number(tx.quantity).toLocaleString('en-IN')} pcs</td></tr>; })}</tbody></table></div> : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No physical return or issue lines are recorded for this voucher.</p>; })()}
          {(() => { const usageRows = automaticUsage.filter(row => row.voucherNo === selectedMovementVoucher); return usageRows.length ? <section className="rounded-xl border border-violet-200 bg-violet-50 p-3"><h3 className="font-black text-violet-950">Automatic stock usage</h3><p className="mb-2 text-xs text-violet-900">System-calculated stock deductions are separated from the physical return lines above.</p><div className="max-w-full touch-pan-x overflow-x-auto overscroll-x-contain"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b border-violet-200 text-xs uppercase text-violet-900"><th className="whitespace-nowrap py-2 pr-3">Finish PCB</th><th className="py-2 pr-3">Bare PCB used</th><th className="whitespace-nowrap py-2">SMD used</th></tr></thead><tbody>{usageRows.map(row => <tr key={row.finishedItemId + row.bareItemId} className="border-b border-violet-100 last:border-0"><td className="whitespace-nowrap py-2 pr-3">{finishNames.get(row.finishedItemId) || row.finishedItemId} · Returned: {row.finishedQuantity.toLocaleString('en-IN')} pcs</td><td className="whitespace-nowrap py-2 pr-3">{itemNames.get(row.bareItemId) || row.bareItemId} × {row.bareQuantity.toLocaleString('en-IN')} pcs</td><td className="whitespace-nowrap py-2"><div className="flex min-w-max items-center gap-4">{row.smdConsumptions.length ? row.smdConsumptions.map(smd => <span key={smd.smdItemId} className="inline-flex whitespace-nowrap">{data.smdItems.find(item => item.id === smd.smdItemId)?.name || smd.smdItemId} × {smd.quantity.toLocaleString('en-IN')} pcs</span>) : '—'}</div></td></tr>)}</tbody></table></div></section> : null; })()}
        </section>
      </div>}
      {showPasswordForm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3">
        <form onSubmit={async event => {
          event.preventDefault();
          setPasswordError(''); setPasswordMessage('');
          if (newPassword.length < 6 || newPassword.length > 100) { setPasswordError('Password must be between 6 and 100 characters.'); return; }
          if (newPassword !== confirmPassword) { setPasswordError('The passwords do not match.'); return; }
          setSavingPassword(true);
          try {
            const token = localStorage.getItem('hoc_member_token') || '';
            const response = await fetch('/api/mounting-pcb/party/change-password', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
              body: JSON.stringify({ newPassword })
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || result.error || 'Could not update the password.');
            setNewPassword(''); setConfirmPassword('');
            setPasswordMessage('Password updated. Accounting can now view the current password.');
          } catch (err: any) { setPasswordError(err?.message || 'Could not update the password.'); }
          finally { setSavingPassword(false); }
        }} role="dialog" aria-modal="true" aria-labelledby="party-password-title" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><h2 id="party-password-title" className="text-lg font-black">Change portal password</h2><p className="text-sm text-slate-600">Only Accounting can view or reset this password for you.</p></div><button type="button" onClick={() => { setShowPasswordForm(false); setPasswordError(''); setPasswordMessage(''); }} className="rounded border p-1" aria-label="Close"><span aria-hidden="true">×</span></button></div>
          {passwordMessage && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{passwordMessage}</p>}
          {passwordError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-800">{passwordError}</p>}
          <label className="block text-sm font-semibold">New password<input required minLength={6} maxLength={100} type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="block text-sm font-semibold">Confirm new password<input required minLength={6} maxLength={100} type="password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowPasswordForm(false)} className="rounded-lg border px-4 py-2 font-bold">Close</button><button disabled={savingPassword} className="rounded-lg bg-emerald-700 px-4 py-2 font-bold text-white disabled:opacity-50">{savingPassword ? 'Saving…' : 'Save password'}</button></div>
        </form>
      </div>}

      {showReturnForm && data && <div className="fixed inset-0 z-[55] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setShowReturnForm(false); }}>
        <form onSubmit={saveReturn} role="dialog" aria-modal="true" aria-labelledby="party-return-title" className="my-auto max-h-[95vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><h2 id="party-return-title" className="text-lg font-black">{editingReturnId ? 'Correct PCB return voucher' : 'Submit PCB return voucher'}</h2><p className="text-sm text-slate-600">Accounting will confirm the quantity after checking the delivered PCB.</p></div><button type="button" onClick={() => setShowReturnForm(false)} className="rounded border px-3 py-1">Close</button></div>
          {returnError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-800">{returnError}</p>}
          <label className="block text-sm font-semibold">Return date<input required type="date" value={returnDate} onChange={event => setReturnDate(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">Full voucher amount (₹)<input required type="number" min="0.01" step="0.01" inputMode="decimal" value={returnAmount} onChange={event => setReturnAmount(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
            <div className="block text-sm font-semibold">Manual voucher photo <span className="text-rose-700">(required)</span>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <button type="button" disabled={uploadingVoucherPhoto} onClick={() => cameraVoucherInputRef.current?.click()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50">Open camera</button>
                <button type="button" disabled={uploadingVoucherPhoto} onClick={() => galleryVoucherInputRef.current?.click()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50">Choose from gallery</button>
              </div>
              <input ref={cameraVoucherInputRef} type="file" accept="image/*" capture="environment" disabled={uploadingVoucherPhoto} onChange={handleVoucherPhotoSelection} className="hidden" />
              <input ref={galleryVoucherInputRef} type="file" accept="image/*" disabled={uploadingVoucherPhoto} onChange={handleVoucherPhotoSelection} className="hidden" />
              {uploadingVoucherPhoto && <span className="mt-1 block text-xs text-slate-500">Uploading voucher photo…</span>}
              {returnVoucherPhotoUrl && returnVoucherPhotoName && !uploadingVoucherPhoto && <span className="mt-1 block text-xs text-emerald-700">Attached: {returnVoucherPhotoName}</span>}
              {!returnVoucherPhotoUrl && !uploadingVoucherPhoto && <span className="mt-1 block text-xs text-slate-500">Choose an image from your gallery or take a photo.</span>}
            </div>
          </div>
          <div className="space-y-2">{returnLines.map((line, index) => <div key={index} className="grid gap-2 rounded-xl border bg-slate-50 p-3 sm:grid-cols-[150px_1fr_140px_auto]">
            <label className="text-xs font-bold">Return type<select value={line.returnType} onChange={event => setReturnLines(current => current.map((entry, i) => i === index ? { ...entry, returnType: event.target.value as ReturnDraftLine['returnType'], itemId: '' } : entry))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm"><option value="FINISHED_RETURN">Finish PCB</option><option value="BARE_RETURN">Bare PCB</option><option value="SMD_RETURN">SMD</option></select></label>
            <label className="text-xs font-bold">{line.returnType === 'BARE_RETURN' ? 'Bare PCB model' : line.returnType === 'SMD_RETURN' ? 'SMD model' : 'Finish PCB variant'}<select required value={line.itemId} onChange={event => setReturnLines(current => current.map((entry, i) => i === index ? { ...entry, itemId: event.target.value } : entry))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm"><option value="">{line.returnType === 'BARE_RETURN' ? 'Select Bare PCB' : line.returnType === 'SMD_RETURN' ? 'Select SMD model' : 'Select Finish PCB'}</option>{line.returnType === 'BARE_RETURN'
              ? data.items.filter(item => balances.some(row => row.bareItemId === item.id && row.pending > 0)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)
              : line.returnType === 'SMD_RETURN' ? summarizeMountingPcbSmdStock(data.smdItems, [data.party], data.transactions).filter(row => row.pending > 0).map(row => <option key={row.smdItemId} value={row.smdItemId}>{data.smdItems.find(item => item.id === row.smdItemId)?.name || row.smdItemId}</option>)
              : availableFinishOptions.map(finish => <option key={finish.finishedItemId} value={finish.finishedItemId}>{finish.name}</option>)}</select></label>
            <label className="text-xs font-bold">Quantity<input required type="number" min="1" step="1" inputMode="numeric" value={line.quantity} onChange={event => setReturnLines(current => current.map((entry, i) => i === index ? { ...entry, quantity: event.target.value } : entry))} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>
            <button type="button" disabled={returnLines.length <= 1} onClick={() => setReturnLines(current => current.filter((_, i) => i !== index))} className="self-end rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-40">Remove</button>
          </div>)}</div>
          <button type="button" onClick={() => setReturnLines(current => [...current, { returnType: 'FINISHED_RETURN', itemId: '', quantity: '' }])} className="rounded-lg border px-3 py-2 text-sm font-bold">+ Add PCB / SMD line</button>
          <label className="block text-sm font-semibold">Delivery reference / notes (optional)<textarea maxLength={500} value={returnNotes} onChange={event => setReturnNotes(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" rows={2} /></label>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowReturnForm(false)} className="rounded-lg border px-4 py-2 font-bold">Cancel</button><button disabled={savingReturn || uploadingVoucherPhoto || !returnVoucherPhotoUrl} className="rounded-lg bg-emerald-700 px-4 py-2 font-bold text-white disabled:opacity-50">{savingReturn ? 'Submitting…' : uploadingVoucherPhoto ? 'Uploading photo…' : editingReturnId ? 'Resubmit voucher' : 'Submit for verification'}</button></div>
        </form>
      </div>}

    </div>
  </main>;
};
