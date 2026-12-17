import React from 'react';
import type { EnquiryRecord, OrderRecord } from '../../types';
import { OrderCardItemMatrix } from './OrderCardItemMatrix';
import { formatLiveOrderItemLine as formatOrderItemLine } from '../../utils/universalOrderItemUtils';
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
  const items = rows.map((row: any) => ({
    productName: row.description, description: row.description, quantity: row.quantity,
    unit: row.unit, quotedPrice: row.price
  }));
  return <OrderCardItemMatrix order={{ items }} items={items} showQuotedPrice itemsOnly />;
}
