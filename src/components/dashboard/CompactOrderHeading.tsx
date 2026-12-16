import React from 'react';
import { ChevronDown } from 'lucide-react';
import { CopyReference } from '../common/CopyReference';

/** Shared summary for cards that have role-specific actions below. */
export function CompactOrderHeading({ name, city, reference, timestamp, badges }: {
  name?: string | null; city?: string | null; reference: string; timestamp?: string; badges?: React.ReactNode;
}) {
  return <header data-compact-order-heading className="min-w-0 space-y-1">
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <h3 className="min-w-0 break-words text-base font-bold leading-tight">{name || 'Customer Shop'}</h3>
      {city && <span className="text-xs opacity-80">{city}</span>}
    </div>
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <CopyReference reference={reference.startsWith('#') ? reference : '#' + reference} />
      {badges}
    </div>
    {timestamp && <div className="text-xs opacity-75">{timestamp}</div>}
  </header>;
}

/** Keep the matrix available without occupying the collapsed card. */
export function CompactCardDetails({ label, children }: { label: string; children: React.ReactNode }) {
  return <details data-compact-card-details className="group min-w-0 rounded-xl border border-current/20">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-semibold [&::-webkit-details-marker]:hidden">
      <span>{label}</span><ChevronDown aria-hidden="true" size={15} className="shrink-0 transition-transform group-open:rotate-180" />
    </summary>
    <div className="min-w-0 space-y-2 border-t border-current/15 p-2">{children}</div>
  </details>;
}
