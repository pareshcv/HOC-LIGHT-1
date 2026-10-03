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
}

export const PipelineDistributionCards: React.FC<PipelineDistributionCardsProps> = ({
  title = 'Pipeline Distribution',
  cards,
  onSelectCard,
  onManageAll,
  manageAllText = 'Manage All'
}) => {
  return (
    <div className="bg-white p-2 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-xs space-y-2.5 sm:space-y-3.5">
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

      {/* Grid of Cards (Replicating Screenshot 2 with mobile-optimized tight spacing) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-8 gap-1.5 sm:gap-2.5">
        {cards.map((card, idx) => {
          // Dynamic color palette if not provided
          const colors = [
            'text-amber-600',
            'text-blue-600',
            'text-indigo-600',
            'text-purple-600',
            'text-pink-600',
            'text-rose-600',
            'text-emerald-600',
            'text-red-600'
          ];
          const colorClass = card.colorClass || colors[idx % colors.length];

          return (
            <div
              key={card.id}
              onClick={() => onSelectCard(card.id)}
              className="bg-white p-2 sm:p-3.5 rounded-xl sm:rounded-2xl border border-slate-200/90 shadow-2xs hover:border-amber-400 hover:shadow-sm transition-all cursor-pointer group"
            >
              <span className={`text-[10px] sm:text-[11px] font-bold block truncate ${colorClass}`}>
                {card.label}
              </span>
              <p className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5 sm:mt-1 font-mono tabular-nums">
                {card.count}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
