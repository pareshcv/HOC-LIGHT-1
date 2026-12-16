import React, { useId, useState } from 'react';

/** Accounting actions remain available without opening the order card. */
export function AccountingOrderRow({ summary, preview, controls, children, kind = 'default', expandDetails, compact = false }: {
  summary: React.ReactNode;
  preview?: React.ReactNode;
  controls?: React.ReactNode;
  children?: React.ReactNode;
  kind?: 'default' | 'billing';
  /** When supplied, supplementary notices can be opened by tapping the card. */
  expandDetails?: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  return <section data-inline-order-row data-accounting-card-row={kind} data-accounting-compact={compact || undefined} className={`min-w-0 w-full ${expandDetails ? 'cursor-pointer' : ''}`}
    onClick={event => {
      if (!expandDetails || (event.target instanceof Element && event.target.closest('button, a, input, select, textarea, summary, [role="button"]'))) return;
      setOpen(value => !value);
    }}>
    {summary}
    {preview && <div data-accounting-card-preview className="min-w-0 px-3 pb-2">{preview}</div>}
    {controls && <div data-accounting-card-controls className="min-w-0 px-3 pb-2">{controls}</div>}
    {expandDetails && <button type="button" className="sr-only focus:not-sr-only" aria-expanded={open} aria-controls={detailsId}
      onClick={() => setOpen(value => !value)}>Notes &amp; instructions</button>}
    {children && <div id={detailsId} data-accounting-card-details hidden={expandDetails !== undefined && !open}
      className="min-w-0 space-y-2 px-3 pb-2">{children}</div>}
  </section>;
}
