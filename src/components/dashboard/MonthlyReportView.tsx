import React, { useId } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';

const monthLabel = (month: string) => {
  const [year, value] = month.split('-').map(Number);
  return new Date(year, value - 1, 1).toLocaleString('en-IN', { month: 'short', year: '2-digit' }).toUpperCase();
};

export const monthLongLabel = (month: string) => {
  const [year, value] = month.split('-').map(Number);
  return new Date(year, value - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
};

type MonthlyReportViewProps = {
  months: { month: string; count: number }[];
  monthKey: string;
  onSelect: (month: string) => void;
  label: string;
  open: boolean;
  close: () => void;
  title: string;
  summary: string;
  loading?: boolean;
  onMore?: () => void;
  moreLabel: string;
  children: React.ReactNode;
};

export function MonthlyReportView({
  months, monthKey, onSelect, label, open, close, title, summary, loading, onMore, moreLabel, children
}: MonthlyReportViewProps) {
  const titleId = useId();
  return (
    <>
      <label data-month-select-shell="true" className="inline-flex w-[12rem] shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-3xs sm:w-[16rem] md:w-[17rem]" aria-label="Select report month">
        <span className="hidden sm:inline">{label}:</span>
        <select
          aria-label="Select report month"
          value={monthKey}
          onChange={event => {
            onSelect(event.target.value);
          }}
          disabled={loading || months.length === 0}
          className="min-w-0 max-w-none flex-1 cursor-pointer appearance-none bg-transparent text-xs font-black text-slate-900 outline-none disabled:opacity-60"
        >
          <option value="" disabled>{loading ? 'Loading…' : months.length === 0 ? 'No months' : 'Month'}</option>
          {months.map(item => (
            <option key={item.month} value={item.month}>
              {monthLabel(item.month)} · {item.count.toLocaleString('en-IN')}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0 pointer-events-none" />
      </label>

      {open && createPortal(
        <div data-theme-scope="admin" data-theme-overlay="true" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-3 sm:p-6" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby={titleId} data-theme-surface-level="2" className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <header data-theme-navigation="true" className="flex items-start justify-between gap-3 border-b border-slate-200 p-4" style={{ backgroundColor: 'var(--theme-navigation, #142b50)', color: 'var(--theme-navigation-text, #ffffff)' }}>
              <div>
                <h2 id={titleId} data-theme-foreground="navigation" className="text-base font-black">{title}</h2>
                <p className="text-xs text-white/80">{summary}</p>
              </div>
              <button type="button" onClick={close} aria-label="Close monthly report" data-theme-button="danger" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rose-900 bg-rose-700 text-white shadow-sm transition-colors hover:bg-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"><X className="h-4 w-4" /></button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
              {children}
            </div>
            {onMore && (
              <footer className="border-t border-slate-200 p-3 text-center">
                <button type="button" onClick={onMore} disabled={loading} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                  {loading ? 'Loading…' : moreLabel}
                </button>
              </footer>
            )}
          </section>
        </div>, document.getElementById('root') || document.body
      )}
    </>
  );
};
