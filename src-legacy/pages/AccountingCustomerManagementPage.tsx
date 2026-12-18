import React, { useEffect, useMemo, useState } from 'react';
import { Customer, CustomerDeliveryAddress } from '../types';
import { useCatalogue } from '../context/CatalogueContext';
import { AddCustomerModal } from '../components/admin/AddCustomerModal';
import { CustomerAssignmentOption, CustomerEditModal } from '../components/dashboard/CustomerEditModal';
import { sortCustomersAZ } from '../utils/customerDirectoryUtils';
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
  defaultDeliveryAddressKey?: string;
};
type SalesPerson = CustomerAssignmentOption;
type PrintLayout = 'ten' | 'six';
type PrintableAddress = {
  key?: string;
  isDefault?: boolean;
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

const getDefaultAddressKey = (customer: CustomerEntry): string => {
  const key = String(customer.defaultDeliveryAddressKey || 'main');
  if (key === 'main') return 'main';
  return customer.deliveryAddresses?.some(address => address.id && key === `delivery:${address.id}`) ? key : 'main';
};

export const AccountingCustomerManagementPage: React.FC = () => {
  const { settings } = useCatalogue();
  const [customers, setCustomers] = useState<CustomerEntry[]>([]);
  const [customerCursor, setCustomerCursor] = useState<string | null>(null);
  const [customerHasMore, setCustomerHasMore] = useState(false);
  const [customerTotal, setCustomerTotal] = useState(0);
  const [accountTotals, setAccountTotals] = useState({ total: 0, active: 0, reps: 0 });
  const [loadingMore, setLoadingMore] = useState(false);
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
  const [printCustomers, setPrintCustomers] = useState<CustomerEntry[]>([]);
  const [printCursor, setPrintCursor] = useState<string | null>(null);
  const [printHasMore, setPrintHasMore] = useState(false);
  const [printLoadingMore, setPrintLoadingMore] = useState(false);
  const [printCustomerId, setPrintCustomerId] = useState('');
  const [printAddressKey, setPrintAddressKey] = useState('main');
  const [printQuantity, setPrintQuantity] = useState('1');
  const [printLayout, setPrintLayout] = useState<PrintLayout>('ten');
  const [bulkPrintQueue, setBulkPrintQueue] = useState<BulkPrintEntry[]>([]);

  const loadDirectory = async (append = false) => {
    if (append ? loadingMore : false) return;
    if (append) setLoadingMore(true); else setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (query.trim()) params.set('q', query.trim());
      if (append && customerCursor) params.set('cursor', customerCursor);
      const response = await fetch(`/api/accounting/customer-directory?${params.toString()}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not load customer directory.');
      const page = Array.isArray(payload.customers) ? payload.customers : [];
      setCustomers(current => append ? [...current, ...page] : page);
      setSalesReps(Array.isArray(payload.salesReps) ? payload.salesReps : []);
      setCustomerCursor(payload.nextCursor || null);
      setCustomerHasMore(Boolean(payload.hasMore));
      setCustomerTotal(Number(payload.totalMatches) || 0);
      setAccountTotals({
        total: Number(payload.accountTotals?.total) || 0,
        active: Number(payload.accountTotals?.active) || 0,
        reps: Number(payload.accountTotals?.reps) || 0
      });
    } catch (loadError: any) {
      setError(loadError?.message || 'Could not load customer directory.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadDirectory(false); }, query.trim() ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [query]);

  const visibleCustomers = useMemo(() => {
    return sortCustomersAZ(customers.filter(customer => (showInactive || customer.status !== 'inactive')));
  }, [customers, showInactive]);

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
    void loadDirectory(false);
  };

  const loadPrintCustomers = async (append = false) => {
    if (append ? printLoadingMore : false) return;
    setPrintLoadingMore(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (printSearch.trim()) params.set('q', printSearch.trim());
      if (append && printCursor) params.set('cursor', printCursor);
      const response = await fetch(`/api/accounting/customer-directory?${params.toString()}`);
      const payload = await response.json();
      if (!response.ok) return;
      const page = Array.isArray(payload.customers) ? payload.customers : [];
      setPrintCustomers(current => append ? [...current, ...page] : page);
      setPrintCursor(payload.nextCursor || null);
      setPrintHasMore(Boolean(payload.hasMore));
    } finally {
      setPrintLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!isPrintAddressOpen) return;
    const timer = window.setTimeout(() => { void loadPrintCustomers(false); }, printSearch.trim() ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [isPrintAddressOpen, printSearch]);

  const printCustomerMatches = [...printCustomers].sort((left, right) => left.shopName.localeCompare(right.shopName, undefined, { sensitivity: 'base', numeric: true }));
  const printCustomer = printCustomers.find(customer => customer.id === printCustomerId) || customers.find(customer => customer.id === printCustomerId) || null;
  const defaultPrintAddressKey = printCustomer ? getDefaultAddressKey(printCustomer) : 'main';
  const printAddresses = printCustomer ? [
    { key: 'main', isDefault: defaultPrintAddressKey === 'main', label: `Main Address — ${printCustomer.shopName}${defaultPrintAddressKey === 'main' ? ' · ✓ DEFAULT' : ''}`, shopName: printCustomer.shopName, contactPerson: printCustomer.fullName || '', mobile: printCustomer.mobile, address: printCustomer.address || '', area: printCustomer.area || '', pincode: printCustomer.pincode || '', city: printCustomer.city || '', state: printCustomer.state || '' },
    ...(printCustomer.deliveryAddresses || []).map((address, index) => {
      const key = address.id ? `delivery:${address.id}` : `delivery-${index}`;
      const isDefault = key === defaultPrintAddressKey;
      return {
        key,
        isDefault,
        label: `Address ${index + 1} — ${address.shopName}${isDefault ? ' · ✓ DEFAULT' : ''}`,
        ...address
      };
    })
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
    const handleSymbolUrl = settings.addressLabelHandleWithCareUrl || '/images/address-labels/handle-with-care.jpg';
        const drySymbolUrl = settings.addressLabelKeepDryUrl || '/images/address-labels/keep-dry.jpg';
        const fragileSymbolUrl = settings.addressLabelFragileUrl || '/images/address-labels/fragile.jpg';
        const symbols = `<aside class="handling" aria-label="Handle with care, keep dry, fragile"><div class="handling-item"><img src="${escapeHtml(handleSymbolUrl)}" alt="Handle with care"></div><div class="handling-item"><img src="${escapeHtml(drySymbolUrl)}" alt="Keep dry"></div><div class="handling-item"><img src="${escapeHtml(fragileSymbolUrl)}" alt="Fragile"></div></aside>`;
    const splitAddressIntoThree = (value: string) => {
      const source = value.trim();
      if (!source) return ['', '', ''];
      const commaParts = source.split(/,\s*/).map((part, index, all) => `${part.trim()}${index < all.length - 1 ? ',' : ''}`).filter(Boolean);
      let parts = commaParts;
      if (parts.length < 3) parts = source.match(/\S+/g) || [];
      if (parts.length < 3) return [...parts, ...Array(3 - parts.length).fill('')];
      let bestLines = [parts[0] || '', parts[1] || '', parts.slice(2).join(' ')];
      let bestScore = Number.POSITIVE_INFINITY;
      for (let firstBreak = 1; firstBreak <= parts.length - 2; firstBreak += 1) {
        for (let secondBreak = firstBreak + 1; secondBreak <= parts.length - 1; secondBreak += 1) {
          const lines = [parts.slice(0, firstBreak).join(' '), parts.slice(firstBreak, secondBreak).join(' '), parts.slice(secondBreak).join(' ')];
          const target = lines.reduce((sum, line) => sum + line.length, 0) / 3;
          const score = lines.reduce((sum, line) => sum + Math.pow(line.length - target, 2), 0);
          if (score < bestScore) { bestScore = score; bestLines = lines; }
        }
      }
      return bestLines;
    };
    const labelMarkup = (entry: BulkPrintEntry) => {
      const { customer, address, layout } = entry;
      const combinedAddress = [address.address, address.area].filter(Boolean).join(', ');
      const addressLines = splitAddressIntoThree(combinedAddress);
      const titleMaxSize = layout === 'ten' ? 16 : 23;
      const bodyMaxSize = titleMaxSize - 3;
      const bodyMinSize = layout === 'ten' ? 7 : 10;
      const titleMinSize = bodyMinSize + 3;
      const contactName = address.contactPerson.trim();
      const mobile = (address.mobile || customer.mobile || '').trim();
      const contactLine = contactName ? `${contactName}${mobile ? ` - ${mobile}` : ''}` : mobile;
      const contactMarkup = contactLine ? `<span class="fit-body fit-single-line" data-max-size="${bodyMaxSize}" data-min-size="${bodyMinSize}"><strong>CONTACT:</strong> ${escapeHtml(contactLine)}</span>` : '';
      const cityStatePinMarkup = [
        address.city ? `<strong>CITY:</strong> ${escapeHtml(address.city)}` : '',
        address.state ? `<strong>STATE:</strong> ${escapeHtml(address.state)}` : '',
        address.pincode ? `<strong>PIN:</strong> ${escapeHtml(address.pincode)}` : ''
      ].filter(Boolean).join(', ');
      const cityStatePinLine = cityStatePinMarkup ? `${cityStatePinMarkup}.` : '';
      const bodyText = (value: string) => `<span class="fit-body" data-max-size="${bodyMaxSize}" data-min-size="${bodyMinSize}">${escapeHtml(value)}</span>`;
      return `<article class="label label-${layout}"><div class="label-copy">
        <div class="recipient"><span class="to fit-body" data-max-size="${bodyMaxSize}" data-min-size="${bodyMinSize}">TO</span><h1 class="fit-title" data-max-size="${titleMaxSize}" data-min-size="${titleMinSize}"><span class="fit-title-text">${escapeHtml(address.shopName)}</span></h1></div>
        ${addressLines.map(line => `<div class="label-line">${bodyText(line)}</div>`).join('')}
        <div class="label-line"><span class="fit-body fit-single-line" data-max-size="${bodyMaxSize}" data-min-size="${bodyMinSize}">${cityStatePinLine}</span></div>
        <div class="label-line">${contactMarkup}</div>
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
      .label{min-width:0;min-height:0;border:1px solid #111;padding:2mm;display:grid;grid-template-columns:minmax(0,1fr) 16.64mm;gap:2mm;align-items:stretch}.label-six{grid-template-columns:minmax(0,1fr) 19.38mm}
      .label-copy{min-width:0;min-height:0;display:grid;grid-template-rows:minmax(0,1.48fr) repeat(5,minmax(0,1fr));gap:0;overflow:hidden}
      .recipient{min-width:0;min-height:0;display:grid;grid-template-columns:10mm minmax(0,1fr);align-items:stretch;border:1px solid #111;overflow:hidden}
      .to{display:flex;align-items:center;justify-content:center;text-align:center;border-right:1px solid #111;padding:0 .5mm;font-weight:800}
      .recipient h1{display:flex;align-items:center;justify-content:center;text-align:center;min-width:0;min-height:0;width:100%;height:100%;overflow:hidden;margin:0;padding:1mm;font-weight:900;color:#050505;line-height:1.02;overflow-wrap:anywhere;word-break:break-word}.fit-title-text{display:block;width:100%;min-width:0;overflow-wrap:anywhere;word-break:break-word;white-space:normal}
      .label-line{display:flex;align-items:center;min-width:0;min-height:0;overflow:hidden;padding:0 1.2mm;border-left:1px solid #111;border-right:1px solid #111;border-bottom:1px solid #111}
      .to.fit-body{display:flex;align-items:center;justify-content:center;text-align:center;font-weight:800;white-space:nowrap}.fit-body{display:block;width:100%;min-width:0;min-height:0;max-height:100%;overflow:hidden;line-height:1.05;overflow-wrap:anywhere;word-break:break-word;font-weight:500}.fit-single-line{white-space:nowrap;overflow-wrap:normal;word-break:normal}.fit-body strong{font-weight:800}
      .handling{min-width:0;min-height:0;display:grid;grid-template-rows:repeat(3,minmax(0,1fr));gap:1mm}
      .handling-item{min-width:0;min-height:0;overflow:hidden;display:grid;place-items:center;padding:0;background:#fff}
      .handling-item img{display:block;width:100%;height:100%;object-fit:fill;object-position:center}
      .label-empty{border:0}
      @page labels-portrait{size:A4 portrait;margin:0}@page labels-landscape{size:A4 landscape;margin:0}
      @media screen{body{padding:12px;background:#eee}.preview-tools{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px;max-width:1100px;margin:0 auto 14px;padding:10px 14px;background:#fff;border:1px solid #d6dbe1;border-radius:10px;box-shadow:0 2px 10px #0002}.preview-tools strong{font-size:14px}.preview-tools span{color:#5d6670;font-size:12px}.preview-actions{display:flex;gap:8px}.preview-actions button{border:0;border-radius:7px;padding:9px 14px;font-weight:700;cursor:pointer}.print-now{background:#111;color:#fff}.close-preview{background:#e9edf1;color:#111}.sheet{margin:0 auto 16px;background:#fff;box-shadow:0 1px 8px #888}}
      @media screen and (max-width:720px){.sheet-ten{width:100vw;height:141.4vw;padding:2.38vw}.sheet-six{width:141.4vw;height:100vw;padding:2.86vw}.sheet-ten,.sheet-six{gap:.4vw}.label{padding:2vw;grid-template-columns:minmax(0,1fr) 16.8%;gap:2%}.label-six{grid-template-columns:minmax(0,1fr) 13.62%}.handling{gap:.5vw}.handling-item{padding:1vw}}
      @media print{html,body{margin:0;padding:0}.preview-tools{display:none!important}.sheet{margin:0;box-shadow:none}}
    </style></head><body><nav class="preview-tools"><div><strong>Address label preview</strong><br><span>Review the A4 layout, then choose Print.</span></div><div class="preview-actions"><button id="close-preview" class="close-preview" type="button">Close</button><button id="print-now" class="print-now" type="button">Print</button></div></nav>${sheets('ten')}${sheets('six')}<script>
      const overflows = element => element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1;
      const fitText = (element, maxSize, minSize) => { let size = maxSize; element.style.fontSize = size + 'pt'; while (size > minSize && overflows(element)) { size = Math.max(minSize, size - .5); element.style.fontSize = size + 'pt'; } return size; };
      const fitPrintContent = () => {
        document.querySelectorAll('.label').forEach(label => {
          const title = label.querySelector('.fit-title');
          const body = Array.from(label.querySelectorAll('.fit-body'));
          if (!title || !body.length) return;
          const titleSize = fitText(title, Number(title.dataset.maxSize) || 16, Number(title.dataset.minSize) || 11);
          const bodyMin = Number(body[0].dataset.minSize) || 8;
          let bodySize = Math.max(bodyMin, Math.min(...body.map(element => Number(element.dataset.maxSize) || 13), titleSize - 3));
          body.forEach(element => { element.style.fontSize = bodySize + 'pt'; });
          while (body.some(overflows) && bodySize > bodyMin) {
            bodySize = Math.max(bodyMin, bodySize - .5);
            body.forEach(element => { element.style.fontSize = bodySize + 'pt'; });
          }
        });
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

  const handlePrintLayoutChange = (layout: PrintLayout) => {
    setPrintLayout(layout);
    setBulkPrintQueue(queue => queue.map(entry => ({ ...entry, layout })));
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
    if (bulkPrintQueue.length) {
      printAddressLabels(bulkPrintQueue.map(entry => ({ ...entry, layout: printLayout })));
    }
  };

  const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100';
  const labelClass = 'mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500';
  return (
    <section className="mx-auto w-full max-w-none space-y-4 p-2 sm:p-4 md:p-6">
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
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-bold uppercase text-slate-500">All customer accounts</p><p className="mt-1 text-2xl font-black text-slate-900">{accountTotals.total}</p><p className="mt-1 text-xs font-medium text-slate-500">Loaded {customers.length} of {customerTotal} matching accounts</p></div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm"><p className="text-xs font-bold uppercase text-emerald-800">Active accounts</p><p className="mt-1 text-2xl font-black text-emerald-900">{accountTotals.active}</p></div>
        <div className="col-span-2 rounded-2xl border border-blue-200 bg-blue-50 p-4 shadow-sm lg:col-span-1"><p className="text-xs font-bold uppercase text-blue-800">Representatives with accounts</p><p className="mt-1 flex items-center gap-2 text-2xl font-black text-blue-900"><Users className="h-5 w-5" />{accountTotals.reps}</p></div>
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

      <div data-theme-surface-level="2" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><h2 className="font-black text-slate-900">Customer Directory</h2><span className="text-xs font-bold text-slate-500">{customerTotal} matching accounts</span></div>
        {loading ? <div className="p-8 text-center text-sm font-semibold text-slate-500">Loading customer accounts…</div>
          : visibleCustomers.length === 0 ? <div className="p-8 text-center text-sm text-slate-500"><Building2 className="mx-auto mb-2 h-7 w-7 text-slate-300" />No customer accounts found.</div>
          : <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleCustomers.map(customer => (
              <article key={customer.id} data-theme-surface-level="3" className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:items-start">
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
        {customerHasMore && <button type="button" onClick={() => { void loadDirectory(true); }} disabled={loadingMore} className="mx-auto my-4 block rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-60">{loadingMore ? 'Loading…' : 'Load next 50 customer accounts'}</button>}
      </div>

      {isPrintAddressOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="print-address-title">
          <div data-theme-print-address-dialog="true" data-theme-customer-form="true" data-theme-surface-level="1" className="my-auto flex w-full max-w-xl max-h-[calc(100dvh-2rem)] flex-col overflow-hidden overscroll-contain rounded-2xl shadow-2xl">
            <div data-theme-navigation className="flex shrink-0 items-center justify-between gap-3 p-4 sm:px-6">
              <div><p className="text-xs font-bold uppercase tracking-wider opacity-85">Accounting Department</p><h2 id="print-address-title" data-theme-foreground="navigation" className="text-lg font-black">Print Customer Address</h2></div>
              <button type="button" onClick={() => setIsPrintAddressOpen(false)} data-print-action="danger" aria-label="Close address printing" className="inline-flex h-9 w-9 items-center justify-center rounded-lg shadow-sm"><X className="h-5 w-5" /></button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              <div><label className={labelClass}>Search customer</label><input value={printSearch} onChange={event => { setPrintSearch(event.target.value); setPrintCustomerId(''); setPrintAddressKey('main'); }} placeholder="Search by shop, contact, mobile, or ID" className={inputClass} /></div>
              <div><label className={labelClass}>Customer</label><select value={printCustomerId} onChange={event => {
                  const nextId = event.target.value;
                  const nextCustomer = printCustomerMatches.find(customer => customer.id === nextId) || customers.find(customer => customer.id === nextId);
                  setPrintCustomerId(nextId);
                  setPrintAddressKey(nextCustomer ? getDefaultAddressKey(nextCustomer) : 'main');
                }} className={inputClass}><option value="">Select customer</option>{printCustomerMatches.map(customer => <option key={customer.id} value={customer.id}>{customer.shopName} · {customer.mobile}</option>)}</select>{printHasMore && <button type="button" onClick={() => { void loadPrintCustomers(true); }} disabled={printLoadingMore} data-print-action="load" className="mt-2 rounded-lg border px-3 py-1 text-xs font-bold shadow-sm disabled:opacity-60">{printLoadingMore ? 'Loading…' : 'Load next 50 customers'}</button>}</div>
              <div><label className={labelClass}>Address to print</label><select value={selectedPrintAddress?.key || 'main'} disabled={!printCustomer} onChange={event => setPrintAddressKey(event.target.value)} className={inputClass}>{printAddresses.map(address => <option key={address.key} value={address.key}>{address.label}</option>)}</select></div>
              {selectedPrintAddress && <div data-theme-customer-address-preview="true" className="rounded-xl border p-3 text-sm"><p className="flex flex-wrap items-center gap-2 font-black"><span>To: {selectedPrintAddress.shopName}</span>{selectedPrintAddress.isDefault && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">✓ Default address</span>}</p><p>{selectedPrintAddress.address}{selectedPrintAddress.area ? `, ${selectedPrintAddress.area}` : ''}</p><p>{[selectedPrintAddress.city, selectedPrintAddress.state, selectedPrintAddress.pincode].filter(Boolean).join(', ')}</p><p className="mt-2">{selectedPrintAddress.contactPerson || ''} · {selectedPrintAddress.mobile || printCustomer?.mobile}</p></div>}
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className={labelClass} htmlFor="address-print-quantity">Number of prints</label><input id="address-print-quantity" type="number" min="1" max="500" step="1" value={printQuantity} onChange={event => setPrintQuantity(event.target.value)} className={inputClass} /></div>
                <div><label className={labelClass} htmlFor="address-print-layout">A4 layout</label><select id="address-print-layout" value={printLayout} onChange={event => handlePrintLayoutChange(event.target.value as PrintLayout)} className={inputClass}><option value="ten">A4 · 10 labels per page</option><option value="six">A4 landscape · 6 labels per page</option></select></div>
              </div>
              {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{error}</div>}
              <div data-theme-surface-level="3" className="rounded-xl border p-3">
                <div className="flex items-center justify-between gap-2"><p className="text-sm font-black text-slate-800">Bulk print list <span className="text-xs font-semibold text-slate-500">({bulkPrintQueue.reduce((total, entry) => total + entry.copies, 0)} labels)</span></p><button type="button" data-print-action="danger-outline" onClick={() => setBulkPrintQueue([])} disabled={!bulkPrintQueue.length} className="rounded-lg border px-2.5 py-1 text-xs font-bold disabled:opacity-40">Clear list</button></div>
                {bulkPrintQueue.length > 0 && <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-xs text-slate-600">{bulkPrintQueue.map((entry, index) => <li key={`${entry.customer.id}-${entry.address.shopName}-${index}`} className="flex items-center justify-between gap-3"><span className="min-w-0 truncate">{entry.address.shopName} · A4 {entry.layout === 'ten' ? '10-up portrait' : '6-up landscape'} · × {entry.copies}</span><button type="button" data-print-action="danger-outline" onClick={() => setBulkPrintQueue(queue => queue.filter((_, queueIndex) => queueIndex !== index))} aria-label={`Remove ${entry.address.shopName} from bulk list`} className="shrink-0 rounded-lg border px-2 py-1 font-bold">Remove</button></li>)}</ul>}
              </div>
              <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setIsPrintAddressOpen(false)} data-print-action="danger" className="rounded-xl px-4 py-2 text-sm font-bold">Close</button><button type="button" disabled={!selectedPrintAddress} onClick={addSelectedAddressToBulk} className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-black text-amber-900 disabled:opacity-40">Add to bulk</button><button type="button" disabled={!bulkPrintQueue.length} onClick={printBulkAddresses} data-print-action="bulk" className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-black disabled:opacity-40"><Printer className="h-4 w-4" /> Print bulk</button><button type="button" disabled={!selectedPrintAddress} onClick={printSelectedAddress} data-print-action="selected" className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-black disabled:opacity-40"><Printer className="h-4 w-4" /> Print selected</button></div>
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

