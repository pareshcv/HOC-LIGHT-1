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
type PrintLayout = 'ten' | 'six';
type PrintableAddress = {
  shopName: string;
  contactPerson: string;
  mobile: string;
  address: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
};
type BulkPrintEntry = {
  customer: CustomerEntry;
  address: PrintableAddress;
  copies: number;
  layout: PrintLayout;
};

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
  const [printQuantity, setPrintQuantity] = useState('1');
  const [printLayout, setPrintLayout] = useState<PrintLayout>('ten');
  const [bulkPrintQueue, setBulkPrintQueue] = useState<BulkPrintEntry[]>([]);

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
  }).sort((left, right) => left.shopName.localeCompare(right.shopName, undefined, { sensitivity: 'base', numeric: true }));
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

  const printAddressLabels = (entries: BulkPrintEntry[]) => {
    if (!entries.length) return;
    const copies = entries.flatMap(entry => Array.from({ length: entry.copies }, () => entry));
    const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char] || char));
    const popup = window.open('', '_blank', 'width=800,height=650');
    if (!popup) {
      setError('Allow pop-ups to print the selected customer address.');
      return;
    }
    const handleIcon = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 22V9a3 3 0 0 1 6 0v11-13a3 3 0 0 1 6 0v13-11a3 3 0 0 1 6 0v12-8a3 3 0 0 1 6 0v13c0 9-5 15-14 15h-2c-5 0-8-3-11-7l-5-7a3 3 0 0 1 5-4l4 5"/><path d="m17 8 7-5 7 5M24 3v8"/></svg>';
    const dryIcon = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 22a19 19 0 0 1 38 0H5Z"/><path d="M24 22v17a5 5 0 0 0 10 0M12 29v3m12-3v3m12-3v3"/></svg>';
    const fragileIcon = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M15 5h18l-3 15a9 9 0 0 1-6 7v12m-8 4h16m-8-16-5-7 7-5-4-8"/></svg>';
    const symbols = `<aside class="handling" aria-label="Handle with care, keep dry, fragile"><div class="handling-item">${handleIcon}<span>HANDLE<br>WITH CARE</span></div><div class="handling-item">${dryIcon}<span>KEEP DRY</span></div><div class="handling-item">${fragileIcon}<span>FRAGILE</span></div></aside>`;
    const labelMarkup = (entry: BulkPrintEntry) => {
      const { customer, address, layout } = entry;
      const addressLines = [address.address, address.area, [address.city, address.state, address.pincode].filter(Boolean).join(' — ')].filter(Boolean);
      const titleMaxSize = layout === 'ten' ? 13 : 18;
      const addressMaxSize = layout === 'ten' ? 9 : 14;
      const titleMinSize = layout === 'ten' ? 10 : 12;
      const addressMinSize = layout === 'ten' ? 6 : 8;
      return `<article class="label label-${layout}"><div class="label-copy">
        <div class="recipient"><span class="to">TO:</span><h1 class="fit-title" data-max-size="${titleMaxSize}" data-min-size="${titleMinSize}">${escapeHtml(address.shopName)}</h1></div>
        <div class="address-lines" data-max-size="${addressMaxSize}" data-min-size="${addressMinSize}">${addressLines.map(line => `<p class="fit-address">${escapeHtml(line)}</p>`).join('')}</div>
        <div class="contact"><p class="contact-row"><strong>Contact:</strong><span class="fit-inline" data-max-size="${addressMaxSize}" data-min-size="${addressMinSize}">${escapeHtml(address.contactPerson)}</span></p><p class="contact-row"><strong>Mobile:</strong><span class="fit-inline" data-max-size="${addressMaxSize}" data-min-size="${addressMinSize}">${escapeHtml(address.mobile || customer.mobile)}</span></p></div>
      </div>${symbols}</article>`;
    };
    const sheets = (layout: PrintLayout) => {
      const perSheet = layout === 'ten' ? 10 : 6;
      const selected = copies.filter(entry => entry.layout === layout);
      const pages: string[] = [];
      for (let start = 0; start < selected.length; start += perSheet) {
        const cells = selected.slice(start, start + perSheet).map(labelMarkup);
        while (cells.length < perSheet) cells.push('<article class="label label-empty" aria-hidden="true"></article>');
        pages.push(`<section class="sheet sheet-${layout}">${cells.join('')}</section>`);
      }
      return pages.join('');
    };
    popup.document.open();
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Customer Address Labels</title><style>
      *{box-sizing:border-box}html,body{margin:0;color:#111;font-family:Arial,sans-serif}.sheet{display:grid;break-after:page;page-break-after:always}.sheet:last-child{break-after:auto;page-break-after:auto}
      .sheet-ten{page:labels-portrait;width:210mm;height:297mm;padding:5mm;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(5,minmax(0,1fr));gap:1.2mm}
      .sheet-six{page:labels-landscape;width:297mm;height:210mm;padding:6mm;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));gap:2mm}
      .label{min-width:0;min-height:0;border:1px solid #111;padding:2.2mm;display:grid;grid-template-columns:minmax(0,1fr) 21mm;gap:2mm;align-items:stretch}.label-six{padding:2.5mm;grid-template-columns:minmax(0,1fr) 21mm;gap:2mm}.label-copy{min-width:0;min-height:0;display:grid;grid-template-rows:14mm minmax(0,1fr) 11mm;gap:.8mm;overflow:hidden}.label-six .label-copy{grid-template-rows:15mm minmax(0,1fr) 13mm;gap:1mm}.recipient{min-width:0;min-height:0;display:grid;grid-template-columns:10mm minmax(0,1fr);align-items:stretch;border:1px solid #111;overflow:hidden}.to{display:flex;align-items:center;justify-content:center;border-right:1px solid #111;font-weight:700;font-size:10px}.recipient h1{display:flex;align-items:center;justify-content:center;text-align:center;min-width:0;min-height:0;width:100%;height:100%;overflow:hidden;margin:0;padding:1mm 1.5mm;font-weight:900;color:#050505;line-height:1.02;overflow-wrap:anywhere;word-break:normal}.address-lines{display:flex;flex-direction:column;justify-content:center;min-width:0;min-height:0;overflow:hidden}.address-lines p{margin:0;font-size:9pt;line-height:1.1;font-weight:500;overflow-wrap:anywhere;word-break:break-word}.label-six .address-lines p{font-size:14pt}.contact{min-width:0;min-height:0;display:grid;grid-template-rows:repeat(2,minmax(0,1fr));gap:.4mm;border-top:1px solid #777;padding-top:.5mm;overflow:hidden}.contact-row{min-width:0;min-height:0;display:grid;grid-template-columns:15mm minmax(0,1fr);align-items:center;gap:1mm;margin:0;font-size:9pt;line-height:1.05;overflow:hidden}.label-six .contact-row{grid-template-columns:16mm minmax(0,1fr);font-size:10pt}.contact-row strong{font-weight:800}.fit-inline{display:flex;align-items:center;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;overflow-wrap:anywhere}.handling{min-width:0;min-height:0;display:grid;grid-template-rows:repeat(3,minmax(0,1fr));gap:1mm}.handling-item{min-width:0;min-height:0;border:1px solid #111;border-radius:1.2mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:.3mm;font-size:6px;line-height:1.05;font-weight:800;background:linear-gradient(145deg,#fff,#f1f3f5)}.label-six .handling-item{font-size:7px}.handling-item svg{width:94%;height:68%;max-height:68%;fill:none;stroke:#111;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.label-empty{border:0}
      @page labels-portrait{size:A4 portrait;margin:0}@page labels-landscape{size:A4 landscape;margin:0}
      @media screen{body{padding:12px;background:#eee}.preview-tools{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px;max-width:1100px;margin:0 auto 14px;padding:10px 14px;background:#fff;border:1px solid #d6dbe1;border-radius:10px;box-shadow:0 2px 10px #0002}.preview-tools strong{font-size:14px}.preview-tools span{color:#5d6670;font-size:12px}.preview-actions{display:flex;gap:8px}.preview-actions button{border:0;border-radius:7px;padding:9px 14px;font-weight:700;cursor:pointer}.print-now{background:#111;color:#fff}.close-preview{background:#e9edf1;color:#111}.sheet{margin:0 auto 16px;background:#fff;box-shadow:0 1px 8px #888}}
      @media screen and (max-width:720px){.sheet-ten{width:100vw;height:141.4vw;padding:1.7vw}.sheet-six{width:141.4vw;height:100vw}.sheet-ten,.sheet-six{gap:.4vw}.label{padding:.75vw;grid-template-columns:minmax(0,1fr) 7.5vw;gap:.5vw}.label-six{padding:1vw;grid-template-columns:minmax(0,1fr) 7.5vw}.handling-item svg{width:94%;height:68%}}
      @media print{html,body{margin:0;padding:0}.preview-tools{display:none!important}.sheet{margin:0;box-shadow:none}}
    </style></head><body><nav class="preview-tools"><div><strong>Address label preview</strong><br><span>Review the A4 layout, then choose Print.</span></div><div class="preview-actions"><button id="close-preview" class="close-preview" type="button">Close</button><button id="print-now" class="print-now" type="button">Print</button></div></nav>${sheets('ten')}${sheets('six')}<script>
      const overflows = element => element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1;
      const fitText = (element, maxSize, minSize) => { let size = maxSize; element.style.fontSize = size + 'pt'; while (size > minSize && overflows(element)) { size = Math.max(minSize, size - .5); element.style.fontSize = size + 'pt'; } return size; };
      const renderedLines = box => Array.from(box.querySelectorAll('.fit-address')).reduce((total, paragraph) => { const range = document.createRange(); range.selectNodeContents(paragraph); return total + range.getClientRects().length; }, 0);
      const fitPrintContent = () => {
        document.querySelectorAll('.label').forEach(label => {
          const title = label.querySelector('.fit-title');
          const address = label.querySelector('.address-lines');
          if (!title || !address) return;
          const titleSize = fitText(title, Number(title.dataset.maxSize) || 18, Number(title.dataset.minSize) || 8);
          const addressMax = Math.min(Number(address.dataset.maxSize) || 12, titleSize - 4);
          const addressMin = Number(address.dataset.minSize) || 7;
          address.querySelectorAll('.fit-address').forEach(element => { element.style.fontSize = addressMax + 'pt'; });
          while ((overflows(address) || renderedLines(address) > 4) && addressMax > addressMin) {
            const current = Number.parseFloat(address.querySelector('.fit-address')?.style.fontSize || String(addressMax));
            const next = Math.max(addressMin, current - .5);
            address.querySelectorAll('.fit-address').forEach(element => { element.style.fontSize = next + 'pt'; });
            if (next === addressMin) break;
          }
        });
        document.querySelectorAll('.fit-inline').forEach(element => fitText(element, Number(element.dataset.maxSize) || 12, Number(element.dataset.minSize) || 7));
      };
      window.addEventListener('load', fitPrintContent);window.addEventListener('beforeprint', fitPrintContent);window.addEventListener('resize', fitPrintContent);
      document.getElementById('print-now').addEventListener('click', () => { fitPrintContent(); window.print(); });
      document.getElementById('close-preview').addEventListener('click', () => window.close());
    </script></body></html>`);
    popup.document.close();
    popup.focus();
  };

  const getSelectedPrintEntry = (): BulkPrintEntry | null => {
    if (!printCustomer || !selectedPrintAddress) return null;
    const copies = Number(printQuantity);
    if (!Number.isInteger(copies) || copies < 1 || copies > 500) {
      setError('Enter a print quantity between 1 and 500.');
      return null;
    }
    setError('');
    return {
      customer: printCustomer,
      address: {
        shopName: selectedPrintAddress.shopName || printCustomer.shopName,
        contactPerson: selectedPrintAddress.contactPerson || '',
        mobile: selectedPrintAddress.mobile || printCustomer.mobile,
        address: selectedPrintAddress.address || '',
        area: selectedPrintAddress.area || '',
        city: selectedPrintAddress.city || '',
        state: selectedPrintAddress.state || '',
        pincode: selectedPrintAddress.pincode || ''
      },
      copies,
      layout: printLayout
    };
  };

  const addSelectedAddressToBulk = () => {
    const entry = getSelectedPrintEntry();
    if (!entry) return;
    setBulkPrintQueue(queue => [...queue, entry]);
    setNotice(`${entry.copies} label${entry.copies === 1 ? '' : 's'} added to the bulk print list.`);
  };

  const printSelectedAddress = () => {
    const entry = getSelectedPrintEntry();
    if (entry) printAddressLabels([entry]);
  };

  const printBulkAddresses = () => {
    if (bulkPrintQueue.length) printAddressLabels(bulkPrintQueue);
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
              {selectedPrintAddress && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700"><p className="font-black text-slate-900">To: {selectedPrintAddress.shopName}</p><p>{selectedPrintAddress.address}{selectedPrintAddress.area ? `, ${selectedPrintAddress.area}` : ''}</p><p>{[selectedPrintAddress.city, selectedPrintAddress.state, selectedPrintAddress.pincode].filter(Boolean).join(', ')}</p><p className="mt-2">{selectedPrintAddress.contactPerson || ''} · {selectedPrintAddress.mobile || printCustomer?.mobile}</p></div>}
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className={labelClass} htmlFor="address-print-quantity">Number of prints</label><input id="address-print-quantity" type="number" min="1" max="500" step="1" value={printQuantity} onChange={event => setPrintQuantity(event.target.value)} className={inputClass} /></div>
                <div><label className={labelClass} htmlFor="address-print-layout">A4 layout</label><select id="address-print-layout" value={printLayout} onChange={event => setPrintLayout(event.target.value as PrintLayout)} className={inputClass}><option value="ten">A4 · 10 labels per page</option><option value="six">A4 landscape · 6 labels per page</option></select></div>
              </div>
              {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{error}</div>}
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2"><p className="text-sm font-black text-slate-800">Bulk print list <span className="text-xs font-semibold text-slate-500">({bulkPrintQueue.reduce((total, entry) => total + entry.copies, 0)} labels)</span></p><button type="button" onClick={() => setBulkPrintQueue([])} disabled={!bulkPrintQueue.length} className="text-xs font-bold text-rose-700 disabled:opacity-40">Clear list</button></div>
                {bulkPrintQueue.length > 0 && <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-xs text-slate-600">{bulkPrintQueue.map((entry, index) => <li key={`${entry.customer.id}-${entry.address.shopName}-${index}`} className="flex items-center justify-between gap-3"><span className="min-w-0 truncate">{entry.address.shopName} · A4 {entry.layout === 'ten' ? '10-up portrait' : '6-up landscape'} · × {entry.copies}</span><button type="button" onClick={() => setBulkPrintQueue(queue => queue.filter((_, queueIndex) => queueIndex !== index))} aria-label={`Remove ${entry.address.shopName} from bulk list`} className="shrink-0 font-bold text-rose-700">Remove</button></li>)}</ul>}
              </div>
              <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setIsPrintAddressOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600">Close</button><button type="button" disabled={!selectedPrintAddress} onClick={addSelectedAddressToBulk} className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-black text-amber-900 disabled:opacity-40">Add to bulk</button><button type="button" disabled={!bulkPrintQueue.length} onClick={printBulkAddresses} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-black text-slate-800 disabled:opacity-40"><Printer className="h-4 w-4" /> Print bulk</button><button type="button" disabled={!selectedPrintAddress} onClick={printSelectedAddress} className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-black text-slate-950 disabled:opacity-40"><Printer className="h-4 w-4" /> Print selected</button></div>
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
