import React from 'react';
import type { EnquiryRecord, OrderRecord } from '../../types';
import { formatOrderItemLine } from '../../utils/universalOrderItemUtils';
import { getApprovedPi, getApprovedPiLinePrice } from '../../utils/accountingProvenance';

/** Commercial PI rows deliberately exclude operational stock quantities. */
export function getAccountingPiRows(order?: OrderRecord, inquiry?: EnquiryRecord, snapshot?: Record<string, any>) {
  const items: any[] = order?.items || (inquiry?.inquiryItems?.length ? inquiry.inquiryItems : inquiry ? [{
    id: inquiry.id, productName: inquiry.productName || inquiry.productModel, modelNumber: inquiry.modelNumber,
    variant: inquiry.selectedVariant, quantity: inquiry.quantity, quotedPrice: (inquiry as any).quotedPrice
  }] : []);
  const active = items.filter(item => !(item.isRejected || item.rejected || item.status === 'rejected'));
  const lines = Array.isArray(snapshot?.lines) ? snapshot.lines : [];
  if (lines.length) return lines.filter((line: any) => !line.isRejected && line.status !== 'rejected').map((line: any) => ({
    description: String(line.description || 'Item'), quantity: line.quantity, unit: line.unit,
    price: line.unitRate ?? line.quotedPrice ?? line.rate ?? line.price
  }));
  return active.map(item => ({
    description: item.modelNumber || item.orderLine || item.supplyType || item.itemType
      ? formatOrderItemLine(item, { includeSupplyType: false })
      : String(item.productName || item.itemName || item.description || 'Item'),
    quantity: item.quantity, unit: item.unit,
    price: item.quotedPrice ?? item.rate ?? item.unitRate ?? item.price ??
      (order ? getApprovedPiLinePrice(getApprovedPi(order), item)?.unitPrice : undefined)
  }));
}

export function AccountingPiItemMatrix({ order, inquiry, snapshot }: {
  order?: OrderRecord; inquiry?: EnquiryRecord; snapshot?: Record<string, any>;
}) {
  const rows = getAccountingPiRows(order, inquiry, snapshot);
  if (!rows.length) return <p className="text-xs">No PI items recorded.</p>;
  return <div data-item-matrix-viewport="true" className="min-w-0 overflow-x-auto rounded-lg border border-current/20">
    <table data-theme-order-matrix data-accounting-pi-matrix className="w-full border-collapse text-left text-xs">
      <thead><tr>
        <th className="px-2 py-2">Item Description</th>
        <th data-theme-metric="order" data-theme-foreground="fixed" className="px-2 py-2 text-right">Quantity</th>
        <th data-theme-metric="orderPrice" data-theme-foreground="fixed" className="px-2 py-2 text-right">Quoted Price</th>
      </tr></thead>
      <tbody>{rows.map((row: any, index: number) => <tr key={index} className="border-t border-current/15">
        <td className="px-2 py-2 break-words">{row.description}</td>
        <td data-theme-metric="order" data-theme-foreground="fixed" className="px-2 py-2 text-right font-mono font-bold whitespace-nowrap">{row.quantity ?? '—'} {row.unit || 'pcs'}</td>
        <td data-theme-metric="orderPrice" data-theme-foreground="fixed" className="px-2 py-2 text-right font-mono font-bold whitespace-nowrap">{row.price == null || row.price === '' ? '—' : `₹${row.price}`}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}
