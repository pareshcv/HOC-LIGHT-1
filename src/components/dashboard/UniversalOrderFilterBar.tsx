import React from 'react';
import { Search, X, ArrowUpDown, Calendar, Clock, Filter, User, Building2 } from 'lucide-react';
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

  // Month
  selectedMonth?: string;
  onMonthChange?: (val: string) => void;
  monthOptions?: Array<{ value: string; label: string }>;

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
  selectedMonth,
  onMonthChange,
  monthOptions = [],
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
    <div className={`space-y-2.5 bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs ${className}`}>
      {/* Top Row: Search Bar & Primary Controls */}
      <div className="flex flex-col lg:flex-row gap-2.5 lg:items-center justify-between">
        {/* Search Input */}
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pl-9 pr-8 py-2 bg-slate-50 hover:bg-slate-50/80 focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Due Days & Month (50%/50% on Mobile, row on Desktop) */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full lg:w-auto shrink-0">
          {/* Due Days Dropdown */}
          {showDueDays && onDueDaysChange && (
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-3xs min-w-0">
              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0 hidden sm:inline" />
              <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap hidden md:inline">Due:</span>
              <select
                value={dueDaysFilter || 'ALL'}
                onChange={(e) => onDueDaysChange(e.target.value)}
                className="w-full sm:w-auto bg-transparent text-slate-800 text-xs font-semibold outline-hidden cursor-pointer focus:text-amber-600 truncate"
                title="Filter by due days / SLA urgency"
              >
                {DUE_DAYS_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          )}

          {/* Month Dropdown */}
          {onMonthChange && (
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-3xs min-w-0">
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0 hidden sm:inline" />
              <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap hidden md:inline">Month:</span>
              <select
                value={selectedMonth || 'ALL'}
                onChange={(e) => onMonthChange(e.target.value)}
                className="w-full sm:w-auto bg-transparent text-slate-800 text-xs font-semibold outline-hidden cursor-pointer focus:text-amber-600 truncate"
                title="Filter by creation month"
              >
                {monthOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Universal Sort Selector */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 rounded-xl px-2.5 py-1.5 shadow-3xs w-full sm:w-auto">
            <ArrowUpDown className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span className="text-[11px] font-black text-amber-900 whitespace-nowrap">Sort:</span>
            <select
              value={sortOption}
              onChange={(e) => onSortChange(e.target.value as UniversalOrderSortOption)}
              className="bg-transparent text-slate-900 text-xs font-bold outline-hidden cursor-pointer focus:text-amber-700 w-full sm:w-auto truncate"
              title="Universal order sorting — Newest First by default"
            >
              {UNIVERSAL_SORT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {rightAction}
        </div>
      </div>

      {/* Optional Secondary Filter Row: Party / Rep & Segmented Status Pills */}
      {(partyOptions.length > 0 || repOptions.length > 0 || statusPills.length > 0) && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1 border-t border-slate-100">
          {/* Party and/or Rep Selectors */}
          {(partyOptions.length > 0 || repOptions.length > 0) && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 shrink-0">
              {partyOptions.length > 0 && onPartyChange && (
                <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs">
                  <Building2 className="w-3 h-3 text-slate-400" />
                  <select
                    value={partyFilter || 'ALL'}
                    onChange={(e) => onPartyChange(e.target.value)}
                    className="bg-transparent text-slate-700 text-xs font-medium outline-hidden cursor-pointer"
                  >
                    <option value="ALL">All Parties</option>
                    {partyOptions.map(p => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </div>
              )}

              {repOptions.length > 0 && onRepChange && (
                <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs">
                  <User className="w-3 h-3 text-slate-400" />
                  <select
                    value={repFilter || 'ALL'}
                    onChange={(e) => onRepChange(e.target.value)}
                    className="bg-transparent text-slate-700 text-xs font-medium outline-hidden cursor-pointer"
                  >
                    <option value="ALL">All Representatives</option>
                    {repOptions.map(r => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Segmented Status Pills (Internally horizontally scrollable on mobile) */}
          {statusPills.length > 0 && onStatusPillChange && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs scrollbar-thin flex-nowrap">
              {statusPills.map(pill => {
                const isActive = activeStatusPill === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => onStatusPillChange(pill.id)}
                    className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                      isActive
                        ? (pill.activeColorClass || 'bg-slate-900 text-amber-400 shadow-xs')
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
