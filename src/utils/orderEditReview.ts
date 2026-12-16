import { matchesOrderAssignee } from './mixedOrderWorkflow';
import { tryNormalizeSupplyType } from './universalOrderItemUtils';

const standaloneReviewSupplyLabels: Record<string, string[]> = {
  'chip & pcb': ['chip & pcb', 'chip and pcb', 'chip pcb', 'chip&pcb', 'chip', 'pcb'],
  'extra item': ['extra item', 'extra items', 'extra', 'extras', 'other item', 'other items', 'other', 'others', 'misc', 'miscellaneous'],
  finish: ['finish', 'finished', 'finishing', 'complete', 'full finish'],
  housing: ['housing', 'house', 'housing only'],
  skd: ['skd', 'complete skd'],
  strip: ['strip', 'strips', 'led strip', 'led strips'],
  smps: ['smps', 'power supply'],
  driver: ['driver', 'drivers']
};

function isStandaloneReviewSupplyLabel(value: string, supply: unknown): boolean {
  const normalizeLabel = (text: string) => text.normalize('NFKC').trim().toLowerCase().replace(/[_/]+/g, ' ').replace(/\s+/g, ' ');
  const normalizedValue = normalizeLabel(value);
  const normalizedSupply = normalizeLabel(String(supply || ''));
  return Boolean(normalizedSupply && (
    normalizedValue === normalizedSupply ||
    standaloneReviewSupplyLabels[normalizedSupply]?.includes(normalizedValue)
  ));
}

/** Clean stored and newly built review snapshots using the same display rules. */
export function normalizeOrderReviewSpecification(value: unknown, supplyType: unknown): string {
  const supply = tryNormalizeSupplyType(supplyType, false);
  const parts = String(value || '').split(/\s*[·•]\s*/).map(part => part.trim()).filter(Boolean);
  const unique: string[] = [];
  for (let part of parts) {
    if (/^custom$/i.test(part)) continue;
    if (supply && isStandaloneReviewSupplyLabel(part, supply)) continue;
    const prefix = part.match(/^(.+?)\s*[:|]\s*(.+)$/);
    if (prefix && supply && isStandaloneReviewSupplyLabel(prefix[1], supply)) part = prefix[2].trim();
    const key = part.toLowerCase().replace(/\s+/g, ' ');
    if (!unique.some(existing => existing.toLowerCase().replace(/\s+/g, ' ') === key)) unique.push(part);
  }
  return unique.join(' · ');
}

const ORDER_FIELDS: Array<[string, string]> = [
  ['customerId', 'Customer ID'], ['customerName', 'Customer name'], ['customerShopName', 'Party name'],
  ['customerMobile', 'Customer mobile'], ['customerCity', 'Customer city'],
  ['customerAddress', 'Customer address'], ['shopName', 'Shop name'], ['city', 'City'],
  ['salesRepId', 'Sales representative ID'], ['salesRepName', 'Sales representative'],
  ['salesRepMobile', 'Sales representative mobile'],
  ['deliveryTimeline', 'Delivery timeline'], ['emergencyProduction', 'Emergency production'],
  ['piRequired', 'PI required'], ['shareInstructions', 'Share instructions'],
  ['factoryInstructions', 'Factory instructions'], ['piInstructions', 'PI instructions'],
  ['notes', 'Order notes'], ['orderStatus', 'Order status'], ['factoryStage', 'Factory stage'],
  ['billingStatus', 'Billing status'], ['stockJournalStatus', 'Stock journal status'],
  ['totalQuantity', 'Total quantity'], ['totalOrderedQty', 'Total ordered quantity'],
  ['totalDeliverableQty', 'Total deliverable quantity'], ['acceptedQuantity', 'Accepted quantity'],
  ['toManufactureQty', 'To manufacture quantity']
];

const ITEM_FIELDS: Array<[string, string]> = [
  ['modelNumber', 'Model'], ['productName', 'Product'], ['description', 'Description'],
  ['wattage', 'Wattage'], ['supplyType', 'Supply type'], ['variant', 'Variant'],
  ['orderLine', 'Specification'], ['quantity', 'Quantity'], ['quotedPrice', 'Quoted price'],
  ['gstRate', 'GST'], ['taxMode', 'Tax mode'], ['isRejected', 'Rejected']
];

const PRICE_FIELD_KEYS = new Set(['quotedPrice', 'price', 'unitPrice', 'sellingPrice', 'rate', 'amount', 'gstRate', 'taxRate']);

export interface OrderEditReviewRow {
  rowNumber: number;
  division?: string;
  oldLine: { supplyType: string; specification: string; quantity: string; unit: string; price?: string } | null;
  newLine: { supplyType: string; specification: string; quantity: string; unit: string; price?: string } | null;
  changedFields: string[];
}

/** Reads editor attribution from both current alerts and older durable payloads. */
export function getOrderEditEditor(alert: any): { name: string; role: string } {
  let name = String(alert?.updatedBy || '').trim();
  let role = String(alert?.updatedByRole || '').trim();
  if (/^(?:unknown|n\/?a)$/i.test(name)) name = '';
  if (/^(?:unknown|n\/?a)$/i.test(role)) role = '';
  if (!name || !role) {
    const details: unknown[] = Array.isArray(alert?.details) ? alert.details : [];
    const attribution = details.map(value => String(value || '').trim()).find(value => /^(?:editor|edited by)\s*:/i.test(value));
    const match = attribution?.match(/^(?:editor|edited by)\s*:\s*(.*?)(?:\s*\(([^()]*)\))?\s*$/i);
    if (match) {
      if (!name) name = match[1].trim();
      if (!role) role = String(match[2] || '').trim();
    }
  }
  if (!name) {
    const messageMatch = String(alert?.message || '').match(/edited by\s+(.+?)(?:\s*\(([^()]*)\))?(?:[.!]|$)/i);
    if (messageMatch) {
      name = messageMatch[1].trim();
      if (!role) role = String(messageMatch[2] || '').trim();
    }
  }
  return { name: name || 'Unknown', role };
}

/** Drops redundant derived totals from legacy review payloads. */
export function getOrderEditFallbackChanges(details: unknown, includePrice: boolean): string[] {
  if (!Array.isArray(details)) return [];
  const derivedTotal = /^(?:total quantity|total ordered quantity|total deliverable quantity|accepted quantity|to manufacture quantity|custom\s*[·:]\s*quantity)\s*:/i;
  const attribution = /^(?:editor|edited by|edited at|time)\s*:/i;
  const price = /quoted price|unit price|selling price|price\s*:/i;
  return details.map(value => String(value || '').trim()).filter(Boolean)
    .filter(line => !derivedTotal.test(line) && !attribution.test(line) && (includePrice || !price.test(line)));
}

const lineValue = (item: any, keys: string[], fallback = '—'): string => {
  for (const key of keys) {
    const value = item?.[key];
    if (value !== undefined && value !== null && value !== '') return display(value);
  }
  return fallback;
};

function reviewLine(item: any, includePrice: boolean) {
  if (!item) return null;
  const supplyType = lineValue(item, ['supplyType', 'itemType', 'category']);
  const stripSupplyPrefix = (value: string) => {
    const prefix = value.slice(0, supplyType.length);
    const remainder = value.slice(supplyType.length);
    if (!supplyType || prefix.toLocaleLowerCase() !== supplyType.toLocaleLowerCase() || !/^[\s·•:|–—-]/.test(remainder)) {
      return value;
    }
    return remainder.replace(/^[\s·•:|–—-]+/, '').trim();
  };
  const specificationParts = ['orderLine', 'productName', 'description', 'modelNumber', 'wattage', 'variant', 'itemName']
    .map(key => {
      const value = item?.[key] == null ? '' : String(item[key]).trim();
      return value && ['orderLine', 'variant'].includes(key) ? stripSupplyPrefix(value) : value;
    })
    .filter(Boolean)
    .filter((value, index, values) => values.indexOf(value) === index);
  const specification = normalizeOrderReviewSpecification(specificationParts.reduce((result, value) => {
    if (!result) return value;
    const current = result.toLocaleLowerCase();
    const candidate = value.toLocaleLowerCase();
    if (current.includes(candidate)) return result;
    if (candidate.includes(current)) return value;
    return `${result} · ${value}`;
  }, ''), supplyType);
  const quantity = lineValue(item, ['quantity', 'qty']);
  const unit = lineValue(item, ['unit', 'unitName', 'uom'], 'Units');
  return {
    supplyType,
    specification,
    quantity,
    unit,
    ...(includePrice ? { price: lineValue(item, ['quotedPrice', 'unitPrice', 'price', 'rate']) } : {})
  };
}

/** Returns row-level old/new snapshots for changed order lines, without derived order totals. */
export function buildOrderEditReviewRows(before: any, after: any, includePrice = false, parts: any[] = []): OrderEditReviewRow[] {
  const oldItems: any[] = Array.isArray(before?.items) ? before.items : [];
  const newItems: any[] = Array.isArray(after?.items) ? after.items : [];
  const oldById = new Map(oldItems.filter(item => item?.id != null).map((item, index) => [String(item.id), { item, index }]));
  const matchedOld = new Set<number>();
  const rows: OrderEditReviewRow[] = [];

  newItems.forEach((newItem, index) => {
    const matched = newItem?.id != null ? oldById.get(String(newItem.id)) : (oldItems[index] ? { item: oldItems[index], index } : undefined);
    const oldItem = matched?.item;
    if (matched) matchedOld.add(matched.index);
    const oldLine = reviewLine(oldItem, includePrice);
    const newLine = reviewLine(newItem, includePrice);
    const changedFields = oldItem ? [
      ['Supply type', oldLine?.supplyType, newLine?.supplyType],
      ['Specification', oldLine?.specification, newLine?.specification],
      ['Quantity', oldLine?.quantity, newLine?.quantity],
      ['Unit', oldLine?.unit, newLine?.unit],
      ...(includePrice ? [['Price', oldLine?.price, newLine?.price] as [string, string | undefined, string | undefined]] : [])
    ].filter(([, oldValue, newValue]) => oldValue !== newValue).map(([label]) => label) : ['Added'];
    if (changedFields.length) rows.push({
      rowNumber: index + 1,
      division: String(newItem?.workflowDivision || newItem?.factoryDivision || oldItem?.workflowDivision || oldItem?.factoryDivision || '').toUpperCase(),
      oldLine, newLine, changedFields
    });
  });

  oldItems.forEach((oldItem, index) => {
    if (!matchedOld.has(index)) rows.push({
      rowNumber: index + 1,
      division: String(oldItem?.workflowDivision || oldItem?.factoryDivision || '').toUpperCase(),
      oldLine: reviewLine(oldItem, includePrice),
      newLine: null,
      changedFields: ['Removed']
    });
  });
  const divisions = new Map<string, string>();
  for (const part of parts) {
    const division = part.mixedPartCode === 'A' ? 'RAW_MATERIAL' : part.mixedPartCode === 'B' ? 'PRODUCTION_LINE' : '';
    for (const item of part.items || []) if (item.mixedSourceItemId) divisions.set(String(item.mixedSourceItemId), division);
  }
  return rows.map(row => {
    const item = (row.newLine ? newItems : oldItems)[row.rowNumber - 1];
    const linkedDivision = divisions.get(String(item?.id || ''));
    return { ...row, division: ['RAW_MATERIAL', 'PRODUCTION_LINE'].includes(row.division || '') ? row.division : linkedDivision || row.division || '' };
  });
}

/** Distinguishes a price-only edit from changes to order lines or other business fields. */
export function isOrderEditPriceOnly(before: any, after: any): boolean {
  let priceChanged = false;
  const orderKeys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  const ignoredDerived = new Set([
    'items', 'totalQuantity', 'totalOrderedQty', 'totalDeliverableQty', 'acceptedQuantity', 'toManufactureQty',
    'updatedAt', 'modifiedAt', 'version', 'orderAuditTrail', 'auditTrail', 'orderHistory', 'history', 'approvalHistory',
    'billingStatus', 'stockJournalStatus', 'billingReviewRequired', 'billingReviewRequiredAt', 'billingReviewRequiredBy',
    'billingReviewPreviousInvoiceNumber', 'billingReviewPreviousAmount', 'billingReviewReason', 'stockJournalReviewRequired',
    'stockJournalReviewRequiredAt', 'stockJournalReviewRequiredBy', 'stockJournalReviewVoucherNumber', 'stockJournalReviewVoucherDate',
    'stockJournalReviewReason', 'piStatus', 'piRevisionPending', 'piRevisionStatus', 'piRevisionHistory'
  ]);
  for (const key of orderKeys) {
    if (ignoredDerived.has(key) || ORDER_INTERNAL_FIELDS.has(key)) continue;
    if (JSON.stringify(before?.[key]) === JSON.stringify(after?.[key])) continue;
    if (PRICE_FIELD_KEYS.has(key)) priceChanged = true;
    else return false;
  }

  const oldItems: any[] = Array.isArray(before?.items) ? before.items : [];
  const newItems: any[] = Array.isArray(after?.items) ? after.items : [];
  if (oldItems.length !== newItems.length) return false;
  for (let index = 0; index < oldItems.length; index++) {
    const oldItem = oldItems[index] || {};
    const newItem = oldItem.id != null
      ? newItems.find(item => String(item?.id ?? '') === String(oldItem.id))
      : newItems[index];
    if (!newItem) return false;
    const keys = new Set([...Object.keys(oldItem), ...Object.keys(newItem)]);
    for (const key of keys) {
      if (key === 'id' || ['readyStockQty', 'issuedQuantity', 'actualIssuedQty', 'producedQuantity', 'qcPassedQuantity', 'actualQuantity', 'materialRequestedQty', 'toManufactureQty'].includes(key)) continue;
      if (JSON.stringify(oldItem[key]) === JSON.stringify(newItem[key])) continue;
      if (PRICE_FIELD_KEYS.has(key)) priceChanged = true;
      else return false;
    }
  }
  return priceChanged;
}

const display = (value: unknown): string => {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

const itemIdentity = (item: any, index: number): string =>
  String(item?.modelNumber || item?.productName || item?.itemName || item?.id || `Item ${index + 1}`);

const fieldLabel = (key: string): string => key.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/^./, letter => letter.toUpperCase());

/** Human-readable, field-level old → new diff for a committed order edit. */
const ORDER_FIELD_LABELS = new Map(ORDER_FIELDS);
const ORDER_INTERNAL_FIELDS = new Set([
  'id', 'masterOrderId', 'version', 'createdAt', 'updatedAt', 'modifiedAt',
  'isModifiedByAdmin', 'isModifiedBySalesRep', 'modifiedBy', 'updatedBy',
  'orderAuditTrail', 'auditTrail', 'orderHistory', 'history', 'approvalHistory'
]);

export function describeOrderEditDiff(before: any, after: any): string[] {
  const changes: string[] = [];
  const orderFieldKeys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  for (const key of orderFieldKeys) {
    if (key === 'items' || ORDER_INTERNAL_FIELDS.has(key)) continue;
    if (JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key])) {
      const label = ORDER_FIELD_LABELS.get(key) || fieldLabel(key);
      changes.push(`${label}: ${display(before?.[key])} → ${display(after?.[key])}`);
    }
  }

  const oldItems: any[] = Array.isArray(before?.items) ? before.items : [];
  const newItems: any[] = Array.isArray(after?.items) ? after.items : [];
  const oldById = new Map(oldItems.filter(item => item?.id != null).map(item => [String(item.id), item]));
  const matchedNew = new Set<any>();
  newItems.forEach((item, index) => {
    const old = item?.id != null ? oldById.get(String(item.id)) : oldItems[index];
    if (!old) {
      changes.push(`Item added: ${itemIdentity(item, index)} · ${display(item?.quantity)} pcs`);
      return;
    }
    matchedNew.add(old);
    const identity = itemIdentity(item, index);
    for (const [key, label] of ITEM_FIELDS) {
      if (JSON.stringify(old?.[key]) !== JSON.stringify(item?.[key])) {
        changes.push(`${identity} · ${label}: ${display(old?.[key])} → ${display(item?.[key])}`);
      }
    }
    const knownFields = new Set(ITEM_FIELDS.map(([key]) => key));
    const retainedOperationalFields = new Set([
      'id', 'readyStockQty', 'issuedQuantity', 'actualIssuedQty', 'producedQuantity',
      'qcPassedQuantity', 'actualQuantity', 'materialRequestedQty', 'toManufactureQty'
    ]);
    const extraFields = new Set([...Object.keys(old || {}), ...Object.keys(item || {})]);
    for (const key of extraFields) {
      if (knownFields.has(key) || retainedOperationalFields.has(key)) continue;
      if (JSON.stringify(old?.[key]) !== JSON.stringify(item?.[key])) {
        changes.push(`${identity} · ${fieldLabel(key)}: ${display(old?.[key])} → ${display(item?.[key])}`);
      }
    }
  });
  oldItems.forEach((item, index) => {
    const stillExists = item?.id != null
      ? newItems.some(next => String(next?.id ?? '') === String(item.id))
      : Boolean(newItems[index]);
    if (!stillExists && !matchedNew.has(item)) changes.push(`Item removed: ${itemIdentity(item, index)} · ${display(item?.quantity)} pcs`);
  });
  return changes;
}

const normalizedRole = (member: any): string => {
  const role = String(member?.role || '').trim().toUpperCase();
  if (role === 'FACTORY_HEAD') return 'FACTORY_MANAGER';
  if (role === 'STORE_KEEPER' || role === 'STORE_IN_CHARGE') return 'STORE_KEEPER_WAREHOUSE';
  if (role === 'PRODUCTION_SUPERVISOR') return 'PRODUCTION_TEAM';
  return role;
};

/** Gives Mixed Line operators only the changed rows assigned to their division. */
export function getOrderEditReviewRowsForRecipient(rows: OrderEditReviewRow[], roleValue: unknown): OrderEditReviewRow[] {
  const role = String(roleValue || '').trim().toUpperCase();
  if (role === 'FACTORY_MANAGER' || role === 'FACTORY_HEAD' || role === 'ACCOUNTING') return rows;
  const division = role === 'PRODUCTION_TEAM' || role === 'PRODUCTION_SUPERVISOR' ? 'PRODUCTION_LINE'
    : role === 'STORE_KEEPER_WAREHOUSE' || role === 'STORE_KEEPER' || role === 'STORE_IN_CHARGE' ? 'RAW_MATERIAL' : '';
  if (!division || !rows.some(row => row.division)) return rows;
  return rows.filter(row => row.division === division);
}

const isAccountingRelated = (order: any): boolean => {
  const stage = String(order?.factoryStage || '').toLowerCase();
  const piStatus = String(order?.piStatus || '').toUpperCase();
  return Boolean(order?.billingReviewRequired ||
    String(order?.billingStatus || '').toUpperCase() === 'BILLING_PENDING' ||
    String(order?.stockJournalStatus || '').toUpperCase() === 'PENDING' ||
    ['billing', 'stock_journal', 'stock_general'].includes(stage) ||
    (order?.piRequired && !['PI_APPROVED', 'PI_NOT_REQUIRED'].includes(piStatus)) ||
    String(order?.invoiceNumber || '').trim() ||
    String(order?.stockJournalStatus || '').toUpperCase() === 'POSTED' ||
    ['BILLING_COMPLETED', 'COMPLETED'].includes(String(order?.billingStatus || '').toUpperCase()));
};

/** Resolve only active staff assigned to or operationally responsible for this order. */
export function getOrderEditReviewRecipients(members: any[], before: any, after: any, parts: any[] = []): Array<{ id: string; role: string; name: string }> {
  const division = String(after?.factoryDivision || before?.factoryDivision || after?.division || '').toUpperCase();
  const source = String(after?.orderSource || before?.orderSource || '').toUpperCase();
  const stage = String(after?.factoryStage || before?.factoryStage || '').toLowerCase();
  const materialStatus = String(after?.materialStatus || before?.materialStatus || '').toUpperCase();
  const priceOnly = isOrderEditPriceOnly(before, after);
  const priceChanged = hasOrderEditPriceChange(before, after);
  const relatedRoles = new Set<string>(priceOnly ? [] : ['FACTORY_MANAGER']); // Price-only edits remain Accounting-only.
  const isMixed = division === 'MIXED' || Boolean(after?.mixedPartOrderIds?.A && after?.mixedPartOrderIds?.B) ||
    [before, after].some((order: any) => {
      const divisions = new Set((Array.isArray(order?.items) ? order.items : [])
        .map((item: any) => String(item?.workflowDivision || item?.factoryDivision || '').toUpperCase()));
      return divisions.has('RAW_MATERIAL') && divisions.has('PRODUCTION_LINE');
    });
  if (isMixed && !priceOnly) {
    relatedRoles.add('FACTORY_MANAGER');
    const changedRows = buildOrderEditReviewRows(before, after, true, parts);
    if (!changedRows.length) {
      relatedRoles.add('STORE_KEEPER_WAREHOUSE');
      relatedRoles.add('PRODUCTION_TEAM');
    }
    for (const row of changedRows) {
      if (row.division === 'RAW_MATERIAL') relatedRoles.add('STORE_KEEPER_WAREHOUSE');
      if (row.division === 'PRODUCTION_LINE') relatedRoles.add('PRODUCTION_TEAM');
    }
  }
  const productionOrder = division === 'PRODUCTION_LINE' || ['PRODUCTION', 'PRODUCTION_LINE'].includes(source);
  const storeOrder = division === 'RAW_MATERIAL' || source === 'DIRECT_SKD' ||
    ['material_requested', 'material_issued'].includes(stage) ||
    ['REQUESTED', 'PARTIAL_ISSUED', 'PARTIALLY_ISSUED', 'FULL_ISSUED', 'ISSUED'].includes(materialStatus);
  if (!isMixed && !priceOnly && productionOrder) relatedRoles.add('PRODUCTION_TEAM');
  if (!isMixed && !priceOnly && storeOrder) relatedRoles.add('STORE_KEEPER_WAREHOUSE');
  if (priceChanged || isAccountingRelated(before) || isAccountingRelated(after)) relatedRoles.add('ACCOUNTING');

  return (Array.isArray(members) ? members : [])
    .filter(member => member && String(member.status || '').trim().toLowerCase() !== 'inactive' && relatedRoles.has(normalizedRole(member)))
    .filter(member => {
      const role = normalizedRole(member);
      if (role === 'FACTORY_MANAGER' || role === 'ACCOUNTING') return true;
      const part = isMixed ? parts.find(p => p.mixedPartCode === (role === 'STORE_KEEPER_WAREHOUSE' ? 'A' : 'B')) : undefined;
      if (part && ['STORE_KEEPER_WAREHOUSE', 'PRODUCTION_TEAM'].includes(role) &&
          (part.mixedPartStatus === 'MERGED' || part.isCancelled || part.dispatchSubmittedAt ||
            ['completed', 'cancelled'].includes(String(part.factoryStage || '').toLowerCase()))) return false;
      const assignedId = role === 'STORE_KEEPER_WAREHOUSE'
        ? String(part?.materialStoreKeeperId || part?.responsibleMemberId || after?.materialStoreKeeperId || (division === 'RAW_MATERIAL' ? after?.responsibleMemberId : '') || '')
        : String(part?.responsibleMemberId || after?.responsibleMemberId || '');
      return !assignedId || matchesOrderAssignee(assignedId, member);
    })
    .map(member => ({ id: String(member.id), role: String(member.role), name: String(member.name || member.memberId || member.id) }))
    .filter(member => member.id);
}

export function hasOrderEditPriceChange(before: any, after: any): boolean {
  const orderKeys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  for (const key of orderKeys) {
    if (PRICE_FIELD_KEYS.has(key) && JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key])) return true;
  }
  const oldItems: any[] = Array.isArray(before?.items) ? before.items : [];
  const newItems: any[] = Array.isArray(after?.items) ? after.items : [];
  return oldItems.some((oldItem, index) => {
    const newItem = oldItem?.id != null ? newItems.find(item => String(item?.id ?? '') === String(oldItem.id)) : newItems[index];
    return Boolean(newItem && Array.from(PRICE_FIELD_KEYS).some(key => JSON.stringify(oldItem?.[key]) !== JSON.stringify(newItem?.[key])));
  });
}
