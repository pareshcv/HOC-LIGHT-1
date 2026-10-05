import React, { createContext, useContext, useState, useRef, useCallback, useEffect, ReactNode } from 'react';
import { 
  X, 
  Download, 
  Share2, 
  FileText, 
  ExternalLink, 
  Check, 
  ZoomIn, 
  ZoomOut, 
  RotateCw,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Eye,
  Layers,
  Image as ImageIcon
} from 'lucide-react';

export interface DocumentViewerPayload {
  url?: string;
  images?: string[];
  initialIndex?: number;
  title: string;
  subtitle?: string;
  orderId?: string;
  orderNumber?: string;
  customerName?: string;
  documentType?: 'PI' | 'BILTY' | 'PARCEL' | 'INVOICE' | 'PHOTO' | 'PRODUCT' | 'MATERIAL_ISSUE' | 'QC' | 'GENERAL';
  fileName?: string;
}

interface DocumentViewerContextType {
  openDocumentViewer: (payload: DocumentViewerPayload) => void;
  openGalleryViewer: (payload: DocumentViewerPayload) => void;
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
  const [currentIndex, setCurrentIndex] = useState(0);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState<number>(0);
  const [imgNaturalSize, setImgNaturalSize] = useState({ width: 800, height: 800 });
  const [downloaded, setDownloaded] = useState(false);
  const [copied, setCopied] = useState(false);

  // Swipe offset for smooth real-time touch drag between photos
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [isMouseDown, setIsMouseDown] = useState(false);

  // References for gesture tracking & stable zoom states
  const containerRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef<number>(1);
  scaleRef.current = scale;
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  panRef.current = pan;

  // Dedicated refs for double-tap tracking without touch-holding
  const tapHistoryRef = useRef<Array<{ time: number; x: number; y: number }>>([]);
  const touchStartRef = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });
  const mouseStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);

  // Consolidate images list
  const imageList = React.useMemo(() => {
    if (!currentDocument) return [];
    if (currentDocument.images && currentDocument.images.length > 0) {
      return currentDocument.images.filter(Boolean);
    }
    if (currentDocument.url) {
      return [currentDocument.url];
    }
    return [];
  }, [currentDocument]);

  const activeUrl = imageList[currentIndex] || currentDocument?.url || '';

  const isPdf = Boolean(
    activeUrl?.toLowerCase().endsWith('.pdf') || 
    activeUrl?.includes('/pdf') ||
    activeUrl?.startsWith('data:application/pdf') ||
    currentDocument?.fileName?.toLowerCase().endsWith('.pdf')
  );

  const resetView = useCallback(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
    setSwipeOffset(0);
    setIsSwiping(false);
    setIsPanning(false);
    setIsMouseDown(false);
  }, []);

  const openDocumentViewer = useCallback((payload: DocumentViewerPayload) => {
    setCurrentDocument(payload);
    setCurrentIndex(payload.initialIndex || 0);
    setRotation(0);
    setCopied(false);
    setDownloaded(false);
    resetView();
  }, [resetView]);

  const openGalleryViewer = openDocumentViewer;

  const closeDocumentViewer = useCallback(() => {
    setCurrentDocument(null);
    setCurrentIndex(0);
    setRotation(0);
    resetView();
  }, [resetView]);

  // Lock body scroll when modal is active
  useEffect(() => {
    if (currentDocument) {
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [currentDocument]);

  // Navigate images smoothly
  const goToNext = useCallback(() => {
    if (imageList.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % imageList.length);
    resetView();
  }, [imageList.length, resetView]);

  const goToPrev = useCallback(() => {
    if (imageList.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + imageList.length) % imageList.length);
    resetView();
  }, [imageList.length, resetView]);

  // Clamping helper: keeps zoomed image edges locked inside screen bounds
  const clampPan = useCallback((targetX: number, targetY: number, targetScale: number) => {
    if (!containerRef.current || targetScale <= 1.01) {
      return { x: 0, y: 0 };
    }

    const containerW = containerRef.current.clientWidth;
    const containerH = containerRef.current.clientHeight;

    const imgAspect = (imgNaturalSize.width || 800) / (imgNaturalSize.height || 800);
    const containerAspect = containerW / (containerH || 1);

    let baseW = containerW;
    let baseH = containerH;

    if (containerAspect > imgAspect) {
      baseH = containerH * 0.90;
      baseW = baseH * imgAspect;
    } else {
      baseW = containerW * 0.90;
      baseH = baseW / imgAspect;
    }

    const scaledW = baseW * targetScale;
    const scaledH = baseH * targetScale;

    const maxPanX = Math.max(0, (scaledW - containerW) / 2);
    const maxPanY = Math.max(0, (scaledH - containerH) / 2);

    const clampedX = Math.min(maxPanX, Math.max(-maxPanX, targetX));
    const clampedY = Math.min(maxPanY, Math.max(-maxPanY, targetY));

    return { x: clampedX, y: clampedY };
  }, [imgNaturalSize]);

  // Double Tap / Double Click zoom toggle (1x <-> 2x)
  const triggerDoubleTapZoom = useCallback((clientX?: number, clientY?: number) => {
    if (isPdf) return;
    const currentScale = scaleRef.current;
    if (currentScale <= 1.1) {
      const newScale = 2.0;
      setScale(newScale);

      if (containerRef.current && clientX !== undefined && clientY !== undefined) {
        const rect = containerRef.current.getBoundingClientRect();
        const offsetX = clientX - (rect.left + rect.width / 2);
        const offsetY = clientY - (rect.top + rect.height / 2);
        setPan(clampPan(-offsetX * 0.85, -offsetY * 0.85, newScale));
      } else {
        setPan({ x: 0, y: 0 });
      }
    } else {
      setScale(1);
      setPan({ x: 0, y: 0 });
    }
  }, [isPdf, clampPan]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!currentDocument) return;
      if (e.key === 'Escape') {
        closeDocumentViewer();
      } else if (e.key === 'ArrowRight') {
        goToNext();
      } else if (e.key === 'ArrowLeft') {
        goToPrev();
      } else if (e.key === '0') {
        resetView();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentDocument, goToNext, goToPrev, closeDocumentViewer, resetView]);

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    if (isPdf) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    const newScale = Math.min(3.5, Math.max(1, scale + delta));
    setScale(newScale);
    if (newScale <= 1.01) {
      setPan({ x: 0, y: 0 });
    } else {
      setPan((p) => clampPan(p.x, p.y, newScale));
    }
  };

  // TOUCH HANDLERS (Mobile & Tablet)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (isPdf) return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartScaleRef.current = scaleRef.current;
      return;
    }

    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const now = Date.now();

      touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: now };
      lastPanRef.current = { ...panRef.current };

      if (scaleRef.current > 1.1) {
        setIsPanning(true);
      } else {
        setIsSwiping(true);
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (isPdf) return;
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      const ratio = currentDist / pinchStartDistRef.current;
      const newScale = Math.min(3.5, Math.max(1, pinchStartScaleRef.current * ratio));
      setScale(newScale);
      setPan((p) => clampPan(p.x, p.y, newScale));
      return;
    }

    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const deltaX = touch.clientX - touchStartRef.current.x;
      const deltaY = touch.clientY - touchStartRef.current.y;

      if (scaleRef.current > 1.1) {
        const targetX = lastPanRef.current.x + deltaX;
        const targetY = lastPanRef.current.y + deltaY;
        setPan(clampPan(targetX, targetY, scaleRef.current));
      } else {
        setSwipeOffset(deltaX);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (isPdf) return;
    pinchStartDistRef.current = null;
    setIsPanning(false);

    const now = Date.now();
    const touchDuration = now - touchStartRef.current.time;
    const changedTouch = e.changedTouches[0];
    
    if (changedTouch) {
      const moveDistance = Math.hypot(
        changedTouch.clientX - touchStartRef.current.x,
        changedTouch.clientY - touchStartRef.current.y
      );

      if (moveDistance < 15 && touchDuration < 300) {
        const history = tapHistoryRef.current;
        const recentTaps = history.filter(t => now - t.time < 400);

        if (recentTaps.length > 0) {
          const prevTap = recentTaps[recentTaps.length - 1];
          const distBetweenTaps = Math.hypot(changedTouch.clientX - prevTap.x, changedTouch.clientY - prevTap.y);

          if (distBetweenTaps < 45) {
            tapHistoryRef.current = [];
            setIsSwiping(false);
            setSwipeOffset(0);
            triggerDoubleTapZoom(changedTouch.clientX, changedTouch.clientY);
            return;
          }
        }

        tapHistoryRef.current = [...recentTaps, { time: now, x: changedTouch.clientX, y: changedTouch.clientY }];
      }
    }

    if (scaleRef.current <= 1.1 && isSwiping) {
      setIsSwiping(false);
      if (swipeOffset > 60 && imageList.length > 1) {
        goToPrev();
      } else if (swipeOffset < -60 && imageList.length > 1) {
        goToNext();
      }
      setSwipeOffset(0);
    }
  };

  // MOUSE DRAG HANDLERS
  const handleMouseDown = (e: React.MouseEvent) => {
    if (isPdf || e.button !== 0) return;
    setIsMouseDown(true);
    mouseStartRef.current = { x: e.clientX, y: e.clientY };
    lastPanRef.current = { ...panRef.current };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPdf || !isMouseDown) return;
    const deltaX = e.clientX - mouseStartRef.current.x;
    const deltaY = e.clientY - mouseStartRef.current.y;

    if (scaleRef.current > 1.1) {
      const targetX = lastPanRef.current.x + deltaX;
      const targetY = lastPanRef.current.y + deltaY;
      setPan(clampPan(targetX, targetY, scaleRef.current));
    } else if (imageList.length > 1) {
      setSwipeOffset(deltaX);
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (isPdf || !isMouseDown) return;
    setIsMouseDown(false);
    const dist = Math.hypot(e.clientX - mouseStartRef.current.x, e.clientY - mouseStartRef.current.y);
    if (dist < 6) {
      triggerDoubleTapZoom(e.clientX, e.clientY);
      return;
    }
    if (scaleRef.current <= 1.1) {
      if (swipeOffset > 60 && imageList.length > 1) {
        goToPrev();
      } else if (swipeOffset < -60 && imageList.length > 1) {
        goToNext();
      }
      setSwipeOffset(0);
    }
  };

  const zoomIn = () => {
    if (isPdf) return;
    const newScale = Math.min(3.5, scale + 0.5);
    setScale(newScale);
    setPan((p) => clampPan(p.x, p.y, newScale));
  };

  const zoomOut = () => {
    if (isPdf) return;
    const newScale = Math.max(1, scale - 0.5);
    setScale(newScale);
    if (newScale <= 1.05) {
      resetView();
    } else {
      setPan((p) => clampPan(p.x, p.y, newScale));
    }
  };

  const handleDownload = () => {
    if (!activeUrl) return;
    const link = document.createElement('a');
    link.href = activeUrl;
    const ext = isPdf ? '.pdf' : '.jpg';
    const cleanTitle = (currentDocument?.title || 'photo').replace(/[^a-zA-Z0-9_-]/g, '_');
    link.download = `${cleanTitle}${imageList.length > 1 ? `-${currentIndex + 1}` : ''}${ext}`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2500);
  };

  const handleShareWhatsApp = () => {
    if (!currentDocument) return;
    const docTitle = currentDocument.title || 'Photo / Document';
    const orderInfo = currentDocument.orderNumber || currentDocument.orderId 
      ? ` for Order #${currentDocument.orderNumber || currentDocument.orderId}` 
      : '';
    const customer = currentDocument.customerName ? ` (${currentDocument.customerName})` : '';
    const text = encodeURIComponent(
      `*HOC Lighting Solutions*\n🖼️ *${docTitle}*${orderInfo}${customer}\n\n🔗 View Link:\n${activeUrl}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleCopyLink = async () => {
    if (!activeUrl) return;
    try {
      await navigator.clipboard.writeText(activeUrl);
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
        return { label: 'MATERIAL ISSUE PHOTO', bg: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' };
      case 'QC':
        return { label: 'QC INSPECTION PHOTO', bg: 'bg-purple-500/20 text-purple-300 border-purple-500/40' };
      case 'PRODUCT':
        return { label: 'CATALOG PRODUCT', bg: 'bg-amber-500/30 text-amber-300 border-amber-500/50' };
      default:
        return { label: 'OFFICIAL ASSET', bg: 'bg-slate-700 text-slate-300 border-slate-600' };
    }
  };

  const isZoomed = scale > 1.1;

  return (
    <DocumentViewerContext.Provider
      value={{
        openDocumentViewer,
        openGalleryViewer,
        closeDocumentViewer,
        isViewerOpen: Boolean(currentDocument),
        currentDocument
      }}
    >
      {children}

      {/* Global In-App Universal Gallery & Document Viewer Modal */}
      {currentDocument && (
        <div 
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col justify-between animate-in fade-in duration-150 select-none overflow-hidden touch-none text-white"
          role="dialog"
          aria-modal="true"
          id="universal-gallery-viewer"
        >
          {/* Top Bar: Title, Badge, Counter, Zoom Controls, Close */}
          <div className="bg-gradient-to-b from-black/90 via-black/60 to-transparent px-3 sm:px-6 py-3 border-b border-white/10 flex items-center justify-between gap-3 shrink-0 shadow-xl z-20">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30 shrink-0">
                {isPdf ? <FileText className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-extrabold text-xs sm:text-base text-white truncate max-w-[180px] sm:max-w-md">
                    {currentDocument.title}
                  </h3>
                  {currentDocument.documentType && (
                    <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${getDocTypeBadge(currentDocument.documentType).bg}`}>
                      {getDocTypeBadge(currentDocument.documentType).label}
                    </span>
                  )}
                  {imageList.length > 1 && (
                    <span className="text-xs font-bold text-amber-400 bg-white/10 px-2 py-0.5 rounded-lg border border-white/10">
                      {currentIndex + 1} / {imageList.length}
                    </span>
                  )}
                </div>
                {(currentDocument.subtitle || currentDocument.customerName || currentDocument.orderNumber || currentDocument.orderId) && (
                  <p className="text-[11px] text-slate-300 truncate mt-0.5">
                    {currentDocument.subtitle && <span>{currentDocument.subtitle} </span>}
                    {currentDocument.customerName && <span>• Party: <strong>{currentDocument.customerName}</strong> </span>}
                    {(currentDocument.orderNumber || currentDocument.orderId) && <span>• Order #{currentDocument.orderNumber || currentDocument.orderId}</span>}
                  </p>
                )}
              </div>
            </div>

            {/* Top Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {!isPdf && (
                <div className="flex items-center gap-1 bg-white/10 p-1 rounded-xl border border-white/10 backdrop-blur-xs">
                  <button
                    type="button"
                    onClick={zoomOut}
                    disabled={scale <= 1.05}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      scale <= 1.05 ? 'text-white/30 cursor-not-allowed' : 'hover:bg-white/20 text-white'
                    }`}
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDoubleTapZoom()}
                    className="px-2 py-1 rounded-lg text-xs font-bold text-amber-400 hover:bg-white/20 transition-colors cursor-pointer"
                    title="Toggle Zoom (100% / 200%)"
                  >
                    {Math.round(scale * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={zoomIn}
                    disabled={scale >= 3.5}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      scale >= 3.5 ? 'text-white/30 cursor-not-allowed' : 'hover:bg-white/20 text-white'
                    }`}
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation(r => (r + 90) % 360)}
                    className="p-1.5 rounded-lg hover:bg-white/20 text-white transition-colors cursor-pointer"
                    title="Rotate 90°"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  {isZoomed && (
                    <button
                      type="button"
                      onClick={resetView}
                      className="p-1.5 rounded-lg hover:bg-white/20 text-amber-300 transition-colors cursor-pointer"
                      title="Reset Zoom to 100%"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Close Button */}
              <button
                type="button"
                onClick={closeDocumentViewer}
                className="flex items-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black shadow-lg cursor-pointer transition-all active:scale-95"
                title="Close Viewer"
                id="universal-viewer-close-btn"
              >
                <X className="w-4 h-4 stroke-[3]" />
                <span className="hidden sm:inline">Close</span>
              </button>
            </div>
          </div>

          {/* Center Stage: Interactive Image Viewport / PDF Frame */}
          <div 
            ref={containerRef}
            className="flex-1 relative flex items-center justify-center overflow-hidden p-2 sm:p-4"
            onWheel={handleWheel}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onClick={(e) => {
              if (e.target === e.currentTarget && !isZoomed) {
                closeDocumentViewer();
              }
            }}
          >
            {isPdf ? (
              <div className="w-full h-full max-w-5xl bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col border border-slate-700">
                <iframe
                  src={activeUrl}
                  className="w-full h-full flex-1"
                  title={currentDocument.title}
                />
              </div>
            ) : (
              <div 
                className="relative max-w-full max-h-full flex items-center justify-center transition-transform duration-75"
                style={{
                  transform: `translate3d(${pan.x + (scale <= 1.1 ? swipeOffset : 0)}px, ${pan.y}px, 0px) scale(${scale}) rotate(${rotation}deg)`,
                  cursor: isZoomed ? (isMouseDown || isPanning ? 'grabbing' : 'grab') : 'zoom-in'
                }}
              >
                <img
                  src={activeUrl}
                  alt={currentDocument.title}
                  onLoad={(e) => {
                    const target = e.target as HTMLImageElement;
                    setImgNaturalSize({
                      width: target.naturalWidth || 800,
                      height: target.naturalHeight || 800
                    });
                  }}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = 'https://placehold.co/800x600?text=Photo+Unavailable';
                  }}
                  className="max-h-[72vh] sm:max-h-[78vh] max-w-full object-contain rounded-xl shadow-2xl pointer-events-none select-none"
                  draggable={false}
                />
              </div>
            )}

            {/* Left / Right Chevron Buttons for multi-photo sets */}
            {imageList.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToPrev();
                  }}
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 p-2.5 sm:p-3 rounded-full bg-black/60 hover:bg-black/85 text-white border border-white/20 backdrop-blur-md shadow-2xl transition-all hover:scale-110 active:scale-95 cursor-pointer z-30"
                  title="Previous Photo"
                >
                  <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToNext();
                  }}
                  className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 p-2.5 sm:p-3 rounded-full bg-black/60 hover:bg-black/85 text-white border border-white/20 backdrop-blur-md shadow-2xl transition-all hover:scale-110 active:scale-95 cursor-pointer z-30"
                  title="Next Photo"
                >
                  <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>
              </>
            )}
          </div>

          {/* Bottom Bar: Multi-photo Thumbnail Strip + Download + Share + Copy Link */}
          <div className="bg-gradient-to-t from-black/95 via-black/80 to-transparent px-3 sm:px-6 py-2.5 sm:py-3 border-t border-white/10 flex flex-col gap-2 shrink-0 z-20">
            {/* Thumbnail Navigation Strip if multiple images */}
            {imageList.length > 1 && (
              <div className="flex items-center justify-center gap-2 overflow-x-auto py-1 scrollbar-thin max-w-full mx-auto">
                {imageList.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      resetView();
                    }}
                    className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                      currentIndex === idx 
                        ? 'border-amber-400 scale-105 shadow-md ring-2 ring-amber-400/40' 
                        : 'border-white/20 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`Thumb ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Bottom Actions */}
            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <div className="flex items-center gap-2 text-xs text-slate-300 truncate">
                <span className="font-mono text-[11px] truncate max-w-[200px] sm:max-w-xs">
                  {currentDocument.fileName || currentDocument.title}
                </span>
                {!isPdf && (
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    • Double-click or double-tap to zoom
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap ml-auto">
                {/* Copy Link Button */}
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors border border-white/10"
                  title="Copy direct file link"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <ExternalLink className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>

                {/* Download Button */}
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all shadow-md active:scale-95"
                  title="Download photo / document"
                >
                  {downloaded ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                  <span>{downloaded ? 'Downloaded!' : 'Download'}</span>
                </button>

                {/* Share on WhatsApp */}
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all shadow-md active:scale-95"
                  title="Share document on WhatsApp"
                >
                  <Share2 className="w-4 h-4" />
                  <span>WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DocumentViewerContext.Provider>
  );
};
