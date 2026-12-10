import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { 
  X, 
  ChevronLeft, 
  ChevronRight, 
  Download,
  Check,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Box
} from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';

interface ProductGalleryModalProps {
  product: (Product | { name?: string; modelNumber?: string; mainImage?: string; images?: string[]; [key: string]: any }) | null;
  initialIndex?: number;
  onClose: () => void;
}

export const ProductGalleryModal: React.FC<ProductGalleryModalProps> = ({
  product,
  initialIndex = 0,
  onClose
}) => {
  // Consolidate images list
  const images = React.useMemo(() => {
    if (!product) return [];
    const list = [...(product.images || [])];
    if (product.mainImage && !list.includes(product.mainImage)) {
      list.unshift(product.mainImage);
    }
    return list.filter(Boolean);
  }, [product]);

  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [imgNaturalSize, setImgNaturalSize] = useState({ width: 800, height: 800 });
  const [downloaded, setDownloaded] = useState(false);

  // Swipe offset for smooth real-time drag between photos
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [isMouseDown, setIsMouseDown] = useState(false);
  const isOpen = Boolean(product);
  const closePreview = useModalHistoryBack(isOpen, onClose);

  useBodyScrollLock(isOpen);

  // References for gesture tracking & stable zoom states
  const containerRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef<number>(1);
  scaleRef.current = scale;
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  panRef.current = pan;

  // Dedicated refs for pure double-tap tracking without touch-holding
  const tapHistoryRef = useRef<Array<{ time: number; x: number; y: number }>>([]);
  const touchStartRef = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });
  const mouseStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);

  // Reset view to normal 1x
  const resetView = useCallback(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
    setSwipeOffset(0);
    setIsSwiping(false);
    setIsPanning(false);
    setIsMouseDown(false);
  }, []);

  // Sync index when product or initialIndex changes
  useEffect(() => {
    setCurrentIndex(Math.min(initialIndex, Math.max(0, images.length - 1)));
    resetView();
  }, [product, initialIndex, images.length, resetView]);

  // Navigate images smoothly
  const goToNext = useCallback(() => {
    if (images.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % images.length);
    resetView();
  }, [images.length, resetView]);

  const goToPrev = useCallback(() => {
    if (images.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
    resetView();
  }, [images.length, resetView]);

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

  // Pure immediate Double Tap / Double Click zoom toggle (1x <-> 2x)
  // NEVER requires holding the finger; once triggered, state sticks!
  const triggerDoubleTapZoom = useCallback((clientX?: number, clientY?: number) => {
    const currentScale = scaleRef.current;
    if (currentScale <= 1.1) {
      // Zoom in to 200% (2x) permanently until tapped again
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
      // Zoom out to 100% (1x) permanently
      setScale(1);
      setPan({ x: 0, y: 0 });
    }
  }, [clampPan]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!product) return;
      if (e.key === 'Escape') {
        closePreview();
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
  }, [product, goToNext, goToPrev, closePreview, resetView]);

  // Mouse wheel zoom (fine smooth desktop zoom)
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    const newScale = Math.min(3, Math.max(1, scale + delta));
    setScale(newScale);
    if (newScale <= 1.01) {
      setPan({ x: 0, y: 0 });
    } else {
      setPan((p) => clampPan(p.x, p.y, newScale));
    }
  };

  // TOUCH HANDLERS (Mobile & Tablet)
  const handleTouchStart = (e: React.TouchEvent) => {
    // 2-finger pinch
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
    // 2-finger pinch zoom
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      const ratio = currentDist / pinchStartDistRef.current;
      const newScale = Math.min(3, Math.max(1, pinchStartScaleRef.current * ratio));
      setScale(newScale);
      setPan((p) => clampPan(p.x, p.y, newScale));
      return;
    }

    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const deltaX = touch.clientX - touchStartRef.current.x;
      const deltaY = touch.clientY - touchStartRef.current.y;

      if (scaleRef.current > 1.1) {
        // Pan clamped inside container
        const targetX = lastPanRef.current.x + deltaX;
        const targetY = lastPanRef.current.y + deltaY;
        setPan(clampPan(targetX, targetY, scaleRef.current));
      } else {
        // Swiping left/right at 1x with rubber resistance
        setSwipeOffset(deltaX);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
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

      // A genuine quick tap has minimal movement (< 15px) and short duration (< 300ms)
      if (moveDistance < 15 && touchDuration < 300) {
        const history = tapHistoryRef.current;
        // Keep only taps within the last 400ms
        const recentTaps = history.filter(t => now - t.time < 400);

        if (recentTaps.length > 0) {
          const prevTap = recentTaps[recentTaps.length - 1];
          const distBetweenTaps = Math.hypot(changedTouch.clientX - prevTap.x, changedTouch.clientY - prevTap.y);

          if (distBetweenTaps < 45) {
            // DOUBLE TAP CONFIRMED on touchend!
            // Clear history and toggle zoom immediately without holding!
            tapHistoryRef.current = [];
            setIsSwiping(false);
            setSwipeOffset(0);
            triggerDoubleTapZoom(changedTouch.clientX, changedTouch.clientY);
            return;
          }
        }

        // Push current tap
        tapHistoryRef.current = [...recentTaps, { time: now, x: changedTouch.clientX, y: changedTouch.clientY }];
      }
    }

    // Normal swipe release
    if (scaleRef.current <= 1.1 && isSwiping) {
      setIsSwiping(false);
      // If horizontal swipe exceeds 60px, switch photo smoothly
      if (swipeOffset > 60 && images.length > 1) {
        goToPrev();
      } else if (swipeOffset < -60 && images.length > 1) {
        goToNext();
      }
      setSwipeOffset(0);
    }
  };

  // MOUSE DRAG HANDLERS (Desktop)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsMouseDown(true);
    mouseStartRef.current = { x: e.clientX, y: e.clientY };
    lastPanRef.current = { ...panRef.current };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDown) return;
    const deltaX = e.clientX - mouseStartRef.current.x;
    const deltaY = e.clientY - mouseStartRef.current.y;

    if (scaleRef.current > 1.1) {
      const targetX = lastPanRef.current.x + deltaX;
      const targetY = lastPanRef.current.y + deltaY;
      setPan(clampPan(targetX, targetY, scaleRef.current));
    } else if (images.length > 1) {
      setSwipeOffset(deltaX);
    }
  };

  const zoomIn = () => {
    const newScale = Math.min(3, scale + 0.5);
    setScale(newScale);
    setPan((p) => clampPan(p.x, p.y, newScale));
  };

  const zoomOut = () => {
    const newScale = Math.max(1, scale - 0.5);
    setScale(newScale);
    if (newScale <= 1.05) {
      resetView();
    } else {
      setPan((p) => clampPan(p.x, p.y, newScale));
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (!isMouseDown) return;
    setIsMouseDown(false);
    const dist = Math.hypot(e.clientX - mouseStartRef.current.x, e.clientY - mouseStartRef.current.y);
    if (dist < 6) {
      // It's a clean click! Smooth zoom toggle on click
      triggerDoubleTapZoom(e.clientX, e.clientY);
      return;
    }
    if (scaleRef.current <= 1.1) {
      if (swipeOffset > 60 && images.length > 1) {
        goToPrev();
      } else if (swipeOffset < -60 && images.length > 1) {
        goToNext();
      }
      setSwipeOffset(0);
    }
  };

  // Download photo
  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const currentImg = images[currentIndex];
    if (!currentImg) return;
    try {
      // Download the stored, already-compressed product asset without re-encoding it.
      const response = await fetch(currentImg, { credentials: 'same-origin' });
      if (!response.ok) throw new Error(`Photo download failed (HTTP ${response.status}).`);
      const blob = await response.blob();
      const extension = blob.type.toLowerCase().includes('webp') ? 'webp'
        : blob.type.toLowerCase().includes('png') ? 'png'
          : blob.type.toLowerCase().includes('jpeg') || blob.type.toLowerCase().includes('jpg') ? 'jpg'
            : ((new URL(currentImg, window.location.href).pathname.match(/\.(webp|png|jpe?g|gif|avif)$/i)?.[1]) || 'webp').toLowerCase();
      const a = document.createElement('a');
      const objectUrl = URL.createObjectURL(blob);
      a.href = objectUrl;
      a.download = `${product?.modelNumber || 'product'}-photo-${currentIndex + 1}.${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2000);
    } catch (error) {
      console.error('Product photo download failed:', error);
      // Some remote object stores do not expose CORS for blob reads. Fall back
      // to the stored asset URL so the original compressed file remains downloadable.
      const extension = ((new URL(currentImg, window.location.href).pathname.match(/\.(webp|png|jpe?g|gif|avif)$/i)?.[1]) || 'webp').toLowerCase();
      const a = document.createElement('a');
      a.href = currentImg;
      a.download = `${product?.modelNumber || 'product'}-photo-${currentIndex + 1}.${extension}`;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2000);
    }
  };

  if (!product || images.length === 0) return null;

  const currentImage = images[currentIndex] || product.mainImage;
  const isZoomed = scale > 1.1;

  // Previous & Next image preview indices for ultra-smooth carousel transitions
  const prevIdx = (currentIndex - 1 + images.length) % images.length;
  const nextIdx = (currentIndex + 1) % images.length;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-lg text-white flex flex-col justify-between select-none touch-none overscroll-contain animate-in fade-in duration-200"
      id="product-gallery-modal"
    >
      {/* 1. Sleek Top Bar: Model Number + Product Full Name + Smooth Zoom Controls + Close */}
      <div className="z-30 px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between gap-3 bg-gradient-to-b from-black/85 via-black/40 to-transparent">
        {/* Left: Model & Full Name */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {product.modelNumber ? (
            <span className="px-2.5 py-1 bg-amber-500 text-slate-950 text-xs font-black rounded-lg tracking-wider uppercase shadow-xs shrink-0">
              Model: {product.modelNumber}
            </span>
          ) : (
            <span className="px-2.5 py-1 bg-amber-500 text-slate-950 text-xs font-black rounded-lg tracking-wider uppercase shadow-xs shrink-0">
              Photo
            </span>
          )}
          <div className="min-w-0 flex items-center gap-2">
            <span className="text-xs sm:text-base font-bold text-white truncate max-w-[140px] sm:max-w-md md:max-w-xl">
              {product.name || 'Photo Gallery'}
            </span>
            <span className="text-xs font-medium text-slate-400 shrink-0">
              ({currentIndex + 1} / {images.length})
            </span>
          </div>
        </div>

        {/* Center/Right: Zoom Controls & Close Button */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Zoom Buttons */}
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
              disabled={scale >= 3}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                scale >= 3 ? 'text-white/30 cursor-not-allowed' : 'hover:bg-white/20 text-white'
              }`}
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            {isZoomed && (
              <button
                type="button"
                onClick={resetView}
                className="p-1.5 rounded-lg hover:bg-white/20 text-white transition-colors cursor-pointer"
                title="Reset to 100%"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={closePreview}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/30 text-white transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
            title="Close Viewer (Esc)"
            id="gallery-close-btn"
          >
            <span className="text-xs font-semibold hidden sm:inline">Close</span>
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* 2. Main High-Definition Viewport Area with Cinema-Grade Smooth Slow-Motion Transitions */}
      <div
        ref={containerRef}
        className={`relative flex-1 flex items-center justify-center overflow-hidden cursor-${
          isZoomed ? (isMouseDown ? 'grabbing' : 'grab') : 'zoom-in'
        }`}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={(e) => {
          triggerDoubleTapZoom(e.clientX, e.clientY);
        }}
      >
        {/* Left Arrow (Previous) */}
        {images.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goToPrev();
            }}
            className="absolute left-3 sm:left-6 z-30 w-11 h-11 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 transition-all hover:scale-105 active:scale-90 cursor-pointer shadow-xl hidden sm:flex items-center justify-center backdrop-blur-xs"
            title="Previous Photo"
            id="gallery-prev-btn"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {/* Previous Image Peek (Reveals smoothly during slow right swipe) */}
        {!isZoomed && images.length > 1 && images[prevIdx] && images[prevIdx].trim() && (
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
            style={{
              transform: `translate3d(calc(-100% + ${swipeOffset}px), 0, 0)`,
              opacity: Math.max(0, Math.min(1, swipeOffset / 280)),
              transition: isSwiping ? 'none' : 'transform 0.45s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.45s ease-out'
            }}
          >
            <img
              src={images[prevIdx].trim()}
              alt=""
              className="max-h-[82vh] max-w-[94vw] object-contain rounded-2xl drop-shadow-2xl"
            />
          </div>
        )}

        {/* Current Active Photo with Smooth Cinematic Scale & Slide Transition */}
        <div
          className="relative max-w-full max-h-full flex items-center justify-center select-none z-10"
          style={{
            transform: `translate3d(${pan.x + (isZoomed ? 0 : swipeOffset)}px, ${pan.y}px, 0) scale(${scale})`,
            transition: (isSwiping || isPanning || isMouseDown)
              ? 'none' 
              : 'transform 0.42s cubic-bezier(0.16, 1, 0.3, 1)',
            transformOrigin: 'center center'
          }}
        >
          {currentImage && currentImage.trim() ? (
            <img
              key={currentImage}
              src={currentImage.trim()}
              alt={`${product.modelNumber || 'Photo'} - ${product.name || 'Gallery'}`}
              onLoad={(e) => {
                const target = e.currentTarget;
                setImgNaturalSize({
                  width: target.naturalWidth || 800,
                  height: target.naturalHeight || 800
                });
              }}
              className="max-h-[82vh] max-w-[94vw] object-contain rounded-2xl pointer-events-none drop-shadow-2xl select-none animate-in fade-in duration-350"
              draggable={false}
            />
          ) : (
            <div className="w-48 h-48 flex items-center justify-center text-slate-500">
              <Box className="w-16 h-16" />
            </div>
          )}
        </div>

        {/* Next Image Peek (Reveals smoothly during slow left swipe) */}
        {!isZoomed && images.length > 1 && images[nextIdx] && images[nextIdx].trim() && (
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
            style={{
              transform: `translate3d(calc(100% + ${swipeOffset}px), 0, 0)`,
              opacity: Math.max(0, Math.min(1, -swipeOffset / 280)),
              transition: isSwiping ? 'none' : 'transform 0.45s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.45s ease-out'
            }}
          >
            <img
              src={images[nextIdx].trim()}
              alt=""
              className="max-h-[82vh] max-w-[94vw] object-contain rounded-2xl drop-shadow-2xl"
            />
          </div>
        )}

        {/* Right Arrow (Next) */}
        {images.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goToNext();
            }}
            className="absolute right-3 sm:right-6 z-30 w-11 h-11 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 transition-all hover:scale-105 active:scale-90 cursor-pointer shadow-xl hidden sm:flex items-center justify-center backdrop-blur-xs"
            title="Next Photo"
            id="gallery-next-btn"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* 3. Pure Minimal E-commerce Thumbnail Bar with integrated Download button */}
      <div className="z-30 py-3 sm:py-4 px-4 bg-gradient-to-t from-black/90 via-black/40 to-transparent flex items-center justify-between gap-3 max-w-4xl mx-auto w-full">
        {/* Left / Center: Thumbnails if multiple images exist */}
        {images.length > 1 ? (
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1">
            {images.map((img, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setCurrentIndex(idx);
                  resetView();
                }}
                className={`relative rounded-xl overflow-hidden border-2 transition-all cursor-pointer p-0.5 bg-slate-900 shrink-0 ${
                  currentIndex === idx
                    ? 'border-amber-500 ring-2 ring-amber-500/40 w-13 h-13 sm:w-15 sm:h-15 scale-105 opacity-100 shadow-xl'
                    : 'border-white/20 w-10 h-10 sm:w-12 sm:h-12 opacity-50 hover:opacity-90'
                }`}
                title={`Photo ${idx + 1}`}
              >
                {img && img.trim() ? (
                  <img
                    src={img.trim()}
                    alt=""
                    className="w-full h-full object-contain rounded-lg"
                  />
                ) : null}
              </button>
            ))}
          </div>
        ) : (
          <div />
        )}

        {/* Right: Clean Download Image Button placed near the bottom slider */}
        <button
          type="button"
          onClick={handleDownload}
          className="p-2 sm:px-3 sm:py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer flex items-center gap-1.5 text-xs active:scale-95 border border-white/10 shrink-0 ml-auto"
          title="Download original image"
          id="gallery-download-btn"
        >
          {downloaded ? (
            <>
              <Check className="w-4 h-4 text-emerald-400" />
              <span className="text-emerald-400 font-bold hidden sm:inline">Downloaded</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4 text-slate-300" />
              <span className="font-semibold hidden sm:inline">Download Photo</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
