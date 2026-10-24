import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Search, Plus, Pencil, X, Save, Users, UserRound, RefreshCw } from 'lucide-react';

type CustomerEntry = {
  id: string;
  fullName?: string;
  shopName: string;
  mobile: string;
  email?: string;
  address?: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  gstNumber?: string;
  businessType?: string;
  status?: string;
  assignedSalesRepId?: string;
  assignedSalesRepName?: string;
  assignedSalesHeadId?: string;
  assignedSalesHeadName?: string;
};
type SalesPerson = { id: string; name: string; mobile?: string; salesHeadId?: string };
type CustomerForm = {
  id: string;
  fullName: string;
  shopName: string;
  mobile: string;
  email: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  gstNumber: string;
  businessType: string;
  salesHeadId: string;
  salesRepId: string;
  password: string;
};
const emptyForm: CustomerForm = {
  id: '', fullName: '', shopName: '', mobile: '', email: '', address: '', area: '',
  city: '', state: 'Gujarat', pincode: '', gstNumber: '', businessType: 'Retailer / Dealer',
  salesHeadId: '', salesRepId: '', password: ''
};
const businessTypes = [
  'Retailer / Dealer', 'Electrical Contractor', 'Architect / Interior Designer',
  'Wholesaler / Distributor', 'Corporate / Project Client'
];

export const AccountingCustomerManagementPage: React.FC = () => {
  const [customers, setCustomers] = useState<CustomerEntry[]>([]);
  const [salesHeads, setSalesHeads] = useState<SalesPerson[]>([]);
  const [salesReps, setSalesReps] = useState<SalesPerson[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<CustomerForm | null>(null);
  const [editingId, setEditingId] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const loadDirectory = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/accounting/customer-directory');
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not load customer directory.');
      setCustomers(Array.isArray(payload.customers) ? payload.customers : []);
      setSalesHeads(Array.isArray(payload.salesHeads) ? payload.salesHeads : []);
      setSalesReps(Array.isArray(payload.salesReps) ? payload.salesReps : []);
    } catch (loadError: any) {
      setError(loadError?.message || 'Could not load customer directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadDirectory(); }, []);

  const filteredReps = useMemo(() => salesReps.filter(rep =>
    !form?.salesHeadId || !rep.salesHeadId || rep.salesHeadId.replace(/^member-/, '') === form.salesHeadId.replace(/^member-/, '')
  ), [salesReps, form?.salesHeadId]);

  const visibleCustomers = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return customers.filter(customer => (showInactive || customer.status !== 'inactive') && (!normalized || [
      customer.id, customer.fullName, customer.shopName, customer.mobile, customer.city,
      customer.gstNumber, customer.assignedSalesHeadName, customer.assignedSalesRepName
    ].some(value => String(value || '').toLowerCase().includes(normalized))));
  }, [customers, query, showInactive]);

  const beginAdd = () => {
    setEditingId('');
    const salesHeadId = salesHeads[0]?.id || '';
    const firstCompatibleRep = salesReps.find(rep =>
      !salesHeadId || !rep.salesHeadId || rep.salesHeadId.replace(/^member-/, '') === salesHeadId.replace(/^member-/, '')
    ) || salesReps[0];
    setForm({ ...emptyForm, salesHeadId, salesRepId: firstCompatibleRep?.id || '' });
    setError('');
    setNotice('');
  };
  const beginEdit = (customer: CustomerEntry) => {
    setEditingId(customer.id);
    setForm({
      id: customer.id, fullName: customer.fullName || '', shopName: customer.shopName || '',
      mobile: customer.mobile || '', email: customer.email || '', address: customer.address || '',
      area: customer.area || '', city: customer.city || '', state: customer.state || 'Gujarat',
      pincode: customer.pincode || '', gstNumber: customer.gstNumber || '',
      businessType: customer.businessType || 'Retailer / Dealer',
      salesHeadId: customer.assignedSalesHeadId || '', salesRepId: customer.assignedSalesRepId || '',
      password: ''
    });
    setError('');
    setNotice('');
  };
  const updateField = (key: keyof CustomerForm, value: string) => {
    setForm(current => {
      if (!current) return current;
      if (key === 'salesHeadId') {
        const nextRep = salesReps.find(rep => rep.id === current.salesRepId && (!value || !rep.salesHeadId || rep.salesHeadId.replace(/^member-/, '') === value.replace(/^member-/, '')));
        return { ...current, salesHeadId: value, salesRepId: nextRep?.id || '' };
      }
      return { ...current, [key]: value };
    });
  };

  const saveCustomer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const isEditing = Boolean(editingId);
      const response = await fetch(isEditing
        ? `/api/accounting/customers/${encodeURIComponent(editingId)}`
        : '/api/accounting/customers', {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          salesHeadId: form.salesHeadId,
          salesRepId: form.salesRepId
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Customer could not be saved.');
      setForm(null);
      setNotice(payload.message || 'Customer saved.');
      await loadDirectory();
    } catch (saveError: any) {
      setError(saveError?.message || 'Customer could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100';
  const labelClass = 'mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500';
  const counts = {
    total: customers.length,
    active: customers.filter(customer => customer.status !== 'inactive').length,
    reps: new Set(customers.map(customer => customer.assignedSalesRepId).filter(Boolean)).size
  };

  return (
    <section className="mx-auto w-full max-w-7xl space-y-4 p-2 sm:p-4 md:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">Accounting Department</p>
          <h1 className="mt-1 text-xl font-black text-slate-900 sm:text-2xl">Manage Customers</h1>
          <p className="mt-1 text-sm text-slate-500">Create customer accounts and manage Sales Head and Sales Representative assignments.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void loadDirectory()} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 shadow-sm">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button type="button" onClick={beginAdd} className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-black text-slate-950 shadow-sm hover:bg-amber-400">
            <Plus className="h-4 w-4" /> Add Customer
          </button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-bold uppercase text-slate-500">All customer accounts</p><p className="mt-1 text-2xl font-black text-slate-900">{counts.total}</p></div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm"><p className="text-xs font-bold uppercase text-emerald-800">Active accounts</p><p className="mt-1 text-2xl font-black text-emerald-900">{counts.active}</p></div>
        <div className="col-span-2 rounded-2xl border border-blue-200 bg-blue-50 p-4 shadow-sm lg:col-span-1"><p className="text-xs font-bold uppercase text-blue-800">Representatives with accounts</p><p className="mt-1 flex items-center gap-2 text-2xl font-black text-blue-900"><Users className="h-5 w-5" />{counts.reps}</p></div>
      </div>

      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{notice}</div>}
      {error && !form && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{error}</div>}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search customer, mobile, GST, Sales Head or Sales Rep" className={`${inputClass} pl-9`} aria-label="Search customer accounts" />
        </div>
        <label className="flex items-center gap-2 px-2 text-sm font-semibold text-slate-600">
          <input type="checkbox" checked={showInactive} onChange={event => setShowInactive(event.target.checked)} className="h-4 w-4 accent-amber-500" />
          Include inactive
        </label>
      </div>

      {form && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <form onSubmit={saveCustomer} className="max-h-[94dvh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div><p className="text-xs font-bold uppercase tracking-wide text-amber-700">Customer Account</p><h2 className="text-xl font-black text-slate-900">{editingId ? 'Edit Customer' : 'Add New Customer'}</h2></div>
              <button type="button" onClick={() => setForm(null)} aria-label="Close form" className="rounded-xl bg-slate-100 p-2 text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{error}</div>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={labelClass}>Shop / Firm name *</span><input required value={form.shopName} onChange={event => updateField('shopName', event.target.value)} className={inputClass} /></label>
              <label><span className={labelClass}>Contact person</span><input value={form.fullName} onChange={event => updateField('fullName', event.target.value)} className={inputClass} /></label>
              <label><span className={labelClass}>Mobile / login ID *</span><input required inputMode="numeric" maxLength={10} pattern="[0-9]{10}" value={form.mobile} onChange={event => updateField('mobile', event.target.value.replace(/\D/g, '').slice(0, 10))} className={inputClass} /></label>
              <label><span className={labelClass}>Email</span><input type="email" value={form.email} onChange={event => updateField('email', event.target.value)} className={inputClass} /></label>
              <label className="sm:col-span-2"><span className={labelClass}>Address *</span><input required value={form.address} onChange={event => updateField('address', event.target.value)} className={inputClass} /></label>
              <label><span className={labelClass}>Area</span><input value={form.area} onChange={event => updateField('area', event.target.value)} className={inputClass} /></label>
              <label><span className={labelClass}>City *</span><input required value={form.city} onChange={event => updateField('city', event.target.value)} className={inputClass} /></label>
              <label><span className={labelClass}>State</span><input value={form.state} onChange={event => updateField('state', event.target.value)} className={inputClass} /></label>
              <label><span className={labelClass}>PIN code</span><input inputMode="numeric" value={form.pincode} onChange={event => updateField('pincode', event.target.value)} className={inputClass} /></label>
              <label><span className={labelClass}>GST number</span><input value={form.gstNumber} onChange={event => updateField('gstNumber', event.target.value)} className={inputClass} /></label>
              <label><span className={labelClass}>Business type *</span><select required value={form.businessType} onChange={event => updateField('businessType', event.target.value)} className={inputClass}>{businessTypes.map(type => <option key={type}>{type}</option>)}</select></label>
              <label><span className={labelClass}>Sales Head</span><select value={form.salesHeadId} onChange={event => updateField('salesHeadId', event.target.value)} className={inputClass}><option value="">No Sales Head</option>{salesHeads.map(head => <option key={head.id} value={head.id}>{head.name}</option>)}</select></label>
              <label><span className={labelClass}>Sales Representative *</span><select required value={form.salesRepId} onChange={event => updateField('salesRepId', event.target.value)} className={inputClass}><option value="">Select representative</option>{filteredReps.map(rep => <option key={rep.id} value={rep.id}>{rep.name}{rep.mobile ? ` · ${rep.mobile}` : ''}</option>)}</select></label>
              <label className="sm:col-span-2"><span className={labelClass}>Login password {editingId ? '(leave blank to keep current)' : '(optional; defaults to mobile number)'}</span><input type="password" autoComplete="new-password" value={form.password} onChange={event => updateField('password', event.target.value)} className={inputClass} /></label>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setForm(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600">Cancel</button>
              <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-black text-slate-950 disabled:opacity-60"><Save className="h-4 w-4" />{saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Customer'}</button>
            </div>
          </form>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><h2 className="font-black text-slate-900">Customer Directory</h2><span className="text-xs font-bold text-slate-500">{visibleCustomers.length} accounts</span></div>
        {loading ? <div className="p-8 text-center text-sm font-semibold text-slate-500">Loading customer accounts…</div>
          : visibleCustomers.length === 0 ? <div className="p-8 text-center text-sm text-slate-500"><Building2 className="mx-auto mb-2 h-7 w-7 text-slate-300" />No customer accounts found.</div>
          : <div className="divide-y divide-slate-100">
            {visibleCustomers.map(customer => (
              <article key={customer.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800"><Building2 className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="truncate font-black text-slate-900">{customer.shopName}</h3><span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${customer.status === 'inactive' ? 'bg-slate-100 text-slate-500' : 'bg-emerald-100 text-emerald-700'}`}>{customer.status || 'active'}</span></div>
                    <p className="mt-0.5 text-xs text-slate-500">{customer.fullName || 'Contact not added'} · {customer.mobile} · {customer.city || 'City not set'}</p>
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-600"><span className="inline-flex items-center gap-1"><UserRound className="h-3.5 w-3.5 text-amber-700" />{customer.assignedSalesHeadName || 'No Sales Head'}</span><span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-blue-700" />{customer.assignedSalesRepName || 'No Sales Rep'}</span></p>
                    <p className="mt-1 text-[10px] font-mono text-slate-400">ID: {customer.id}{customer.gstNumber ? ` · GST: ${customer.gstNumber}` : ''}</p>
                  </div>
                </div>
                <button type="button" onClick={() => beginEdit(customer)} className="inline-flex items-center justify-center gap-2 self-stretch rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:border-amber-300 hover:bg-amber-50 sm:self-center"><Pencil className="h-4 w-4" />Edit</button>
              </article>
            ))}
          </div>}
      </div>
    </section>
  );
};
