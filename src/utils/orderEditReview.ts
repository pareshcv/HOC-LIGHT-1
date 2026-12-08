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
export function getOrderEditReviewRecipients(members: any[], before: any, after: any): Array<{ id: string; role: string; name: string }> {
  const division = String(after?.factoryDivision || before?.factoryDivision || after?.division || '').toUpperCase();
  const source = String(after?.orderSource || before?.orderSource || '').toUpperCase();
  const stage = String(after?.factoryStage || before?.factoryStage || '').toLowerCase();
  const materialStatus = String(after?.materialStatus || before?.materialStatus || '').toUpperCase();
  const relatedRoles = new Set<string>(['FACTORY_MANAGER']); // Factory Head is canonicalized to FACTORY_MANAGER.
  const productionOrder = division === 'PRODUCTION_LINE' || ['PRODUCTION', 'PRODUCTION_LINE'].includes(source);
  const storeOrder = division === 'RAW_MATERIAL' || source === 'DIRECT_SKD' ||
    ['material_requested', 'material_issued'].includes(stage) ||
    ['REQUESTED', 'PARTIAL_ISSUED', 'PARTIALLY_ISSUED', 'FULL_ISSUED', 'ISSUED'].includes(materialStatus);
  if (productionOrder) relatedRoles.add('PRODUCTION_TEAM');
  if (storeOrder) relatedRoles.add('STORE_KEEPER_WAREHOUSE');
  if (isAccountingRelated(before) || isAccountingRelated(after)) relatedRoles.add('ACCOUNTING');

  return (Array.isArray(members) ? members : [])
    .filter(member => member && String(member.status || '').trim().toLowerCase() !== 'inactive' && relatedRoles.has(normalizedRole(member)))
    .filter(member => {
      const role = normalizedRole(member);
      if (role === 'FACTORY_MANAGER' || role === 'ACCOUNTING') return true;
      const assignedId = role === 'STORE_KEEPER_WAREHOUSE'
        ? String(after?.materialStoreKeeperId || (division === 'RAW_MATERIAL' ? after?.responsibleMemberId : '') || '')
        : String(after?.responsibleMemberId || '');
      return !assignedId || String(member.id) === assignedId;
    })
    .map(member => ({ id: String(member.id), role: String(member.role), name: String(member.name || member.memberId || member.id) }))
    .filter(member => member.id);
}
