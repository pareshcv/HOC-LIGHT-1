import React, { useEffect, useMemo, useState } from 'react';
import { Customer } from '../types';
import { AddCustomerModal } from '../components/admin/AddCustomerModal';
import { CustomerAssignmentOption, CustomerEditModal } from '../components/dashboard/CustomerEditModal';
import { Building2, Search, Plus, Pencil, X, Save, Users, RefreshCw } from 'lucide-react';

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
  assignedSalesRepRole?: 'SALES_HEAD' | 'SALES_REPRESENTATIVE';
};
type SalesPerson = CustomerAssignmentOption;

export const AccountingCustomerManagementPage: React.FC = () => {
  const [customers, setCustomers] = useState<CustomerEntry[]>([]);
  const [salesReps, setSalesReps] = useState<SalesPerson[]>([]);
  const [query, setQuery] = useState('');
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const loadDirectory = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/accounting/customer-directory');
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not load customer directory.');
      setCustomers(Array.isArray(payload.customers) ? payload.customers : []);
      setSalesReps(Array.isArray(payload.salesReps) ? payload.salesReps : []);
    } catch (loadError: any) {
      setError(loadError?.message || 'Could not load customer directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadDirectory(); }, []);

  const visibleCustomers = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return customers.filter(customer => (showInactive || customer.status !== 'inactive') && (!normalized || [
      customer.id, customer.fullName, customer.shopName, customer.mobile, customer.city,
      customer.gstNumber, customer.assignedSalesRepName
    ].some(value => String(value || '').toLowerCase().includes(normalized))));
  }, [customers, query, showInactive]);

  const beginAdd = () => {
    setError('');
    setNotice('');
    setIsAddCustomerOpen(true);
  };
  const beginEdit = (customer: CustomerEntry) => {
    setError('');
    setNotice('');
    setEditingCustomer(customer);
  };
  const handleCustomerSaved = () => {
    setEditingCustomer(null);
    setNotice('Customer account updated.');
    void loadDirectory();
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
          <p className="mt-1 text-sm text-slate-500">Assign each customer to a Sales Representative or Sales Head from one list.</p>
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
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-600"><span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-blue-700" />{customer.assignedSalesRepRole === 'SALES_HEAD' ? 'Sales Head' : 'Sales Representative'}: {customer.assignedSalesRepName || 'Not assigned'}</span></p>
                    <p className="mt-1 text-[10px] font-mono text-slate-400">ID: {customer.id}{customer.gstNumber ? ` · GST: ${customer.gstNumber}` : ''}</p>
                  </div>
                </div>
                <button type="button" onClick={() => beginEdit(customer)} className="inline-flex items-center justify-center gap-2 self-stretch rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:border-amber-300 hover:bg-amber-50 sm:self-center"><Pencil className="h-4 w-4" />Edit</button>
              </article>
            ))}
          </div>}
      </div>

      <AddCustomerModal
        isOpen={isAddCustomerOpen}
        onClose={() => setIsAddCustomerOpen(false)}
        onCustomerAdded={() => { void loadDirectory(); setNotice('Customer account created.'); }}
        currentRep={null}
        assignmentOptions={salesReps}
        submitEndpoint="/api/accounting/customers"
      />

      {editingCustomer && (
        <CustomerEditModal
          customer={editingCustomer as unknown as Customer}
          onClose={() => setEditingCustomer(null)}
          onSaved={handleCustomerSaved}
          assignmentOptions={salesReps}
          saveEndpoint="/api/accounting/customers"
          editorName="Accounting Department"
          editorRole="accounting"
        />
      )}
    </section>
  );
};
