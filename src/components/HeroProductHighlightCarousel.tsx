import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Product } from '../types';
import { useCatalogue } from '../context/CatalogueContext';
import { 
  ChevronLeft, 
  ChevronRight, 
  ArrowRight, 
  Eye,
  Flame,
  Star,
  TrendingUp,
  Zap,
  Sparkles,
  Layers,
  Package
} from 'lucide-react';

interface HeroProductHighlightCarouselProps {
  onOpenProduct: (slugOrId: string) => void;
  setCurrentView: (view: string) => void;
}

interface HighlightSlideItem {
  product: Product;
  badgeLabel: string;
  badgeIcon: React.ReactNode;
}

export const HeroProductHighlightCarousel: React.FC<HeroProductHighlightCarouselProps> = ({
  onOpenProduct,
  setCurrentView: _setCurrentView
}) => {
  const { products, settings } = useCatalogue();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const autoPlayTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Touch swipe handling for mobile
  const touchStartXRef = useRef<number | null>(null);
  const touchEndXRef = useRef<number | null>(null);

  // Respect Carousel Visibility Setting
  if (settings.homeShowHeroCarousel === false) {
    return null;
  }

  // Curate 5 to 6 Top Highlight Products
  const highlightItems: HighlightSlideItem[] = useMemo(() => {
    const active = products.filter(p => p.status === 'active');
    if (active.length === 0) return [];

    const getOrFallback = (matcher: (p: Product) => boolean, fallbackIndex: number) => {
      return active.find(matcher) || active[fallbackIndex % active.length] || active[0];
    };

    const topSearched = getOrFallback(
      p => p.modelNumber.includes('101') || p.name.toLowerCase().includes('slim classic'),
      0
    );

    const customerPick = getOrFallback(
      p => p.modelNumber.includes('205') || p.name.toLowerCase().includes('curvv') || p.name.toLowerCase().includes('cob'),
      1
    );

    const topInquired = getOrFallback(
      p => p.modelNumber.includes('102') || p.name.toLowerCase().includes('anti-glare') || p.name.toLowerCase().includes('flamingo'),
      2
    );

    const topMoving = getOrFallback(
      p => p.modelNumber.includes('103') || p.name.toLowerCase().includes('surface') || p.name.toLowerCase().includes('cylinder'),
      3
    );

    const flagship = getOrFallback(
      p => p.modelNumber.includes('Curvv') || p.modelNumber.includes('Flamingo') || p.wattage.includes('30W') || p.wattage.includes('40W'),
      4
    );

    const highEfficacy = getOrFallback(
      p => p.brightness?.includes('130') || p.categoryName.includes('Track') || p.categoryName.includes('Spot'),
      5
    );

    return [
      {
        product: topSearched,
        badgeLabel: 'TOP SEARCHED',
        badgeIcon: <Flame className="w-3 h-3" />
      },
      {
        product: customerPick,
        badgeLabel: 'CUSTOMER PICK',
        badgeIcon: <Star className="w-3 h-3" />
      },
      {
        product: topInquired,
        badgeLabel: 'TOP INQUIRED',
        badgeIcon: <TrendingUp className="w-3 h-3" />
      },
      {
        product: topMoving,
        badgeLabel: 'TOP MOVING',
        badgeIcon: <Zap className="w-3 h-3" />
      },
      {
        product: flagship,
        badgeLabel: 'FLAGSHIP MODEL',
        badgeIcon: <Sparkles className="w-3 h-3" />
      },
      {
        product: highEfficacy,
        badgeLabel: 'HIGH EFFICACY',
        badgeIcon: <Layers className="w-3 h-3" />
      }
    ].filter((item, index, self) => 
      self.findIndex(t => t.product.id === item.product.id) === index
    );
  }, [products]);

  // Autoplay Handler - Respects homeCarouselAutoPlay and homeCarouselInterval settings
  useEffect(() => {
    // If autoplay is disabled or length <= 1 or currently paused, do not set timer
    if (settings.homeCarouselAutoPlay === false || highlightItems.length <= 1 || isPaused) {
      if (autoPlayTimerRef.current) clearInterval(autoPlayTimerRef.current);
      return;
    }

    const interval = settings.homeCarouselInterval && settings.homeCarouselInterval >= 2000
      ? settings.homeCarouselInterval
      : 4500;

    autoPlayTimerRef.current = setInterval(() => {
      setCurrentIndex(prev => (prev + 1) % highlightItems.length);
    }, interval);

    return () => {
      if (autoPlayTimerRef.current) clearInterval(autoPlayTimerRef.current);
    };
  }, [highlightItems.length, isPaused, settings.homeCarouselAutoPlay, settings.homeCarouselInterval]);

  if (highlightItems.length === 0) return null;

  const currentItem = highlightItems[currentIndex] || highlightItems[0];
  if (!currentItem || !currentItem.product) return null;
  const { product } = currentItem;

  const goToNext = () => {
    setCurrentIndex(prev => (prev + 1) % highlightItems.length);
  };

  const goToPrev = () => {
    setCurrentIndex(prev => (prev - 1 + highlightItems.length) % highlightItems.length);
  };

  const handleOpenDetail = () => {
    onOpenProduct(product.slug || product.id);
  };

  // Touch gesture handlers for mobile
  const handleTouchStart = (e: React.TouchEvent) => {
    setIsPaused(true);
    touchStartXRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    setIsPaused(false);
    if (!touchStartXRef.current || !touchEndXRef.current) return;
    const distance = touchStartXRef.current - touchEndXRef.current;
    const minSwipeDistance = 45;
    if (distance > minSwipeDistance) {
      goToNext();
    } else if (distance < -minSwipeDistance) {
      goToPrev();
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  return (
    <section 
      data-theme-scope="public"
      data-theme-surface-level="1"
      className="relative border-b overflow-hidden"
      id="hero-product-highlight-slider"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Subtle ambient lighting behind product */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] h-[300px] rounded-full blur-[90px] pointer-events-none" style={{ background: 'var(--theme-canvas-image)' }} />

      {/* Main Container - Compact viewport presence: Mobile ~60-75svh, Desktop ~420-480px */}
      <div className="max-w-7xl mx-auto px-1.5 sm:px-6 py-2 sm:py-5 relative z-10">
        
        {/* Featured Product Card with .featured-product-card class */}
        <div 
          key={product.id}
          data-theme-surface-level="2" className="featured-product-card rounded-xl sm:rounded-3xl border shadow-2xl p-1.5 sm:p-5 transition-all duration-300 relative group"
        >
          {/* DESKTOP & TABLET: Horizontal Composition (lg: 65% image, 35% info) */}
          {/* MOBILE: Vertical Compact Hierarchy (< 768px: fits comfortably in 70-80% viewport height) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5 items-center">
            
            {/* 1. PRODUCT IMAGE STAGE (Highest Priority: 65-70% visual prominence) */}
            <div data-theme-surface-level="3" className="lg:col-span-8 relative aspect-4/3 sm:aspect-16/10 lg:aspect-16/9 h-[360px] sm:h-[450px] lg:h-[540px] w-full rounded-lg sm:rounded-2xl border overflow-hidden flex items-center justify-center p-1 sm:p-3 shadow-inner group/stage">
              
              {/* Radial backdrop accent */}
              <div className="absolute inset-0 pointer-events-none" style={{ background: 'var(--theme-surface-ambience-3)' }} />

              {/* Model Number + Wattage: Hover-activated overlay on desktop, subtle chip on mobile */}
              <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5 transition-all duration-200 opacity-90 lg:opacity-0 lg:group-hover/stage:opacity-100 lg:group-hover/stage:translate-y-0 lg:-translate-y-1 pointer-events-none">
                <span data-theme-surface-level="4" className="px-2.5 py-1 rounded-lg backdrop-blur-xs border text-[11px] font-bold text-[var(--theme-body)] shadow-md">
                  MODEL: {product.modelNumber}
                </span>
                {product.wattage && (
                  <span data-theme-surface-level="4" className="px-2.5 py-1 rounded-lg backdrop-blur-xs border text-[11px] font-extrabold text-[var(--theme-accent)] shadow-md">
                    WATT: {product.wattage}
                  </span>
                )}
              </div>

              {/* Slide Counter (Top Right, Subtle) */}
              <div className="absolute top-2.5 right-2.5 z-20 pointer-events-none">
                <span data-theme-surface-level="4" className="px-2 py-0.5 rounded-md border text-[10px] font-mono text-[var(--theme-muted)]">
                  {currentIndex + 1} / {highlightItems.length}
                </span>
              </div>

              {/* Left Arrow: 15-25% idle opacity, 100% on hover/tap */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToPrev();
                }}
                aria-label="Previous Product"
                data-theme-button="secondary" className="absolute left-2 top-1/2 -translate-y-1/2 z-30 w-8 h-8 sm:w-10 sm:h-10 rounded-full opacity-50 hover:opacity-100 transition-all duration-200 flex items-center justify-center cursor-pointer shadow-lg backdrop-blur-xs"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
              </button>

              {/* Primary Product Image - Clickable, centered, pristine clarity with smooth slow-motion transition */}
              <div 
                key={`img-${product.id}`} 
                className="w-full h-full flex items-center justify-center transition-all duration-500 ease-out animate-in fade-in zoom-in-95 duration-500"
              >
                {product.mainImage && product.mainImage.trim() ? (
                  <img
                    src={product.mainImage.trim()}
                    alt={`${product.name} - Model ${product.modelNumber}`}
                    onClick={handleOpenDetail}
                    className="w-full h-full max-h-full max-w-full object-contain rounded-lg sm:rounded-2xl relative z-10 transition-transform duration-500 ease-out group-hover/stage:scale-105 cursor-pointer drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)]"
                    loading="eager"
                  />
                ) : (
                  <div className="w-32 h-32 flex items-center justify-center text-slate-500">
                    <Package className="w-16 h-16 stroke-[1.2]" />
                  </div>
                )}
              </div>

              {/* Right Arrow: 15-25% idle opacity, 100% on hover/tap */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToNext();
                }}
                aria-label="Next Product"
                data-theme-button="secondary" className="absolute right-2 top-1/2 -translate-y-1/2 z-30 w-8 h-8 sm:w-10 sm:h-10 rounded-full opacity-50 hover:opacity-100 transition-all duration-200 flex items-center justify-center cursor-pointer shadow-lg backdrop-blur-xs"
              >
                <ChevronRight className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>

            {/* 2. SECONDARY INFORMATION PANEL (30-35% visual weight, minimal text) with smooth transition */}
            <div 
              key={`info-${product.id}`} 
              data-theme-surface-level="3" className="lg:col-span-4 flex flex-col justify-center space-y-2.5 sm:space-y-3 rounded-2xl p-4 shadow-lg px-1 sm:px-2 animate-in fade-in slide-in-from-right-3 duration-500"
            >
              
              {/* Small Category / Highlight Label */}
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider text-[var(--theme-accent)]" style={{ backgroundColor: 'color-mix(in srgb, var(--theme-accent) 14%, transparent)', borderColor: 'color-mix(in srgb, var(--theme-accent) 35%, transparent)' }}>
                  {currentItem.badgeIcon}
                  <span>{currentItem.badgeLabel}</span>
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  {product.categoryName}
                </span>
              </div>

              {/* Product Name - Clean, bold, prominent */}
              <h2 
                onClick={handleOpenDetail}
                className="text-base sm:text-xl lg:text-2xl font-black text-[var(--theme-heading)] hover:text-[var(--theme-accent)] transition-colors cursor-pointer tracking-tight leading-tight line-clamp-2"
                title={product.name}
              >
                {product.name}
              </h2>

              {/* Small Model & Wattage row on mobile / tablet */}
              <div className="flex items-center gap-2 text-xs text-[var(--theme-muted)] font-mono lg:hidden">
                <span className="font-bold text-[var(--theme-accent)]">Model: {product.modelNumber}</span>
                {product.wattage && (
                  <>
                    <span className="text-[var(--theme-muted)]">•</span>
                    <span className="text-[var(--theme-body)] font-semibold">{product.wattage}</span>
                  </>
                )}
              </div>

              {/* Single Primary Button: View Full Product Specifications (Directly below image/info) */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleOpenDetail}
                  data-theme-button="primary" className="w-full sm:w-auto px-5 py-2.5 sm:py-3 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-98"
                  id={`hero-view-spec-${product.id}`}
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>View Full Product Specifications</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>

            </div>
          </div>

          {/* Optional bottom thumbnail selector (Hidden by default, only visible if enabled by admin) */}
          {settings.homeShowHeroThumbnails === true && (
            <div className="mt-4 pt-3 border-t">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {highlightItems.map((item, idx) => {
                  const isSelected = idx === currentIndex;
                  return (
                    <button
                      key={item.product.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`p-1.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                        isSelected
                          ? 'border shadow-xs'
                          : 'border hover:shadow-xs'
                      }`}
                    >
                      <div data-theme-surface-level="4" className="w-6 h-6 rounded p-0.5 border flex items-center justify-center shrink-0">
                        {item.product.mainImage && item.product.mainImage.trim() ? (
                          <img
                            src={item.product.mainImage.trim()}
                            alt={item.product.modelNumber}
                            className="w-full h-full object-contain rounded-lg"
                          />
                        ) : (
                          <Package className="w-3.5 h-3.5 text-[var(--theme-muted)]" />
                        )}
                      </div>
                      <span className="text-[10px] font-bold truncate text-[var(--theme-body)]">
                        {item.product.modelNumber}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

        </div>
      </div>
    </section>
  );
};
