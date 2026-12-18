import { clampGalleryZoom, MAX_GALLERY_ZOOM, resizeGalleryAtPoint } from '../utils/galleryZoom';
import { formatPiSplitShareMessage, type PiSharePaymentBreakdown } from '../utils/piShareMessage';
import { triggerStoredFileDownload } from '../utils/storedFileDownload';
import { convertPhotoBlobToJpeg } from '../utils/imageExport';
import { createPortal } from 'react-dom';
import galleryStyles from './gallery.css?inline';
import React, { createContext, useContext, useState, useRef, useCallback, useEffect, ReactNode } from 'react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';
import { getFullMediaUrl, getThumbnailMediaUrl, isPrivateMediaUrl, loadAuthenticatedMedia } from '../utils/privateMedia';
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
  Image as ImageIcon,
  Send,
  Printer,
  Mail,
  Copy,
  Smartphone,
  MessageCircle,
  FolderDown,
  Loader2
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
  customerPhone?: string;
  documentType?: 'PI' | 'BILTY' | 'PARCEL' | 'INVOICE' | 'PHOTO' | 'PRODUCT' | 'MATERIAL_ISSUE' | 'QC' | 'GENERAL';
  fileName?: string;
  /** Internal payment summary sent alongside the attached photocopy. */
  shareMessage?: string;
  paymentBreakdown?: PiSharePaymentBreakdown | string;
  shareFile?: File;
  /** Hides all export, print and share actions while an approval is pending. */
  readOnly?: boolean;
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

// Keep dashboard and Page Design selectors outside the fixed gallery.
function GalleryLayer({ children }: { children: ReactNode }) {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const attach = useCallback((host: HTMLDivElement | null) => {
    if (host) setRoot(host.shadowRoot || host.attachShadow({ mode: 'open' }));
  }, []);
  return createPortal(<div ref={attach} style={{ position: 'fixed', inset: 0, zIndex: 100000 }}>
    {root && createPortal(<><style>{galleryStyles}</style>{children}</>, root)}
  </div>, document.body);
}

export const DocumentViewerProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentDocument, setCurrentDocument] = useState<DocumentViewerPayload | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState<number>(0);
  const imageRef = useRef<HTMLImageElement>(null);
  const [downloaded, setDownloaded] = useState(false);
  
  // Google Drive Style "Send as Photocopy" modal states
  const [showSendCopyModal, setShowSendCopyModal] = useState(false);
  const [isPreparingCopy, setIsPreparingCopy] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [customNote, setCustomNote] = useState('');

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
  const pinchStartRef = useRef<{
    distance: number;
    point: { x: number; y: number };
    scale: number;
    pan: { x: number; y: number };
  } | null>(null);
  const hadMultiTouchRef = useRef(false);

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
  const [viewerUrl, setViewerUrl] = useState('');
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const revokes: Array<() => void> = [];
    const url = activeUrl.trim();
    setViewerUrl('');
    setMediaError(false);
    if (!url) {
      setMediaLoading(false);
      return;
    }

    let thumbnailLoaded = false;
    setMediaLoading(true);
    const loadMedia = async () => {
      const thumbnailUrl = getThumbnailMediaUrl(url);
      if (thumbnailUrl) {
        try {
          const preview = await loadAuthenticatedMedia(thumbnailUrl);
          if (cancelled) { preview.revoke?.(); return; }
          if (preview.revoke) revokes.push(preview.revoke);
          setViewerUrl(preview.src);
          thumbnailLoaded = true;
        } catch { /* Fall through to the full-resolution image. */ }
      }
      try {
        const media = await loadAuthenticatedMedia(url);
        if (cancelled) { media.revoke?.(); return; }
        if (media.revoke) revokes.push(media.revoke);
        setViewerUrl(media.src);
      } catch {
        if (!cancelled && !thumbnailLoaded) setMediaError(true);
      } finally {
        if (!cancelled) setMediaLoading(false);
      }
    };
    void loadMedia();

    return () => {
      cancelled = true;
      revokes.forEach(revoke => revoke());
    };
  }, [activeUrl]);

  const isPdf = Boolean(
    activeUrl?.split(/[?#]/, 1)[0].toLowerCase().endsWith('.pdf') || 
    activeUrl?.includes('/pdf') ||
    activeUrl?.startsWith('data:application/pdf') ||
    currentDocument?.fileName?.toLowerCase().endsWith('.pdf')
  );

  const resetView = useCallback(() => {
    pinchStartRef.current = null;
    hadMultiTouchRef.current = false;
    tapHistoryRef.current = [];
    setScale(1);
    setPan({ x: 0, y: 0 });
    setSwipeOffset(0);
    setIsSwiping(false);
    setIsPanning(false);
    setIsMouseDown(false);
  }, []);

  const openDocumentViewer = useCallback((payload: DocumentViewerPayload) => {
    const normalizedPayload = payload.documentType === 'PI'
      ? { ...payload, shareMessage: payload.shareMessage?.trim() || formatPiSplitShareMessage(payload.paymentBreakdown) }
      : payload;
    setCurrentDocument(normalizedPayload);
    setCurrentIndex(payload.initialIndex || 0);
    setRotation(0);
    setDownloaded(false);
    setShowSendCopyModal(false);
    setCustomNote('');
    setCopyFeedback(null);
    resetView();
  }, [resetView]);

  const openGalleryViewer = openDocumentViewer;

  const dismissDocumentViewer = useCallback(() => {
    setCurrentDocument(null);
    setCurrentIndex(0);
    setRotation(0);
    setShowSendCopyModal(false);
    setCopyFeedback(null);
    resetView();
  }, [resetView]);

  // Give the viewer its own browser-history entry so mobile Back closes the overlay first.
  const closeDocumentViewer = useModalHistoryBack(Boolean(currentDocument), dismissDocumentViewer);

  // Share the reference-counted scroll lock with every other modal.
  // Directly writing body overflow here can race the global modal lock and
  // restore a stale "hidden" value when the viewer closes.
  useBodyScrollLock(Boolean(currentDocument));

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

    const image = imageRef.current;
    const sideways = rotation % 180 !== 0;
    const scaledW = ((sideways ? image?.offsetHeight : image?.offsetWidth) || containerW) * targetScale;
    const scaledH = ((sideways ? image?.offsetWidth : image?.offsetHeight) || containerH) * targetScale;

    const maxPanX = Math.max(0, (scaledW - containerW) / 2);
    const maxPanY = Math.max(0, (scaledH - containerH) / 2);

    const clampedX = Math.min(maxPanX, Math.max(-maxPanX, targetX));
    const clampedY = Math.min(maxPanY, Math.max(-maxPanY, targetY));

    return { x: clampedX, y: clampedY };
  }, [rotation]);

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
    const newScale = clampGalleryZoom(scaleRef.current + delta);
    setScale(newScale);
    if (newScale <= 1.01) {
      setPan({ x: 0, y: 0 });
    } else {
      setPan((p) => clampPan(p.x, p.y, newScale));
    }
  };

  // TOUCH HANDLERS (Mobile & Tablet)
  const getPinch = (touches: React.TouchList) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const first = touches[0];
    const second = touches[1];
    return {
      distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
      point: {
        x: (first.clientX + second.clientX) / 2 - (rect ? rect.left + rect.width / 2 : 0),
        y: (first.clientY + second.clientY) / 2 - (rect ? rect.top + rect.height / 2 : 0)
      }
    };
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (isPdf) return;
    if (e.touches.length >= 2) {
      pinchStartRef.current = { ...getPinch(e.touches), scale: scaleRef.current, pan: panRef.current };
      hadMultiTouchRef.current = true;
      tapHistoryRef.current = [];
      setIsPanning(true);
      setIsSwiping(false);
      setSwipeOffset(0);
      return;
    }

    if (e.touches.length === 1) {
      hadMultiTouchRef.current = false;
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
    const start = pinchStartRef.current;
    if (e.touches.length >= 2 && start?.distance) {
      const current = getPinch(e.touches);
      const newScale = clampGalleryZoom(start.scale * current.distance / start.distance);
      const target = resizeGalleryAtPoint(start.pan, start.point, current.point, newScale / start.scale);
      const nextPan = clampPan(target.x, target.y, newScale);
      scaleRef.current = newScale;
      panRef.current = nextPan;
      setScale(newScale);
      setPan(nextPan);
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
      } else if (!hadMultiTouchRef.current) {
        setSwipeOffset(deltaX);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (isPdf) return;
    pinchStartRef.current = null;
    setIsPanning(false);

    if (hadMultiTouchRef.current) {
      if (e.touches.length === 1) {
        const touch = e.touches[0];
        touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
        lastPanRef.current = { ...panRef.current };
        setIsPanning(scaleRef.current > 1.1);
      }
      return;
    }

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

  const handleTouchCancel = () => {
    pinchStartRef.current = null;
    hadMultiTouchRef.current = false;
    tapHistoryRef.current = [];
    setIsPanning(false);
    setIsSwiping(false);
    setSwipeOffset(0);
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
    const newScale = clampGalleryZoom(scale + 0.5);
    setScale(newScale);
    setPan((p) => clampPan(p.x, p.y, newScale));
  };

  const zoomOut = () => {
    if (isPdf) return;
    const newScale = clampGalleryZoom(scale - 0.5);
    setScale(newScale);
    if (newScale <= 1.05) {
      resetView();
    } else {
      setPan((p) => clampPan(p.x, p.y, newScale));
    }
  };

  const getStoredFileExtension = useCallback(() => {
    if (isPdf) return '.pdf';
    return '.jpg';
  }, [activeUrl, currentDocument?.documentType, currentDocument?.fileName, isPdf]);

  const handleDownload = async () => {
    if (currentDocument?.readOnly || !activeUrl) return;
    let revokeMedia: (() => void) | undefined;
    let revokeDownload: (() => void) | undefined;
    try {
      const media = await loadAuthenticatedMedia(activeUrl);
      revokeMedia = media.revoke;
      const response = await fetch(media.src);
      if (!response.ok) throw new Error('Unable to download the original photo.');
      const storedBlob = await response.blob();
      const cleanTitle = (currentDocument?.title || 'photo').replace(/[^a-zA-Z0-9_-]/g, '_');
      const suffix = imageList.length > 1 ? `-${currentIndex + 1}` : '';
      const baseName = `${cleanTitle}${suffix}`;
      const fileName = isPdf ? `${baseName}.pdf` : `${baseName}.jpg`;
      const exportBlob = isPdf ? storedBlob : await convertPhotoBlobToJpeg(storedBlob, fileName);
      revokeDownload = triggerStoredFileDownload(exportBlob, fileName);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2500);
    } catch {
      const original = getFullMediaUrl(activeUrl);
      if (!isPrivateMediaUrl(original) && /^https?:\/\//i.test(original) && new URL(original).origin !== window.location.origin) {
        window.open(original, '_blank', 'noopener,noreferrer');
      } else {
        setCopyFeedback('Could not download the original file. Please try again.');
      }
    } finally {
      revokeMedia?.();
      if (revokeDownload) setTimeout(revokeDownload, 30_000);
    }
  };

  // Helper: Return the exact stored file bytes for sharing; never render through canvas.
  const getPhotocopyFile = async (): Promise<File | null> => {
    const cleanTitle = (currentDocument?.title || 'photocopy').replace(/[^a-zA-Z0-9_-]/g, '_');
    const suffix = imageList.length > 1 ? `-${currentIndex + 1}` : '';
    const fileName = `${cleanTitle}${suffix}${isPdf ? '.pdf' : '.jpg'}`;
    if (currentDocument?.shareFile && imageList.length <= 1) {
      return isPdf ? currentDocument.shareFile : convertPhotoBlobToJpeg(currentDocument.shareFile, fileName);
    }
    if (!activeUrl) return null;
    const media = await loadAuthenticatedMedia(activeUrl);
    try {
      const response = await fetch(media.src);
      if (!response.ok) return null;
      const storedBlob = await response.blob();
      return isPdf
        ? new File([storedBlob], fileName, { type: storedBlob.type || 'application/pdf' })
        : convertPhotoBlobToJpeg(storedBlob, fileName);
    } catch (error) {
      console.warn('Could not read the stored photocopy file:', error);
      return null;
    } finally {
      media.revoke?.();
    }
  };

  // Primary Action: Google Drive Style "Send as photocopy"
  const handleSendAsPhotocopy = async () => {
    if (!currentDocument || currentDocument.readOnly || !activeUrl) return;
    setIsPreparingCopy(true);

    try {
      const file = await getPhotocopyFile();
      if (!file) throw new Error('Could not prepare the document image for sharing. Please reopen it and try again.');
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: currentDocument.shareMessage });
        setIsPreparingCopy(false);
        return;
      }
    } catch (err: any) {
      // If user cancelled native sheet (AbortError), exit cleanly
      if (err?.name === 'AbortError') {
        setIsPreparingCopy(false);
        return;
      }
      console.log('Native share not completed, opening application destination picker', err);
      if (err instanceof Error && err.message.startsWith('Could not prepare')) {
        setCopyFeedback(err.message);
        setTimeout(() => setCopyFeedback(null), 4000);
        setIsPreparingCopy(false);
        return;
      }
    }

    // Open the in-app destination picker; it will share the actual file only.
    setIsPreparingCopy(false);
    setShowSendCopyModal(true);
  };

  // Destination Action 1: Send directly via WhatsApp to specific destination / party
  const handleSendDestinationWhatsApp = async () => {
    if (!currentDocument || currentDocument.readOnly) return;
    try {
      const file = await getPhotocopyFile();
      if (!file) throw new Error('Could not prepare the JPG photocopy.');
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: currentDocument.title,
          text: currentDocument.shareMessage?.trim() || `Photocopy: ${currentDocument.title}`,
          files: [file]
        });
        setCopyFeedback('JPG photocopy and its details were sent together to the selected app.');
      } else {
        const revoke = triggerStoredFileDownload(file, file.name);
        setTimeout(revoke, 30_000);
        setCopyFeedback('JPG downloaded. This browser cannot share the photo and details together; attach this JPG in WhatsApp.');
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') setCopyFeedback(error?.message || 'Could not share the JPG photocopy.');
    }
    setTimeout(() => setCopyFeedback(null), 4000);
  };

  // Destination Action 2: Copy image photocopy directly to clipboard (for pasting in WhatsApp Web, Email, Slack, etc.)
  const handleCopyImagePhotocopy = async () => {
    if (currentDocument?.readOnly || !activeUrl) return;
    setIsPreparingCopy(true);
    try {
      const file = await getPhotocopyFile();
      if (!file) throw new Error('Could not prepare the JPG photocopy.');

      // Keep the PI image and its payment caption together on mobile and desktop.
      const piCaption = currentDocument?.documentType === 'PI' ? currentDocument.shareMessage?.trim() : '';
      if (piCaption) {
        const payload = { files: [file], text: piCaption };
        if (navigator.share && navigator.canShare?.({ files: [file] })) {
          await navigator.share(payload);
          setCopyFeedback('PI image and payment details sent together.');
          setIsPreparingCopy(false);
          setTimeout(() => setCopyFeedback(null), 4000);
          return;
        }

        // Desktop browsers often lack Web Share. ClipboardItem can carry image/jpeg
        // and text/plain in the same clipboard write for pasting into supported apps.
        const supports = typeof ClipboardItem !== 'undefined' ? (ClipboardItem as any).supports : undefined;
        const jpegSupported = typeof supports !== 'function' || supports('image/jpeg');
        if (!isPdf && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined' && jpegSupported) {
          try {
            await navigator.clipboard.write([new ClipboardItem({
              'image/jpeg': file,
              'text/plain': new Blob([piCaption], { type: 'text/plain' })
            })]);
            setCopyFeedback('PI image and payment details copied together.');
            setIsPreparingCopy(false);
            setTimeout(() => setCopyFeedback(null), 4000);
            return;
          } catch { /* Fall through to separate image download and caption copy. */ }
        }

        const revoke = triggerStoredFileDownload(file, file.name);
        setTimeout(revoke, 30_000);
        try {
          await navigator.clipboard?.writeText(piCaption);
          setCopyFeedback('PI image downloaded and payment details copied. Attach the image and paste the caption.');
        } catch {
          setCopyFeedback('PI image downloaded. Copy the payment details from the viewer before sharing.');
        }
        setIsPreparingCopy(false);
        setTimeout(() => setCopyFeedback(null), 5000);
        return;
      }

      const supports = typeof ClipboardItem !== 'undefined' ? (ClipboardItem as any).supports : undefined;
      const jpegClipboardSupported = typeof supports !== 'function' || supports('image/jpeg');
      let copied = false;
      if (!isPdf && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined' && jpegClipboardSupported) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/jpeg': file })]);
          copied = true;
        } catch {
          copied = false;
        }
      }
      if (copied) {
        setCopyFeedback('JPG photocopy copied to clipboard.');
      } else {
        const revoke = triggerStoredFileDownload(file, file.name);
        setTimeout(revoke, 30_000);
        setCopyFeedback('JPG photocopy downloaded. This browser cannot copy JPEG images to the clipboard.');
      }
      setIsPreparingCopy(false);
      setTimeout(() => setCopyFeedback(null), 3500);
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        setCopyFeedback(error?.message || 'Could not prepare the JPG photocopy. Please try again.');
        setTimeout(() => setCopyFeedback(null), 3500);
      }
      setIsPreparingCopy(false);
    }
  };

  // Destination Action 3: Send via Email / Gmail
  const handleSendDestinationEmail = async () => {
    if (!currentDocument || currentDocument.readOnly) return;
    setIsPreparingCopy(true);
    try {
      const file = await getPhotocopyFile();
      if (!file) throw new Error('Could not prepare the photocopy attachment.');
      const orderInfo = currentDocument.orderNumber || currentDocument.orderId
        ? `Order #${currentDocument.orderNumber || currentDocument.orderId}`
        : '';
      const piShareMessage = currentDocument.documentType === 'PI'
        ? currentDocument.shareMessage?.trim() || 'Please find attached PI for your review and approval.'
        : '';
      const text = piShareMessage || [
        `Photocopy: ${currentDocument.title || 'Official Document'}`,
        currentDocument.customerName ? `Party: ${currentDocument.customerName}` : '',
        orderInfo,
        currentDocument.shareMessage?.trim() || '',
        customNote ? `Notes: ${customNote}` : ''
      ].filter(Boolean).join('\n');
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: currentDocument.title || 'Photocopy', text, files: [file] });
        setCopyFeedback('JPG/PDF attachment and its details were sent together to the selected app.');
      } else {
        const revoke = triggerStoredFileDownload(file, file.name);
        setTimeout(revoke, 30_000);
        setCopyFeedback('Photocopy downloaded. This browser cannot attach the file and details together; attach it in your email app.');
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') setCopyFeedback(error?.message || 'Could not prepare the photocopy attachment.');
    } finally {
      setIsPreparingCopy(false);
      setTimeout(() => setCopyFeedback(null), 4000);
    }
  };

  // Destination Action 4: Print Physical Photocopy
  const handlePrintPhotocopy = () => {
    if (currentDocument?.readOnly || !activeUrl) return;
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Photocopy - ${currentDocument?.title || 'Document'}</title>
            <style>
              body { margin: 0; padding: 20px; font-family: sans-serif; text-align: center; }
              .header { font-size: 14px; color: #475569; margin-bottom: 15px; border-bottom: 1px solid #cbd5e1; padding-bottom: 10px; }
              img { max-width: 95%; max-height: 85vh; object-fit: contain; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); border: 1px solid #e2e8f0; }
              @media print {
                body { padding: 0; }
                .no-print { display: none; }
              }
            </style>
          </head>
          <body>
            <div class="header">
              <strong>HOC Lighting Solutions - Official Photocopy</strong><br/>
              ${currentDocument?.title || 'Photo'} ${currentDocument?.orderNumber ? `| Order #${currentDocument.orderNumber}` : ''} ${currentDocument?.customerName ? `| ${currentDocument.customerName}` : ''}
            </div>
            <img src="${activeUrl}" onload="window.print();window.close();" />
          </body>
        </html>
      `);
      printWindow.document.close();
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
        <GalleryLayer>
        <div 
          className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex flex-col justify-between select-none overflow-hidden text-white"
          role="dialog"
          aria-modal="true"
          id="universal-gallery-viewer"
        >
          <button
            type="button"
            onClick={closeDocumentViewer}
            className="absolute right-3 z-30 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-600 text-white shadow-lg transition-colors hover:bg-rose-500 active:scale-95"
            style={{ top: 'max(12px, env(safe-area-inset-top))' }}
            title="Close Viewer"
            aria-label="Close Viewer"
            id="universal-viewer-close-btn"
          >
            <X className="h-5 w-5 stroke-[3]" />
          </button>
          {/* Viewer heading and zoom controls */}
          <div className="viewer-toolbar bg-gradient-to-b from-black/90 via-black/60 to-transparent pl-3 sm:pl-6 pr-16 py-3 border-b border-white/10 flex items-center justify-between gap-3 shrink-0 shadow-xl z-20">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30 shrink-0">
                {isPdf ? <FileText className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-extrabold text-xs sm:text-base text-white break-words [overflow-wrap:anywhere]">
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
              </div>
            </div>

            {/* Top Right Controls */}
            <div className="viewer-controls flex items-center gap-2 shrink-0">
              {!isPdf && (
                <div className="flex items-center gap-1 bg-white/10 p-1 rounded-xl border border-white/10 backdrop-blur-xs">
                  <button
                    type="button"
                    onClick={zoomOut}
                    disabled={scale <= 1.05}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      scale <= 1.05 ? 'text-white/30 cursor-not-allowed' : 'hover:bg-white/20 text-white'
                    }`}
                    title="Zoom Out" aria-label="Zoom out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDoubleTapZoom()}
                    className="hidden sm:inline-flex px-2 py-1 rounded-lg text-xs font-bold text-amber-400 hover:bg-white/20 transition-colors cursor-pointer"
                    title="Toggle Zoom (100% / 200%)"
                  >
                    {Math.round(scale * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={zoomIn}
                    disabled={scale >= MAX_GALLERY_ZOOM}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      scale >= MAX_GALLERY_ZOOM ? 'text-white/30 cursor-not-allowed' : 'hover:bg-white/20 text-white'
                    }`}
                    title="Zoom In" aria-label="Zoom in"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation(r => (r + 90) % 360)}
                    className="p-1.5 rounded-lg hover:bg-white/20 text-amber-300 transition-colors cursor-pointer"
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

            </div>
          </div>

          {/* Center Stage: Interactive Image Viewport / PDF Frame */}
          <div 
            ref={containerRef}
            className="viewer-stage touch-none flex-1 relative flex items-center justify-center overflow-hidden p-2 sm:p-4"
            onWheel={handleWheel}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchCancel}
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
                {viewerUrl ? (
                  <iframe src={viewerUrl} className="w-full h-full flex-1" title={currentDocument.title} />
                ) : mediaLoading ? (
                  <div className="w-full h-full flex items-center justify-center text-slate-400"><Loader2 className="w-8 h-8 animate-spin" /></div>
                ) : mediaError ? (
                  <div role="alert" className="w-full h-full flex items-center justify-center text-rose-600 text-sm font-semibold">Unable to load this document. Please try again.</div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400"><FileText className="w-16 h-16" /></div>
                )}
              </div>
            ) : (
              <div 
                className={`relative max-w-full max-h-full flex items-center justify-center ${isPanning || isSwiping || isMouseDown ? '' : 'transition-transform duration-75'}`}
                style={{
                  transform: `translate3d(${pan.x + (scale <= 1.1 ? swipeOffset : 0)}px, ${pan.y}px, 0px) scale(${scale}) rotate(${rotation}deg)`,
                  cursor: isZoomed ? (isMouseDown || isPanning ? 'grabbing' : 'grab') : 'zoom-in'
                }}
              >
                {viewerUrl ? (
                  <img
                    src={viewerUrl}
                    alt={currentDocument.title}
                    ref={imageRef}
                    onError={() => { setViewerUrl(''); setMediaError(true); }}
                    className="max-h-[72vh] sm:max-h-[78vh] max-w-full object-contain rounded-xl shadow-2xl pointer-events-none select-none"
                    draggable={false}
                  />
                ) : mediaLoading ? (
                  <div className="w-48 h-48 flex items-center justify-center text-slate-400"><Loader2 className="w-8 h-8 animate-spin" /></div>
                ) : mediaError ? (
                  <div role="alert" className="max-w-sm p-4 text-center text-rose-300 bg-slate-900/80 rounded-xl">Unable to load this document. Please try again.</div>
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center text-slate-500"><FileText className="w-16 h-16" /></div>
                )}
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
          <div className="viewer-footer bg-gradient-to-t from-black/95 via-black/80 to-transparent px-3 sm:px-6 py-2.5 sm:py-3 border-t border-white/10 flex flex-col gap-2 shrink-0 z-20">
            {/* Thumbnail Navigation Strip if multiple images */}
            {imageList.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto py-1 scrollbar-thin max-w-full mx-auto">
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
                    {img && img.trim() ? (
                      <img
                        src={img.trim()}
                        alt={`Thumb ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-slate-800 text-slate-500">
                        <FileText className="w-4 h-4" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}

            {currentDocument.documentType === 'PI' && currentDocument.shareMessage && (
              <div className="mx-auto w-full max-w-3xl rounded-xl border border-blue-300/40 bg-blue-950/70 px-3 py-2 text-left text-xs font-semibold text-blue-50 whitespace-pre-line">
                <div className="mb-1 text-[10px] font-black uppercase tracking-wide text-blue-200">PI payment details</div>
                {currentDocument.shareMessage}
                {currentDocument.readOnly && <div className="mt-2 border-t border-white/15 pt-2 text-amber-200">Review and approve this PI before sharing or downloading.</div>}
              </div>
            )}

            {/* Bottom Actions */}
            {!currentDocument.readOnly && <div className="flex items-center justify-between gap-2.5 flex-wrap">
              {/* Action Buttons: Download + Send as photocopy (Google Drive Style) */}
              <div className="flex items-center gap-2.5 flex-wrap ml-auto">
                {/* Download Button */}
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all shadow-md active:scale-95 border border-slate-600/70"
                  title="Download high-resolution photo/document to device"
                >
                  {downloaded ? <Check className="w-4 h-4 text-emerald-400" /> : <Download className="w-4 h-4" />}
                  <span>{downloaded ? 'Downloaded!' : 'Download'}</span>
                </button>

                {/* Send as photocopy Button (Google Drive Style) */}
                <button
                  type="button"
                  onClick={handleSendAsPhotocopy}
                  disabled={isPreparingCopy}
                  className="px-4 py-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-500 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-all shadow-lg shadow-blue-500/25 active:scale-95 border border-blue-400/30"
                  title="Send as a photocopy to applications & destinations (Google Drive style)"
                >
                  {isPreparingCopy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 text-blue-200" />
                  )}
                  <span>Send as photocopy</span>
                </button>
              </div>
            </div>}
          </div>

          {/* Send as Photocopy - Application & Destination Chooser Sheet (Google Drive Style) */}
          {showSendCopyModal && !currentDocument.readOnly && (
            <div 
              className="fixed inset-0 z-60 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
              onClick={() => setShowSendCopyModal(false)}
            >
              <div 
                className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden text-white animate-in slide-in-from-bottom duration-200"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-blue-500/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shadow-inner">
                      <Send className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-sm sm:text-base text-white flex items-center gap-2">
                        Send as Photocopy
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                          Drive Share
                        </span>
                      </h4>
                      <p className="text-xs text-slate-400 [overflow-wrap:anywhere]">
                        {currentDocument.title} {currentDocument.customerName ? `• ${currentDocument.customerName}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSendCopyModal(false)}
                    className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Feedback Banner */}
                {copyFeedback && (
                  <div className="mx-4 mt-3 p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                    <Check className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span>{copyFeedback}</span>
                  </div>
                )}

                {/* Destination & Application Options */}
                <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
                  
                  {/* Option 1: Native System Share Picker (Mobile & Supported Browsers) */}
                  {navigator.share && (
                    <button
                      type="button"
                      onClick={async () => {
                        setShowSendCopyModal(false);
                        const file = await getPhotocopyFile();
                        const docTitle = currentDocument.title || 'Official Document Photocopy';
                        try {
                          if (file && navigator.canShare?.({ files: [file] })) {
                            await navigator.share({ files: [file], text: currentDocument.shareMessage });
                          } else {
                            setCopyFeedback('This browser cannot share the document as a file. No link was sent.');
                          }
                        } catch (e) {}
                      }}
                      className="w-full p-3.5 bg-gradient-to-r from-blue-600/30 to-indigo-600/30 hover:from-blue-600/50 hover:to-indigo-600/50 border border-blue-500/40 rounded-2xl flex items-center justify-between gap-3 text-left transition-all group cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md">
                          <Smartphone className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-xs font-black text-white group-hover:text-blue-200">
                            Open System Application List
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Choose WhatsApp, Gmail, Drive, Bluetooth, or any app
                          </div>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-blue-400 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  )}

                  {/* Option 2: WhatsApp Direct Destination */}
                  <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                          <MessageCircle className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-white">Send Photocopy via WhatsApp</div>
                          <div className="text-[10px] text-slate-400">Send to party or staff member directly</div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleSendDestinationWhatsApp}
                          className="w-full justify-center px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md transition-all active:scale-95 shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send</span>
                        </button>
                      </div>

                      <input
                        type="text"
                        placeholder="Optional remarks (e.g. Please verify attached LR copy)"
                        value={customNote}
                        onChange={(e) => setCustomNote(e.target.value)}
                        className="w-full bg-slate-900/80 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-slate-600"
                      />
                    </div>
                  </div>

                  {/* Option 3: Copy Real Image/Photocopy to Clipboard */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleCopyImagePhotocopy}
                      className="p-3 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer group"
                    >
                      <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
                        <Copy className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white group-hover:text-amber-300">
                          Copy Photocopy
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Paste directly with Ctrl+V
                        </div>
                      </div>
                    </button>

                    {/* Option 4: Send via Email */}
                    <button
                      type="button"
                      onClick={handleSendDestinationEmail}
                      className="p-3 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer group"
                    >
                      <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center shrink-0">
                        <Mail className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white group-hover:text-indigo-300">
                          Send as Email
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Open Gmail / Outlook draft
                        </div>
                      </div>
                    </button>

                    {/* Option 5: Print Physical Hardcopy */}
                    <button
                      type="button"
                      onClick={handlePrintPhotocopy}
                      className="p-3 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer group"
                    >
                      <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30 flex items-center justify-center shrink-0">
                        <Printer className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white group-hover:text-purple-300">
                          Print Photocopy
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Instant printer hardcopy
                        </div>
                      </div>
                    </button>

                    {currentDocument.shareMessage && (
                      <button type="button" className="rounded-xl border border-slate-700 p-3 text-left text-xs font-bold text-white"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(currentDocument.shareMessage || '');
                            setCopyFeedback('Payment caption copied.');
                          } catch {
                            setCopyFeedback('Could not copy the payment caption.');
                          }
                        }}>Copy payment caption</button>
                    )}

                    {/* Option 6: Save Offline File */}
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="p-3 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer group"
                    >
                      <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center shrink-0">
                        <FolderDown className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white group-hover:text-cyan-300">
                          Save Photocopy
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Download high-res file
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="p-3.5 bg-slate-950 border-t border-slate-800 text-center">
                  <p className="text-[11px] text-slate-400">
                    Works like Google Drive: sends a direct copy to any app or destination.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
        </GalleryLayer>
      )}
    </DocumentViewerContext.Provider>
  );
};
