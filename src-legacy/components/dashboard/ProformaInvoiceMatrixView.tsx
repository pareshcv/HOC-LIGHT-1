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
  Eye,
  MapPin,
  Phone,
  User,
  Calendar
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
  /** Single caption shared with the attached PI photocopy. */
  shareMessage?: string;
  compact?: boolean;
  showQuotedPrice?: boolean;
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
  shareMessage,
  compact = false,
  showQuotedPrice = false
}) => {
  const { openDocumentViewer } = useDocumentViewer();
  // Separate active and rejected items
  const activeItems = items.filter(it => !it.isRejected && it.status !== 'rejected' && !it.rejected);

  // Active pieces calculation strictly excludes all rejected/struck-through items
  const activePieces = activeItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);

  return (
    <div data-theme-surface-level="2" className="rounded-2xl border shadow-xs overflow-hidden text-xs">
      {/* Clean Client, Metadata & Deliverables Header (No redundant dark inner banner) */}
      <div data-theme-surface-level="3" className="p-3.5 sm:p-4 border-b space-y-3">
        {/* Top summary strip: Order Ref & Status Badge */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/60">
          <div className="flex items-center gap-2 flex-wrap">
            <span data-theme-order-id-badge className="font-extrabold font-mono text-xs sm:text-sm bg-amber-500 text-slate-950 border border-amber-400 px-3 py-1 rounded-xl shadow-2xs">
              #{referenceId}
            </span>
            {statusBadge && (
              <span className="text-[10px] sm:text-xs font-black px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase tracking-wide">
                {statusBadge}
              </span>
            )}
          </div>
        </div>

        {/* Client & Commercial Details Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-slate-600">
          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 uppercase font-extrabold block tracking-wider mb-0.5">
              Client / Shop
            </span>
            <strong className="text-slate-900 truncate block font-bold text-xs sm:text-sm">
              {customerShopName || customerName || 'Trade Buyer'}
            </strong>
            {customerCity && (
              <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                <span>{customerCity}</span>
              </span>
            )}
          </div>

          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 uppercase font-extrabold block tracking-wider mb-0.5">
              Customer Mobile
            </span>
            <span className="text-slate-800 font-mono font-bold block text-xs flex items-center gap-1">
              <Phone className="w-3 h-3 text-slate-400 shrink-0" />
              <span>{customerMobile ? `+91 ${customerMobile}` : 'N/A'}</span>
            </span>
          </div>

          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 uppercase font-extrabold block tracking-wider mb-0.5">
              Sales Representative
            </span>
            <span className="text-slate-800 font-semibold block truncate text-xs flex items-center gap-1">
              <User className="w-3 h-3 text-slate-400 shrink-0" />
              <span>{salesRepName || 'Sales Desk'}</span>
            </span>
          </div>

          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 uppercase font-extrabold block tracking-wider mb-0.5">
              Created / Date
            </span>
            <span className="text-slate-800 font-mono text-[11px] block font-semibold flex items-start gap-1">
              <Calendar className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
              <span className="flex min-w-0 flex-col leading-tight">
                <span>{date || 'Today'}</span>
                {time && <span className="whitespace-nowrap">{time}</span>}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Standard Universal Product Item Matrix Table */}
      <div className="p-2 sm:p-3">
        <OrderItemMatrixTable
          items={items}
          title={title || "Product Item Matrix"}
          showTitleHeader={true}
          maxHeightClass="max-h-80 sm:max-h-96"
          showQuotedPrice={showQuotedPrice}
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
          <div className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-xl flex-wrap gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-orange-600 shrink-0" />
              <div className="min-w-0">
                <span className="font-bold text-slate-800 text-xs block truncate">
                  {piFileName || 'Official Commercial Master Order Document Attached'}
                </span>
                <span className="text-[10px] text-slate-400 block truncate">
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
                shareMessage,
                documentType: 'PI'
              })}
              className="px-3.5 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer active:scale-95 shrink-0"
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
