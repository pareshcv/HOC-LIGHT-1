import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LogOut, PackageCheck, RefreshCw } from 'lucide-react';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { MountingPcbParty, MountingPcbStockItem, MountingPcbTransaction, summarizeMountingPcbJobWork } from '../utils/mountingPcbUtils';

type PartyDashboardData = {
  party: MountingPcbParty & { memberId?: string };
  items: MountingPcbStockItem[];
  transactions: MountingPcbTransaction[];
};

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

export const MountingPcbPartyDashboardPage: React.FC<{ setCurrentView: (view: string) => void }> = ({ setCurrentView }) => {
  const { memberUser, logout } = useCustomerAuth();
  const [data, setData] = useState<PartyDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setData(await loadPartyDashboard()); }
    catch (err: any) { setError(err?.message || 'Could not load your PCB job-work records.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const balances = useMemo(() => data ? summarizeMountingPcbJobWork(data.items, [data.party], data.transactions).filter(row => row.pending > 0) : [], [data]);
  const itemNames = useMemo(() => new Map((data?.items || []).map(item => [item.id, item.name])), [data]);
  const finishNames = useMemo(() => new Map((data?.items || []).flatMap(item => (item.finishedItems || []).map(finish => [finish.id, finish.name] as const))), [data]);
  const totals = useMemo(() => (data?.transactions || []).reduce((sum, tx) => {
    if (tx.type === 'BARE_ISSUE') sum.outward += Number(tx.quantity) || 0;
    else sum.inward += Number(tx.quantity) || 0;
    return sum;
  }, { outward: 0, inward: 0 }), [data]);

  const handleLogout = async () => {
    await logout();
    window.location.hash = '';
    setCurrentView('home');
  };

  return <main className="min-h-screen bg-slate-100 px-3 py-5 text-slate-900 sm:px-6">
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950 px-5 py-4 text-white shadow">
        <div className="flex items-center gap-3"><span className="rounded-xl bg-emerald-500/20 p-2 text-emerald-300"><PackageCheck className="h-6 w-6" /></span><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-300">PCB job-work portal</p><h1 className="text-xl font-black">{data?.party.name || memberUser?.name || 'Party dashboard'}</h1><p className="text-sm text-slate-300">Login ID: {data?.party.memberId || memberUser?.memberId || memberUser?.mobile || '—'}</p></div></div>
        <div className="flex gap-2"><button type="button" onClick={() => { setLoading(true); void load(); }} className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold hover:bg-slate-700"><RefreshCw className="h-4 w-4" />Refresh</button><button type="button" onClick={() => void handleLogout()} className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold hover:bg-slate-700"><LogOut className="h-4 w-4" />Sign out</button></div>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">{error}</div>}
      {loading && <div className="rounded-xl bg-white p-8 text-center text-slate-600 shadow-sm">Loading your PCB ledger…</div>}
      {!loading && data && <>
        <section className="grid gap-3 sm:grid-cols-3">
          <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-bold uppercase text-slate-500">PCB issued to you</p><p className="mt-1 text-2xl font-black text-blue-800">{totals.outward.toLocaleString('en-IN')} pcs</p></article>
          <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-bold uppercase text-slate-500">PCB returned by you</p><p className="mt-1 text-2xl font-black text-emerald-700">{totals.inward.toLocaleString('en-IN')} pcs</p></article>
          <article className="rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm"><p className="text-xs font-bold uppercase text-amber-800">PCB still pending</p><p className="mt-1 text-2xl font-black text-amber-900">{balances.reduce((sum, row) => sum + row.pending, 0).toLocaleString('en-IN')} pcs</p></article>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-black">Pending PCB by model</h2>
          <p className="mb-3 text-sm text-slate-500">These are the Bare PCB models that are still with your job-work party.</p>
          {balances.length === 0 ? <p className="rounded-lg bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">No PCB is currently pending.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[440px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Bare PCB model</th><th className="py-2 text-right">Pending pieces</th></tr></thead><tbody>{balances.map(row => <tr key={row.bareItemId} className="border-b last:border-0"><td className="py-3 pr-3 font-semibold">{itemNames.get(row.bareItemId) || row.bareItemId}</td><td className="py-3 text-right font-black text-amber-800">{row.pending.toLocaleString('en-IN')} pcs</td></tr>)}</tbody></table></div>}
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-lg font-black">PCB movement history</h2>
          <p className="mb-3 text-sm text-slate-500">Date-wise inward and outward entries recorded by Accounting.</p>
          {!data.transactions.length ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No PCB movement records are available yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Voucher</th><th className="py-2 pr-3">Movement</th><th className="py-2 pr-3">PCB model</th><th className="py-2 text-right">Quantity</th></tr></thead><tbody>{data.transactions.map(tx => {
            const isOutward = tx.type === 'BARE_ISSUE';
            const model = tx.type === 'FINISHED_RETURN' && tx.finishedItemId ? finishNames.get(tx.finishedItemId) : itemNames.get(tx.bareItemId);
            return <tr key={tx.id} className="border-b last:border-0"><td className="py-3 pr-3 whitespace-nowrap">{formatDate(tx.date)}</td><td className="py-3 pr-3 font-semibold">{tx.voucherNo}</td><td className="py-3 pr-3"><span className={`rounded-full px-2 py-1 text-xs font-bold ${isOutward ? 'bg-blue-50 text-blue-800' : 'bg-emerald-50 text-emerald-800'}`}>{isOutward ? 'Outward / issued' : 'Inward / returned'}</span></td><td className="py-3 pr-3">{model || tx.bareItemId}</td><td className="py-3 text-right font-black">{Number(tx.quantity).toLocaleString('en-IN')} pcs</td></tr>;
          })}</tbody></table></div>}
        </section>
      </>}
    </div>
  </main>;
};
