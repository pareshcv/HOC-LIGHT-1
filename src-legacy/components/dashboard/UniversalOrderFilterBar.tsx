import React from 'react';
import { Search, X, ArrowUpDown, Clock, Filter, User, Building2 } from 'lucide-react';
import { UNIVERSAL_SORT_OPTIONS, UniversalOrderSortOption } from '../../utils/orderSortingUtils';
import { DUE_DAYS_OPTIONS } from '../../utils/urgencyUtils';

export interface FilterStatusPill {
  id: string;
  label: string;
  count?: number;
  colorClass?: string;
  activeColorClass?: string;
}

export interface UniversalOrderFilterBarProps {
  // Search
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;

  // Sorting
  sortOption: UniversalOrderSortOption;
  onSortChange: (val: UniversalOrderSortOption) => void;

  // Due Days
  dueDaysFilter?: string;
  onDueDaysChange?: (val: string) => void;
  showDueDays?: boolean;

  // Party / Customer
  partyFilter?: string;
  onPartyChange?: (val: string) => void;
  partyOptions?: Array<{ value: string; label: string }>;

  // Sales Representative
  repFilter?: string;
  onRepChange?: (val: string) => void;
  repOptions?: Array<{ value: string; label: string }>;

  // Status / Stage pills
  statusPills?: FilterStatusPill[];
  activeStatusPill?: string;
  onStatusPillChange?: (id: string) => void;

  // Extra action or total badge on the right
  rightAction?: React.ReactNode;
  className?: string;
  compact?: boolean;
}

export const UniversalOrderFilterBar: React.FC<UniversalOrderFilterBarProps> = ({
  search,
  onSearchChange,
  searchPlaceholder = 'Search by Order ID, Party, Phone, Model, City...',
  sortOption,
  onSortChange,
  dueDaysFilter,
  onDueDaysChange,
  showDueDays = true,
  partyFilter,
  onPartyChange,
  partyOptions = [],
  repFilter,
  onRepChange,
  repOptions = [],
  statusPills = [],
  activeStatusPill,
  onStatusPillChange,
  rightAction,
  className = '',
  compact = false
}) => {
  return (
    <div data-theme-surface-level="2" className={`space-y-2 bg-white ${compact ? 'p-2.5 sm:p-3' : 'p-2.5 sm:p-3.5'} rounded-2xl border border-slate-200/90 shadow-2xs ${className}`}>
      {/* Single Horizontally Scrollable Row: Search Bar, Due Days, Party/Rep & Sort */}
      <div
        data-theme-crm-order-filters="true"
        data-scroll-container
        className="crm-scroll-row flex w-full min-w-0 items-center gap-2 overflow-x-auto flex-nowrap pb-1 scrollbar-thin touch-auto"
      >
        {/* Search Input */}
        <div data-theme-crm-order-search="true" className="relative min-w-[210px] sm:min-w-[270px] flex-[1.6] shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pl-8 pr-7 py-1.5 sm:py-2 bg-slate-50 hover:bg-slate-50/80 focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-colors"
          />
          {search && (
            <button
              type="button"
              data-search-clear="true"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Due Days Dropdown */}
        {showDueDays && onDueDaysChange && (
          <div data-theme-dropdown-shell="true" data-theme-due-days-filter="true" className="flex min-w-[145px] items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-3xs shrink-0">
            <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0 hidden sm:inline" />
            <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap hidden md:inline">Due:</span>
            <select
              value={dueDaysFilter || 'ALL'}
              onChange={(e) => onDueDaysChange(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-slate-800 text-xs font-semibold outline-hidden cursor-pointer focus:text-amber-600"
              title="Filter by due days / SLA urgency"
            >
              {DUE_DAYS_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        )}

        {/* Party Selector */}
        {partyOptions.length > 0 && onPartyChange && (
          <div data-theme-dropdown-shell="true" className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs shrink-0">
            <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
            <select
              value={partyFilter || 'ALL'}
              onChange={(e) => onPartyChange(e.target.value)}
              className="bg-transparent text-slate-700 text-xs font-semibold outline-hidden cursor-pointer shrink-0"
            >
              <option value="ALL">All Parties</option>
              {partyOptions.map(p => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>
        )}

        {/* Rep Selector */}
        {repOptions.length > 0 && onRepChange && (
          <div data-theme-dropdown-shell="true" className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs shrink-0">
            <User className="w-3 h-3 text-slate-400 shrink-0" />
            <select
              value={repFilter || 'ALL'}
              onChange={(e) => onRepChange(e.target.value)}
              className="bg-transparent text-slate-700 text-xs font-semibold outline-hidden cursor-pointer shrink-0"
            >
              <option value="ALL">All Representatives</option>
              {repOptions.map(r => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
        )}

        {/* Universal Sort Selector */}
        <div data-theme-dropdown-shell="true" data-order-sort-control className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 rounded-xl px-2.5 py-1.5 shadow-3xs shrink-0">
          <ArrowUpDown className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span className="text-[11px] font-black text-amber-900 whitespace-nowrap">Sort:</span>
          <select
            value={sortOption}
            onChange={(e) => onSortChange(e.target.value as UniversalOrderSortOption)}
            className="bg-transparent text-slate-900 text-xs font-bold outline-hidden cursor-pointer focus:text-amber-700 shrink-0"
            title="Universal order sorting — Newest First by default"
          >
            {UNIVERSAL_SORT_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        {rightAction && <div className="shrink-0">{rightAction}</div>}
      </div>

      {/* Optional Secondary Filter Row: Segmented Status Pills */}
      {statusPills.length > 0 && onStatusPillChange && (
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">

          {/* Segmented Status Pills (Internally horizontally scrollable on mobile) */}
          {statusPills.length > 0 && onStatusPillChange && (
            <div data-scroll-container className="crm-scroll-row flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs scrollbar-thin flex-nowrap touch-auto">
              {statusPills.map(pill => {
                const isActive = activeStatusPill === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={isActive}
                    aria-selected={isActive}
                    data-theme-stage-tab="true"
                    onClick={() => onStatusPillChange(pill.id)}
                    className={`px-3 py-1.5 rounded-xl border font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                      isActive
                        ? (pill.activeColorClass || 'shadow-xs')
                        : (pill.colorClass || 'bg-slate-100 text-slate-600 hover:bg-slate-200')
                    }`}
                  >
                    {pill.label} {pill.count !== undefined && `(${pill.count})`}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
