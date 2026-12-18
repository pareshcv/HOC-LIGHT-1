import React, { useState } from 'react';
import { MatrixScrollContainer } from '../common/MatrixScrollContainer';
import {
  formatOrderItemLine,
  getCleanOrderInstructionEntries,
  getSupplyTypeBadgeKey,
  getOrderItemSupplyLabel
} from '../../utils/universalOrderItemUtils';
import { formatGroupedOrderQuantities } from '../../utils/orderQuantityUtils';
import { getInstructionStageShortLabel, getOrderInstructionHistory } from '../../utils/instructionHistoryUtils';

export interface OrderCardItemMatrixProps {
  order: any;
  compact?: boolean;
  showTotalQuantity?: boolean;
  showQuotedPrice?: boolean;
  items?: any[];
  showItemsImmediately?: boolean;
  instructionsOnly?: boolean;
}

const formatInstructionTimestamp = (value: unknown): string => {
  if (!value) return '';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/** Shared order rows and recorded stage instructions for order and inquiry cards. */
export const OrderCardItemMatrix: React.FC<OrderCardItemMatrixProps> = ({
  order,
  compact = false,
  showTotalQuantity = false,
  showQuotedPrice = false,
  items: itemsOverride,
  showItemsImmediately = false,
  instructionsOnly = false
}) => {
  const [instructionsExpanded, setInstructionsExpanded] = useState(false);
  const [itemsExpanded, setItemsExpanded] = useState(!compact || showItemsImmediately);
  const items = Array.isArray(itemsOverride) ? itemsOverride : Array.isArray(order?.items) ? order.items : [];
  const instructionHistory = getOrderInstructionHistory(order);
  const historyKeys = new Set(instructionHistory.map((entry: any) => String(entry.instruction || '').trim().toLocaleLowerCase()));
  const extraInstructions = getCleanOrderInstructionEntries(order)
    .filter(entry => !historyKeys.has(entry.text.trim().toLocaleLowerCase()))
    .map((entry, index) => ({
      id: 'parsed-instruction-' + index,
      stage: 'ORDER_CREATION',
      stageLabel: 'Inquiry / order',
      instruction: entry.text,
      createdBy: entry.label,
      createdRole: 'Recorded'
    }));
  const instructions = [...instructionHistory, ...extraInstructions];
  const totalQty = formatGroupedOrderQuantities(items.filter((item: any) => !item.isRejected && !item.rejected && item.status !== 'rejected'),
    (item: any) => Number(item.quantity) || 0, (item: any) => item.unit);
  const firstInstruction = instructions.find((entry: any) => String(entry.instruction || '').trim());

  return (
    <section data-theme-order-item-matrix="true" className={`mt-1.5 min-w-0 border-t border-slate-200 ${compact ? 'pt-1' : 'pt-2'}`} aria-label="Itemized order matrix">
      {!instructionsOnly && (compact && !showItemsImmediately ? (
        <button type="button" aria-expanded={itemsExpanded} onClick={() => setItemsExpanded(value => !value)}
          className="mb-1 flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-[12px] font-semibold text-slate-700">
          <span>Items · {items.length} {items.length === 1 ? 'line' : 'lines'}{showTotalQuantity ? ` · ${totalQty}` : ''}</span>
          <span aria-hidden="true">{itemsExpanded ? '−' : '+'}</span>
        </button>
      ) : (
        <div className="mb-1 flex items-center justify-between gap-2">
          <h4 className="text-[12px] font-bold uppercase tracking-wide text-slate-500">Itemized Matrix</h4>
          <span className="shrink-0 text-[12px] font-semibold text-slate-500">{items.length} {items.length === 1 ? 'line' : 'lines'}{showTotalQuantity ? ` · ${totalQty}` : ''}</span>
        </div>
      ))}
      {!instructionsOnly && (showItemsImmediately || itemsExpanded) && <div
        data-theme-order-item-matrix-body="true"
        data-universal-item-matrix-frame="true"
        className="min-w-0 rounded-lg border border-slate-200 bg-white"
      >
        <MatrixScrollContainer itemMatrix label="Scrollable order item rows">
        <table className="border-collapse text-left text-[14px]">
          <thead className="sticky top-0 z-10 bg-slate-100 text-[12px] font-bold uppercase tracking-wide text-slate-600 shadow-[0_1px_0_#e2e8f0]">
            <tr>
              <th scope="col" className="w-8 px-1 py-1.5 text-right">#</th>
              <th scope="col" className={compact ? "px-1.5 py-1.5" : "min-w-[12rem] px-1.5 py-1.5"}>Item description</th>
              <th scope="col" className={compact ? "w-16 sm:w-24 px-1.5 py-1.5 text-right" : "min-w-[6rem] px-1.5 py-1.5 text-right"}>Quantity</th>
              {showQuotedPrice && <th scope="col" className={compact ? "w-16 sm:w-20 px-1.5 py-1.5 text-right" : "min-w-[5rem] px-1.5 py-1.5 text-right"}>Price</th>}
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={showQuotedPrice ? 4 : 3} className="px-2 py-2 text-[14px] text-slate-400">No item details recorded.</td>
              </tr>
            ) : items.map((item: any, index: number) => {
              const rejected = Boolean(item?.isRejected || item?.status === 'rejected' || item?.rejected);
              const supplyType = getOrderItemSupplyLabel(item);
              const itemLine = formatOrderItemLine(item, { includeSupplyType: false }) || item?.productName || item?.description || item?.modelNumber || 'Order item';
              const note = String(item?.notes || item?.instructions || '').trim();
              const fullLine = note ? `${itemLine} · Note: ${note}` : itemLine;
              const descriptionFontSize = compact ? 12 : fullLine.length > 76 ? 11 : fullLine.length > 52 ? 12 : 14;
              return (
                <tr
                  key={item?.id || 'order-line-' + index}
                  title={fullLine}
                  className={`border-b border-slate-100 last:border-b-0 ${rejected ? 'bg-rose-950/45 text-rose-50' : 'text-slate-800'}`}
                >
                  <td className="whitespace-nowrap px-1 py-1.5 text-right font-mono text-[13px] font-bold text-slate-500">#{index + 1}</td>
                  <td className="whitespace-nowrap px-1.5 py-1.5 font-semibold">
                    <span data-order-supply-type={getSupplyTypeBadgeKey(supplyType)} data-theme-foreground="fixed" className="order-supply-badge mr-1.5 inline-block rounded-full px-1.5 py-px align-middle text-[9px] font-black uppercase tracking-wide">{supplyType}</span>
                    <span
                      className={`align-middle ${rejected ? 'line-through decoration-rose-300 text-rose-50' : 'text-slate-900'}`}
                      style={{ fontSize: `${descriptionFontSize}px` }}
                    >{fullLine}</span>
                    {rejected && <span className="ml-2 rounded border border-rose-300 bg-rose-950 px-1.5 py-0.5 text-[12px] font-black uppercase text-rose-50">Rejected</span>}
                  </td>
                  <td data-theme-metric="order" data-theme-foreground="fixed" className="whitespace-nowrap px-1.5 py-1.5 text-right font-mono font-bold">{item?.quantity ?? 0} {item?.unit || 'Pcs'}</td>
                  {showQuotedPrice && <td data-theme-metric="orderPrice" data-theme-foreground="fixed" className="whitespace-nowrap px-1.5 py-1.5 text-right font-mono font-bold">
                    {item?.quotedPrice !== undefined && item?.quotedPrice !== null && item?.quotedPrice !== '' ? `₹${item.quotedPrice}` : '—'}
                  </td>}
                </tr>
              );
            })}
          </tbody>
        </table>
        </MatrixScrollContainer>
      </div>}

      {(!compact || instructions.length > 0) && <div data-theme-recorded-instructions data-expanded={instructionsExpanded} className="mt-1.5 min-w-0 border border-amber-200 bg-amber-50/70">
        <button
          type="button"
          onClick={() => setInstructionsExpanded(value => !value)}
          aria-expanded={instructionsExpanded}
          className="flex w-full min-w-0 items-center gap-2 px-2 py-1 text-left"
        >
          <span className="shrink-0 text-[11px] font-extrabold uppercase tracking-wide text-amber-900">Recorded Instructions</span>
          <span className="shrink-0 text-[11px] font-semibold text-amber-800">{instructions.length}</span>
          <span className="min-w-0 flex-1 truncate text-[11px] text-slate-700">
            {firstInstruction?.instruction || 'No stage instructions recorded.'}
          </span>
          <span className="shrink-0 text-[12px] font-bold text-amber-900">{instructionsExpanded ? '−' : '+'}</span>
        </button>
        {instructionsExpanded && instructions.length > 0 && (
          <div
            data-recorded-instructions-body="true"
            className={`divide-y divide-amber-100 overflow-y-auto border-t border-amber-100 ${compact ? 'max-h-24' : 'max-h-36'}`}
            style={{ touchAction: 'pan-x pan-y', overscrollBehavior: 'auto', WebkitOverflowScrolling: 'touch' }}
            aria-label="Scrollable recorded instructions"
          >
            {instructions.map((entry: any, index: number) => (
              <div key={entry.id || 'instruction-' + index} className="px-2 py-1.5">
                <div className="mb-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-4">
                  <span className="rounded bg-white px-1 py-0.5 font-bold text-amber-900">{entry.stageLabel || getInstructionStageShortLabel(entry.stage)}</span>
                  <span className="font-semibold text-slate-600">{entry.createdBy || 'Legacy record'}</span>
                  {entry.createdRole && <span className="text-slate-500">{entry.createdRole}</span>}
                  {entry.createdAt && <time className="text-slate-500">{formatInstructionTimestamp(entry.createdAt)}</time>}
                </div>
                <p className="whitespace-pre-line break-words text-[12px] leading-snug text-slate-800 [overflow-wrap:anywhere]">{entry.instruction}</p>
              </div>
            ))}
          </div>
        )}
      </div>}
    </section>
  );
};

