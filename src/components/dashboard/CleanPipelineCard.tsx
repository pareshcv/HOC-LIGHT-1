import React, { createContext, useContext, useId, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { UniversalActionButton } from '../common/UniversalActionButton';
import { CopyReference } from '../common/CopyReference';
import type { SalesPendingAction } from '../../utils/salesPendingActions';

type ListState = { selected: string | null; select: (id: string | null) => void };
const OrderListContext = createContext<ListState | null>(null);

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

export function InlineOrderRow({ summary, controls, children }: { summary: React.ReactNode; controls?: React.ReactNode; children: React.ReactNode }) {
  const id = useId();
  const list = useContext(OrderListContext);
  const [localOpen, setLocalOpen] = useState(false);
  const open = list ? list.selected === id : localOpen;
  const toggle = () => list ? list.select(open ? null : id) : setLocalOpen(!open);
  return <section data-inline-order-row data-clean-selected={open ? 'true' : undefined} className="min-w-0">
    <div data-inline-order-summary onClick={event => { if (!isInteractiveTarget(event.target)) toggle(); }}>
      <div className="min-w-0 flex-1">{summary}</div>
      {controls && <div data-inline-order-controls className="flex flex-wrap items-center gap-1">{controls}</div>}
      <button type="button" data-clean-pipeline-toggle aria-expanded={open} aria-controls={id} onClick={toggle}
        className="inline-flex shrink-0 items-center gap-1 text-xs font-bold">
        {open ? 'Collapse' : 'Expand'} {open ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
      </button>
    </div>
    <div id={id} data-clean-detail-panel hidden={!open} className="min-w-0 space-y-2 border-t px-3 py-2">{children}</div>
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
  timestamp?: string;
  headerActions?: React.ReactNode;
  showStage?: boolean;
  quantityUnit?: string;
  onAction: (action: SalesPendingAction) => void;
  onEdit?: () => void;
  children: React.ReactNode;
};

/** Compact, consistently sized header; operational details remain available on expansion. */
export function CleanPipelineCard({ name, city, reference, stage, quantity, quantityUnit = 'Pcs', badges, timestamp, headerActions, showStage = !headerActions, actions, onAction, onEdit, children }: Props) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const list = useContext(OrderListContext);
  const isExpanded = list ? list.selected === panelId : expanded;
  const setOpen = (open: boolean) => list ? list.select(open ? panelId : null) : setExpanded(open);
  return <section data-theme-clean-pipeline="true" data-clean-selected={isExpanded ? "true" : undefined} className="min-w-0 overflow-hidden">
    <div data-clean-card-header="true" onClick={event => { if (!isInteractiveTarget(event.target)) setOpen(!isExpanded); }} className="flex min-w-0 flex-col justify-between gap-1.5 px-3 py-2.5 sm:px-4">
      <div className="flex min-w-0 items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-bold sm:text-lg" title={name}>{name}</h3>
          <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
            <span className="truncate" title={city}>{city || 'Location not recorded'}</span>
            {timestamp && <><span aria-hidden="true">·</span><time className="shrink-0 opacity-85">{timestamp}</time></>}
          </div>
        </div>
        {actions.length > 0 && <button type="button" data-theme-button="warning" className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold"
          aria-label={actions.length + ' pending actions'} aria-expanded={isExpanded} aria-controls={panelId}
          onClick={() => setOpen(true)}>{actions.length} pending</button>}
      </div>
      <div className="flex min-w-0 items-center gap-2 text-[11px]">
        <CopyReference reference={reference} />
        {showStage && <span data-clean-pipeline-stage="true" className="max-w-[42%] truncate rounded-full border px-2 py-0.5 font-semibold" title={stage}>{stage}</span>}
        <span className="shrink-0 font-semibold">{quantity} {quantityUnit}</span>
      </div>
      {badges && <div data-clean-card-badges="true" className="flex min-w-0 flex-wrap items-center gap-1">{badges}</div>}
      <div data-clean-card-controls="true" className="flex min-w-0 items-center gap-1.5">
        {onEdit && <UniversalActionButton action="edit" label="Edit" onClick={onEdit} />}
        {headerActions && <div data-clean-header-actions="true" className="flex min-w-0 flex-1 items-center gap-1.5">{headerActions}</div>}
        <button type="button" data-clean-pipeline-toggle="true" onClick={() => setOpen(!isExpanded)} aria-expanded={isExpanded} aria-controls={panelId}
          className="ml-auto inline-flex shrink-0 items-center justify-center gap-1 px-1 text-xs font-bold">
          {isExpanded ? 'Collapse' : 'Expand'} {isExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
      </div>
    </div>
    {<div id={panelId} data-clean-detail-panel="true" hidden={!isExpanded} className="min-w-0 space-y-3 border-t px-3 py-3 sm:px-4">
      {actions.length > 0 && <div className="space-y-1" aria-label="Pending actions">
        <p className="text-xs font-bold">Pending actions</p>
        {actions.map((action, index) => <button key={action.noticeId || action.key} type="button" data-theme-button={index === 0 ? "info" : undefined} className="block w-full rounded-lg border px-2.5 py-2 text-left text-xs font-semibold"
          onClick={() => onAction(action)}>{action.label} →</button>)}
      </div>}
      {children}
    </div>}
  </section>;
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
