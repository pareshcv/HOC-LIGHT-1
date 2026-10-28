import React from 'react';
import { formatOrderItemLine } from '../../utils/universalOrderItemUtils';
import { getCleanOrderInstructionEntries, getInstructionStageShortLabel, getOrderInstructionHistory } from '../../utils/instructionHistoryUtils';

export interface OrderCardItemMatrixProps {
  order: any;
  compact?: boolean;
  showTotalQuantity?: boolean;
  items?: any[];
}

const formatInstructionTimestamp = (value: unknown): string => {
  if (!value) return '';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/** Shared row-by-row order details and full recorded stage instruction history. */
export const OrderCardItemMatrix: React.FC<OrderCardItemMatrixProps> = ({
  order,
  compact = false,
  showTotalQuantity = false,
  items: itemsOverride
}) => {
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
  const totalQty = Number(order?.totalOrderedQty ?? order?.totalQuantity) ||
    items.reduce((sum: number, item: any) => sum + (Number(item?.quantity) || 0), 0);

  return (
    <section className={`mt-2 min-w-0 border-t border-slate-200 ${compact ? 'pt-1.5' : 'pt-2'}`} aria-label="Itemized order matrix">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h4 className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Itemized Matrix</h4>
        <span className="shrink-0 text-[9px] font-semibold text-slate-500">{items.length} {items.length === 1 ? 'line' : 'lines'}</span>
      </div>
      {showTotalQuantity && (
        <div className="mb-1 rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-800">
          Total quantity: {totalQty} Units
        </div>
      )}
      <div className={`min-w-0 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white ${compact ? 'max-h-40' : 'max-h-56'}`}>
        {items.length === 0 ? (
          <div className="p-3 text-center text-[11px] text-slate-400">No item details recorded.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item: any, index: number) => {
              const rejected = Boolean(item?.isRejected || item?.status === 'rejected' || item?.rejected);
              const supplyType = item?.itemType || item?.supplyType ||
                (String(item?.modelNumber || '').toUpperCase() === 'SKD' ? 'SKD' :
                  String(item?.modelNumber || '').toUpperCase() === 'HOUSING' ? 'Housing' : 'Finish');
              const itemLine = formatOrderItemLine(item);
              const note = String(item?.notes || item?.instructions || '').trim();
              return (
                <div key={item?.id || 'order-line-' + index} className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 px-2.5 py-2 text-[11px] ${rejected ? 'bg-rose-50/70 text-slate-500' : 'text-slate-800'}`}>
                  <div className="flex min-w-0 items-start gap-1.5">
                    <span className="mt-px shrink-0 font-mono text-[9px] font-bold text-slate-400">#{index + 1}</span>
                    <div className="min-w-0">
                      <span className={`mb-1 inline-flex rounded px-1.5 py-0.5 text-[8px] font-black uppercase ${supplyType === 'SKD' ? 'bg-blue-100 text-blue-800' : supplyType === 'Housing' ? 'bg-purple-100 text-purple-800' : 'bg-amber-100 text-amber-900'}`}>{supplyType}</span>
                      <div className={`break-words font-semibold leading-snug [overflow-wrap:anywhere] ${rejected ? 'line-through decoration-rose-500' : 'text-slate-900'}`}>
                        {itemLine || item?.productName || item?.description || item?.modelNumber || 'Order item'}
                      </div>
                      {note && <div className="mt-1 whitespace-pre-line break-words text-[10px] italic text-slate-600 [overflow-wrap:anywhere]">Note: {note}</div>}
                    </div>
                  </div>
                  <div className="flex max-w-[130px] flex-col items-end gap-1 text-right">
                    <span className="font-mono font-black text-slate-900">Qty: {item?.quantity ?? 0} {item?.unit || 'Pcs'}</span>
                    {item?.quotedPrice !== undefined && item?.quotedPrice !== null && item?.quotedPrice !== '' && (
                      <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-indigo-800">₹{item.quotedPrice}</span>
                    )}
                    {rejected && <span className="rounded border border-rose-200 bg-rose-100 px-1.5 py-0.5 text-[8px] font-black uppercase text-rose-700">Rejected</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/70">
        <div className="flex items-center justify-between gap-2 border-b border-amber-100 px-2.5 py-1.5">
          <h5 className="text-[9px] font-extrabold uppercase tracking-wide text-amber-900">Recorded Instructions</h5>
          <span className="text-[9px] font-semibold text-amber-800">{instructions.length} {instructions.length === 1 ? 'entry' : 'entries'}</span>
        </div>
        {instructions.length === 0 ? (
          <p className="px-2.5 py-2 text-[10px] text-slate-500">No stage instructions recorded.</p>
        ) : (
          <div className={`divide-y divide-amber-100 overflow-y-auto overscroll-contain ${compact ? 'max-h-28' : 'max-h-36'}`}>
            {instructions.map((entry: any, index: number) => (
              <div key={entry.id || 'instruction-' + index} className="px-2.5 py-2">
                <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px]">
                  <span className="rounded bg-white px-1.5 py-0.5 font-bold text-amber-900">{entry.stageLabel || getInstructionStageShortLabel(entry.stage)}</span>
                  <span className="font-semibold text-slate-600">{entry.createdBy || 'Legacy record'}</span>
                  {entry.createdRole && <span className="text-slate-500">{entry.createdRole}</span>}
                  {entry.createdAt && <time className="text-slate-500">{formatInstructionTimestamp(entry.createdAt)}</time>}
                </div>
                <p className="whitespace-pre-line break-words text-[10px] leading-relaxed text-slate-800 [overflow-wrap:anywhere]">{entry.instruction}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
