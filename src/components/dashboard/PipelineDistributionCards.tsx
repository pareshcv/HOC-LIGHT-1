import React from 'react';
import { TrendingUp, ArrowRight } from 'lucide-react';

export interface DistributionCardItem {
  id: string;
  label: string;
  count: number;
  colorClass?: string;
  bgBadgeClass?: string;
}

export interface PipelineDistributionCardsProps {
  title?: string;
  cards: DistributionCardItem[];
  onSelectCard: (id: string) => void;
  onManageAll?: () => void;
  manageAllText?: string;
  activeCardId?: string;
}

export const PipelineDistributionCards: React.FC<PipelineDistributionCardsProps> = ({
  title = 'Pipeline Distribution',
  cards,
  onSelectCard,
  onManageAll,
  manageAllText = 'Manage All',
  activeCardId
}) => {
  return (
    <div className="bg-white p-2.5 sm:p-4 lg:p-5 rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-xs space-y-2.5 sm:space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-amber-500" />
          <h4 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight">
            {title}
          </h4>
        </div>
        {onManageAll && (
          <button
            onClick={onManageAll}
            className="text-xs font-bold text-amber-600 hover:text-amber-500 flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span>{manageAllText}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Grid of Cards: All stages arranged cleanly with horizontal scroll on small screens */}
      <div className="overflow-x-auto pb-1 -mb-1 scrollbar-thin touch-pan-x">
        <div 
          className="grid gap-1.5 sm:gap-2 lg:gap-2.5 min-w-[620px] md:min-w-0"
          style={{
            gridTemplateColumns: `repeat(${cards.length}, minmax(0, 1fr))`
          }}
        >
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
                onClick={() => onSelectCard(card.id)}
                title={card.label}
                className={`bg-white p-2 sm:p-2.5 xl:p-3 rounded-xl sm:rounded-2xl border transition-all cursor-pointer group flex flex-col justify-between ${
                  isActive
                    ? 'border-amber-500 ring-2 ring-amber-200/70 shadow-sm bg-amber-50/20'
                    : 'border-slate-200/90 shadow-2xs hover:border-amber-400 hover:shadow-xs'
                }`}
              >
                <span className={`text-[10px] xl:text-[11px] 2xl:text-xs font-bold block truncate leading-tight ${colorClass}`}>
                  {card.label}
                </span>
                <p className="text-lg sm:text-2xl font-black text-slate-900 mt-1 font-mono tabular-nums leading-none">
                  {card.count}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
