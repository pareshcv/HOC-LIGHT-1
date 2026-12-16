import React, { createContext, useContext, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Pencil } from 'lucide-react';
import type { SalesPendingAction } from '../../utils/salesPendingActions';

type SplitPaneState = { desktop: boolean; selected: string | null; select: (id: string | null) => void; target: HTMLDivElement | null };
const SplitPaneContext = createContext<SplitPaneState | null>(null);

/** On desktop the selected card opens in the adjacent detail pane. */
export function PipelineSplitPane({ children }: { children: React.ReactNode }) {
  const [desktop, setDesktop] = useState(false);
  const [selected, select] = useState<string | null>(null);
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(media.matches);
    update(); media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return <SplitPaneContext.Provider value={{ desktop, selected, select, target }}>
    <div className="min-w-0 lg:grid lg:grid-cols-[minmax(260px,0.9fr)_minmax(0,1.4fr)] lg:items-start lg:gap-4">
      <div className="min-w-0">{children}</div>
      <aside data-theme-surface-level="2" className="hidden min-w-0 rounded-2xl border lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
        {!selected && <p className="p-5 text-sm">Select a card to view its details.</p>}
        <div ref={setTarget} />
      </aside>
    </div>
  </SplitPaneContext.Provider>;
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
  quantityUnit?: string;
  onAction: (action: SalesPendingAction) => void;
  onEdit?: () => void;
  children: React.ReactNode;
};

/** Compact, consistently sized header; operational details remain available on expansion. */
export function CleanPipelineCard({ name, city, reference, stage, quantity, quantityUnit = 'Pcs', badges, timestamp, headerActions, actions, onAction, onEdit, children }: Props) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const pane = useContext(SplitPaneContext);
  const inDesktopPane = Boolean(pane?.desktop);
  const isExpanded = inDesktopPane ? pane?.selected === panelId : expanded;
  const setOpen = (open: boolean) => {
    setExpanded(open);
    if (inDesktopPane) pane?.select(open ? panelId : null);
  };
  return <section data-theme-clean-pipeline="true" data-clean-selected={isExpanded ? "true" : undefined} className="min-w-0 overflow-hidden">
    <div data-clean-card-header="true" className={`flex min-w-0 flex-col justify-between gap-1.5 px-3 py-2.5 sm:px-4 ${headerActions ? 'min-h-[112px]' : 'min-h-[120px]'}`}>
      <div className="flex min-w-0 items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold sm:text-base" title={name}>{name}</h3>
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
        <span className="min-w-0 flex-1 truncate font-mono" title={reference}>{reference}</span>
        {!headerActions && <span data-clean-pipeline-stage="true" className="max-w-[42%] truncate rounded-full border px-2 py-0.5 font-semibold" title={stage}>{stage}</span>}
        <span className="shrink-0 font-semibold">{quantity} {quantityUnit}</span>
      </div>
      <div className="flex min-w-0 items-center gap-1.5">
        {onEdit && <button type="button" onClick={onEdit} data-theme-button="secondary" data-clean-edit="true" aria-label="Edit" title="Edit"
          className={headerActions ? "clean-contact-control" : "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold"}><Pencil size={16} />{!headerActions && ' Edit'}</button>}
        {headerActions && <div data-clean-header-actions="true" className="flex min-w-0 flex-1 items-center gap-1.5">{headerActions}</div>}
        {badges && <div className="flex min-w-0 flex-1 items-center gap-1">{badges}</div>}
        <button type="button" data-clean-pipeline-toggle="true" onClick={() => setOpen(!isExpanded)} aria-expanded={isExpanded} aria-controls={panelId}
          className="ml-auto inline-flex min-h-9 shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-xs font-bold">
          {isExpanded ? 'Collapse' : 'Expand'} <ChevronDown size={15} className={isExpanded ? 'rotate-180' : ''} />
        </button>
      </div>
    </div>
    {(() => { const panel = <div id={panelId} hidden={!isExpanded} className="min-w-0 space-y-3 border-t px-3 py-3 sm:px-4">
      {actions.length > 0 && <div className="space-y-1" aria-label="Pending actions">
        <p className="text-xs font-bold">Pending actions</p>
        {actions.map((action, index) => <button key={action.noticeId || action.key} type="button" data-theme-button={index === 0 ? "info" : undefined} className="block w-full rounded-lg border px-2.5 py-2 text-left text-xs font-semibold"
          onClick={() => onAction(action)}>{action.label} →</button>)}
      </div>}
      {children}
    </div>;
      return inDesktopPane ? (isExpanded && pane?.target ? createPortal(panel, pane.target) : null) : panel;
    })()}
  </section>;
}

/** Reveal an existing workflow panel without changing its state or approving anything. */
export function revealPipelinePanel(id: string) {
  requestAnimationFrame(() => {
    const element = document.getElementById(id);
    if (!element) return;
    let parent: HTMLElement | null = element;
    while (parent) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
      parent = parent.parentElement;
    }
    element.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}
