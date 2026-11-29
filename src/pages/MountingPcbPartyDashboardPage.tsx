import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, KeyRound, LogOut, RefreshCw, X } from 'lucide-react';
import { MonthlyReportView, monthLongLabel } from '../components/dashboard/MonthlyReportView';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { compressImageFile } from '../utils/imageCompression';
import { AuthenticatedMediaImage } from '../components/common/AuthenticatedMediaImage';
import { MountingPcbLedgerExplorer } from '../components/dashboard/MountingPcbLedgerExplorer';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { MountingPcbParty, MountingPcbSmdItem, MountingPcbStockItem, MountingPcbTransaction, getAvailableMountingPcbFinishVariants, groupMountingPcbTransactionsByVoucher, summarizeMountingPcbJobWork, summarizeMountingPcbSmdStock } from '../utils/mountingPcbUtils';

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

async function loadPartyDashboard(adminPreviewPartyId?: string): Promise<PartyDashboardData> {
  const isAdminPreview = Boolean(adminPreviewPartyId);
  const token = isAdminPreview ? localStorage.getItem('hoc_admin_token') || '' : localStorage.getItem('hoc_member_token') || '';
  const endpoint = isAdminPreview ? `/api/mounting-pcb/admin-preview/${encodeURIComponent(adminPreviewPartyId!)}` : '/api/mounting-pcb/party-dashboard';
  const response = await fetch(endpoint, {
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

function PartyVoucherMonthReport({ data }: { data: PartyDashboardData }) {
  const byMonth = useMemo(() => {
    const grouped = new Map<string, ReturnType<typeof groupMountingPcbTransactionsByVoucher>>();
    for (const voucher of groupMountingPcbTransactionsByVoucher(data.transactions)) {
      const month = voucher.date.slice(0, 7);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) continue;
      const records = grouped.get(month);
      if (records) records.push(voucher);
      else grouped.set(month, [voucher]);
    }
    return grouped;
  }, [data.transactions]);
  const months = [...byMonth.keys()].sort().reverse().map(month => ({ month, count: byMonth.get(month)!.length }));
  const [month, setMonth] = useState('');
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(50);
  const records = byMonth.get(month) || [];
  return (
    <MonthlyReportView months={months} monthKey={month || months[0]?.month || ''} label="Vouchers"
      onSelect={key => { setMonth(key); setLimit(50); setOpen(true); }}
      open={open} close={() => setOpen(false)} title={month ? `${monthLongLabel(month)} PCB Vouchers` : ''}
      summary={`${records.length.toLocaleString('en-IN')} vouchers · ${Math.min(limit, records.length).toLocaleString('en-IN')} loaded`}
      onMore={records.length > limit ? () => setLimit(current => current + 50) : undefined}
      moreLabel="Load next 50 vouchers">
      <div className="space-y-2">
        {records.slice(0, limit).map(voucher => (
          <article key={voucher.voucherId} data-theme-surface-level="3" className="grid gap-1 rounded-xl border border-slate-200 p-3 text-xs sm:grid-cols-3 sm:items-center">
            <strong>{voucher.voucherNo}</strong>
            <span>{data.party.name}</span>
            <span>{formatDate(voucher.date)}</span>
          </article>
        ))}
      </div>
    </MonthlyReportView>
  );
}

export const MountingPcbPartyDashboardPage: React.FC<{ setCurrentView: (view: string) => void; adminPreviewPartyId?: string }> = ({ setCurrentView, adminPreviewPartyId }) => {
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
  const [openedPartyPhoto, setOpenedPartyPhoto] = useState('');
  const [uploadingVoucherPhoto, setUploadingVoucherPhoto] = useState(false);
  const galleryVoucherInputRef = useRef<HTMLInputElement>(null);
  const cameraVoucherInputRef = useRef<HTMLInputElement>(null);
  const [returnLines, setReturnLines] = useState<ReturnDraftLine[]>([{ returnType: 'FINISHED_RETURN', itemId: '', quantity: '' }]);
  const [editingReturnId, setEditingReturnId] = useState('');
  const [savingReturn, setSavingReturn] = useState(false);
  const [returnError, setReturnError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setData(await loadPartyDashboard(adminPreviewPartyId)); }
    catch (err: any) { setError(err?.message || 'Could not load your PCB job-work records.'); }
    finally { setLoading(false); }
  }, [adminPreviewPartyId]);

  useEffect(() => { void load(); }, [load]);

  const balances = useMemo(() => data ? summarizeMountingPcbJobWork(data.items, [data.party], data.transactions) : [], [data]);
  const smdBalances = useMemo(() => data ? summarizeMountingPcbSmdStock(data.smdItems, [data.party], data.transactions) : [], [data]);
  const availableFinishOptions = useMemo(() => data ? getAvailableMountingPcbFinishVariants(data.items, data.party.id, balances, smdBalances) : [], [data, balances, smdBalances]);
  const recentNotifications = useMemo(() => (data?.notifications || []).filter(notification => {
    const createdAt = Date.parse(notification.createdAt);
    return Number.isFinite(createdAt) && createdAt >= Date.now() - 30 * 24 * 60 * 60 * 1000;
  }), [data?.notifications]);
  const itemNames = useMemo(() => new Map((data?.items || []).map(item => [item.id, item.name])), [data]);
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
          body: JSON.stringify({ dataUrl: (await compressImageFile(file)).dataUrl, thumbnailDataUrl: (await compressImageFile(file, { maxDimension: 320, quality: 0.72, targetMaxBytes: 80 * 1024 })).dataUrl, name: `pcb_return_${Date.now()}_${file.name}` })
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

  return <main id="mounting-pcb-party-dashboard" data-theme-scope="pcbMountingParty" className="min-h-screen px-1.5 py-5 sm:px-6">
    <div className="mx-auto max-w-5xl space-y-5">
      <header data-theme-navigation data-theme-role-header="true" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950 px-5 py-4 text-white shadow">
        <div className="flex min-w-0 items-center gap-3"><div className="flex h-12 w-28 shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-1 shadow-sm"><DynamicBrandLogo type="hoc" className="h-7 w-12 object-contain" variant="compact" showSubtitle={false} /><span className="h-7 w-px bg-black" /><DynamicBrandLogo type="lacto" className="h-7 w-12 object-contain" showSubtitle={false} /></div><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wider text-emerald-300">HOC Light · PCB job-work</p><h1 className="text-xl font-black">{data?.party.name || memberUser?.name || 'Party dashboard'}</h1><p className="text-sm text-slate-300">Login ID: {data?.party.memberId || memberUser?.memberId || memberUser?.mobile || '—'}</p></div></div>
        <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setShowNotifications(true)} aria-label="Notifications" data-theme-button="success-soft" className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold hover:bg-slate-700"><Bell className="h-4 w-4" />Notifications</button><button type="button" onClick={() => setShowPasswordForm(true)} data-theme-button="secondary" className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold hover:bg-slate-700"><KeyRound className="h-4 w-4" />Change password</button><button type="button" onClick={() => { setLoading(true); void load(); }} data-theme-button="primary" className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold hover:bg-slate-700"><RefreshCw className="h-4 w-4" />Refresh</button><button type="button" onClick={() => void handleLogout()} data-theme-button="logout" className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold hover:bg-slate-700"><LogOut className="h-4 w-4" />Sign out</button></div>
      </header>

      {showNotifications && <div data-theme-overlay="true" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 sm:p-5" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setShowNotifications(false); }}>
        <section data-theme-surface-level="2" role="dialog" aria-modal="true" aria-labelledby="party-notifications-title" className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white p-0 shadow-2xl">
          <div data-theme-navigation className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
            <h2 id="party-notifications-title" className="min-w-0 truncate text-base sm:text-lg font-black">HOC notifications</h2>
            <button type="button" data-theme-button="close" onClick={() => setShowNotifications(false)} aria-label="Close notifications" title="Close" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
            <p className="text-xs sm:text-sm text-slate-500">Notifications from the last 30 days.</p>
            {!recentNotifications.length ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No notifications in the last 30 days.</p> : <div className="space-y-3">{recentNotifications.map(notification => <article data-theme-surface-level="3" key={notification.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="font-bold text-slate-900">{notification.title}</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{notification.message}</p><p className="mt-2 text-xs text-slate-500">{new Date(notification.createdAt).toLocaleString('en-IN')}</p></article>)}</div>}
          </div>
        </section>
      </div>}

      {data && <section data-theme-surface-level="2" className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {data.party.photoUrl ? <AuthenticatedMediaImage url={data.party.photoUrl} alt={data.party.name} onClick={displayUrl => setOpenedPartyPhoto(displayUrl)} className="h-16 w-16 cursor-pointer rounded-xl border object-cover" /> : <div className="grid h-16 w-16 place-items-center rounded-xl bg-indigo-50 text-2xl font-black text-indigo-800">{data.party.name.slice(0, 1).toUpperCase()}</div>}
        <div className="min-w-0 flex-1"><h2 className="font-black">{data.party.name}</h2><p className="text-sm text-slate-600">Contact person: {data.party.personName || '—'} · Mobile: {data.party.phone || '—'}</p><p className="mt-1 text-sm text-slate-600">Address: {data.party.address || '—'}</p></div>
        <button type="button" data-theme-button="success" onClick={() => openReturnForm()} className="w-full rounded-lg px-4 py-2 text-sm font-bold sm:w-auto cursor-pointer">Create return voucher</button>
      </section>}

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">{error}</div>}
      {loading && <div data-theme-surface-level="2" className="rounded-xl border p-8 text-center shadow-sm">Loading your PCB ledger…</div>}
      {!loading && data && <>
        <PartyVoucherMonthReport key={data.party.id} data={data} />
        <MountingPcbLedgerExplorer transactions={data.transactions} items={data.items} smdItems={data.smdItems} parties={[data.party]} showSummaryCards showRecentHistory={false} showStatisticsTriggers={false} />
        <section data-theme-surface-level="2" className="rounded-2xl border p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-black">SMD balance by model</h2>
          {!data.smdItems.length ? <p className="mt-2 text-sm text-slate-500">No SMD models have been issued.</p> : <div data-scroll-container="true" className="mt-3 overflow-x-auto rounded-xl border border-slate-200"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[520px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2.5 px-3">SMD model</th><th className="py-2.5 px-3 text-right">Issued</th><th className="py-2.5 px-3 text-right">Used in accepted Finish PCB</th><th className="py-2.5 px-3 text-right">Returned</th><th className="py-2.5 px-3 text-right">Balance</th></tr></thead><tbody>{smdBalances.filter(row => row.issued || row.returned || row.consumed).map(row => <tr key={row.smdItemId} className="border-b last:border-0"><td className="py-2.5 px-3 font-semibold">{data.smdItems.find(item => item.id === row.smdItemId)?.name || row.smdItemId}</td><td className="py-2.5 px-3 text-right">{row.issued}</td><td className="py-2.5 px-3 text-right">{row.consumed}</td><td className="py-2.5 px-3 text-right">{row.returned}</td><td className="py-2.5 px-3 text-right font-black">{row.pending}</td></tr>)}</tbody></table></div>}
        </section>

        <section data-theme-surface-level="2" className="rounded-2xl border p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-black">Bare PCB balance by model</h2>
          <p className="mb-3 text-sm text-slate-500">Bare PCB issue, Finish PCB usage, direct Bare PCB return, and remaining balance are shown separately.</p>
          {!balances.some(row => row.issued || row.finishedReturned || row.bareReturned) ? <p className="rounded-lg bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">No Bare PCB movement is recorded yet.</p> : <div data-scroll-container="true" className="overflow-x-auto rounded-xl border border-slate-200"><table data-theme-surface-level="2" className="pcb-ledger-table w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2.5 px-3">Bare PCB model</th><th className="py-2.5 px-3 text-right">Issued</th><th className="py-2.5 px-3 text-right">Used in accepted Finish PCB</th><th className="py-2.5 px-3 text-right">Bare PCB returned</th><th className="py-2.5 px-3 text-right">Balance</th></tr></thead><tbody>{balances.filter(row => row.issued || row.finishedReturned || row.bareReturned).map(row => <tr key={row.bareItemId} className="border-b last:border-0"><td className="py-3 px-3 font-semibold">{itemNames.get(row.bareItemId) || row.bareItemId}</td><td className="py-3 px-3 text-right">{row.issued.toLocaleString('en-IN')}</td><td className="py-3 px-3 text-right">{row.finishedReturned.toLocaleString('en-IN')}</td><td className="py-3 px-3 text-right">{row.bareReturned.toLocaleString('en-IN')}</td><td className="py-3 px-3 text-right font-black text-amber-800">{row.pending.toLocaleString('en-IN')} pcs</td></tr>)}</tbody></table></div>}
        </section>


        <MountingPcbLedgerExplorer transactions={data.transactions} items={data.items} smdItems={data.smdItems} parties={[data.party]} showRecentHistory showStatisticsTriggers={false} />
      </>}
      {showReturnForm && data && <div data-theme-overlay="true" className="fixed inset-0 z-[55] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setShowReturnForm(false); }}>
        <form data-theme-surface-level="2" onSubmit={saveReturn} role="dialog" aria-modal="true" aria-labelledby="party-return-title" className="my-auto flex max-h-[95vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border p-0 shadow-2xl">
          <div data-theme-navigation className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
            <h2 id="party-return-title" className="min-w-0 truncate text-base sm:text-lg font-black">{editingReturnId ? 'Correct PCB return voucher' : 'Submit PCB return voucher'}</h2>
            <button type="button" data-theme-button="close" onClick={() => setShowReturnForm(false)} aria-label="Close return form" title="Close" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-600">Accounting will confirm the quantity after checking the delivered PCB.</p>
          {returnError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-800">{returnError}</p>}
          <label className="block text-sm font-semibold">Return date<input required type="date" value={returnDate} onChange={event => setReturnDate(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">Full voucher amount (₹)<input required type="number" min="0.01" step="0.01" inputMode="decimal" value={returnAmount} onChange={event => setReturnAmount(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" /></label>
            <div className="block text-sm font-semibold">Manual voucher photo <span className="text-rose-700">(required)</span>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <button type="button" data-theme-button="secondary" disabled={uploadingVoucherPhoto} onClick={() => cameraVoucherInputRef.current?.click()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50">Open camera</button>
                <button type="button" data-theme-button="secondary" disabled={uploadingVoucherPhoto} onClick={() => galleryVoucherInputRef.current?.click()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50">Choose from gallery</button>
              </div>
              <input ref={cameraVoucherInputRef} type="file" accept="image/*" capture="environment" disabled={uploadingVoucherPhoto} onChange={handleVoucherPhotoSelection} className="hidden" />
              <input ref={galleryVoucherInputRef} type="file" accept="image/*" disabled={uploadingVoucherPhoto} onChange={handleVoucherPhotoSelection} className="hidden" />
              {uploadingVoucherPhoto && <span className="mt-1 block text-xs text-slate-500">Optimizing / uploading voucher photo…</span>}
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
          <button type="button" data-theme-button="secondary" onClick={() => setReturnLines(current => [...current, { returnType: 'FINISHED_RETURN', itemId: '', quantity: '' }])} className="rounded-lg border px-3 py-2 text-sm font-bold">+ Add PCB / SMD line</button>
          <label className="block text-sm font-semibold">Delivery reference / notes (optional)<textarea maxLength={500} value={returnNotes} onChange={event => setReturnNotes(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2" rows={2} /></label>
          <div className="flex justify-end gap-2"><button type="button" data-theme-button="cancel" onClick={() => setShowReturnForm(false)} className="rounded-lg border px-4 py-2 font-bold">Cancel</button><button data-theme-button="success" disabled={savingReturn || uploadingVoucherPhoto || !returnVoucherPhotoUrl} className="rounded-lg px-4 py-2 font-bold disabled:opacity-50 cursor-pointer">{savingReturn ? 'Submitting…' : uploadingVoucherPhoto ? 'Optimizing / uploading photo…' : editingReturnId ? 'Resubmit voucher' : 'Submit for verification'}</button></div>
          </div>
        </form>
      </div>}

      {openedPartyPhoto && (
        <div data-theme-overlay="true" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Full-size party photo" onClick={() => setOpenedPartyPhoto('')}>
          <button type="button" data-theme-button="close" onClick={() => setOpenedPartyPhoto('')} className="absolute right-4 top-4 rounded-lg px-3 py-2 text-sm font-bold">Close</button>
          <AuthenticatedMediaImage url={openedPartyPhoto} alt={data?.party.name || 'Party photo'} className="max-h-[90vh] max-w-[92vw] object-contain" />
        </div>
      )}
    </div>
  </main>;
};
