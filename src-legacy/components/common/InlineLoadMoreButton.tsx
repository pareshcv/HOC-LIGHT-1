import React from 'react';

export interface InlineLoadMoreButtonProps {
  hasMore: boolean;
  loading: boolean;
  onClick: () => void;
  label: string;
  loadingLabel?: string;
}

export const InlineLoadMoreButton: React.FC<InlineLoadMoreButtonProps> = ({
  hasMore,
  loading,
  onClick,
  label,
  loadingLabel = 'Loading…'
}) => {
  if (!hasMore) return null;

  return (
    <div className="mt-4 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        disabled={loading}
        className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
        aria-live="polite"
      >
        {loading ? loadingLabel : label}
      </button>
    </div>
  );
};
