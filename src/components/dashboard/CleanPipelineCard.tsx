import React, { createContext, useContext, useId, useRef, useState, useSyncExternalStore } from 'react';
import { UniversalActionButton } from '../common/UniversalActionButton';
import { CompactOrderHeading } from './CompactOrderHeading';
import { getSalesCardNotices, subscribeSalesCardNotices, noticesForOrder, orderPendingActions, type SalesPendingAction } from '../../utils/salesPendingActions';
import type { OrderRecord } from '../../types';
import { getOrderBlockingTaskDetails } from '../../../shared/erp/crmOrderStatusUtils';

type ListState = { selected: string | null; select: (id: string | null) => void };
const OrderListContext = createContext<ListState | null>(null);
const subscribeNoNotices = () => () => {};
export const useOrderListSelection = () => useContext(OrderListContext);

export function toggleOrderSelection(selected: string | null, id: string): string | null {
  return selected === id ? null : id;
}

/** One expanded row per list, with details directly below the selected row. */
export function OrderListSelectionProvider({ children }: { children: React.ReactNode }) {
  const [selected, select] = useState<string | null>(null);
  return <OrderListContext.Provider value={{ selected, select }}>{children}</OrderListContext.Provider>;
}

export function PipelineSplitPane({ children }: { children: React.ReactNode }) {
  const [selected, select] = useState<string | null>(null);
  return <OrderListContext.Provider value={{ selected, select }}>
    <div data-order-row-list className="min-w-0 space-y-2">{children}</div>
  </OrderListContext.Provider>;
}

function isInteractiveTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest('button, a, select, input, textarea, summary, [role="button"]'));
}

// Only icon-only contact actions share the equal-width mobile action bar.
function isContactActionBar(node: React.ReactNode): boolean {
  const flatten = (children: React.ReactNode): React.ReactElement[] => React.Children.toArray(children).flatMap(child =>
    React.isValidElement<{ children?: React.ReactNode }>(child)
      ? child.type === React.Fragment ? flatten(child.props.children) : [child]
      : []
  );
  const actions = flatten(node);
  return actions.length > 0 && actions.every(action => action.type === UniversalActionButton ||
    (action.type === 'button' && Boolean((action.props as Record<string, unknown>)['data-clean-timeline'])));
}

function PendingBlockerSummary({ order }: { order?: OrderRecord }) {
  if (!order) return null;
  const details = getOrderBlockingTaskDetails(order);
  if (!details.length) return null;
  return <div data-order-pending-blocker-chips className="flex min-w-0 flex-wrap gap-1 px-2 pb-2">
    {details.slice(0, 2).map((item, index) => <span key={`${item.code}-${item.partCode || 'order'}-${index}`}
      className="max-w-full rounded-full border border-amber-500/40 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold leading-tight text-amber-950">
      Pending: {item.label}{item.partCode ? ` · Part ${item.partCode}` : ''} · {item.ownerLabel}
    </span>)}
    {details.length > 2 && <span className="rounded-full border border-current/20 px-2 py-0.5 text-[10px] font-semibold">+{details.length - 2} more</span>}
  </div>;
}

function PendingBlockerDetails({ order }: { order?: OrderRecord }) {
  if (!order) return null;
  const details = getOrderBlockingTaskDetails(order);
  if (!details.length) return null;
  return <section data-order-pending-blocker-panel className="space-y-2 rounded-xl border border-amber-500/30 p-3">
    <h4 className="text-xs font-bold">Why This Order Is Still Running</h4>
    {details.map((item, index) => <div key={`${item.code}-${item.partCode || 'order'}-${index}`} className="flex min-w-0 flex-col gap-0.5 text-xs">
      <div className="font-semibold">{item.label}{item.partCode ? ` · Part ${item.partCode}` : ''} · {item.ownerLabel}</div>
      <p>{item.isLegacyDiagnostic ? 'Needs Admin review — no automatic clear action.' : item.actionHint}</p>
      {!item.isLegacyDiagnostic && <span className="opacity-70">Waiting on {item.ownerLabel}</span>}
    </div>)}
  </section>;
}

export function InlineOrderRow({ summary, controls, children, open: controlledOpen, onToggle, pendingActions = [], pendingOrder, noticeOrder, blockerOrder, onPendingAction, operationalActions, materialCardLayout = false, storeActionLayout = false, hidePending = false, salesDetail = false, extraControls, extraDetails }: {
  summary: React.ReactNode; controls?: React.ReactNode; children: React.ReactNode; open?: boolean; onToggle?: () => void;
  pendingActions?: SalesPendingAction[]; pendingOrder?: OrderRecord; noticeOrder?: OrderRecord; blockerOrder?: OrderRecord; onPendingAction?: (action: SalesPendingAction) => void;
  operationalActions?: 'routing' | 'workflow'; materialCardLayout?: boolean; storeActionLayout?: boolean; hidePending?: boolean; salesDetail?: boolean; extraControls?: React.ReactNode; extraDetails?: React.ReactNode;
}) {
  const id = useId();
  const rowRef = useRef<HTMLElement>(null);
  const list = useContext(OrderListContext);
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? (list ? list.selected === id : localOpen);
  const toggle = () => onToggle ? onToggle() : list ? list.select(toggleOrderSelection(list.selected, id)) : setLocalOpen(!open);
  const suppressPending = Boolean(operationalActions || hidePending);
  const notices = useSyncExternalStore(!suppressPending && (pendingOrder || noticeOrder) ? subscribeSalesCardNotices : subscribeNoNotices, getSalesCardNotices, getSalesCardNotices);
  const noticeTarget = pendingOrder || noticeOrder;
  const relatedOrder = noticeTarget || blockerOrder;
  const actions = suppressPending ? [] : [
    ...(pendingOrder ? orderPendingActions(pendingOrder) : []),
    ...pendingActions,
    ...(noticeTarget ? noticesForOrder(notices, noticeTarget) : [])
  ];
  const count = actions.length;
  const toggleButton = <button type="button" data-clean-pipeline-toggle aria-expanded={open} aria-controls={id}
    aria-label={suppressPending ? `${open ? 'Collapse' : 'Expand'} order details` : `${open ? 'Collapse' : 'Expand'} details, ${count} pending actions`}
    onClick={toggle} className={operationalActions || hidePending ? 'order-expand-button' : 'order-expand-button order-pending-count'}>
    {operationalActions ? (open ? '−' : '+') : suppressPending ? 'Order details' : `${count} Pending`}
  </button>;
  const runPendingAction = (action: SalesPendingAction) => {
    if (onPendingAction) { onPendingAction(action); return; }
    if (action.key === 'notification') {
      window.dispatchEvent(new CustomEvent('hoc-open-notification-shade', { detail: { noticeId: action.noticeId } }));
      return;
    }
    if (action.key === 'workflow' && action.workflowAction) {
      // Open the existing role-specific control, including its normal confirmation flow.
      const target = Array.from(rowRef.current?.querySelectorAll<HTMLButtonElement>('button[data-workflow-action]') || [])
        .find(button => button.dataset.workflowAction === action.workflowAction && !button.disabled);
      target?.click();
      return;
    }
    if (pendingOrder) window.location.hash = 'order-detail/' + encodeURIComponent(String(pendingOrder.id));
  };
  const header = React.isValidElement<React.ComponentProps<typeof CompactOrderHeading>>(summary) && summary.type === CompactOrderHeading
    ? React.cloneElement(summary, { controls: <>{controls}{extraControls}</>, toggle: toggleButton, equalActions: !operationalActions && !extraControls && isContactActionBar(controls), operationalActions: undefined, compactOperational: Boolean(operationalActions) })
    : <div data-inline-order-summary><div className="min-w-0 flex-1">{summary}</div>{controls}{extraControls}{toggleButton}</div>;
  return <section ref={rowRef} data-inline-order-row data-material-card-layout={materialCardLayout || undefined} data-store-action-layout={storeActionLayout || undefined} data-sales-detail-row={salesDetail || Boolean(pendingOrder) || undefined} data-operational-row={operationalActions || undefined} data-order-click-region data-order-card-clickable="true"
    data-clean-selected={open ? 'true' : undefined} className="min-w-0"
    onClick={event => {
      const target = event.target;
      if (isInteractiveTarget(target) || (target instanceof Element && target.closest('[data-clean-detail-panel], [data-operational-controls]'))) return;
      toggle();
    }}>
    <div>{header}</div>
    <PendingBlockerSummary order={relatedOrder} />
    <div id={id} data-clean-detail-panel hidden={!open} className="min-w-0 space-y-2 border-t px-3 py-2">
      <PendingBlockerDetails order={relatedOrder} />
      {actions.length > 0 && <div className="space-y-1" aria-label="Pending actions">
        {actions.map((action, index) => (onPendingAction || pendingOrder || action.key === 'notification' || (action.key === 'workflow' && action.workflowAction))
          ? <button key={action.noticeId || `${action.key}-${index}`} type="button" data-theme-button={index === 0 ? 'info' : undefined}
              className="block w-full rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold"
              onClick={() => runPendingAction(action)}>{action.label} →</button>
          : <p key={action.noticeId || `${action.key}-${index}`} className="text-xs font-semibold">{action.label}</p>)}
      </div>}
      {extraDetails}{children}</div>
  </section>;
}

type Props = {
  name: string;
  city?: string;
  reference: string;
  stage: string;
  quantity: number;
  actions: SalesPendingAction[];
  badges?: React.ReactNode;
  urgent?: React.ReactNode;
  timestamp?: string;
  headerActions?: React.ReactNode;
  showStage?: boolean;
  quantityUnit?: string;
  onAction: (action: SalesPendingAction) => void;
  onEdit?: () => void;
  deliveryOrder?: OrderRecord;
  children: React.ReactNode;
};

/** Compact, consistently sized header; operational details remain available on expansion. */
export function CleanPipelineCard({ name, city, reference, stage, quantity, quantityUnit = 'Pcs', badges, urgent, timestamp, headerActions, showStage = !headerActions, actions, onAction, onEdit, deliveryOrder, children }: Props) {
  // Use the same row and selection context as operational cards.
  const unit = String(quantityUnit || 'Pcs').replace(/\b(\w+)\s+\1\b/gi, '$1').trim();
  const stageBadge = showStage && stage ? <span data-order-stage-badge data-theme-foreground="fixed">{stage.replace(/_/g, ' ')}</span> : undefined;
  return <InlineOrderRow salesDetail summary={<CompactOrderHeading name={name} city={city} reference={reference} timestamp={timestamp}
    stage={stageBadge} urgent={urgent} quantity={`${quantity} ${unit}`} badges={badges} deliveryOrder={deliveryOrder} />} pendingActions={actions} blockerOrder={deliveryOrder} onPendingAction={onAction}
    controls={<>{onEdit && <UniversalActionButton action="edit" label="Edit" onClick={onEdit} />}{headerActions}</>}>
    {children}
  </InlineOrderRow>;
}

/** Reveal an existing workflow panel without changing its state or approving anything. */
export function revealPipelinePanel(id: string) {
  requestAnimationFrame(() => {
    const element = document.getElementById(id);
    if (!element) return;
    const panel = element.closest<HTMLElement>('[data-clean-detail-panel]');
    if (panel?.hidden) {
      const row = panel.parentElement;
      row?.querySelector<HTMLButtonElement>('[data-clean-pipeline-toggle][aria-expanded="false"]')?.click();
    }
    let parent: HTMLElement | null = element;
    while (parent) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
      parent = parent.parentElement;
    }
    element.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}
