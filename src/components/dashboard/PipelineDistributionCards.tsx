import React, { useRef, useState, useEffect } from 'react';
import { TrendingUp, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';

export interface DistributionCardItem {
  id: string;
  label: string;
  count: number;
  colorClass?: string;
  bgBadgeClass?: string;
  compactLabel?: string;
}

export interface PipelineDistributionCardsProps {
  title?: string;
  cards: DistributionCardItem[];
  onSelectCard: (id: string) => void;
  onManageAll?: () => void;
  manageAllText?: string;
  activeCardId?: string;
  compactDesktop?: boolean;
  mobileFixed?: boolean;
  desktopBadgeLayout?: boolean;
  accountingStageStyle?: boolean;
}

export const PipelineDistributionCards: React.FC<PipelineDistributionCardsProps> = ({
  title = 'Pipeline Distribution',
  cards,
  onSelectCard,
  onManageAll,
  manageAllText = 'Manage All',
  activeCardId,
  compactDesktop = false,
  mobileFixed = false,
  desktopBadgeLayout = false,
  accountingStageStyle = false
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Check scroll positions
  const checkScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 5);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 5);
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener('resize', checkScroll);
    return () => window.removeEventListener('resize', checkScroll);
  }, [cards]);

  const scroll = (direction: 'left' | 'right') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const scrollAmount = Math.max(220, el.clientWidth * 0.7);
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth'
    });
  };

  // Mouse drag-to-scroll support for desktop
  const isDragging = useRef(false);
  const startX = useRef(0);
  const scrollLeftStart = useRef(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    isDragging.current = true;
    startX.current = e.pageX - el.offsetLeft;
    scrollLeftStart.current = el.scrollLeft;
  };

  const handleMouseLeaveOrUp = () => {
    isDragging.current = false;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    e.preventDefault();
    const x = e.pageX - el.offsetLeft;
    const walk = (x - startX.current) * 1.5;
    el.scrollLeft = scrollLeftStart.current - walk;
  };

  return (
    <div data-theme-surface-level={accountingStageStyle ? undefined : "2"} data-accounting-stage-style={accountingStageStyle ? "true" : undefined} className={`${accountingStageStyle ? 'bg-transparent p-0 border-0 shadow-none rounded-none' : 'bg-white p-2.5 sm:p-4 lg:p-5 rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-xs dashboard-card-outline'} space-y-2.5 sm:space-y-3`}>
      {/* Header with Title and Scroll Controls */}
      <div className="flex items-center justify-between px-1 gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-amber-500 shrink-0" />
          {!accountingStageStyle && <h4 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight">
            {title}
          </h4>}
        </div>

          <div className={`flex items-center gap-1.5 ${compactDesktop ? 'xl:hidden' : ''} ${mobileFixed ? 'hidden sm:flex' : ''}`}>
          {/* Left/Right Scroll Arrows */}
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => scroll('left')}
              disabled={!canScrollLeft}
              className="p-1 rounded text-slate-600 hover:text-slate-950 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed transition-all"
              title="Scroll Left"
              aria-label="Scroll pipeline cards left"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              disabled={!canScrollRight}
              className="p-1 rounded text-slate-600 hover:text-slate-950 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed transition-all"
              title="Scroll Right"
              aria-label="Scroll pipeline cards right"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {onManageAll && (
            <button
              onClick={onManageAll}
              className="text-xs font-bold text-amber-600 hover:text-amber-500 flex items-center gap-1 cursor-pointer transition-colors ml-1"
            >
              <span>{manageAllText}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Smooth Horizontal Scrollable Track */}
      <div
        data-accounting-stage-track={accountingStageStyle ? 'true' : undefined}
        ref={scrollContainerRef}
        onScroll={checkScroll}
        onMouseDown={handleMouseDown}
        onMouseLeave={handleMouseLeaveOrUp}
        onMouseUp={handleMouseLeaveOrUp}
        onMouseMove={handleMouseMove}
        className={`${mobileFixed ? 'overflow-hidden py-1 px-0.5 sm:overflow-x-auto sm:pb-2 sm:scrollbar-thin sm:cursor-grab sm:active:cursor-grabbing' : 'overflow-x-auto py-1 px-0.5 pb-2 scrollbar-thin scrollbar-thumb-amber-300/80 cursor-grab active:cursor-grabbing'} select-none ${compactDesktop ? 'xl:overflow-x-hidden' : ''} ${desktopBadgeLayout ? 'lg:overflow-x-hidden' : ''}`}
        style={{
          WebkitOverflowScrolling: 'touch',
          scrollBehavior: 'smooth'
        }}
      >
        <div data-accounting-stage-grid={accountingStageStyle ? 'true' : undefined} className={`${mobileFixed ? 'grid w-full min-w-0 grid-cols-4 gap-1 sm:flex sm:w-max sm:min-w-max sm:gap-2.5' : 'flex items-stretch gap-2 sm:gap-2.5 min-w-max'} ${compactDesktop ? 'xl:min-w-0 xl:w-full xl:gap-1' : ''} ${desktopBadgeLayout ? 'lg:min-w-0 lg:w-full lg:gap-1' : ''}`}>
          {cards.map((card, idx) => {
            // Dynamic color palette if not provided
            const colors = [
              'text-amber-600',
              'text-orange-600',
              'text-cyan-600',
              'text-blue-600',
              'text-indigo-600',
              'text-pink-600',
              'text-rose-600',
              'text-emerald-600',
              'text-slate-800'
            ];
            const colorClass = card.colorClass || colors[idx % colors.length];
            const isActive = activeCardId === card.id;

            return (
              <div
                key={card.id}
                role="button"
                tabIndex={0}
                aria-pressed={isActive}
                onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelectCard(card.id); } }}
                onClick={() => onSelectCard(card.id)}
                title={card.label}
                data-theme-surface-level={isActive ? "4" : "3"}
                data-pipeline-stage-card
                className={`pipeline-stage-card bg-white p-2.5 sm:p-3 rounded-xl sm:rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${desktopBadgeLayout ? 'lg:flex-row lg:items-center lg:justify-between lg:gap-3' : ''} ${mobileFixed ? 'min-w-0 max-w-none shrink p-1.5 sm:min-w-[160px] sm:max-w-[220px] sm:shrink-0' : 'min-w-[140px] sm:min-w-[160px] max-w-[220px] shrink-0'} ${compactDesktop ? 'xl:min-w-0 xl:max-w-none xl:flex-1 xl:p-2' : ''} ${desktopBadgeLayout ? 'lg:min-w-0 lg:max-w-none lg:flex-1 lg:p-2' : ''} ${
                  isActive
                    ? 'border-amber-500 ring-2 ring-amber-200/70 shadow-sm'
                    : 'border-slate-200/90 shadow-2xs hover:border-amber-400 hover:shadow-xs dashboard-card-outline'
                }`}
              >
                <span className={`text-xs sm:text-sm ${compactDesktop ? (desktopBadgeLayout ? 'lg:text-base' : 'xl:text-[9px]') : ''} ${mobileFixed ? 'text-[11px] sm:text-xs' : ''} font-bold block truncate leading-tight pipeline-stage-label ${colorClass}`} title={card.label}>
                  {accountingStageStyle ? card.label : mobileFixed && card.compactLabel ? <><span className="sm:hidden">{card.compactLabel}</span><span className="hidden sm:inline">{card.label}</span></> : card.label}
                </span>
                <span
                  data-theme-pipeline-count="true"
                  className={`inline-flex w-fit items-center justify-center rounded-full border border-transparent px-2 py-0.5 text-xl sm:text-3xl ${compactDesktop ? (desktopBadgeLayout ? 'lg:text-xl lg:mt-0 lg:px-3 lg:py-1 lg:rounded-full' : 'xl:text-lg xl:mt-1') : ''} ${desktopBadgeLayout ? 'pipeline-stage-count-badge' : ''} pipeline-stage-count font-black mt-1.5 font-mono tabular-nums leading-none`}
                >
                  {card.count}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};


