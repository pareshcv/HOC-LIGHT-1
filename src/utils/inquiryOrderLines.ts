import {
  normalizeShortUnit, getOrderItemSupplyLabel, type SupplyType
} from './universalOrderItemUtils';

/** Shared shape for custom inquiry and direct factory-order entry. */
export function makeCustomOrderLine<T extends number | string>(row: {
  description: string;
  supplyType: SupplyType;
  quantity: T;
  unit?: string;
  quotedPrice?: string;
  taxPercentage?: number | null;
}) {
  const description = row.description.trim();
  return {
    productName: description,
    customName: description,
    modelNumber: 'Custom',
    variant: `${row.supplyType} · ${description}`,
    description,
    supplyType: row.supplyType,
    itemType: row.supplyType,
    isCustom: true,
    quantity: row.quantity,
    unit: normalizeShortUnit(row.unit),
    ...(row.taxPercentage != null ? { taxPercentage: row.taxPercentage } : {}),
    ...(row.quotedPrice?.trim() ? { quotedPrice: row.quotedPrice.trim() } : {}),
    isRejected: false,
    status: 'active' as const
  };
}

/** Keep an explicitly stored supply label intact, including configured types. */
export function getStoredInquirySupplyType(item: any): SupplyType {
  return getOrderItemSupplyLabel(item);
}

/** Choose one structured source; never concatenate parallel representations. */
export function getInquiryConversionLines(enquiry: {
  inquiryItems?: any[];
  items?: any[];
}): any[] {
  const source = Array.isArray(enquiry.inquiryItems) && enquiry.inquiryItems.length
    ? enquiry.inquiryItems : Array.isArray(enquiry.items) ? enquiry.items : [];
  return source.map(item => {
    const supplyType = getStoredInquirySupplyType(item);
    return {
      ...item,
      supplyType,
      itemType: supplyType,
      unit: normalizeShortUnit(item.unit),
      isRejected: Boolean(item.status === 'rejected' || item.rejected || item.isRejected)
    };
  });
}
