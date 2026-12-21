import { OrderCardItemMatrix } from '../../components/dashboard/OrderCardItemMatrix';
import React, { useEffect, useRef, useState } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { EnquiryRecord } from '../../types';
import { sortByOldestFirst, sortByNewestFirst } from '../../utils/pipelineDateUtils';
import { sortOrdersUniversally, UNIVERSAL_SORT_OPTIONS, UniversalOrderSortOption } from '../../utils/orderSortingUtils';
import { getAlternatingOrderCardClass } from '../../utils/universalOrderItemUtils';
import { highlightNotificationTarget, useNotificationTargetListener } from '../../utils/notificationNavigation';
import { 
  MessageSquare, 
  Phone, 
  Mail, 
  Building, 
  MapPin, 
  Clock, 
  Trash2, 
  Download, 
  CheckCircle2, 
  ExternalLink,
  Search,
  Filter,
  ArrowUpDown
} from 'lucide-react';

export const AdminEnquiriesPage: React.FC = () => {
  const { enquiries, deleteEnquiry, updateEnquiryStatus, settings } = useCatalogue();
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sortOption, setSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pageEnquiries, setPageEnquiries] = useState<EnquiryRecord[]>([]);
  const [pageCursor, setPageCursor] = useState<string | null>(null);
  const [pageHasMore, setPageHasMore] = useState(false);
  const [pageTotal, setPageTotal] = useState(0);
  const [pageError, setPageError] = useState('');
  const pageRequestSequence = useRef(0);
  const [loadingPage, setLoadingPage] = useState(false);
  useNotificationTargetListener(['admin'], target => {
    if (!target.enquiryId) return;
    setFilterStatus('all');

    setSearch(String(target.enquiryId));
    highlightNotificationTarget(target);
  });

  const loadEnquiryPage = async (append = false, requestSequence?: number): Promise<boolean | null> => {
    const currentRequest = requestSequence ?? ++pageRequestSequence.current;
    const cursor = append ? pageCursor : null;
    if (append && !cursor) return null;
    setLoadingPage(true);
    setPageError('');
    try {
      const params = new URLSearchParams({ limit: '50', status: filterStatus });
      if (search.trim()) params.set('q', search.trim());
      if (cursor) params.set('cursor', cursor);
      const response = await fetch(`/api/crm/enquiries?${params.toString()}`, { cache: 'no-store' });
      if (currentRequest !== pageRequestSequence.current) return null;
      if (!response.ok) {
        setPageError(`Enquiries could not be loaded (HTTP ${response.status}). Retry the request.`);
        return response.status >= 500 ? null : false;
      }
      const payload = await response.json();
      if (currentRequest !== pageRequestSequence.current) return null;
      const page: EnquiryRecord[] = Array.isArray(payload.records) ? payload.records : [];
      setPageEnquiries(current => append ? [...current, ...page.filter(entry => !current.some(row => row.id === entry.id))] : page);
      setPageCursor(payload.nextCursor || null);
      setPageHasMore(Boolean(payload.hasMore));
      const totalMatches = Number(payload.totalMatches);
      setPageTotal(Number.isFinite(totalMatches) ? Math.max(0, totalMatches) : page.length);
      return Boolean(payload.hasMore);
    } catch (error) {
      console.error('Could not load inquiry page:', error);
      if (currentRequest === pageRequestSequence.current) setPageError('Enquiries could not be loaded because the network request failed. Retry the request.');
      return null;
    } finally {
      if (currentRequest === pageRequestSequence.current) setLoadingPage(false);
    }
  };

  useEffect(() => {
    const requestSequence = ++pageRequestSequence.current;
    setPageEnquiries([]);
    setPageCursor(null);
    setPageHasMore(false);
    setPageTotal(0);
    setPageError('');
    setLoadingPage(true);
    const timer = window.setTimeout(() => { void loadEnquiryPage(false, requestSequence); }, search.trim() ? 300 : 0);
    return () => {
      window.clearTimeout(timer);
      if (pageRequestSequence.current === requestSequence) pageRequestSequence.current += 1;
    };
  }, [filterStatus, search]);

  const handleDeleteEnquiry = async (id: string) => {
    if (!window.confirm('Remove this inquiry only if it is a duplicate of another inquiry for the same customer and items? Non-duplicates are kept.')) return;
    const removed = await deleteEnquiry(id);
    if (removed) {
      void loadEnquiryPage(false);
      setToastMessage('Duplicate inquiry removed; matching inquiry retained.');
    } else {
      setToastMessage('This inquiry was kept. Only verified duplicate inquiries can be removed.');
    }
    setConfirmDeleteId(null);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  // The server owns search/status filtering and totalMatches. Keep visible rows
  // from that same page response so the count and list cannot silently diverge.
  const filteredEnquiries = sortOrdersUniversally(pageEnquiries, sortOption);

  const handleExportCSV = () => {
    if (enquiries.length === 0) {
      alert('No enquiries to export.');
      return;
    }

    const headers = ['Date', 'Model', 'Product', 'Variant', 'Customer Name', 'Phone', 'Email', 'Company', 'City', 'Status', 'Source', 'Message'];
    const rows = enquiries.map(e => [
      new Date(e.createdAt).toLocaleString(),
      `"${e.modelNumber || ''}"`,
      `"${e.productName || ''}"`,
      `"${e.selectedVariant || ''}"`,
      `"${e.customerName || ''}"`,
      `"${e.customerPhone || ''}"`,
      `"${e.customerEmail || ''}"`,
      `"${e.companyName || ''}"`,
      `"${e.city || ''}"`,
      `"${e.status || ''}"`,
      `"${e.source || ''}"`,
      `"${(e.message || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `hoc_lighting_enquiries_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6" id="admin-enquiries-page">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            WhatsApp & B2B Trade Enquiries
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Track visitors who initiated quotation requests, model inquiries, or direct WhatsApp chats. {pageTotal} matching inquiries.
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          data-theme-button="primary"
          className="px-4 py-2.5 font-bold text-xs rounded-xl shadow-xs flex items-center gap-2 cursor-pointer transition-colors"
          style={{ background: 'var(--theme-button, #1f2937)', color: 'var(--theme-button-text, #ffffff)', border: '1px solid var(--theme-button, #1f2937)' }}
        >
          <Download className="w-4 h-4 text-amber-400" />
          <span>Export CSV for Sales Team</span>
        </button>
      </div>

      {pageError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800">
        <span>{pageError}</span>
        <button type="button" onClick={() => { void loadEnquiryPage(false); }} disabled={loadingPage} className="font-bold underline disabled:opacity-50">Retry</button>
      </div>}

      {/* Success Notification Banner */}
      {toastMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-2xl flex items-center gap-2.5 text-xs font-bold animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div data-theme-surface-level="2" className="crm-scroll-row bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-row justify-between items-center gap-2 overflow-x-auto flex-nowrap">
        <div className="relative flex-1 min-w-[165px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by client name, company, phone, model number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-amber-500"
          />
        </div>

        <div data-enquiry-filter-controls className="flex shrink-0 items-center gap-2">
          {/* Universal Sort Selector */}
          <div className="flex min-w-0 items-center gap-1.5 rounded-xl border border-slate-300 px-2 py-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <select
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as UniversalOrderSortOption)}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-800 text-xs font-bold outline-hidden cursor-pointer"
            >
              {UNIVERSAL_SORT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="min-w-0 text-xs p-2 bg-white border border-slate-200 rounded-xl font-medium text-slate-700 outline-hidden"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="contacted">Contacted</option>
            <option value="converted">Converted Deal</option>
          </select>
        </div>
      </div>

      {/* Enquiries Cards or Table */}
      {filteredEnquiries.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <MessageSquare className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-800">No Enquiries Found</h2>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Visitors submitting WhatsApp quote forms or clicking the floating WhatsApp button will appear here in real-time.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredEnquiries.map((enq, enqIndex) => {
            const genericNames = ['b2b client', 'direct b2b buyer'];
            const shopName = [enq.customerShopName, enq.shopName, enq.companyName].find(name => name?.trim() && !genericNames.includes(name.trim().toLowerCase()));
            const customerName = enq.customerName?.trim() || '';
            const hasRealCustomerName = Boolean(customerName && !genericNames.includes(customerName.toLowerCase()));
            const displayName = shopName || (hasRealCustomerName ? customerName : '') || enq.createdByName || 'Enquiry';
            const showContactName = Boolean(shopName && hasRealCustomerName && customerName.toLowerCase() !== shopName.toLowerCase());
            return (
            <div
              key={enq.id}
              id={`enquiry-card-${enq.id}`}
              data-enquiry-id={enq.id}
              data-theme-order-card="true"
              aria-label={`WhatsApp enquiry ${enq.id}`}
              className={`w-full min-w-0 max-w-full rounded-xl p-2 md:p-2.5 border shadow-2xs hover:border-amber-400 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-1 md:gap-2 ${getAlternatingOrderCardClass(enqIndex)}`}
            >
              {/* Client and Product Info */}
              <div className="space-y-0.5 md:space-y-1.5 min-w-0 w-full max-w-full md:w-auto flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 md:gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    {displayName}
                  </span>
                  {showContactName && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold">
                      Contact: {enq.customerName}
                    </span>
                  )}
                  {enq.createdByName && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold">
                      Created by: {enq.createdByName}
                    </span>
                  )}
                  {enq.city && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px]">
                      {enq.city}
                    </span>
                  )}
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    enq.status === 'converted' ? 'bg-emerald-100 text-emerald-800' :
                    enq.status === 'contacted' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-900'
                  }`}>
                    {enq.status.toUpperCase()}
                  </span>
                </div>

                <OrderCardItemMatrix
                  order={enq}
                  items={enq.inquiryItems?.length ? enq.inquiryItems : [{
                    modelNumber: enq.modelNumber || enq.productModel,
                    productName: enq.productName || enq.modelNumber || enq.productModel || 'Inquiry item',
                    variant: enq.selectedVariant,
                    quantity: enq.quantity || 1,
                    unit: (enq as any).unit || 'Pcs',
                    quotedPrice: (enq as any).quotedPrice ?? (enq as any).quotePrice
                  }]}
                  compact
                  showQuotedPrice
                />
                {!enq.inquiryItems?.some(item => item.quotedPrice !== undefined && item.quotedPrice !== null && item.quotedPrice !== '') &&
                  Number((enq as any).quotedAmount) > 0 && (
                    <div className="mt-1 flex items-center justify-end gap-1 text-xs font-bold" style={{ color: 'var(--theme-surface-heading-4, var(--theme-surface-text-4, #172033))' }}>
                      <span>Quoted total</span><span>₹{Number((enq as any).quotedAmount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                  )}
                {!enq.inquiryItems?.length && enq.message && (
                  <div
                    title={enq.message}
                    className="mt-1 truncate text-[10px] text-slate-600"
                  >
                    {enq.message.replace(/Please share commercial B2B quotation and availability\.?/gi, '').replace(/Thank you!?/gi, '').trim()}
                  </div>
                )}

                <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-2 md:gap-3 pt-0.5 md:pt-1 break-words">
                  <span>Logged: {new Date(enq.createdAt).toLocaleString()}</span>
                  <span>Source: {enq.source || 'Website'}</span>
                </div>
              </div>

              {/* Status and Action Buttons */}
              <div className="flex flex-nowrap items-center gap-1.5 shrink-0 w-full md:w-auto justify-end pt-1 md:pt-0 border-t md:border-t-0 border-slate-100">
                {enq.customerPhone && (
                  <a
                    href={`https://wa.me/${enq.customerPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello ${enq.customerName || 'Sir/Madam'}, thank you for your enquiry regarding ${enq.modelNumber} on HOC Lighting Solution.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-theme-button="success" data-vista-whatsapp-action="true" aria-label="WhatsApp Chat" title="WhatsApp Chat" className="admin-enquiry-whatsapp shrink-0 p-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span className="sr-only">WhatsApp Chat</span>
                  </a>
                )}

                {enq.customerPhone && (
                  <a
                    href={`tel:${enq.customerPhone.replace(/[^0-9+]/g, '')}`}
                    className="shrink-0 p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl"
                    title="Call"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                )}

                {/* Status Read-Only Badge */}
                <span className={`shrink-0 px-2 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wide ${
                  enq.status === 'converted' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                  enq.status === 'contacted' ? 'bg-blue-100 text-blue-800 border border-blue-200' : 'bg-amber-100 text-amber-900 border border-amber-200'
                }`}>
                  {enq.status || 'pending'}
                </span>

                {/* Direct 1-Click Delete Action */}
                <button
                  type="button"
                  onClick={() => handleDeleteEnquiry(enq.id)}
                  data-theme-button="delete" className="shrink-0 px-2 py-1.5 rounded-xl text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs group"
                  title="Delete this enquiry directly"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
            );
          })}
        </div>
      )}
      {pageHasMore && <button type="button" onClick={() => { void loadEnquiryPage(true); }} disabled={loadingPage} className="mx-auto block rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-60">{loadingPage ? 'Loading…' : 'Load next 50 inquiries'}</button>}
    </div>
  );
};


