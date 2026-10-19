import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Building2, CircleDollarSign, ClipboardList, Phone, Search, ShoppingBag, Target, Users, UserCheck, X, Pencil, Save } from 'lucide-react';
import { UserAvatar } from '../components/common/UserAvatar';
import { isOrderCancelled } from '../utils/universalOrderItemUtils';

type SalesRepRow = {
  id: string; name: string; employeeId?: string; mobile?: string; email?: string; city?: string;
  status?: 'active' | 'inactive'; role: 'SALES_REPRESENTATIVE' | 'SALES_HEAD'; monthlyInquiryTarget?: number;
  monthlyOrderTarget?: number; monthlyAmountTarget?: number; totalCustomers: number;
  totalInquiries: number; totalOrders: number; convertedInquiries: number; completedOrders: number;
  inquiryStages: Record<string, number>; photoUrl?: string; avatarUrl?: string; whatsappNumber?: string;
};
type TeamData = {
  summary: { salesRepresentatives: number; totalCustomers: number; totalInquiries: number; totalOrders: number; activeFollowUps: number };
  salesReps: SalesRepRow[]; customers: any[]; inquiries: any[]; orders: any[]; ownSalesRepId?: string;
};
type TeamTab = 'team' | 'customers' | 'inquiries' | 'orders';
type OrderScope = 'personal' | 'team';

const STAGE_LABELS: Record<string, string> = {
  pending: 'New', contacted: 'Contacted', pricing_shared: 'Pricing shared', followup_1: 'Follow-up 1',
  followup_2: 'Follow-up 2', followup_3: 'Follow-up 3', converted: 'Won', rejected: 'Rejected'
};

/** Team-only view embedded inside the standard Sales Rep dashboard shell. */
export const SalesHeadTeamOverview: React.FC<{ setCurrentView?: (view: string, slug?: string) => void }> = () => {
  const [data, setData] = useState<TeamData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<TeamTab>('team');
  const [search, setSearch] = useState('');
  const [savingCustomerId, setSavingCustomerId] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedRep, setSelectedRep] = useState<SalesRepRow | null>(null);
  const [selectedRepStage, setSelectedRepStage] = useState('all');
  const [reassignCustomer, setReassignCustomer] = useState<any>(null);
  const [targetRepId, setTargetRepId] = useState('');
  const [orderScope, setOrderScope] = useState<OrderScope>('personal');
  const [editingOrder, setEditingOrder] = useState<any>(null);
  const [editItems, setEditItems] = useState<any[]>([]);
  const [editInstructions, setEditInstructions] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('hoc_member_token') || '';
      const response = await fetch('/api/sales-head/dashboard', { headers: { Authorization: `Bearer ${token}` } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load team data.');
      setData(result);
    } catch (loadError: any) {
      setError(loadError?.message || 'Unable to load team data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const repNames = useMemo(() => new Map((data?.salesReps || []).map(rep => [rep.id, rep.name])), [data?.salesReps]);
  const filterRows = (rows: any[], keys: string[]) => rows.filter(row =>
    keys.some(key => String(row?.[key] ?? '').toLowerCase().includes(search.trim().toLowerCase()))
  );
  const assignCustomer = async (customer: any, newSalesRepId: string): Promise<boolean> => {
    if (!newSalesRepId || newSalesRepId === customer.assignedSalesRepId) return true;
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
      return true;
    } catch (assignmentError: any) {
      setNotice(assignmentError?.message || 'Customer reassignment failed.');
      return false;
    } finally {
      setSavingCustomerId('');
    }
  };
  const startOrderEdit = (order: any) => {
    if (isOrderCancelled(order)) return;
    setEditingOrder(order);
    setEditItems(JSON.parse(JSON.stringify(order.items || [])));
    setEditInstructions(order.factoryInstructions || order.notes || '');
  };
  const saveOrderEdit = async () => {
    if (!editingOrder) return;
    setSavingOrder(true); setNotice('');
    try {
      const token = localStorage.getItem('hoc_member_token') || '';
      const pendingFactory = !editingOrder.factoryDivision && editingOrder.factoryAcceptanceStatus !== 'FULL_ACCEPTED' && ['order_confirmed', 'new_order', undefined].includes(editingOrder.factoryStage);
      const endpoint = pendingFactory ? `/api/orders/${encodeURIComponent(editingOrder.id)}/edit-pre-factory` : `/api/admin/orders/${encodeURIComponent(editingOrder.id)}/modify-items`;
      const response = await fetch(endpoint, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ items: editItems, factoryInstructions: editInstructions, notes: editInstructions, updatedBy: 'Sales Head', isSalesRep: true }) });
      const result = await response.json();
      if (!response.ok || result.success === false) throw new Error(result.error || result.message || 'Order update failed.');
      setEditingOrder(null); setNotice('Order updated successfully.'); await loadData();
    } catch (saveError: any) { setNotice(saveError?.message || 'Order update failed.'); }
    finally { setSavingOrder(false); }
  };

  const summary = data?.summary;
  const personalCustomerIds = new Set((data?.customers || []).filter(customer => customer.assignedSalesRepId === data?.ownSalesRepId).map(customer => customer.id));
  const scopedOrders = (data?.orders || []).filter(order => {
    const isPersonal = order.salesRepId === data?.ownSalesRepId || order.assignedSalesRepId === data?.ownSalesRepId || personalCustomerIds.has(order.customerId);
    return orderScope === 'personal' ? isPersonal : !isPersonal;
  });
  const tabs: { id: TeamTab; label: string; icon: React.ElementType }[] = [
    { id: 'team', label: 'Sales Team', icon: Users }, { id: 'customers', label: 'Customers', icon: Building2 },
    { id: 'inquiries', label: 'Inquiry Pipeline', icon: ClipboardList }, { id: 'orders', label: 'Orders', icon: ShoppingBag }
  ];
  const tableClass = 'w-full min-w-[850px] text-left text-xs';
  const thClass = 'px-4 py-3 font-black';
  const tdClass = 'px-4 py-3 align-top';

  return <div className="space-y-4">
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-800">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm font-semibold text-sky-800">{notice}</div>}

    <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {[
        { label: 'Sales Representatives', value: summary?.salesRepresentatives ?? '—', icon: Users, tone: 'text-violet-700 bg-violet-50' },
        { label: 'Company Customers', value: summary?.totalCustomers ?? '—', icon: Building2, tone: 'text-blue-700 bg-blue-50' },
        { label: 'Total Inquiries', value: summary?.totalInquiries ?? '—', icon: ClipboardList, tone: 'text-cyan-700 bg-cyan-50' },
        { label: 'Active Follow-ups', value: summary?.activeFollowUps ?? '—', icon: Activity, tone: 'text-emerald-700 bg-emerald-50' },
        { label: 'Total Orders', value: summary?.totalOrders ?? '—', icon: ShoppingBag, tone: 'text-indigo-700 bg-indigo-50' }
      ].map(card => <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${card.tone}`}><card.icon className="h-5 w-5" /></div>
        <div className="text-2xl font-black tracking-tight">{card.value}</div><div className="mt-1 text-xs font-semibold text-slate-500">{card.label}</div>
      </div>)}
    </section>

    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">{tabs.map(tab => <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition ${activeTab === tab.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}><tab.icon className="h-4 w-4" />{tab.label}</button>)}</div>
        <div className="relative w-full lg:max-w-xs"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search team, customer, inquiry..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-400 focus:bg-white" /></div>
      </div>

      {loading && !data ? <div className="p-10 text-center text-sm text-slate-500">Loading team data…</div> : !data ? <div className="p-10 text-center text-sm text-slate-500">No team data available.</div> : <div className="overflow-x-auto">
        {activeTab === 'team' && <table className={tableClass}>
          <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{['Representative','Monthly targets','Customers','Inquiries by stage','Orders','Status'].map(label => <th key={label} className={thClass}>{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{filterRows(data.salesReps,['name','employeeId','mobile','city']).map(rep => <tr key={rep.id} className="hover:bg-slate-50/80">
            <td className={tdClass}><div className="flex items-center gap-3"><UserAvatar src={rep.photoUrl || rep.avatarUrl} name={rep.name} size="md" status={rep.status} className="shrink-0" /><div className="min-w-0"><button type="button" onClick={() => setSelectedRep(rep)} className="text-left font-bold text-slate-900 hover:text-amber-700 hover:underline">{rep.name}</button> {rep.role === 'SALES_HEAD' && <span className="ml-1 rounded-full bg-violet-100 px-2 py-0.5 text-[9px] font-black text-violet-700">HEAD</span>}<div className="mt-1 flex items-center gap-1 text-slate-500"><Phone className="h-3 w-3" />{rep.mobile || '—'} · {rep.city || '—'}</div><div className="text-[10px] text-slate-400">ID: {rep.employeeId || '—'}</div></div></div></td>
            <td className={tdClass}><div className="flex items-center gap-1 font-semibold"><Target className="h-3.5 w-3.5 text-violet-600" />{rep.monthlyInquiryTarget ?? 0} inquiries</div><div className="mt-1 text-slate-500">{rep.monthlyOrderTarget ?? 0} orders · ₹{Number(rep.monthlyAmountTarget || 0).toLocaleString('en-IN')}</div></td>
            <td className={tdClass}><div className="font-bold">{rep.totalCustomers}</div><div className="text-slate-500">assigned accounts</div></td>
            <td className={`${tdClass} max-w-[340px]`}><div className="mb-1 font-bold">{rep.totalInquiries} total · {rep.convertedInquiries} won</div><div className="flex flex-wrap gap-1">{Object.entries(rep.inquiryStages || {}).map(([stage,count]) => <span key={stage} className="rounded-md bg-slate-100 px-1.5 py-1 text-[10px] text-slate-600">{STAGE_LABELS[stage] || stage}: {Number(count)}</span>)}</div></td>
            <td className={tdClass}><div className="font-bold">{rep.totalOrders}</div><div className="text-slate-500">{rep.completedOrders} completed</div></td><td className={tdClass}><span className={`record-status-badge ${rep.status === 'inactive' ? 'record-status-inactive' : 'record-status-active'}`}>{rep.status || 'active'}</span></td>
          </tr>)}</tbody>
        </table>}

        {activeTab === 'customers' && <table className={tableClass}><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{['Customer / Shop','Contact','Location','Assigned Sales Representative','Status','Manage'].map(label => <th key={label} className={thClass}>{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filterRows(data.customers,['fullName','shopName','mobile','city','assignedSalesRepName']).map(customer => <tr key={customer.id} className="hover:bg-slate-50/80"><td className={tdClass}><div className="flex items-center gap-3"><UserAvatar src={customer.photoUrl || customer.shopLogoUrl || customer.avatarUrl} name={customer.shopName || customer.fullName} size="md" status={customer.status} className="shrink-0" /><div><div className="font-bold">{customer.shopName || 'Unnamed Shop'}</div><div className="text-slate-500">{customer.fullName || '—'} · {customer.id}</div></div></div></td><td className={tdClass}>{customer.mobile || '—'}<div className="text-slate-500">{customer.email || ''}</div></td><td className={tdClass}>{[customer.city,customer.area].filter(Boolean).join(', ') || '—'}</td><td className={tdClass}><span className="rounded bg-slate-100 px-2 py-1 font-semibold">{customer.assignedSalesRepName || repNames.get(customer.assignedSalesRepId) || 'Unassigned'}</span></td><td className={tdClass}><span className={`record-status-badge ${customer.status === 'inactive' ? 'record-status-inactive' : 'record-status-active'}`}>{customer.status || 'active'}</span></td><td className={tdClass}><button type="button" onClick={() => { setReassignCustomer(customer); setTargetRepId(customer.assignedSalesRepId || data.salesReps[0]?.id || ''); }} className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-bold text-amber-800 hover:bg-amber-100"><UserCheck className="h-3.5 w-3.5" />Reassign</button></td></tr>)}</tbody></table>}

        {activeTab === 'inquiries' && <table className={tableClass}><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{['Inquiry','Customer','Item','Stage','Assigned Rep','Updated'].map(label => <th key={label} className={thClass}>{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filterRows(data.inquiries,['id','shopName','customerName','name','productName','modelNumber','status','salesRepName']).map(item => <tr key={item.id}><td className={`${tdClass} font-bold`}>{item.id}</td><td className={tdClass}>{item.shopName || item.customerName || item.name || '—'}<div className="text-slate-500">{item.customerMobile || item.phone || ''}</div></td><td className={tdClass}>{item.productName || item.modelNumber || item.productModel || '—'}</td><td className={tdClass}><span className="rounded-full bg-blue-50 px-2 py-1 font-bold text-blue-700">{STAGE_LABELS[item.status] || item.status || 'New'}</span></td><td className={tdClass}>{item.salesRepName || repNames.get(item.salesRepId) || '—'}</td><td className={tdClass}>{item.date || item.updatedAt || item.createdAt || '—'}</td></tr>)}</tbody></table>}

        {activeTab === 'orders' && <div className="min-w-[850px] p-4"><div className="mb-4 flex flex-wrap gap-2">{([{id:'personal',label:'Personal Orders'},{id:'team',label:'Team Orders'}] as const).map(scope => <button key={scope.id} type="button" onClick={() => setOrderScope(scope.id)} className={`rounded-lg px-4 py-2 text-xs font-bold ${orderScope === scope.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{scope.label}</button>)}<span className="ml-auto self-center text-xs font-semibold text-slate-500">{scopedOrders.length} orders</span></div><table className={tableClass}><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{['Order','Customer','Items','Status','Assigned Rep','Date','Action'].map(label => <th key={label} className={thClass}>{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filterRows(scopedOrders,['id','shopName','customerName','orderStatus','salesRepName']).map(order => <tr key={order.id} className={isOrderCancelled(order) ? 'cancelled-order-row' : ''}><td className={`${tdClass} font-bold`}><span className={isOrderCancelled(order) ? 'cancelled-order-id' : ''}>{order.masterOrderId || order.id}</span></td><td className={tdClass}>{order.customerShopName || order.shopName || order.customerName || '—'}<div className="text-slate-500">{order.customerMobile || ''}</div></td><td className={tdClass}>{order.items?.length || order.productName || order.modelNumber || '—'}</td><td className={tdClass}>{isOrderCancelled(order) ? <span className="cancelled-status-badge">CANCELLED</span> : order.orderStatus || order.status || order.factoryStage || '—'}</td><td className={tdClass}>{order.salesRepName || repNames.get(order.salesRepId) || '—'}</td><td className={tdClass}>{order.date || order.createdAt || '—'}</td><td className={tdClass}><button type="button" onClick={() => startOrderEdit(order)} disabled={isOrderCancelled(order) || ['packing','packed','parcel_packed','dispatch','completed'].includes(order.factoryStage || '') || ['dispatched','completed'].includes(order.orderStatus || '')} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><Pencil className="h-3.5 w-3.5" />{isOrderCancelled(order) ? 'Cancelled' : 'Edit'}</button></td></tr>)}{scopedOrders.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-sm text-slate-500">No {orderScope} orders found.</td></tr>}</tbody></table></div>}
      </div>}
    </section>
    {selectedRep && data && (() => {
      const repCustomers = data.customers.filter(customer => customer.assignedSalesRepId === selectedRep.id);
      const customerIds = new Set(repCustomers.map(customer => customer.id));
      const repInquiries = data.inquiries.filter(item => item.salesRepId === selectedRep.id || customerIds.has(item.customerId));
      const stageCounts = Object.entries(repInquiries.reduce((counts: Record<string, number>, item: any) => { const stage = String(item.status || 'pending'); counts[stage] = (counts[stage] || 0) + 1; return counts; }, {})) as [string, number][];
      const stageInquiries = repInquiries.filter(item => selectedRepStage === 'all' || (item.status || 'pending') === selectedRepStage);
      return <div className="fixed inset-0 z-[70] flex items-start sm:items-center justify-center bg-slate-950/75 p-2 sm:p-3 pt-14 sm:pt-3 backdrop-blur-sm overflow-y-auto" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedRep(null); }}><div className="flex max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] my-auto sm:my-0 w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"><header className="flex items-center justify-between gap-3 bg-slate-900 p-4 text-white sm:p-5"><div className="flex min-w-0 items-center gap-3"><UserAvatar src={selectedRep.photoUrl || selectedRep.avatarUrl} name={selectedRep.name} size="lg" status={selectedRep.status} className="shrink-0 ring-2 ring-amber-400"/><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-black">{selectedRep.name}</h2><span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-xs text-amber-300">{selectedRep.employeeId || '—'}</span><span className={`record-status-badge ${selectedRep.status === 'inactive' ? 'record-status-inactive' : 'record-status-active'}`}>{selectedRep.status || 'active'}</span></div><p className="mt-1 text-xs text-slate-300">Territory: {selectedRep.city || '—'} · +91 {selectedRep.mobile || '—'} · WhatsApp: {selectedRep.whatsappNumber || selectedRep.mobile || '—'}</p></div></div><button type="button" aria-label="Close representative overview" onClick={() => setSelectedRep(null)} className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white"><X className="h-5 w-5"/></button></header><div className="space-y-5 overflow-y-auto p-4 sm:p-6"><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[{label:'Total Inquiries',value:repInquiries.length,color:'text-slate-900'},{label:'Active Pipeline',value:repInquiries.filter(i => ['contacted','pricing_shared','followup_1','followup_2','followup_3'].includes(i.status)).length,color:'text-indigo-700'},{label:'Won Deals',value:repInquiries.filter(i => i.status === 'converted').length,color:'text-emerald-700'},{label:'Customers',value:repCustomers.length,color:'text-blue-700'}].map(metric => <div key={metric.label} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center"><div className="text-[10px] font-bold uppercase text-slate-500">{metric.label}</div><div className={`mt-1 text-2xl font-black ${metric.color}`}>{metric.value}</div></div>)}</div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><div className="mb-2 flex items-center justify-between text-sm font-bold text-slate-800"><span>Monthly Targets</span><span className="text-xs text-slate-500">₹{Number(selectedRep.monthlyAmountTarget || 0).toLocaleString('en-IN')} revenue target</span></div><div className="grid grid-cols-2 gap-3 text-xs text-slate-600"><span>Inquiries: {repInquiries.length} / {selectedRep.monthlyInquiryTarget || 0}</span><span>Orders: {selectedRep.totalOrders} / {selectedRep.monthlyOrderTarget || 0}</span></div></div><div><h3 className="mb-2 text-xs font-black uppercase tracking-wide text-slate-500">Inquiry Pipeline</h3><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setSelectedRepStage('all')} className={`rounded-full px-3 py-1.5 text-xs font-bold ${selectedRepStage === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}>All: {repInquiries.length}</button>{stageCounts.map(([stage,count]) => <button type="button" key={stage} onClick={() => setSelectedRepStage(stage)} className={`rounded-full px-3 py-1.5 text-xs font-bold ${selectedRepStage === stage ? 'bg-indigo-700 text-white' : 'bg-indigo-50 text-indigo-700'}`}>{STAGE_LABELS[stage] || stage}: {count}</button>)}</div></div><div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[650px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr>{['Inquiry','Customer','Product','Stage','Updated'].map(label => <th key={label} className="px-3 py-2">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{stageInquiries.map((item:any) => <tr key={item.id}><td className="px-3 py-2 font-bold">{item.id}</td><td className="px-3 py-2">{item.shopName || item.customerName || item.name || '—'}<div className="text-slate-500">{item.customerMobile || item.phone || ''}</div></td><td className="px-3 py-2">{item.productName || item.modelNumber || item.productModel || '—'}</td><td className="px-3 py-2">{STAGE_LABELS[item.status] || item.status || 'New'}</td><td className="px-3 py-2">{item.updatedAt || item.createdAt || item.date || '—'}</td></tr>)}{stageInquiries.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-500">No inquiries in this stage.</td></tr>}</tbody></table></div></div></div></div>;
    })()}
    {reassignCustomer && data && <div className="fixed inset-0 z-[75] flex items-start sm:items-center justify-center bg-slate-950/70 p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto" onMouseDown={event => { if (event.target === event.currentTarget) setReassignCustomer(null); }}><div className="w-full max-w-md my-auto sm:my-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"><h3 className="flex items-center gap-2 font-black text-slate-900"><UserCheck className="h-5 w-5 text-amber-600"/>Reassign Customer</h3><p className="text-xs text-slate-600">Customer: <strong>{reassignCustomer.shopName || reassignCustomer.fullName}</strong><br/>Current representative: <strong>{reassignCustomer.assignedSalesRepName || 'Unassigned'}</strong></p><label className="block text-xs font-bold text-slate-700">Select Sales Representative<select value={targetRepId} onChange={event => setTargetRepId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">{data.salesReps.filter(rep => rep.status !== 'inactive').map(rep => <option key={rep.id} value={rep.id}>{rep.name} · {rep.role === 'SALES_HEAD' ? 'Sales Head' : 'Sales Representative'} ({rep.mobile || rep.employeeId})</option>)}</select></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setReassignCustomer(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold">Cancel</button><button type="button" disabled={!targetRepId || savingCustomerId === reassignCustomer.id} onClick={async () => { if (await assignCustomer(reassignCustomer,targetRepId)) setReassignCustomer(null); }} className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 disabled:opacity-50">Confirm Reassignment</button></div></div></div>}
    {editingOrder && <div className="fixed inset-0 z-[80] flex items-start sm:items-center justify-center bg-slate-950/70 p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto"><div className="max-h-[calc(100dvh-4.5rem)] sm:max-h-[90vh] my-auto sm:my-0 w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl flex flex-col"><header className="flex items-center justify-between bg-slate-900 p-4 text-white"><div className="font-black">Edit Order {editingOrder.masterOrderId || editingOrder.id}</div><button type="button" onClick={() => setEditingOrder(null)} aria-label="Close order editor"><X className="h-5 w-5"/></button></header><div className="max-h-[70vh] space-y-3 overflow-y-auto p-4"><div className="grid grid-cols-[1fr_120px_120px] gap-2 text-[10px] font-black uppercase text-slate-500"><span>Item / Model</span><span>Quantity</span><span>Unit</span></div>{editItems.map((item,index) => <div key={item.id || index} className="grid grid-cols-[1fr_120px_120px] gap-2"><input aria-label={`Order item ${index+1} model`} value={item.modelNumber || item.name || item.itemName || ''} onChange={event => setEditItems(items => items.map((current,i) => i === index ? {...current,modelNumber:event.target.value,name:event.target.value} : current))} className="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-xs"/><input aria-label={`Order item ${index+1} quantity`} type="number" min="0" value={item.quantity ?? ''} onChange={event => setEditItems(items => items.map((current,i) => i === index ? {...current,quantity:Number(event.target.value)} : current))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs"/><input aria-label={`Order item ${index+1} unit`} value={item.unit || ''} onChange={event => setEditItems(items => items.map((current,i) => i === index ? {...current,unit:event.target.value} : current))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs"/></div>)}<label className="block text-xs font-bold text-slate-700">Production / Dispatch Instructions<textarea rows={3} value={editInstructions} onChange={event => setEditInstructions(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"/></label></div><footer className="flex justify-end gap-2 border-t border-slate-200 p-4"><button type="button" onClick={() => setEditingOrder(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold">Cancel</button><button type="button" onClick={() => void saveOrderEdit()} disabled={savingOrder} className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 disabled:opacity-50"><Save className="h-4 w-4"/>{savingOrder ? 'Saving…' : 'Save Changes'}</button></footer></div></div>}
    <div className="flex items-center justify-end gap-2 pb-4 text-[11px] text-slate-400"><CircleDollarSign className="h-4 w-4" />Target amounts are shown for reference and are not recalculated from customer pricing.</div>
  </div>;
};
