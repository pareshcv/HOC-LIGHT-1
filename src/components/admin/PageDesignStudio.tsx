import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Boxes, Factory, FileText, Globe2, Layers, Package, Users, Wrench } from 'lucide-react';

type DashboardIdentity = Record<string, any> & { id: string; role?: string; name?: string; fullName?: string; shopName?: string; mobile?: string };
const publicPages = [
  { view: 'home', label: 'Public Home Page', icon: Globe2 },
  { view: 'products', label: 'Product Catalogue', icon: Package },
  { view: 'categories', label: 'Categories', icon: Layers },
  { view: 'about', label: 'About Us', icon: FileText },
  { view: 'contact', label: 'Contact & Factory', icon: FileText },
  { view: 'privacy', label: 'Privacy Policy', icon: FileText },
  { view: 'terms', label: 'Terms & Conditions', icon: FileText }
];
const fixedDashboards = [
  { view: 'factory-manager', label: 'Factory Head Dashboard', icon: Factory },
  { view: 'production-manager', label: 'Production Line Manager', icon: Wrench },
  { view: 'store-keeper', label: 'Store Keeper Dashboard', icon: Boxes },
  { view: 'accounting-dashboard', label: 'Accounting Dashboard', icon: FileText }
];
function asRows(value: any): DashboardIdentity[] {
  if (Array.isArray(value)) return value;
  for (const key of ['items', 'records', 'customers', 'members', 'data']) if (Array.isArray(value?.[key])) return value[key];
  return [];
}
function displayName(user: DashboardIdentity) {
  return String(user.shopName || user.name || user.fullName || user.partyName || user.companyName || 'Unnamed account');
}

export const PageDesignStudio: React.FC<{ setCurrentView: (view: string) => void }> = ({ setCurrentView }) => {
  const [members, setMembers] = useState<DashboardIdentity[]>([]);
  const [customers, setCustomers] = useState<DashboardIdentity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const token = localStorage.getItem('hoc_admin_token') || '';
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const loadAllCustomers = async () => {
      const rows: DashboardIdentity[] = [];
      let cursor = '';
      for (let page = 0; page < 200; page += 1) {
        const params = new URLSearchParams({ limit: '50' });
        if (cursor) params.set('cursor', cursor);
        const response = await fetch(`/api/customers?${params.toString()}`, { headers, cache: 'no-store' });
        if (!response.ok) throw new Error('Customer list request failed.');
        const data = await response.json();
        rows.push(...asRows(data));
        const nextCursor = typeof data?.nextCursor === 'string' ? data.nextCursor : '';
        if (!data?.hasMore || !nextCursor || nextCursor === cursor) break;
        cursor = nextCursor;
      }
      return rows;
    };
    Promise.all([
      fetch('/api/members', { headers, cache: 'no-store' }).then(response => response.ok ? response.json() : []),
      loadAllCustomers()
    ]).then(([memberData, customerRows]) => {
      if (cancelled) return;
      setMembers(asRows(memberData));
      setCustomers(customerRows);
    }).catch(() => {
      if (!cancelled) setLoadError('Could not load account lists. Check the Main Admin session and reopen this page.');
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const salesHeads = useMemo(() => members.filter(user => String(user.role || '').toUpperCase() === 'SALES_HEAD'), [members]);
  const salesReps = useMemo(() => members.filter(user => ['SALES_REPRESENTATIVE', 'SALES_REP'].includes(String(user.role || '').toUpperCase())), [members]);
  const pcbParties = useMemo(() => members.filter(user => String(user.role || '').toUpperCase() === 'PCB_JOB_WORK_PARTY'), [members]);

  const openTarget = (view: string, identity?: DashboardIdentity, identityKind?: 'member' | 'customer') => {
    window.dispatchEvent(new CustomEvent('hoc:close-page-design-editor'));
    window.dispatchEvent(new CustomEvent('hoc:admin-dashboard-preview', { detail: { view, identity: identity || null, identityKind: identityKind || null } }));
    setCurrentView(view);
  };

  const renderCards = (items: typeof publicPages) => <div className="grid min-w-0 gap-3 sm:grid-cols-2">
    {items.map(item => {
      const Icon = item.icon;
      return <button key={item.view} type="button" onClick={() => openTarget(item.view)} data-page-design-card="true" className="flex min-h-14 min-w-0 items-center gap-3 rounded-xl border border-slate-300 bg-white p-3.5 text-left font-semibold text-slate-800 shadow-sm transition cursor-pointer">
        <Icon className="h-5 w-5 shrink-0 text-amber-500" /><span className="min-w-0 flex-1 truncate">{item.label}</span><ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500" />
      </button>;
    })}
  </div>;

  const renderAccountList = (title: string, rows: DashboardIdentity[], view: string, kind: 'member' | 'customer') => <details className="w-full min-w-0 overflow-hidden rounded-xl border border-slate-300 bg-white">
    <summary className="cursor-pointer list-none p-3 font-bold text-slate-800">{title} <span className="ml-1 text-xs font-semibold text-slate-500">({loading ? '…' : rows.length})</span></summary>
    <div className="max-h-72 w-full min-w-0 space-y-1.5 overflow-y-auto overflow-x-hidden border-t border-slate-200 p-2">
      {loading ? <p className="p-2 text-xs text-slate-500">Loading accounts…</p> : rows.length ? rows.map((row, index) => <button key={row.id || index} type="button" onClick={() => openTarget(view, row, kind)} data-page-design-account-item="true" className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left text-xs text-slate-800 transition-colors cursor-pointer">
        <Users className="h-3.5 w-3.5 shrink-0 text-amber-500" /><span className="min-w-0 flex-1 truncate font-semibold">{displayName(row)}</span>{kind !== 'customer' && <span className="shrink-0 text-[10px] text-slate-500">{row.mobile || row.memberId || ''}</span>}<ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      </button>) : <p className="p-2 text-xs text-slate-500">No accounts found for this dashboard.</p>}
    </div>
  </details>;

  return <div data-page-design-studio="true" className="min-w-0 space-y-6 overflow-x-hidden p-3 sm:p-4">
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Page Design Studio</h1>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">Choose a public page or dashboard to preview. Use Theme Editor from the notification bell to edit the page you open.</p>
    </div>
    <section className="min-w-0 space-y-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
      <h2 className="text-lg font-bold text-slate-900">Public Website Pages</h2>
      {renderCards(publicPages)}
    </section>
    <section className="min-w-0 space-y-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
      <h2 className="text-lg font-bold text-slate-900">All Dashboards</h2>
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        {fixedDashboards.map(item => <button key={item.view} type="button" onClick={() => openTarget(item.view)} data-page-design-card="true" className="flex min-h-12 min-w-0 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-sm font-semibold text-slate-800 transition-colors cursor-pointer"><item.icon className="h-4 w-4 shrink-0 text-amber-500" /><span className="min-w-0 flex-1 truncate">{item.label}</span><ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500" /></button>)}
        {renderAccountList('Sales Head Dashboard', salesHeads, 'sales-head-dashboard', 'member')}
        {renderAccountList('Sales Representative Dashboard', salesReps, 'rep-dashboard', 'member')}
        {renderAccountList('Customer Dashboard', customers, 'customer-dashboard', 'customer')}
        {renderAccountList('PCB Mounting Dashboard', pcbParties, 'mounting-pcb-party-dashboard', 'member')}
      </div>
      {loadError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800">{loadError}</p>}
    </section>
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">Draft changes are visible only in the editor preview. Publishing makes the selected page design live. A restore is saved as a draft first, so you can review it before publishing.</p>
  </div>;
};
