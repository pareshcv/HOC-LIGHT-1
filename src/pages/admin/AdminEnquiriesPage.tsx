import React, { useState } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { EnquiryRecord } from '../../types';
import { 
  usePipelineMonthFilter, 
  isItemInSelectedMonth, 
  sortByOldestFirst,
  sortByNewestFirst
} from '../../utils/pipelineDateUtils';
import { sortOrdersUniversally, UNIVERSAL_SORT_OPTIONS, UniversalOrderSortOption } from '../../utils/orderSortingUtils';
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
  const { selectedMonth, setSelectedMonth, monthOptions } = usePipelineMonthFilter();
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sortOption, setSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleDeleteEnquiry = async (id: string) => {
    await deleteEnquiry(id);
    setConfirmDeleteId(null);
    setToastMessage('Enquiry deleted successfully');
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  const filteredEnquiries = sortOrdersUniversally(
    enquiries.filter((e) => {
      if (!isItemInSelectedMonth(e, selectedMonth)) return false;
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
            Track visitors who initiated quotation requests, model inquiries, or direct WhatsApp chats.
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-2 cursor-pointer transition-colors"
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
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by client name, company, phone, model number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:border-amber-500"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Month Filter Selector */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-3xs">
            <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">Month:</span>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-slate-800 text-xs font-semibold outline-hidden cursor-pointer focus:text-amber-600"
            >
              {monthOptions.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {/* Universal Sort Selector */}
          <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 rounded-xl px-2.5 py-1.5 shadow-3xs">
            <ArrowUpDown className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span className="text-[11px] font-bold text-amber-900 whitespace-nowrap">Sort:</span>
            <select
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as UniversalOrderSortOption)}
              className="bg-transparent text-slate-800 text-xs font-bold outline-hidden cursor-pointer focus:text-amber-700"
            >
              {UNIVERSAL_SORT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 outline-hidden"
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
          {filteredEnquiries.map((enq) => (
            <div
              key={enq.id}
              className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs hover:border-amber-400 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
            >
              {/* Client and Product Info */}
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    {enq.customerShopName || enq.shopName || enq.companyName || enq.customerName || enq.createdByName || 'B2B Client'}
                  </span>
                  {enq.customerName && (enq.customerShopName || enq.shopName || enq.companyName) && enq.customerName.toLowerCase() !== (enq.customerShopName || enq.shopName || enq.companyName)?.toLowerCase() && (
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

                {/* Only display summary text if structured item matrix is not available */}
                {(!enq.inquiryItems || enq.inquiryItems.length === 0) && (
                  <>
                    <div className="text-xs font-medium text-slate-700 flex flex-wrap items-center gap-2 break-words">
                      <span className="font-extrabold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded break-all">
                        Model: {enq.modelNumber}
                      </span>
                      <span className="break-words">{enq.productName}</span>
                    </div>

                    {enq.selectedVariant && (
                      <div className="text-[11px] text-slate-500 italic break-words">
                        Selected Variant: {enq.selectedVariant}
                      </div>
                    )}
                  </>
                )}

                {enq.inquiryItems && enq.inquiryItems.length > 0 ? (
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 mt-1 space-y-1 text-xs max-h-40 overflow-y-auto touch-pan-y overscroll-contain">
                    <span className="font-bold text-slate-700 block text-[11px] sticky top-0 bg-slate-50 py-0.5">Requested Items ({enq.inquiryItems.length}):</span>
                    {enq.inquiryItems.map((it: any, i: number) => (
                      <div key={i} className={`flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1 py-1 border-b border-slate-200/50 last:border-0 ${it.status === 'rejected' ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                        <div className="min-w-0 flex-1 break-words">
                          <span className="font-bold">{i + 1}. {it.modelNumber || it.name || 'Custom'}</span>
                          {it.variant && <span className="text-slate-500 text-[11px] block sm:inline sm:ml-1">({it.variant})</span>}
                          {it.specifications && <span className="text-slate-400 text-[10px] block break-words">{it.specifications}</span>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-xs font-mono">
                          {it.unitPrice !== undefined && (
                            <span className="text-slate-600">₹{it.unitPrice} × {it.quantity || 1}</span>
                          )}
                          {it.totalPrice !== undefined ? (
                            <span className="font-bold text-emerald-700">₹{it.totalPrice}</span>
                          ) : (
                            <span className="font-bold text-slate-700">Qty: {it.quantity || 1}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : enq.message && (
                  <div className="text-xs text-slate-600 bg-slate-50 p-2 rounded-xl border border-slate-100 mt-1 leading-relaxed break-words">
                    "{enq.message.replace(/Please share commercial B2B quotation and availability\.?/gi, '').replace(/Thank you!?/gi, '').trim()}"
                  </div>
                )}

                <div className="text-[10px] text-slate-400 flex items-center gap-3 pt-1">
                  <span>Logged: {new Date(enq.createdAt).toLocaleString()}</span>
                  <span>Source: {enq.source || 'Website'}</span>
                </div>
              </div>

              {/* Status and Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto justify-end pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                {enq.customerPhone && (
                  <a
                    href={`https://wa.me/${enq.customerPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello ${enq.customerName || 'Sir/Madam'}, thank you for your enquiry regarding ${enq.modelNumber} on HOC Lighting Solution.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5 fill-white" />
                    <span>WhatsApp Chat</span>
                  </a>
                )}

                {enq.customerPhone && (
                  <a
                    href={`tel:${enq.customerPhone.replace(/[^0-9+]/g, '')}`}
                    className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl"
                    title="Call"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                )}

                {/* Status Read-Only Badge */}
                <span className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wide ${
                  enq.status === 'converted' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                  enq.status === 'contacted' ? 'bg-blue-100 text-blue-800 border border-blue-200' : 'bg-amber-100 text-amber-900 border border-amber-200'
                }`}>
                  {enq.status || 'pending'}
                </span>

                {/* Direct 1-Click Delete Action */}
                <button
                  type="button"
                  onClick={() => handleDeleteEnquiry(enq.id)}
                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 border border-rose-200 hover:border-rose-600 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs group"
                  title="Delete this enquiry directly"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-500 group-hover:text-white transition-colors" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
