import { getApprovedPiLinePrice } from '../../utils/accountingProvenance';
import React from 'react';
import { calculateItemQuantities } from '../../utils/orderQuantityUtils';
import { MatrixScrollContainer } from '../common/MatrixScrollContainer';
import { formatOrderItemLine, formatQuantityUnit, parseToUniversalItem } from '../../utils/universalOrderItemUtils';

export interface OrderItemMatrixTableProps {
  items: any[];
  isSkdOrder?: boolean;
  factoryDivision?: 'PRODUCTION_LINE' | 'RAW_MATERIAL' | string;
  isAllocated?: boolean;
  title?: string;
  showTitleHeader?: boolean;
  maxHeightClass?: string;
  headerAction?: React.ReactNode;
  hideMatrixTitle?: boolean;
  showTitleText?: boolean;
  showQuotedPrice?: boolean;
  showApprovedPrices?: boolean;
  approvedPi?: any;
  selection?: { checked: boolean[]; onToggle: (index: number) => void; onToggleAll: (checked: boolean) => void };
  quantityResolver?: (item: any, index: number) => ReturnType<typeof calculateItemQuantities>;
}

export const OrderItemMatrixTable: React.FC<OrderItemMatrixTableProps> = ({
  items = [],
  isSkdOrder = false,
  factoryDivision,
  isAllocated,
  title,
  showTitleHeader = true,
  maxHeightClass = 'max-h-72',
  headerAction,
  hideMatrixTitle = false,
  showTitleText = true,
  showQuotedPrice = false,
  showApprovedPrices = false,
  approvedPi,
  selection,
  quantityResolver
}) => {
  // Determine if the order has been allocated to a division yet
  const allocated = isAllocated !== undefined
    ? isAllocated
    : (factoryDivision !== undefined ? Boolean(factoryDivision) : true);

  const isActuallySkd = isSkdOrder || factoryDivision === 'RAW_MATERIAL';

  // Process item quantities cleanly
  const processedItems = (items || []).map((it, index) => {
    const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
    const q = quantityResolver ? quantityResolver(it, index) : calculateItemQuantities(it, isActuallySkd);
    
    const u = parseToUniversalItem(it);
    const universalLine = formatOrderItemLine(it, { includeSupplyType: false });

    return {
      it,
      u,
      isRej,
      universalLine,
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
  const totalIssued = processedItems.reduce((acc, i) => acc + (i.isRej ? 0 : i.issuedQty), 0);
  const totalBill = processedItems.reduce((acc, i) => acc + (i.isRej ? 0 : i.deliverableQty), 0);

  const shouldShowTitleText = !hideMatrixTitle && showTitleText && title !== '';

  return (
    <div className="space-y-1 w-full">
      {showTitleHeader && (
        <div className="flex items-center justify-between gap-2 px-2 sm:px-2.5 py-1 bg-slate-100/90 rounded-xl border border-slate-200/80 mb-1">
          {shouldShowTitleText ? (
            <div className="min-w-0 flex-1 flex flex-col mr-2">
              <span className="text-[11px] sm:text-xs md:text-sm font-black uppercase tracking-wide text-slate-900 leading-tight truncate">
                {title || "PRODUCT ITEM MATRIX"}
              </span>
              <span className="text-[10px] md:text-xs font-bold text-slate-500 font-mono leading-tight mt-0.5">
                {activeItems.length} Active out of {processedItems.length} Lines
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              {headerAction}
            </div>
          )}
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {shouldShowTitleText && headerAction}
            <div className="flex flex-col items-end justify-center bg-amber-500/15 px-2 sm:px-2.5 md:px-3 py-0.5 sm:py-1 rounded-lg border border-amber-500/30 text-right shrink-0">
              <span className="text-[8px] sm:text-[9px] md:text-[10px] uppercase font-bold text-amber-900 tracking-wider leading-none mb-0.5">
                DELIVERABLE BILL QTY
              </span>
              <span className="text-xs sm:text-sm md:text-base font-black text-amber-950 font-mono leading-none">
                {totalBill} Pcs Units
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="border border-slate-200/90 rounded-2xl overflow-hidden bg-white shadow-2xs dashboard-card-outline">
        {/* Unified Scroll-Fix Container ensuring seamless mobile page scroll with ~2x desktop scaling */}
        <MatrixScrollContainer maxHeightClass={maxHeightClass} minWidth="min-w-[620px] md:min-w-[920px]">
          <table data-theme-order-matrix className={`w-full ${showQuotedPrice ? 'min-w-[720px] md:min-w-[980px]' : 'min-w-[620px] md:min-w-[920px]'} text-left border-collapse text-xs md:text-base`}>
            <thead>
              <tr data-theme-matrix-header className="bg-slate-200/95 text-slate-950 font-black uppercase tracking-wider text-[10px] md:text-sm border-b-2 border-slate-300 sticky top-0 z-10 shadow-2xs">
                {selection && <th className="px-2"><input type="checkbox" aria-label="Verify all active items" checked={processedItems.some(i => !i.isRej) && processedItems.every((i, index) => i.isRej || selection.checked[index])} onChange={e => selection.onToggleAll(e.target.checked)} /></th>}
                <th className="py-2 md:py-3.5 px-1.5 md:px-3 w-8 md:w-12 text-slate-950 font-black text-center">#</th>
                <th className="py-2 md:py-3.5 px-2.5 md:px-4 min-w-[220px] md:min-w-[320px] text-slate-950 font-black">Universal Item Line Specification</th>
                <th className="py-2 md:py-3.5 px-2 md:px-3 text-slate-950 font-black">Line / Type</th>
                <th data-theme-fixed-matrix-column="order" className="py-2 md:py-3.5 px-2 md:px-3 text-right text-slate-950 font-black">Order Quantity</th>
                {showQuotedPrice && <th className="py-2 md:py-3.5 px-2 md:px-3 text-right text-indigo-950 font-black bg-indigo-100/70">Quoted Price</th>}
                {showApprovedPrices && <><th className="px-3 text-right bg-indigo-100">Approved PI Rate{approvedPi ? ` · Rev ${approvedPi.revisionNumber}` : ''}</th><th className="px-3 text-right bg-indigo-100">Approved PI Amount / Qty</th></>}
                <th data-theme-fixed-matrix-column="ready" className="py-2 md:py-3.5 px-2 md:px-3 text-right text-emerald-950 font-black bg-emerald-100/90">Ready Stock</th>
                <th data-theme-fixed-matrix-column="produced" className="py-2 md:py-3.5 px-2 md:px-3 text-right text-blue-950 font-black bg-blue-100/90">Actual Produce Quantity</th>
                <th data-theme-fixed-matrix-column="deliverable" className="py-2 md:py-3.5 px-2 md:px-3 text-right text-emerald-950 font-black bg-emerald-200/90 border-x border-emerald-300">Total Bill Quantity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {processedItems.length === 0 ? (
                <tr>
                  <td colSpan={(showQuotedPrice ? 8 : 7) + (selection ? 1 : 0) + (showApprovedPrices ? 2 : 0)} className="py-4 md:py-6 text-center text-slate-400 italic text-xs md:text-base">
                    No order items available.
                  </td>
                </tr>
              ) : (
                processedItems.map(({ it, u, isRej, universalLine, ordQty, readyQty, reqQty, issuedQty, deliverableQty }, idx) => {
                  const supplyTypeTag = u.supplyType || (isActuallySkd ? 'SKD' : 'Finish');
                  const isHousing = supplyTypeTag === 'Housing';
                  const isSkd = supplyTypeTag === 'SKD';

                  return (
                    <tr
                      key={it.id || idx}
                      className={`transition-colors whitespace-nowrap ${
                        isRej 
                          ? 'bg-rose-50/80 text-slate-400 line-through decoration-rose-500 opacity-75' 
                          : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      {selection && <td className="px-2"><input type="checkbox" aria-label={`Verify item ${idx + 1}`} disabled={isRej} checked={!isRej && Boolean(selection.checked[idx])} onChange={() => selection.onToggle(idx)} /></td>}
                      <td className="py-2 md:py-3.5 px-1.5 md:px-3 text-center text-slate-500 font-mono font-bold text-xs md:text-base">
                        #{idx + 1}
                      </td>
                      <td className="py-2 md:py-3.5 px-2.5 md:px-4">
                        <div className="flex items-center gap-1.5 flex-nowrap whitespace-nowrap">
                          <span className={`font-mono font-semibold md:font-extrabold text-xs md:text-base shrink-0 ${isRej ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                            {universalLine || 'Item'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 md:py-3.5 px-2 md:px-3">
                        {!allocated ? (
                          <span className="inline-block px-1.5 md:px-2.5 py-0.5 md:py-1 text-[10px] md:text-xs font-bold rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                            Pending
                          </span>
                        ) : (
                          <span className={`inline-block px-1.5 md:px-2.5 py-0.5 md:py-1 text-[10px] md:text-xs font-bold rounded-md ${
                            isHousing
                              ? 'bg-purple-100 text-purple-900 border border-purple-300'
                              : isSkd
                                ? 'bg-blue-100 text-blue-900 border border-blue-300'
                                : 'bg-amber-100 text-amber-900 border border-amber-300'
                          }`}>
                            {supplyTypeTag}
                          </span>
                        )}
                      </td>
                      <td data-theme-fixed-matrix-column="order" className="py-2 md:py-3.5 px-2 md:px-3 text-right font-mono font-bold md:font-black text-xs md:text-base text-slate-900">
                        {isRej ? <span className="text-slate-400 line-through">{formatQuantityUnit(ordQty, it.unit, ' ')}</span> : formatQuantityUnit(ordQty, it.unit, ' ')}
                      </td>
                      {showQuotedPrice && (
                        <td className="py-2 md:py-3.5 px-2 md:px-3 text-right font-mono font-bold md:font-black text-xs md:text-base text-indigo-900 bg-indigo-50/50">
                          {it.quotedPrice !== undefined && it.quotedPrice !== null && it.quotedPrice !== '' && Number.isFinite(Number(it.quotedPrice)) ? `₹${it.quotedPrice}` : '—'}
                        </td>
                      )}
                      {showApprovedPrices && (() => { const price = getApprovedPiLinePrice(approvedPi, it); return <><td className="px-3 text-right bg-indigo-50">{price ? `₹${price.unitPrice}` : 'Not recorded / changed item'}</td><td className="px-3 text-right bg-indigo-50">{price ? `₹${price.amount} / ${price.quantity}` : '—'}</td></>; })()}
                      <td data-theme-fixed-matrix-column="ready" className="py-2 md:py-3.5 px-2 md:px-3 text-right font-mono font-bold md:font-black text-xs md:text-base text-emerald-900 bg-emerald-50/40">
                        {isRej ? '0 pcs' : `${readyQty} pcs`}
                      </td>
                      <td data-theme-fixed-matrix-column="produced" className="py-2 md:py-3.5 px-2 md:px-3 text-right font-mono font-bold md:font-black text-xs md:text-base text-blue-900 bg-blue-50/40">
                        {isRej ? '0 pcs' : `${issuedQty} pcs`}
                      </td>
                      <td data-theme-fixed-matrix-column="deliverable" className="py-2 md:py-3.5 px-2 md:px-3 text-right font-mono font-black text-xs md:text-base text-emerald-950 bg-emerald-100/60 border-x border-emerald-200">
                        {isRej ? (
                          <span className="no-underline px-1.5 py-0.5 rounded text-[9px] md:text-xs font-black bg-rose-100 text-rose-700 border border-rose-200 uppercase">
                            REJECTED (0)
                          </span>
                        ) : (
                          `${deliverableQty} pcs`
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {/* Last Row: Column-wise Totals Summary */}
            <tfoot>
              <tr data-theme-matrix-summary className="bg-slate-200/95 text-slate-950 font-bold border-t-2 border-slate-300 sticky bottom-0 z-10 shadow-2xs whitespace-nowrap">
                <td colSpan={selection ? 4 : 3} className="py-2.5 md:py-4 px-2.5 md:px-4 uppercase tracking-wider text-[11px] md:text-sm text-slate-950 font-black">
                  Total Quantities Summary:
                </td>
                <td data-theme-fixed-matrix-column="order" className="py-2.5 md:py-4 px-2 md:px-3 text-right font-mono text-xs md:text-base text-slate-950 font-black">
                  {totalOrd} pcs
                </td>
                {showQuotedPrice && <td className="py-2.5 md:py-4 px-2 md:px-3 text-right text-[9px] md:text-xs font-semibold text-indigo-800 bg-indigo-50/50">Reference only</td>}
                {showApprovedPrices && <td colSpan={2} className="px-3 text-right text-xs">Verified PI snapshot; excludes unrecorded charges</td>}
                <td data-theme-fixed-matrix-column="ready" className="py-2.5 md:py-4 px-2 md:px-3 text-right font-mono text-xs md:text-base text-emerald-950 font-black bg-emerald-100/60">
                  {totalReady} pcs
                </td>
                <td data-theme-fixed-matrix-column="produced" className="py-2.5 md:py-4 px-2 md:px-3 text-right font-mono text-xs md:text-base text-blue-950 font-black bg-blue-100/60">
                  {totalIssued} pcs
                </td>
                <td data-theme-fixed-matrix-column="deliverable" className="py-2.5 md:py-4 px-2 md:px-3 text-right font-mono text-sm md:text-lg text-emerald-950 font-black bg-emerald-200/90 border-x-2 border-emerald-300">
                  {totalBill} pcs
                </td>
              </tr>
            </tfoot>
          </table>
        </MatrixScrollContainer>
      </div>
    </div>
  );
};

