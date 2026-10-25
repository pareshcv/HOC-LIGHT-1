import React, { useEffect, useMemo, useState } from 'react';
import { Customer, CustomerDeliveryAddress } from '../types';
import { AddCustomerModal } from '../components/admin/AddCustomerModal';
import { CustomerAssignmentOption, CustomerEditModal } from '../components/dashboard/CustomerEditModal';
import { Building2, Search, Plus, Pencil, Users, RefreshCw, Printer, X } from 'lucide-react';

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
  deliveryAddresses?: CustomerDeliveryAddress[];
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
  const [isPrintAddressOpen, setIsPrintAddressOpen] = useState(false);
  const [printSearch, setPrintSearch] = useState('');
  const [printCustomerId, setPrintCustomerId] = useState('');
  const [printAddressKey, setPrintAddressKey] = useState('main');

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

  const printCustomerMatches = customers.filter(customer => {
    const term = printSearch.trim().toLowerCase();
    return !term || [customer.id, customer.shopName, customer.fullName, customer.mobile, customer.city]
      .some(value => String(value || '').toLowerCase().includes(term));
  });
  const printCustomer = customers.find(customer => customer.id === printCustomerId) || null;
  const printAddresses = printCustomer ? [
    { key: 'main', label: `Main Address — ${printCustomer.shopName}`, shopName: printCustomer.shopName, contactPerson: printCustomer.fullName || '', mobile: printCustomer.mobile, address: printCustomer.address || '', area: printCustomer.area || '', pincode: printCustomer.pincode || '', city: printCustomer.city || '', state: printCustomer.state || '' },
    ...(printCustomer.deliveryAddresses || []).map((address, index) => ({
      key: `delivery-${index}`,
      label: `Address ${index + 1} — ${address.shopName}`,
      ...address
    }))
  ] : [];
  const selectedPrintAddress = printAddresses.find(address => address.key === printAddressKey) || printAddresses[0];

  const printSelectedAddress = () => {
    if (!printCustomer || !selectedPrintAddress) return;
    const escapeHtml = (value: unknown) => String(value || '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char] || char));
    const popup = window.open('', '_blank', 'width=800,height=650');
    if (!popup) {
      setError('Allow pop-ups to print the selected customer address.');
      return;
    }
    const addressLines = [
      selectedPrintAddress.address,
      selectedPrintAddress.area,
      [selectedPrintAddress.city, selectedPrintAddress.state, selectedPrintAddress.pincode].filter(Boolean).join(' — ')
    ].filter(Boolean);
    popup.document.open();
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Customer Address</title><style>
      *{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#111;margin:0;padding:24px}
      .card{max-width:680px;margin:0 auto;border:2px solid #111;padding:24px;border-radius:8px}
      .eyebrow{font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#555;margin:0 0 12px}
      h1{font-size:24px;margin:0 0 18px}p{font-size:16px;line-height:1.55;margin:6px 0}
      .contact{margin-top:16px;padding-top:12px;border-top:1px solid #bbb}
      @media print{body{padding:0}.card{border:2px solid #111;border-radius:0;max-width:none}}
    </style></head><body><main class="card">
      <p class="eyebrow">HOC LIGHT · Customer Delivery Address</p>
      <h1>${escapeHtml(selectedPrintAddress.shopName)}</h1>
      ${addressLines.map(line => `<p>${escapeHtml(line)}</p>`).join('')}
      <div class="contact"><p><strong>Contact:</strong> ${escapeHtml(selectedPrintAddress.contactPerson || printCustomer.fullName || printCustomer.shopName)}</p>
      <p><strong>Mobile:</strong> ${escapeHtml(selectedPrintAddress.mobile)}</p>
      <p><strong>Customer Account:</strong> ${escapeHtml(printCustomer.shopName)} · ${escapeHtml(printCustomer.id)}</p></div>
    </main><script>window.onload=()=>setTimeout(()=>window.print(),250)</script></body></html>`);
    popup.document.close();
    popup.focus();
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
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setIsPrintAddressOpen(true)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50">
            <Printer className="h-4 w-4" /> Print Address
          </button>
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
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{error}</div>}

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

      {isPrintAddressOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="print-address-title">
          <div className="my-auto w-full max-w-xl rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div><p className="text-xs font-bold uppercase tracking-wider text-amber-700">Accounting Department</p><h2 id="print-address-title" className="text-lg font-black text-slate-900">Print Customer Address</h2></div>
              <button type="button" onClick={() => setIsPrintAddressOpen(false)} aria-label="Close address printing" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 space-y-4">
              <div><label className={labelClass}>Search customer</label><input value={printSearch} onChange={event => { setPrintSearch(event.target.value); setPrintCustomerId(''); setPrintAddressKey('main'); }} placeholder="Search by shop, contact, mobile, or ID" className={inputClass} /></div>
              <div><label className={labelClass}>Customer</label><select value={printCustomerId} onChange={event => { setPrintCustomerId(event.target.value); setPrintAddressKey('main'); }} className={inputClass}><option value="">Select customer</option>{printCustomerMatches.map(customer => <option key={customer.id} value={customer.id}>{customer.shopName} · {customer.mobile}</option>)}</select></div>
              <div><label className={labelClass}>Address to print</label><select value={selectedPrintAddress?.key || 'main'} disabled={!printCustomer} onChange={event => setPrintAddressKey(event.target.value)} className={inputClass}>{printAddresses.map(address => <option key={address.key} value={address.key}>{address.label}</option>)}</select></div>
              {selectedPrintAddress && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700"><p className="font-bold">{selectedPrintAddress.shopName}</p><p>{selectedPrintAddress.address}{selectedPrintAddress.area ? `, ${selectedPrintAddress.area}` : ''}</p><p>{[selectedPrintAddress.city, selectedPrintAddress.state, selectedPrintAddress.pincode].filter(Boolean).join(', ')}</p><p className="mt-2">{selectedPrintAddress.contactPerson || printCustomer?.fullName || printCustomer?.shopName} · {selectedPrintAddress.mobile}</p></div>}
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setIsPrintAddressOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600">Cancel</button><button type="button" disabled={!selectedPrintAddress} onClick={printSelectedAddress} className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-black text-slate-950 disabled:opacity-40"><Printer className="h-4 w-4" /> Print selected</button></div>
            </div>
          </div>
        </div>
      )}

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
