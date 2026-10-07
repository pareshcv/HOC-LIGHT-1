import React from 'react';
import { calculateItemQuantities } from '../../utils/orderQuantityUtils';

export interface OrderItemMatrixTableProps {
  items: any[];
  isSkdOrder?: boolean;
  title?: string;
  showTitleHeader?: boolean;
  maxHeightClass?: string;
}

export const OrderItemMatrixTable: React.FC<OrderItemMatrixTableProps> = ({
  items = [],
  isSkdOrder = false,
  title,
  showTitleHeader = true,
  maxHeightClass = 'max-h-72'
}) => {
  // Process item quantities cleanly
  const processedItems = (items || []).map(it => {
    const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
    const q = calculateItemQuantities(it, isSkdOrder);
    
    const modelStr = (it.modelNumber || '').trim();
    const nameStr = (it.productName || it.name || '').trim();
    const varStr = (it.variant || '').trim();
    const showModel = Boolean(modelStr && modelStr !== nameStr && !nameStr.includes(modelStr));

    const isSkdItem = isSkdOrder || it.itemType === 'SKD' || it.supplyMode === 'skd' || (modelStr && modelStr.toLowerCase().includes('skd'));
    const finishSkdBadge = isSkdItem ? 'SKD' : 'Finish';
    const showVariant = Boolean(varStr && varStr !== nameStr && varStr !== modelStr && !nameStr.includes(varStr));

    return {
      it,
      isRej,
      modelStr,
      nameStr,
      varStr,
      showModel,
      finishSkdBadge,
      showVariant,
      ordQty: q.ordQty,
      readyQty: q.readyQty,
      reqQty: q.reqQty,
      issuedQty: q.issuedQty,
      deliverableQty: q.deliverableQty
    };
  });

  const activeItems = processedItems.filter(i => !i.isRej);
  const totalOrd = processedItems.reduce((acc, i) => acc + (i.isRej ? 0 : i.ordQty), 0);
  const totalReady = processedItems.reduce((acc, i) => acc + (i.isRej ? 0 : i.readyQty), 0);
  const totalIssued = processedItems.reduce((acc, i) => acc + (i.isRej ? 0 : (i.issuedQty || i.reqQty)), 0);
  const totalBill = processedItems.reduce((acc, i) => acc + (i.isRej ? 0 : i.deliverableQty), 0);

  return (
    <div className="space-y-1.5 w-full">
      {showTitleHeader && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-100/90 rounded-xl border border-slate-200/80 mb-1.5">
          <div className="min-w-0 flex-1 flex flex-col">
            <span className="text-[11px] sm:text-xs font-black uppercase tracking-wide text-slate-900 leading-tight">
              {title || "PRODUCT ITEM MATRIX"}
            </span>
            <span className="text-[10px] font-bold text-slate-500 font-mono leading-tight mt-0.5">
              {activeItems.length} Active out of {processedItems.length} Lines
            </span>
          </div>
          <div className="flex flex-col items-end shrink-0 bg-amber-500/15 px-3 py-1 rounded-lg border border-amber-500/30 text-right">
            <span className="text-[9px] uppercase font-bold text-amber-900 tracking-wider leading-tight">DELIVERABLE BILL QTY</span>
            <span className="text-xs font-black text-amber-950 font-mono leading-tight">{totalBill} UNITS</span>
          </div>
        </div>
      )}

      <div className="border border-slate-200/90 rounded-2xl overflow-hidden bg-white shadow-2xs">
        {/* Scrollable Container with horizontal touch scroll on mobile */}
        <div className={`overflow-x-auto scrollbar-thin overscroll-x-contain touch-pan-x w-full ${maxHeightClass}`}>
          <table className="w-full min-w-[620px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-200/95 text-slate-950 font-black uppercase tracking-wider text-[10px] border-b-2 border-slate-300 sticky top-0 z-10 shadow-2xs">
                <th className="py-2 px-2.5 min-w-[180px] text-slate-950 font-black">Item Specification / Product Name</th>
                <th className="py-2 px-2 text-slate-950 font-black">Line / Type</th>
                <th className="py-2 px-2 text-right text-slate-950 font-black">Order Quantity</th>
                <th className="py-2 px-2 text-right text-emerald-950 font-black bg-emerald-100/90">Ready Stock</th>
                <th className="py-2 px-2 text-right text-blue-950 font-black bg-blue-100/90">Actual Produce Quantity</th>
                <th className="py-2 px-2 text-right text-emerald-950 font-black bg-emerald-200/90 border-x border-emerald-300">Total Bill Quantity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {processedItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-slate-400 italic">
                    No order items available.
                  </td>
                </tr>
              ) : (
                processedItems.map(({ it, isRej, modelStr, nameStr, varStr, showModel, finishSkdBadge, showVariant, ordQty, readyQty, reqQty, issuedQty, deliverableQty }, idx) => (
                  <tr
                    key={it.id || idx}
                    className={`transition-colors whitespace-nowrap ${
                      isRej 
                        ? 'bg-rose-50/80 text-slate-400 line-through decoration-rose-500 opacity-75' 
                        : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <td className="py-2 px-2.5">
                      <div className="flex items-center gap-1.5 flex-nowrap whitespace-nowrap">
                        <span className={`font-mono font-black px-1.5 py-0.5 rounded text-[10px] uppercase shrink-0 ${
                          isRej 
                            ? 'text-slate-400 line-through bg-slate-100' 
                            : finishSkdBadge === 'SKD' || isSkdOrder
                            ? 'text-blue-900 bg-blue-100 border border-blue-300 font-black' 
                            : 'text-red-900 bg-red-100 border border-red-300 font-black'
                        }`}>
                          {finishSkdBadge}
                        </span>
                        <span className={`font-bold text-xs shrink-0 ${isRej ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                          {nameStr || 'Item'}
                        </span>
                        {showModel && (
                          <span className={`text-[11px] font-mono font-semibold shrink-0 ${isRej ? 'text-slate-400 line-through' : 'text-slate-600'}`}>
                            [{modelStr}]
                          </span>
                        )}
                        {showVariant && (
                          <span className={`text-[11px] shrink-0 ${isRej ? 'text-slate-400 line-through' : 'text-slate-500'}`}>
                            ({varStr})
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2">
                      <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold rounded-md ${
                        it.itemType === 'SKD' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {it.itemType || (isSkdOrder ? 'SKD' : 'Finish')}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-bold text-slate-900">
                      {isRej ? <span className="text-slate-400 line-through">{ordQty} pcs</span> : `${ordQty} pcs`}
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-bold text-emerald-800 bg-emerald-50/40">
                      {isRej ? '0 pcs' : `${readyQty} pcs`}
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-bold text-blue-900 bg-blue-50/40">
                      {isRej ? '0 pcs' : `${issuedQty || reqQty} pcs`}
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-black text-emerald-950 bg-emerald-100/60 border-x border-emerald-200">
                      {isRej ? (
                        <span className="no-underline px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-100 text-rose-700 border border-rose-200 uppercase">
                          REJECTED (0)
                        </span>
                      ) : (
                        `${deliverableQty} pcs`
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {/* Last Row: Column-wise Totals Summary */}
            <tfoot>
              <tr className="bg-slate-200/95 text-slate-950 font-bold border-t-2 border-slate-300 sticky bottom-0 z-10 shadow-2xs whitespace-nowrap">
                <td colSpan={2} className="py-2.5 px-2.5 uppercase tracking-wider text-[11px] text-slate-950 font-black">
                  Total Quantities Summary:
                </td>
                <td className="py-2.5 px-2 text-right font-mono text-xs text-slate-950 font-black">
                  {totalOrd} pcs
                </td>
                <td className="py-2.5 px-2 text-right font-mono text-xs text-emerald-950 font-black bg-emerald-100/60">
                  {totalReady} pcs
                </td>
                <td className="py-2.5 px-2 text-right font-mono text-xs text-blue-950 font-black bg-blue-100/60">
                  {totalIssued} pcs
                </td>
                <td className="py-2.5 px-2 text-right font-mono text-sm text-emerald-950 font-black bg-emerald-200/90 border-x-2 border-emerald-300">
                  {totalBill} pcs
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
