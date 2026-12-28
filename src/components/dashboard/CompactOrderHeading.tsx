import React, { useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { CopyReference } from '../common/CopyReference';
import { actionText, orderActionKind, OrderActionSymbol } from '../common/OrderActionPresentation';
import { UrgentStamp } from './UrgentStamp';
import { getOrderUrgencyInfo } from '../../utils/urgencyUtils';
import { getDeliveryTiming } from '../../utils/deliveryPerformance';
import type { OrderRecord } from '../../types';
import { formatGroupedOrderQuantities } from '../../utils/orderQuantityUtils';
import { summarizeSalesCardQuantity } from '../../utils/salesPendingActions';
import { getMobileOrderStageLabel } from '../../utils/mobileOrderStageLabel';
import { getOrderBlockingTaskDetails } from '../../../shared/erp/crmOrderStatusUtils';

// Keep the desktop captions intact while giving narrow action rows short labels.
const mobileActionLabels: Record<string, string> = {
  'Issue Material (Full / Partial)': 'Issue material',
  'Cancel / Reject Order': 'Cancel',
  'Review / update material request': 'Update Mat Req',
  'View Order': 'View',
  'View Order Details': 'View',
  'Modify Items': 'Modify',
  'Cancel Order': 'Cancel',
  'Complete Production → Send to QC': 'Send to QC',
  'Upload Packing Photo': 'Packing photo',
  'Dispatch & Bilty Photos': 'Dispatch',
  'Check Ready Stock & Request Material': 'Check stock',
  'Accept Material & Start Production': 'Accept',
  'Edit Department / Transfer': 'Transfer',
  'Where to Send': 'Route',
  'Reject Order': 'Reject',
  'Accept Order': 'Accept',
  '✓ Material Accepted by Factory (Store Completed)': 'Factory accepted',
  'Material Issued • Awaiting Factory Acceptance': 'Awaiting acceptance',
  'Awaiting Store Keeper Issue': 'Awaiting issue',
  'Issue material': 'Issue material',
  'View JV Voucher': 'JV voucher',
  'View Parcel': 'Parcel',
  'Upload Revision': 'Upload',
  'Revision Chain': 'Revisions',
  'Create Revision': 'Revision',
  'Edit Billing': 'Billing',
  'Inspect order': 'Inspect',
  'Packing photo': 'Photo',
  'Order Details': 'Details'
};

const operationalCaptions: Record<string, string> = {
  'Issue Material (Full / Partial)': 'Issue Material',
  'Issue material': 'Issue Material',
  'View Order': 'View Order',
  'Order Details': 'Order Details',
  'Edit Department / Transfer': 'Edit Dept',
  'Complete Production → Send to QC': 'Send to QC',
  'Check Ready Stock & Request Material': 'Request Material',
  'Accept Material & Start Production': 'Accept Material',
  'Conduct 4-Point QC Check': 'QC Check',
  'Dispatch Parcel & Upload Bilty': 'Dispatch',
  'Upload Packing Photo': 'Packing Photo',
  'Dispatch & Bilty Photos': 'Dispatch',
  'Cancel / Reject Order': 'Reject'
};

const geminiOperationalCaptions: Record<string, string> = {
  'View Order': 'View Order',
  'Check Ready Stock & Request Material': 'Check Stock',
  'Accept Material & Start Production': 'Accept Material',
  'Complete Production → Send to QC': 'Complete Prod',
  'Conduct 4-Point QC Check': 'Mark QC',
  'Upload Packing Photo': 'Upload Photo',
  'Dispatch Parcel & Upload Bilty': 'Dispatch'
};

function mobileActionCaptions(node: React.ReactNode, operational = false): React.ReactNode {
  return React.Children.map(node, child => {
    if (typeof child === 'string') {
      const short = (operational && operationalCaptions[child.trim()]) || mobileActionLabels[child.trim()];
      const geminiShort = operational ? geminiOperationalCaptions[child.trim()] : undefined;
      if (operational && child.trim() === 'Edit Department / Transfer') {
        return <span data-material-department-caption>Edit Dept</span>;
      }
      return short ? <><span data-action-full>{child}</span><span data-action-short data-operational-qc={operational && child.trim() === 'Complete Production → Send to QC' || undefined}>{short}</span>{geminiShort && <span data-action-short-gemini style={{ display: 'none' }}>{geminiShort}</span>}</> : child;
    }
    if (!React.isValidElement<{ children?: React.ReactNode }>(child) ||
        (typeof child.type !== 'string' && child.type !== React.Fragment)) return child;
    const props = child.props as { children?: React.ReactNode; 'data-clean-timeline'?: unknown; title?: string; 'aria-label'?: string; 'data-order-card-action'?: string };
    if (operational && (child.type === 'button' || child.type === 'a')) {
      const label = props['data-order-card-action'] || actionText(props.children) || props.title || props['aria-label'] || '';
      const captions: Record<string, [string, string]> = {
        'view order': ['view', 'View Order'],
        'issue material': ['material', 'Issue Material'],
        'issue material (full / partial)': ['material', 'Issue Material'],
        'complete production → send to qc': ['qc', 'Send to QC'],
        'send to qc': ['qc', 'Send to QC'],
        'review / update material request': ['edit', 'Update Mat Req']
      };
      const presentation = captions[label.trim().toLowerCase()];
      if (presentation) {
        const [kind, caption] = presentation;
        return React.cloneElement(child as React.ReactElement<any>, {
          'data-order-action-kind': kind, 'data-order-action-button': true,
          'data-operational-action': true, 'data-operational-view-action': kind === 'view' || undefined, 'aria-label': caption
        }, <><OrderActionSymbol kind={kind} /><span data-operational-action-caption>{caption}</span></>);
      }
    }
    if (child.type === 'button' || child.type === 'a') {
      const label = props['data-order-card-action'] || actionText(props.children) || props.title || props['aria-label'] || '';
      const kind = orderActionKind(props['data-clean-timeline'] ? 'timeline' : label);
      const content = (child.props as any)['data-accounting-card-action'] === 'inspect'
        ? <span data-accounting-inspect-caption>Inspect order</span>
        : props['data-clean-timeline']
        ? <>{props.children}<span data-mobile-contact-caption>Timeline</span></>
        : mobileActionCaptions(props.children, operational);
      return React.cloneElement(child as React.ReactElement<any>, {
        ...(operational && label ? { 'aria-label': label } : {}),
        'data-operational-department-action': operational && /^Edit Department \/ Transfer$/i.test(label) || undefined,
        'data-operational-details-action': operational && /^Order Details$/i.test(label) || undefined,
        'data-order-action-kind': kind,
        'data-order-action-button': true
      }, <><OrderActionSymbol kind={kind} />{content}</>);
    }
    const waiting = (child.type === 'div' || child.type === 'span') &&
      /^Awaiting Store Keeper Issue$/i.test(actionText(props.children));
    if (operational && waiting) {
      return React.cloneElement(child as React.ReactElement<any>, { 'data-order-waiting-status': true, 'data-operational-readonly-status': true },
        <><OrderActionSymbol kind="waiting" /><span data-operational-action-caption>Awaiting issue</span></>);
    }
    return React.cloneElement(child as React.ReactElement<any>, waiting ? { 'data-order-waiting-status': true } : {}, mobileActionCaptions(props.children, operational));
  });
}

export function formatCardQuantity(items: any[] | undefined, fallback?: number | string) {
  const active = (items || []).filter(item => !item.isRejected && !item.rejected && item.status !== 'rejected');
  if (active.length) return formatGroupedOrderQuantities(active, item => Number(item.quantity) || 0, item => item.unit);
  const { quantity, quantityUnit } = summarizeSalesCardQuantity(items || [], fallback);
  return `${quantity} ${quantityUnit}`;
}

export function OrderCardUrgency({ order }: { order: OrderRecord }) {
  const info = getOrderUrgencyInfo(order);
  if (['completed', 'cancelled', 'dispatched'].includes(String(order.orderStatus || '').toLowerCase())) return null;
  return info.isUrgent ? <UrgentStamp inline isEmergency={info.isEmergency} isTodayUrgent={info.isTodayUrgent} remainingDays={info.remainingDays} /> : null;
}

/** Fit the complete identity on one mobile line. */
function OrderHeadingIdentity({ name, city }: { name?: string | null; city?: string | null }) {
  const identity = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = identity.current;
    if (!element) return;
    // Gemini cards keep a fixed heading scale across collapsed and expanded states.
    // The legacy fit observer reacts to the card's changing available width and
    // writes smaller inline font-size variables, causing the visible jump.
    if (document.documentElement.dataset.uiView === 'gemini') {
      element.style.removeProperty('--party-fit-size');
      element.style.removeProperty('--city-fit-size');
      return;
    }
    const media = window.matchMedia('(max-width: 1023px)');
    let frame = 0;
    let active = true;
    let lastWidth = -1;
    const fit = () => {
      if (!active) return;
      for (const prop of ['--party-fit-size', '--city-fit-size']) element.style.removeProperty(prop);
      if (!media.matches || !element.clientWidth) return;
      const party = element.querySelector<HTMLElement>('h3');
      const location = element.querySelector<HTMLElement>('[data-order-heading-city]');
      if (!party) return;
      const gap = location ? parseFloat(getComputedStyle(element).columnGap) || 0 : 0;
      const partySize = parseFloat(getComputedStyle(party).fontSize);
      const citySize = location ? parseFloat(getComputedStyle(location).fontSize) : 0;
      const width = () => party.getBoundingClientRect().width + (location?.getBoundingClientRect().width || 0);
      const available = Math.max(1, element.clientWidth - gap - 1);
      for (let step = 1; step <= 3 && width() > available; step++) {
        element.style.setProperty('--party-fit-size', Math.max(8, partySize - step) + 'px');
        if (location) element.style.setProperty('--city-fit-size', Math.max(8, citySize - 2) + 'px');
      }
      if (width() > available) {
        const scale = available / width();
        const currentParty = parseFloat(getComputedStyle(party).fontSize);
        const currentCity = location ? parseFloat(getComputedStyle(location).fontSize) : 0;
        element.style.setProperty('--party-fit-size', currentParty * scale + 'px');
        if (location) element.style.setProperty('--city-fit-size', currentCity * scale + 'px');
      }
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
      if (element.clientWidth !== lastWidth) { lastWidth = element.clientWidth; schedule(); }
    }) : undefined;
    observer?.observe(element);
    media.addEventListener('change', schedule);
    window.addEventListener('resize', schedule);
    void document.fonts?.ready.then(() => { if (active) schedule(); });
    fit();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      media.removeEventListener('change', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [name, city]);
  return <div data-order-heading-identity ref={identity}>
    <h3 title={name || undefined}>{name || 'Customer Shop'}</h3>
    {city && <span data-order-heading-city title={city}>{city}</span>}
  </div>;
}

/** Keep full stage labels unless the badge line cannot fit. */
function AdaptiveIndicators({ urgent, stage, timingBadge, badges, quantity }: {
  urgent?: React.ReactNode; stage?: React.ReactNode; timingBadge?: React.ReactNode; badges?: React.ReactNode; quantity?: React.ReactNode;
}) {
  const badgeLine = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = badgeLine.current;
    if (!element) return;
    const media = window.matchMedia('(max-width: 1023px)');
    let frame = 0;
    let active = true;
    let lastWidth = -1;
    const fit = () => {
      if (!active) return;
      element.removeAttribute('data-compact-stage');
      element.removeAttribute('data-wrap-badges');
      if (!media.matches || !element.clientWidth) return;
      if (element.scrollWidth > element.clientWidth + 1 && element.querySelector('[data-stage-short]')) {
        element.setAttribute('data-compact-stage', 'true');
      }
      if (element.scrollWidth > element.clientWidth + 1) element.setAttribute('data-wrap-badges', 'true');
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
      if (element.clientWidth !== lastWidth) { lastWidth = element.clientWidth; schedule(); }
    }) : undefined;
    observer?.observe(element);
    media.addEventListener('change', schedule);
    window.addEventListener('resize', schedule);
    void document.fonts?.ready.then(() => { if (active) schedule(); });
    fit();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      media.removeEventListener('change', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [urgent, stage, timingBadge, badges, quantity]);
  return <div data-order-heading-indicators>
    <div data-order-heading-indicator-badges ref={badgeLine}>
      <div data-order-heading-status>{urgent}<ResponsiveStage stage={stage} />{timingBadge}</div>
      <div data-order-heading-badges>{badges}</div>
    </div>
    {quantity && <span data-order-heading-quantity>{quantity}</span>}
  </div>;
}

function ResponsiveStage({ stage }: { stage: React.ReactNode }) {
  if (!React.isValidElement<{ children?: React.ReactNode; title?: string; 'aria-label'?: string }>(stage) ||
      typeof stage.props.children !== 'string') return <>{stage}</>;
  const label = stage.props.children;
  const shortLabel = getMobileOrderStageLabel(label);
  if (shortLabel === label) return stage;
  return React.cloneElement(stage, { title: label, 'aria-label': label, children: <>
    <span data-stage-full>{label}</span><span data-stage-short aria-hidden="true">{shortLabel}</span>
  </> });
}

function PendingBlockerChips({ order }: { order?: OrderRecord }) {
  if (!order) return null;
  const details = getOrderBlockingTaskDetails(order);
  if (!details.length) return null;
  return <div data-order-pending-blocker-chips className="flex min-w-0 flex-wrap items-center gap-1">
    {details.slice(0, 2).map((item, index) => <span key={`${item.code}-${item.partCode || 'order'}-${index}`}
      className="max-w-full rounded-full border border-amber-500/40 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold leading-tight text-amber-950"
      title={`${item.label} · ${item.ownerLabel}`}>
      Pending: {item.label}{item.partCode ? ` · Part ${item.partCode}` : ''} · {item.ownerLabel}
    </span>)}
    {details.length > 2 && <span data-order-pending-more className="rounded-full border border-current/20 px-2 py-0.5 text-[10px] font-semibold">+{details.length - 2} more</span>}
  </div>;
}

/** Shared responsive header for sales and operational order cards. */
export function CompactOrderHeading({ name, city, reference, timestamp, badges, stage, quantity, urgent, controls, toggle, equalActions, deliveryOrder, operationalActions, compactOperational = false }: {
  name?: string | null; city?: string | null; reference: string; timestamp?: string;
  badges?: React.ReactNode; stage?: React.ReactNode; quantity?: React.ReactNode; urgent?: React.ReactNode;
  controls?: React.ReactNode; toggle?: React.ReactNode; equalActions?: boolean; deliveryOrder?: OrderRecord;
  operationalActions?: 'routing' | 'workflow'; compactOperational?: boolean;
}) {
  const timing = deliveryOrder ? getDeliveryTiming(deliveryOrder) : null;
  const blockerBadges = <PendingBlockerChips order={deliveryOrder} />;
  const combinedBadges = <>{badges}{blockerBadges}</>;
  const timingBadge = timing ? <span data-delivery-timing={timing.kind} data-theme-foreground="fixed" title={timing.title}>{timing.label}</span> : undefined;
  return <header data-compact-order-heading data-equal-order-actions={equalActions || undefined} className="order-header">
    <div data-order-heading-party>
      <OrderHeadingIdentity name={name} city={city} />
    </div>
    <div data-order-heading-meta data-order-heading-reference-line>
      <CopyReference reference={reference.startsWith('#') ? reference : '#' + reference} />
      {timestamp && <time>{timestamp}</time>}
    </div>
    <AdaptiveIndicators urgent={urgent} stage={stage} timingBadge={timingBadge} badges={combinedBadges} quantity={quantity} />
    {operationalActions ? toggle : (controls || toggle) ? <div data-order-heading-actions>
      <div data-order-heading-controls>{mobileActionCaptions(controls, compactOperational)}</div>
      {toggle}
    </div> : null}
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
