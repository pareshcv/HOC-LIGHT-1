import React from 'react';
import { ChevronDown } from 'lucide-react';
import { CopyReference } from '../common/CopyReference';
import { UrgentStamp } from './UrgentStamp';
import { getOrderUrgencyInfo } from '../../utils/urgencyUtils';
import type { OrderRecord } from '../../types';
import { summarizeSalesCardQuantity } from '../../utils/salesPendingActions';

export function formatCardQuantity(items: any[] | undefined, fallback?: number | string) {
  const { quantity, quantityUnit } = summarizeSalesCardQuantity(items || [], fallback);
  return `${quantity} ${quantityUnit}`;
}

export function OrderCardUrgency({ order }: { order: OrderRecord }) {
  const info = getOrderUrgencyInfo(order);
  if (['completed', 'cancelled', 'dispatched'].includes(String(order.orderStatus || '').toLowerCase())) return null;
  return info.isUrgent ? <UrgentStamp inline isEmergency={info.isEmergency} isTodayUrgent={info.isTodayUrgent} remainingDays={info.remainingDays} /> : null;
}

/** Shared responsive header for sales and operational order cards. */
export function CompactOrderHeading({ name, city, reference, timestamp, badges, stage, quantity, urgent, controls, toggle, pending, equalActions }: {
  name?: string | null; city?: string | null; reference: string; timestamp?: string;
  badges?: React.ReactNode; stage?: React.ReactNode; quantity?: React.ReactNode; urgent?: React.ReactNode;
  controls?: React.ReactNode; toggle?: React.ReactNode; pending?: React.ReactNode; equalActions?: boolean;
}) {
  return <header data-compact-order-heading data-equal-order-actions={equalActions || undefined} className="order-header">
    <div data-order-heading-party>
      <div data-order-heading-identity>
        <h3 title={name || undefined}>{name || 'Customer Shop'}</h3>
        {city && <span title={city}>{city}</span>}
      </div>
    </div>
    <div data-order-heading-meta data-order-heading-reference-line>
      <CopyReference reference={reference.startsWith('#') ? reference : '#' + reference} />
      {timestamp && <time>{timestamp}</time>}
    </div>
    <div data-order-heading-indicators>
      <div data-order-heading-status>{urgent}{stage}{pending}</div>
      <div data-order-heading-badges>{badges}</div>
      {quantity && <span data-order-heading-quantity>{quantity}</span>}
    </div>
    <div data-order-heading-actions>
      <div data-order-heading-controls>{controls}</div>
      {toggle}
    </div>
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
