import React, { createContext, useContext, useState, ReactNode } from 'react';
import { 
  X, 
  Download, 
  Share2, 
  FileText, 
  ExternalLink, 
  Check, 
  Maximize2,
  ZoomIn,
  ZoomOut,
  RotateCw
} from 'lucide-react';

export interface DocumentViewerPayload {
  url: string;
  title: string;
  orderId?: string;
  orderNumber?: string;
  customerName?: string;
  documentType?: 'PI' | 'BILTY' | 'PARCEL' | 'INVOICE' | 'PHOTO' | 'MATERIAL_ISSUE' | 'QC' | 'GENERAL';
  fileName?: string;
}

interface DocumentViewerContextType {
  openDocumentViewer: (payload: DocumentViewerPayload) => void;
  closeDocumentViewer: () => void;
  isViewerOpen: boolean;
  currentDocument: DocumentViewerPayload | null;
}

const DocumentViewerContext = createContext<DocumentViewerContextType | undefined>(undefined);

export const useDocumentViewer = () => {
  const context = useContext(DocumentViewerContext);
  if (!context) {
    throw new Error('useDocumentViewer must be used within a DocumentViewerProvider');
  }
  return context;
};

export const DocumentViewerProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentDocument, setCurrentDocument] = useState<DocumentViewerPayload | null>(null);
  const [copied, setCopied] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);

  const openDocumentViewer = (payload: DocumentViewerPayload) => {
    setCurrentDocument(payload);
    setZoomLevel(1);
    setRotation(0);
    setCopied(false);
  };

  const closeDocumentViewer = () => {
    setCurrentDocument(null);
    setZoomLevel(1);
    setRotation(0);
    setCopied(false);
  };

  const isPdf = Boolean(
    currentDocument?.url?.toLowerCase().endsWith('.pdf') || 
    currentDocument?.url?.includes('/pdf') ||
    currentDocument?.fileName?.toLowerCase().endsWith('.pdf')
  );

  const handleDownload = () => {
    if (!currentDocument?.url) return;
    const link = document.createElement('a');
    link.href = currentDocument.url;
    const ext = isPdf ? '.pdf' : '.jpg';
    const cleanTitle = (currentDocument.title || 'document').replace(/[^a-zA-Z0-9_-]/g, '_');
    link.download = `${cleanTitle}${ext}`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShareWhatsApp = () => {
    if (!currentDocument) return;
    const docTitle = currentDocument.title || 'Official Document';
    const orderInfo = currentDocument.orderNumber || currentDocument.orderId 
      ? ` for Order #${currentDocument.orderNumber || currentDocument.orderId}` 
      : '';
    const customer = currentDocument.customerName ? ` (${currentDocument.customerName})` : '';
    const text = encodeURIComponent(
      `*HOC Lighting Solutions*\n📄 *${docTitle}*${orderInfo}${customer}\n\n🔗 Document Link:\n${currentDocument.url}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleCopyLink = async () => {
    if (!currentDocument?.url) return;
    try {
      await navigator.clipboard.writeText(currentDocument.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const getDocTypeBadge = (type?: string) => {
    switch (type) {
      case 'PI':
        return { label: 'PROFORMA INVOICE', bg: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
      case 'BILTY':
        return { label: 'TRANSPORT BILTY / LR', bg: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' };
      case 'PARCEL':
        return { label: 'PARCEL & LABEL PHOTO', bg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' };
      case 'INVOICE':
        return { label: 'COMMERCIAL TAX INVOICE', bg: 'bg-blue-500/20 text-blue-300 border-blue-500/40' };
      case 'MATERIAL_ISSUE':
        return { label: 'STORE MATERIAL ISSUE PHOTO', bg: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' };
      case 'QC':
        return { label: 'QC INSPECTION PHOTO', bg: 'bg-purple-500/20 text-purple-300 border-purple-500/40' };
      default:
        return { label: 'DOCUMENT ASSET', bg: 'bg-slate-700 text-slate-300 border-slate-600' };
    }
  };

  return (
    <DocumentViewerContext.Provider
      value={{
        openDocumentViewer,
        closeDocumentViewer,
        isViewerOpen: Boolean(currentDocument),
        currentDocument
      }}
    >
      {children}

      {/* Global In-App Document & Photo Viewer Modal */}
      {currentDocument && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-md flex flex-col justify-between animate-in fade-in duration-150 select-none overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          {/* Top Header Bar with Prominent CLOSE BUTTON (X) */}
          <div className="bg-slate-900/90 text-white px-3 sm:px-6 py-2.5 sm:py-3.5 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0 shadow-lg">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30 shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-extrabold text-xs sm:text-sm text-white truncate">
                    {currentDocument.title}
                  </h3>
                  {currentDocument.documentType && (
                    <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${getDocTypeBadge(currentDocument.documentType).bg}`}>
                      {getDocTypeBadge(currentDocument.documentType).label}
                    </span>
                  )}
                  {(currentDocument.orderNumber || currentDocument.orderId) && (
                    <span className="font-mono font-bold text-xs bg-slate-800 text-amber-300 px-2 py-0.5 rounded-md border border-slate-700">
                      #{currentDocument.orderNumber || currentDocument.orderId}
                    </span>
                  )}
                </div>
                {currentDocument.customerName && (
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    Customer / Party: <span className="text-slate-200 font-semibold">{currentDocument.customerName}</span>
                  </p>
                )}
              </div>
            </div>

            {/* TOP CONTROLS: Close Button prominently placed for easy tapping on mobile */}
            <div className="flex items-center gap-2 shrink-0">
              {!isPdf && (
                <div className="hidden sm:flex items-center gap-1 bg-slate-800 rounded-xl p-1 border border-slate-700">
                  <button
                    type="button"
                    onClick={() => setZoomLevel(prev => Math.max(0.5, prev - 0.25))}
                    className="p-1.5 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-[11px] font-mono font-bold text-slate-300 px-1">
                    {Math.round(zoomLevel * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomLevel(prev => Math.min(3, prev + 0.25))}
                    className="p-1.5 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation(prev => (prev + 90) % 360)}
                    className="p-1.5 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer ml-1"
                    title="Rotate 90°"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* High-visibility Close Button */}
              <button
                type="button"
                onClick={closeDocumentViewer}
                className="flex items-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black shadow-md cursor-pointer transition-all active:scale-95"
                title="Close Document (બંધ કરો)"
                id="doc-viewer-close-btn"
              >
                <X className="w-4 h-4 stroke-[3]" />
                <span className="hidden sm:inline">Close</span>
              </button>
            </div>
          </div>

          {/* Center Content: In-App Image or PDF Viewer */}
          <div 
            className="flex-1 overflow-auto p-2 sm:p-4 flex items-center justify-center relative touch-pinch-zoom"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeDocumentViewer();
            }}
          >
            {isPdf ? (
              <div className="w-full h-full max-w-5xl bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col border border-slate-700">
                <iframe
                  src={currentDocument.url}
                  className="w-full h-full flex-1"
                  title={currentDocument.title}
                />
              </div>
            ) : (
              <div className="relative max-w-full max-h-full flex items-center justify-center overflow-hidden">
                <img
                  src={currentDocument.url}
                  alt={currentDocument.title}
                  style={{
                    transform: `scale(${zoomLevel}) rotate(${rotation}deg)`,
                    transition: 'transform 0.15s ease-out'
                  }}
                  className="max-h-[72vh] max-w-full object-contain rounded-xl shadow-2xl border border-slate-800"
                />
              </div>
            )}
          </div>

          {/* Bottom Action Bar: Download & Share on WhatsApp (As requested by user) */}
          <div className="bg-slate-900/95 text-white px-3 sm:px-6 py-2.5 sm:py-3 border-t border-slate-800 flex items-center justify-between gap-2.5 shrink-0 flex-wrap shadow-2xl">
            <div className="flex items-center gap-2 text-xs text-slate-400 truncate">
              <span className="font-mono text-[11px] truncate max-w-[200px] sm:max-w-xs">
                {currentDocument.fileName || currentDocument.title}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap ml-auto">
              {/* Copy Link Button */}
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors border border-slate-700"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <ExternalLink className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied Link' : 'Copy Link'}</span>
              </button>

              {/* Download / Save Button */}
              <button
                type="button"
                onClick={handleDownload}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-400 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors border border-slate-700 shadow-2xs"
                title="Download this file to your device"
              >
                <Download className="w-4 h-4 text-amber-400" />
                <span>Download</span>
              </button>

              {/* Share on WhatsApp Button */}
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all shadow-md active:scale-95"
                title="Share this document on WhatsApp"
              >
                <Share2 className="w-4 h-4" />
                <span>Share on WhatsApp</span>
              </button>

              {/* Secondary Close Button */}
              <button
                type="button"
                onClick={closeDocumentViewer}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer transition-colors border border-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </DocumentViewerContext.Provider>
  );
};
