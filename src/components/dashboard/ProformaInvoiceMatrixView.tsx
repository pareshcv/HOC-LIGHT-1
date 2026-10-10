import React from 'react';
import { useDocumentViewer } from '../../context/DocumentViewerContext';
import { OrderItem } from '../../types';
import { OrderItemMatrixTable } from './OrderItemMatrixTable';
import { 
  FileText, 
  CheckCircle2, 
  AlertCircle, 
  Package, 
  ExternalLink,
  Layers,
  Info,
  Eye
} from 'lucide-react';

export interface ProformaInvoiceMatrixViewProps {
  title?: string;
  referenceId: string;
  customerName?: string;
  customerShopName?: string;
  customerCity?: string;
  customerMobile?: string;
  salesRepName?: string;
  date?: string;
  time?: string;
  statusBadge?: string;
  items: (OrderItem | any)[];
  terms?: string;
  piFileUrl?: string;
  piFileName?: string;
  compact?: boolean;
}

export const ProformaInvoiceMatrixView: React.FC<ProformaInvoiceMatrixViewProps> = ({
  title = 'Master Order Product Matrix',
  referenceId,
  customerName,
  customerShopName,
  customerCity,
  customerMobile,
  salesRepName,
  date,
  time,
  statusBadge,
  items = [],
  terms,
  piFileUrl,
  piFileName,
  compact = false
}) => {
  const { openDocumentViewer } = useDocumentViewer();
  // Separate active and rejected items
  const activeItems = items.filter(it => !it.isRejected && it.status !== 'rejected' && !it.rejected);

  // Active pieces calculation strictly excludes all rejected/struck-through items
  const activePieces = activeItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden text-xs">
      {/* Header Banner */}
      <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30 shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold text-sm sm:text-base text-white tracking-tight truncate">
                {title}
              </span>
              <span className="font-mono font-bold text-xs bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-md">
                #{referenceId}
              </span>
              {statusBadge && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase tracking-wide">
                  {statusBadge}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Production Line Aligned Specification & Deliverable Order Matrix
            </p>
          </div>
        </div>

        {/* Deliverable Pieces Metric Badge */}
        <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
          <div className="bg-amber-500/10 border border-amber-400/30 px-3 py-1.5 rounded-xl text-right">
            <span className="block text-[9px] uppercase tracking-wider font-bold text-amber-400">
              Deliverable Pieces
            </span>
            <span className="text-sm sm:text-base font-black text-amber-300 font-mono">
              {activePieces} Pcs
            </span>
          </div>
        </div>
      </div>

      {/* Client & Metadata Bar */}
      <div className="p-3 sm:p-3.5 bg-slate-50 border-b border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-2 text-slate-600">
        <div>
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Client / Shop</span>
          <strong className="text-slate-900 truncate block font-semibold">
            {customerShopName || customerName || 'Trade Buyer'}
          </strong>
          {customerCity && <span className="text-[11px] text-slate-500 block truncate">📍 {customerCity}</span>}
        </div>
        <div>
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Customer Mobile</span>
          <span className="text-slate-800 font-mono font-medium block">
            {customerMobile ? `+91 ${customerMobile}` : 'N/A'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Sales Representative</span>
          <span className="text-slate-800 font-semibold block truncate">
            {salesRepName || 'Sales Desk'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Created / Date</span>
          <span className="text-slate-800 font-mono text-[11px] block">
            {date || 'Today'} {time || ''}
          </span>
        </div>
      </div>

      {/* Standard Universal Product Item Matrix Table */}
      <div className="p-2 sm:p-3">
        <OrderItemMatrixTable
          items={items}
          title="Product Item Matrix"
          showTitleHeader={true}
          maxHeightClass="max-h-80 sm:max-h-96"
        />
      </div>

      {/* Summary Footer */}
      <div className="p-3 sm:p-4 bg-slate-50/90 border-t border-slate-200 space-y-3">

        {/* Commercial Payment Terms or Notes */}
        {terms && (
          <div className="p-2.5 bg-amber-50/80 border border-amber-200/80 rounded-xl text-xs space-y-1">
            <span className="text-[10px] font-extrabold text-amber-900 uppercase tracking-wider block">
              Commercial Payment Terms & Instructions:
            </span>
            <p className="text-slate-800 font-medium whitespace-pre-line">
              {terms}
            </p>
          </div>
        )}

        {/* Attached Document Reference */}
        {piFileUrl && (
          <div className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-xl">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-orange-600 shrink-0" />
              <div>
                <span className="font-bold text-slate-800 text-xs block">
                  {piFileName || 'Official Commercial Master Order Document Attached'}
                </span>
                <span className="text-[10px] text-slate-400">
                  Uploaded & verified by Accounting Department
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openDocumentViewer({
                url: piFileUrl,
                title: title || 'Official Master Order PI Document',
                customerName: customerShopName || customerName,
                orderNumber: referenceId,
                documentType: 'PI'
              })}
              className="px-3.5 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer active:scale-95"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Open in Gallery Viewer</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
