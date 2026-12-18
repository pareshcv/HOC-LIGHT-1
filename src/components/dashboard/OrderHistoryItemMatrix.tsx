import React from 'react';
import type { OrderRecord } from '../../types';
import { calculateItemQuantities, formatGroupedOrderQuantities } from '../../utils/orderQuantityUtils';
import { getApprovedPi, getApprovedPiLinePrice } from '../../utils/accountingProvenance';
import { formatOrderItemLine, getSupplyTypeBadgeKey, getOrderItemSupplyLabel, parseToUniversalItem, stripMatchingSupplyTypePrefix } from '../../utils/universalOrderItemUtils';
import { getMixedHistoryRows } from '../../utils/mixedOrderEdits';
import { OrderHistoryMetricHeaders, OrderHistoryMetricCells } from './OrderHistoryMetricColumns';

export type OrderMatrixRow = { item: OrderRecord['items'][number]; part?: OrderRecord; index: number };
export function getOrderHistoryMatrixRows(order: OrderRecord): OrderMatrixRow[] {
  const parts = (order.mixedChildren || []).filter(part => part.mixedPartCode === 'A' || part.mixedPartCode === 'B')
    .slice().sort((a, b) => String(a.mixedPartCode).localeCompare(String(b.mixedPartCode)));
  const summaryParts: Partial<Record<'A' | 'B', OrderRecord>> = {};
  for (const code of ['A', 'B'] as const) {
    const status = order.mixedPartStatuses?.[code];
    if (status) summaryParts[code] = { ...order, factoryStage: (status.factoryStage as OrderRecord['factoryStage']) || order.factoryStage, mixedPartCode: code,
      factoryDivision: code === 'A' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE', items: [] };
  }
  const rows = parts.length ? getMixedHistoryRows(order, parts) : (order.items || []).map(item => {
    const code = (item as any).mixedPartCode || (item.workflowDivision === 'RAW_MATERIAL' ? 'A' : item.workflowDivision === 'PRODUCTION_LINE' ? 'B' : '');
    return { item, part: summaryParts[code as 'A' | 'B'] };
  });
  return rows.map((row, index) => ({ ...row, index }));
}

export function OrderHistoryItemMatrix({ order, visibleMatrixRows, isSkd, canViewQuotedPrice, matrixPartFilter = 'all' }: {
  order: OrderRecord; visibleMatrixRows: OrderMatrixRow[]; isSkd: boolean;
  canViewQuotedPrice: boolean; matrixPartFilter?: 'all' | 'A' | 'B';
}) {
  return (
<table data-theme-order-matrix className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <th className="p-2.5 w-10 text-center font-semibold">#</th>
                  <th className="p-2.5 pr-3 min-w-[180px] sm:min-w-[220px] font-semibold">Configuration / CCT</th>
                  <th className="p-2.5 min-w-[96px] font-semibold text-center">Status</th>
                  <OrderHistoryMetricHeaders showPrice={canViewQuotedPrice} />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleMatrixRows.map(({ item: it, part, index: idx }) => {
                  const partIsSkd = part
                    ? part.factoryDivision === 'RAW_MATERIAL' || part.orderSource === 'DIRECT_SKD' || part.orderType === 'SKD'
                    : isSkd;
                  const { ordQty, readyQty, issuedQty, deliverableQty: itemDeliverableQty, isRej } = calculateItemQuantities(it, partIsSkd);
                  const parsedItem = parseToUniversalItem(it);
                  const parentItem = (order.items || []).find(item => item.id === ((it as any).mixedSourceItemId || it.id));
                  const approvedLine = getApprovedPiLinePrice(getApprovedPi(order), parentItem || it);
                  const quotedPrice = it.quotedPrice ?? parentItem?.quotedPrice ?? approvedLine?.unitPrice;
                  const supplyTypeTag = getOrderItemSupplyLabel(it);

                  return (
                    <tr 
                      key={idx} 
                      className={`transition-colors ${
                        isRej ? 'bg-rose-50/50 text-slate-400 line-through opacity-60' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <td className="p-2.5 text-center font-mono font-bold text-slate-400">{idx + 1}</td>
                      <td className="p-2.5 pr-3 min-w-[180px] sm:min-w-[220px] text-slate-700 whitespace-nowrap">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span data-order-supply-type={getSupplyTypeBadgeKey(supplyTypeTag)} data-theme-foreground="fixed" className="order-supply-badge inline-flex shrink-0 items-center rounded-full align-middle text-[9px] font-black uppercase tracking-wide">{supplyTypeTag}</span>
                          <span className="min-w-0">
                            {part && <span data-theme-foreground="fixed" className="mr-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-black text-slate-900">Part {part.mixedPartCode}</span>}
                            <span data-order-specification>{stripMatchingSupplyTypePrefix(formatOrderItemLine(it, { includeSupplyType: false }), parsedItem.supplyType)}</span>
                          </span>
                        </div>
                        {it.notes && <span className="text-[10px] text-slate-500 block mt-0.5 italic">Note: {it.notes}</span>}
                      </td>
                      <td className="p-2.5 text-center whitespace-nowrap">
                        {isRej ? (
                          <span className="no-underline px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-200 rounded text-[10px] font-black uppercase tracking-wider inline-block">
                            REJECTED
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded text-[10px] font-semibold inline-block">
                            {part?.factoryStage ? part.factoryStage.replace(/_/g, ' ') : order.factoryStage ? order.factoryStage.replace('_', ' ') : 'Processing'}
                          </span>
                        )}
                      </td>
                      <OrderHistoryMetricCells showPrice={canViewQuotedPrice} values={{
                        order: ordQty, price: quotedPrice, ready: readyQty, issued: issuedQty,
                        total: itemDeliverableQty, unit: it.unit, rejected: isRej
                      }} />
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-xs text-slate-800">
                {(() => {
                  const nonRejectedRows = visibleMatrixRows.filter(({ item: it }) => !it.isRejected && it.status !== 'rejected' && !it.rejected);
                  const rowIsSkd = (part?: OrderRecord) => part
                    ? part.factoryDivision === 'RAW_MATERIAL' || part.orderSource === 'DIRECT_SKD' || part.orderType === 'SKD'
                    : isSkd;
                  const sumOrdered = nonRejectedRows.reduce((acc, { item: it }) => acc + (Number(it.quantity) || 0), 0);
                  const sumReady = nonRejectedRows.reduce((acc, { item: it, part }) => acc + calculateItemQuantities(it, rowIsSkd(part)).readyQty, 0);
                  const sumProduced = nonRejectedRows.reduce((acc, { item: it, part }) => acc + calculateItemQuantities(it, rowIsSkd(part)).issuedQty, 0);
                  const sumDeliverable = nonRejectedRows.reduce((acc, { item: it, part }) => acc + calculateItemQuantities(it, rowIsSkd(part)).deliverableQty, 0);

                  return (
                    <tr data-theme-order-total-row data-theme-foreground="fixed">
                      <td data-theme-order-total-label data-theme-foreground="fixed" colSpan={2} className="p-3 text-slate-700 font-extrabold text-left uppercase tracking-wider">
                        {matrixPartFilter === 'all' ? 'Total' : `Part ${matrixPartFilter} total`}:
                      </td>
                      <td className="p-3 text-center text-slate-600 whitespace-nowrap">
                        {order.factoryStage ? order.factoryStage.toUpperCase().replace('_', ' ') : 'ACTIVE'}
                      </td>
                      <OrderHistoryMetricCells showPrice={canViewQuotedPrice} totalRow values={{
                        order: sumOrdered, ready: sumReady, issued: sumProduced, total: sumDeliverable,
                        formattedTotals: Object.fromEntries((['order', 'ready', 'issued', 'total'] as const).map(key => [
                          key, formatGroupedOrderQuantities(nonRejectedRows, ({ item, part }) => {
                            const q = calculateItemQuantities(item, rowIsSkd(part));
                            return ({ order: q.ordQty, ready: q.readyQty, issued: q.issuedQty, total: q.deliverableQty })[key];
                          }, ({ item }) => item.unit)
                        ]))
                      }} />
                    </tr>
                  );
                })()}
              </tfoot>
            </table>
  );
}
