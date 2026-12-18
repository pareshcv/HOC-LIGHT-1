import { DesktopEnquiryCard } from '../../components/dashboard/DesktopEnquiryCard';
import { MobileEnquiryCard } from '../../components/dashboard/MobileEnquiryCard';
import React, { useEffect, useState } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { EnquiryRecord } from '../../types';
import { sortByOldestFirst, sortByNewestFirst } from '../../utils/pipelineDateUtils';
import { sortOrdersUniversally, UNIVERSAL_SORT_OPTIONS, UniversalOrderSortOption } from '../../utils/orderSortingUtils';
import { highlightNotificationTarget, useNotificationTargetListener } from '../../utils/notificationNavigation';
import { 
  MessageSquare, 
  Mail, 
  Building, 
  MapPin, 
  Clock, 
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
  const [loadingPage, setLoadingPage] = useState(false);
  useNotificationTargetListener(['admin'], target => {
    if (!target.enquiryId) return;
    setFilterStatus('all');

    setSearch(String(target.enquiryId));
    highlightNotificationTarget(target);
  });

  const loadEnquiryPage = async (append = false): Promise<boolean | null> => {
    if (loadingPage) return null;
    setLoadingPage(true);
    try {
      const params = new URLSearchParams({ limit: '50', status: filterStatus });
      if (search.trim()) params.set('q', search.trim());
      if (append && pageCursor) params.set('cursor', pageCursor);
      const response = await fetch(`/api/crm/enquiries?${params.toString()}`, { cache: 'no-store' });
      if (!response.ok) return response.status >= 500 ? null : false;
      const payload = await response.json();
      const page: EnquiryRecord[] = payload.records || [];
      setPageEnquiries(current => append ? [...current, ...page.filter(entry => !current.some(row => row.id === entry.id))] : page);
      setPageCursor(payload.nextCursor || null);
      setPageHasMore(Boolean(payload.hasMore));
      setPageTotal(Number(payload.totalMatches) || 0);
      return Boolean(payload.hasMore);
    } catch (error) {
      console.error('Could not load inquiry page:', error);
      return null;
    } finally { setLoadingPage(false); }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadEnquiryPage(false); }, search.trim() ? 300 : 0);
    return () => window.clearTimeout(timer);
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

  const filteredEnquiries = sortOrdersUniversally(
    pageEnquiries.filter((e) => {
      if (filterStatus !== 'all' && e.status !== filterStatus) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const inName = e.customerName?.toLowerCase().includes(q);
        const inPhone = e.customerPhone?.toLowerCase().includes(q);
        const inModel = e.modelNumber?.toLowerCase().includes(q);
        const inComp = e.companyName?.toLowerCase().includes(q);
        if (!inName && !inPhone && !inModel && !inComp) return false;
      }
      return true;
    }),
    sortOption
  );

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
        <div data-enquiry-list>
          {filteredEnquiries.map((enq, enqIndex) => {
            const genericNames = ['b2b client', 'direct b2b buyer'];
            const shopName = [enq.customerShopName, enq.shopName, enq.companyName].find(name => name?.trim() && !genericNames.includes(name.trim().toLowerCase()));
            const customerName = enq.customerName?.trim() || '';
            const hasRealCustomerName = Boolean(customerName && !genericNames.includes(customerName.toLowerCase()));
            const displayName = shopName || (hasRealCustomerName ? customerName : '') || enq.createdByName || 'Enquiry';
            const showContactName = Boolean(shopName && hasRealCustomerName && customerName.toLowerCase() !== shopName.toLowerCase());
            return (
            <div key={enq.id} id={`enquiry-card-${enq.id}`} data-enquiry-wrapper>
            <MobileEnquiryCard enquiry={enq} name={displayName} onDelete={() => { void handleDeleteEnquiry(enq.id); }} />
            <DesktopEnquiryCard enquiry={enq} name={displayName} showContactName={showContactName}
              index={enqIndex} onDelete={() => { void handleDeleteEnquiry(enq.id); }} />
            </div>
            );
          })}
        </div>
      )}
      {pageHasMore && <button type="button" onClick={() => { void loadEnquiryPage(true); }} disabled={loadingPage} className="mx-auto block rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-60">{loadingPage ? 'Loading…' : 'Load next 50 inquiries'}</button>}
    </div>
  );
};


