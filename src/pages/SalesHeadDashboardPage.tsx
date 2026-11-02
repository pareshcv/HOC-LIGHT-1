import { onAppDataRefresh } from '../utils/appDataRefresh';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Bell, Building2, CircleDollarSign, ClipboardList, LogOut, Phone, RefreshCw, Search, ShoppingBag, Target, Users, User, Key, Boxes } from 'lucide-react';
import { StaffProfileSettingsSection } from '../components/dashboard/StaffProfileSettingsSection';
import { NotificationCenter } from '../components/dashboard/NotificationCenter';
import { CompanyRunningOrdersTab } from '../components/dashboard/CompanyRunningOrdersTab';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { isOrderCancelled } from '../utils/universalOrderItemUtils';
import { UniversalOrderSearchPage } from './UniversalOrderSearchPage';
import { sortCustomersAZ } from '../utils/customerDirectoryUtils';

type SalesRepRow = {
  id: string; name: string; employeeId?: string; mobile?: string; email?: string; city?: string;
  status?: string; role: 'SALES_REPRESENTATIVE' | 'SALES_HEAD'; monthlyTarget?: number;
  monthlyInquiryTarget?: number; monthlyOrderTarget?: number; monthlyAmountTarget?: number;
  totalCustomers: number; totalInquiries: number; totalOrders: number; convertedInquiries: number;
  completedOrders: number; inquiryStages: Record<string, number>;
};
type TeamData = {
  summary: { salesRepresentatives: number; totalCustomers: number; totalInquiries: number; totalOrders: number; activeFollowUps: number };
  salesReps: SalesRepRow[]; customers: any[]; inquiries: any[]; orders: any[];
};

const STAGE_LABELS: Record<string, string> = {
  pending: 'New', contacted: 'Contacted', pricing_shared: 'Pricing shared', followup_1: 'Follow-up 1',
  followup_2: 'Follow-up 2', followup_3: 'Follow-up 3', converted: 'Converted', rejected: 'Rejected'
};

export const SalesHeadDashboardPage: React.FC<{ setCurrentView: (view: string) => void }> = ({ setCurrentView }) => {
  const { memberUser, logout } = useCustomerAuth();
  const [data, setData] = useState<TeamData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'team' | 'customers' | 'inquiries' | 'orders' | 'profile' | 'company_running_orders' | 'order_search'>('team');
  const [search, setSearch] = useState('');
  const [savingCustomerId, setSavingCustomerId] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('hoc_member_token') || '';
      const response = await fetch('/api/sales-head/dashboard', { headers: { Authorization: `Bearer ${token}` } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load Sales Head dashboard.');
      setData(result);
    } catch (loadError: any) {
      setError(loadError?.message || 'Unable to load Sales Head dashboard.');
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    return onAppDataRefresh(() => { void loadData(true); });
  }, [loadData]);

  const repNames = useMemo(() => new Map((data?.salesReps || []).map(rep => [rep.id, rep.name])), [data?.salesReps]);
  const filtered = (items: any[], keys: string[]) => items.filter(item => {
    const text = keys.map(key => String(item?.[key] ?? '')).join(' ').toLowerCase();
    return text.includes(search.toLowerCase().trim());
  });

  const assignCustomer = async (customer: any, newSalesRepId: string) => {
    if (!newSalesRepId || newSalesRepId === customer.assignedSalesRepId) return;
    setSavingCustomerId(customer.id);
    setNotice('');
    try {
      const token = localStorage.getItem('hoc_member_token') || '';
      const response = await fetch(`/api/customers/${encodeURIComponent(customer.id)}/reassign-rep`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ newSalesRepId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Customer reassignment failed.');
      setNotice(result.message || 'Customer assignment updated.');
      await loadData();
    } catch (assignmentError: any) {
      setNotice(assignmentError?.message || 'Customer reassignment failed.');
    } finally {
      setSavingCustomerId('');
    }
  };

  const summary = data?.summary;

  const tabs = [
    { id: 'order_search', label: 'Universal Order Search', icon: Search },
    { id: 'inquiries', label: 'CRM Pipeline', icon: ClipboardList },
    { id: 'orders', label: 'Factory Orders', icon: ShoppingBag },
    { id: 'company_running_orders', label: 'Company Running Orders', icon: Boxes },
    { id: 'team', label: 'Sales Team & Overview', icon: Users },
    { id: 'customers', label: 'Retailers & Passwords', icon: Building2 }
  ] as const;

  return (
    <div id="sales-head-dashboard" className="min-h-screen bg-slate-50 text-slate-900">
      <NotificationCenter />
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-3 py-2 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <DynamicBrandLogo type="hoc" className="h-7.5 sm:h-9 max-w-[80px] sm:max-w-[90px] object-contain" showSubtitle={false} />
              <DynamicBrandLogo type="lacto" className="h-7.5 sm:h-9 max-w-[95px] sm:max-w-[105px] object-contain" showSubtitle={false} />
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              aria-label="Open Sales Head profile and password settings"
              className="min-w-0 border-l border-slate-200 pl-3 text-left rounded-r-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <div className="truncate text-sm font-black sm:text-base">Sales Head Dashboard</div>
              <div className="truncate text-xs font-semibold text-slate-700">{memberUser?.name || 'Sales Head'}</div>
              <div className="truncate text-[10px] text-slate-500">{[memberUser?.memberId, memberUser?.mobile].filter(Boolean).join(' · ') || 'Profile & password settings'}</div>
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => window.dispatchEvent(new Event('hoc-open-notification-shade'))} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100" title="Open notification history">
              <Bell className="h-4 w-4" /><span className="hidden sm:inline">Notifications</span>
            </button>
            <button onClick={() => void loadData()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100" title="Refresh team data">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /><span className="hidden sm:inline">Refresh</span>
            </button>
            <button onClick={() => { logout(); setCurrentView('home'); }} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800">
              <LogOut className="h-4 w-4" /><span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main data-theme-surface-level="1" className="mx-auto max-w-[1600px] space-y-5 px-4 py-5 sm:px-6 sm:py-7">
        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">{error}</div>}
        {notice && <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm font-semibold text-sky-800">{notice}</div>}

        <section data-theme-surface-level="1" className="grid grid-cols-2 gap-3 xl:grid-cols-5">
          {[
            { label: 'Sales Representatives', value: summary?.salesRepresentatives ?? '—', icon: Users, color: 'text-violet-700', bg: 'bg-violet-50' },
            { label: 'Company Customers', value: summary?.totalCustomers ?? '—', icon: Building2, color: 'text-blue-700', bg: 'bg-blue-50' },
            { label: 'Total Inquiries', value: summary?.totalInquiries ?? '—', icon: ClipboardList, color: 'text-cyan-700', bg: 'bg-cyan-50' },
            { label: 'Active Follow-ups', value: summary?.activeFollowUps ?? '—', icon: Activity, color: 'text-emerald-700', bg: 'bg-emerald-50' },
            { label: 'Total Orders', value: summary?.totalOrders ?? '—', icon: ShoppingBag, color: 'text-indigo-700', bg: 'bg-indigo-50' }
          ].map(card => <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${card.bg} ${card.color}`}><card.icon className="h-5 w-5" /></div>
            <div className="text-2xl font-black tracking-tight">{card.value}</div><div className="mt-1 text-xs font-semibold text-slate-500">{card.label}</div>
          </div>)}
        </section>

        <section data-theme-surface-level="1" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex flex-wrap gap-2">
              {tabs.map(tab => <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition ${activeTab === tab.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                <tab.icon className="h-4 w-4" />{tab.label}
              </button>)}
            </div>
            <div className="relative w-full sm:max-w-xs"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search team, customer, inquiry..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-400 focus:bg-white" /></div>
          </div>

          {activeTab === 'order_search' ? (
            <div className="p-4 sm:p-6">
              <UniversalOrderSearchPage setCurrentView={setCurrentView} onBack={() => setActiveTab('team')} staffRole="SALES_HEAD" staffName={memberUser?.name || 'Sales Head'} />
            </div>
          ) : loading && !data ? <div className="p-10 text-center text-sm text-slate-500">Loading team data…</div> : !data ? <div className="p-10 text-center text-sm text-slate-500">No dashboard data available.</div> : <div className="overflow-x-auto">
            {activeTab === 'team' && <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{['Representative','Monthly targets','Customers','Inquiries by stage','Orders','Status'].map(label => <th key={label} className="px-4 py-3 font-black">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{filtered(data.salesReps, ['name','employeeId','mobile','city']).map(rep => <tr key={rep.id} className="hover:bg-slate-50/80">
                <td className="px-4 py-4"><div className="font-bold text-slate-900">{rep.name} {rep.role === 'SALES_HEAD' && <span className="ml-1 rounded-full bg-violet-100 px-2 py-0.5 text-[9px] font-black text-violet-700">HEAD</span>}</div><div className="mt-1 flex items-center gap-1 text-slate-500"><Phone className="h-3 w-3" />{rep.mobile || '—'} · {rep.city || '—'}</div><div className="text-[10px] text-slate-400">ID: {rep.employeeId || '—'}</div></td>
                <td className="px-4 py-4"><div className="flex items-center gap-1 font-semibold"><Target className="h-3.5 w-3.5 text-violet-600" />{rep.monthlyInquiryTarget ?? 0} inquiries</div><div className="mt-1 text-slate-500">{rep.monthlyOrderTarget ?? 0} orders · ₹{Number(rep.monthlyAmountTarget || 0).toLocaleString('en-IN')}</div></td>
                <td className="px-4 py-4"><div className="font-bold">{rep.totalCustomers}</div><div className="text-slate-500">assigned accounts</div></td>
                <td className="max-w-[340px] px-4 py-4"><div className="mb-1 font-bold">{rep.totalInquiries} total · {rep.convertedInquiries} won</div><div className="flex flex-wrap gap-1">{Object.entries(rep.inquiryStages).map(([stage,count]) => <span key={stage} className="rounded-md bg-slate-100 px-1.5 py-1 text-[10px] text-slate-600">{STAGE_LABELS[stage] || stage}: {Number(count)}</span>)}</div></td>
                <td className="px-4 py-4"><div className="font-bold">{rep.totalOrders}</div><div className="text-slate-500">{rep.completedOrders} completed</div></td>
                <td className="px-4 py-4"><span className={`record-status-badge ${rep.status === 'inactive' ? 'record-status-inactive' : 'record-status-active'}`}>{rep.status || 'active'}</span></td>
              </tr>)}</tbody>
            </table>}

            {activeTab === 'customers' && <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{['Customer / Shop','Contact','Location','Assigned Sales Representative','Status'].map(label => <th key={label} className="px-4 py-3 font-black">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{sortCustomersAZ(filtered(data.customers, ['fullName','shopName','mobile','city','assignedSalesRepName'])).map(customer => <tr key={customer.id} className="hover:bg-slate-50/80">
                <td className="px-4 py-3"><div className="font-bold">{customer.shopName || 'Unnamed Shop'}</div><div className="text-slate-500">{customer.fullName || '—'} · {customer.id}</div></td><td className="px-4 py-3">{customer.mobile || '—'}<div className="text-slate-500">{customer.email || ''}</div></td><td className="px-4 py-3">{[customer.city,customer.area].filter(Boolean).join(', ') || '—'}</td>
                <td className="px-4 py-3"><select aria-label={`Assign ${customer.shopName} to Sales Representative`} value={customer.assignedSalesRepId || ''} disabled={savingCustomerId === customer.id} onChange={event => void assignCustomer(customer,event.target.value)} className="max-w-[360px] rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold outline-none focus:border-violet-400 disabled:opacity-60">
                  <option value="" disabled>Select Sales Representative</option>{data.salesReps.filter(rep => rep.status !== 'inactive').map(rep => <option key={rep.id} value={rep.id}>{rep.name}{rep.role === 'SALES_HEAD' ? ' · Sales Head' : ' · Sales Representative'} ({rep.mobile || rep.employeeId})</option>)}
                </select></td><td className="px-4 py-3"><span className={`record-status-badge ${customer.status === 'inactive' ? 'record-status-inactive' : 'record-status-active'}`}>{customer.status || 'active'}</span></td>
              </tr>)}</tbody>
            </table>}

            {activeTab === 'inquiries' && <table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{['Inquiry','Customer','Item','Stage','Assigned Rep','Updated'].map(label => <th key={label} className="px-4 py-3 font-black">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filtered(data.inquiries,['id','shopName','customerName','name','productName','modelNumber','status','salesRepName']).map(item => <tr key={item.id}><td className="px-4 py-3 font-bold">{item.id}</td><td className="px-4 py-3">{item.shopName || item.customerName || item.name || '—'}<div className="text-slate-500">{item.customerMobile || item.phone || ''}</div></td><td className="px-4 py-3">{item.productName || item.modelNumber || item.productModel || '—'}</td><td className="px-4 py-3"><span className="rounded-full bg-blue-50 px-2 py-1 font-bold text-blue-700">{STAGE_LABELS[item.status] || item.status || 'New'}</span></td><td className="px-4 py-3">{item.salesRepName || repNames.get(item.salesRepId) || '—'}</td><td className="px-4 py-3">{item.date || item.updatedAt || item.createdAt || '—'}</td></tr>)}</tbody></table>}

            {activeTab === 'orders' && <table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{['Order','Customer','Items','Status','Assigned Rep','Date'].map(label => <th key={label} className="px-4 py-3 font-black">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filtered(data.orders,['id','shopName','customerName','orderStatus','salesRepName']).map(order => <tr key={order.id} className={isOrderCancelled(order) ? 'cancelled-order-row' : ''}><td className="px-4 py-3 font-bold"><span className={isOrderCancelled(order) ? 'cancelled-order-id' : ''}>{order.masterOrderId || order.id}</span></td><td className="px-4 py-3">{order.shopName || order.customerName || '—'}<div className="text-slate-500">{order.customerMobile || ''}</div></td><td className="px-4 py-3">{order.items?.length || order.productName || order.modelNumber || '—'}</td><td className="px-4 py-3">{isOrderCancelled(order) ? 'CANCELLED' : order.orderStatus || order.status || '—'}</td><td className="px-4 py-3">{order.salesRepName || repNames.get(order.salesRepId) || '—'}</td><td className="px-4 py-3">{order.date || order.createdAt || '—'}</td></tr>)}</tbody></table>}

            {activeTab === 'company_running_orders' && (
              <div className="p-4 sm:p-6">
                <CompanyRunningOrdersTab isSalesHead={true} />
              </div>
            )}

            {activeTab === 'profile' && (
              <div className="p-4 sm:p-6">
                <StaffProfileSettingsSection roleName="Sales Head" />
              </div>
            )}
          </div>}
        </section>
        <div className="flex items-center justify-end gap-2 pb-4 text-[11px] text-slate-400"><CircleDollarSign className="h-4 w-4" />Target amounts are displayed for reference; they are not recalculated from customer pricing.</div>
      </main>
    </div>
  );
};
