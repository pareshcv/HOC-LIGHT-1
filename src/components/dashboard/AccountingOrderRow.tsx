import React, { useEffect, useId, useState } from 'react';
import { toggleOrderSelection, useOrderListSelection } from './CleanPipelineCard';
import { CompactOrderHeading } from './CompactOrderHeading';
import type { EnquiryRecord, OrderRecord } from '../../types';
import { OrderHistoryItemMatrix, getOrderHistoryMatrixRows } from './OrderHistoryItemMatrix';
import { MatrixScrollContainer } from '../common/MatrixScrollContainer';
import { AccountingPiItemMatrix } from './AccountingPiItemMatrix';

/** One summary row per accounting record. Details expand directly below it. */
export function AccountingOrderRow({ summary, preview, controls, children, order, inquiry, pi = false, piSnapshot, kind = 'default', compact = false }: {
  summary: React.ReactNode; preview?: React.ReactNode; controls?: React.ReactNode; children?: React.ReactNode;
  order?: OrderRecord; inquiry?: EnquiryRecord; pi?: boolean; piSnapshot?: Record<string, any>;
  kind?: 'default' | 'billing'; expandDetails?: boolean; compact?: boolean;
}) {
  const [localOpen, setLocalOpen] = useState(false);
  const id = useId();
  const list = useOrderListSelection();
  const open = list ? list.selected === id : localOpen;
  const [loaded, setLoaded] = useState<{ id: string; order: OrderRecord }>();
  const orderId = order?.id;
  useEffect(() => {
    if (!open || !orderId) return;
    const controller = new AbortController();
    fetch(`/api/orders/${encodeURIComponent(orderId)}`, { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error('Order details unavailable'); return response.json(); })
      .then(payload => { if (!controller.signal.aborted) setLoaded({ id: orderId, order: payload.order || payload }); })
      .catch(() => { /* Keep the available summary visible if details cannot be loaded. */ });
    return () => controller.abort();
  }, [open, orderId]);
  const details = loaded && loaded.id === orderId ? loaded.order : order;
  const toggle = () => list ? list.select(toggleOrderSelection(list.selected, id)) : setLocalOpen(!open);
  const button = <button type="button" className="order-expand-button" aria-expanded={open} aria-controls={id}
    onClick={toggle} aria-label={open ? 'Collapse order details' : 'Expand order details'}>{open ? '−' : '+'}</button>;
  const header = React.isValidElement<React.ComponentProps<typeof CompactOrderHeading>>(summary) && summary.type === CompactOrderHeading
    ? React.cloneElement(summary, { controls: controls && <div data-accounting-card-controls>{controls}</div>, toggle: button })
    : <div data-inline-order-summary className="flex items-center gap-2"><div className="min-w-0 flex-1">{summary}</div>{controls}{button}</div>;
  return <section data-inline-order-row data-accounting-card-row={kind} data-accounting-compact={compact || undefined}
    className="min-w-0 w-full cursor-pointer" onClick={event => {
      const target = event.target;
      if (target instanceof Element && !target.closest('button, a, input, select, textarea, summary, [role="button"], [data-accounting-card-details]')) toggle();
    }}>
    {header}
    <div id={id} data-accounting-card-details hidden={!open} className="min-w-0 space-y-2 px-3 py-2">
      {open && <>{preview}{children}</>}
      {open && pi && <AccountingPiItemMatrix order={details} inquiry={inquiry} snapshot={piSnapshot} />}
      {open && !pi && details && <>
        <MatrixScrollContainer itemMatrix label="Accounting order items">
          <OrderHistoryItemMatrix order={details} visibleMatrixRows={getOrderHistoryMatrixRows(details)}
          isSkd={details.factoryDivision === 'RAW_MATERIAL' || details.orderSource === 'DIRECT_SKD' || details.orderType === 'SKD' ||
            (details.items || []).some(item => item.itemType === 'SKD' || item.modelNumber === 'SKD')} canViewQuotedPrice />
        </MatrixScrollContainer>
      </>}
    </div>
  </section>;
}
