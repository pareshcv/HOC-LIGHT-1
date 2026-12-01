import type { OrderRecord, OrderItem } from '../src/types';

export interface DirectOrderRecoveryTemplate {
  id: string;
  shopName: string;
  piRequired: boolean;
  incomplete: boolean;
  factoryInstructions?: string;
  items: Array<Pick<OrderItem, 'productName' | 'modelNumber' | 'itemType' | 'supplyType' | 'quantity' | 'unit' | 'quotedPrice'> & { recoveryPlaceholder?: boolean }>;
}

const RECOVERY_PLACEHOLDER_MODEL = 'RECOVERY-PENDING';

function recoveryPlaceholder(quantity: number, description = 'RECOVERY PLACEHOLDER — REPLACE BEFORE PROCESSING'): Pick<OrderItem, 'productName' | 'modelNumber' | 'itemType' | 'supplyType' | 'quantity' | 'unit' | 'quotedPrice'> & { recoveryPlaceholder: true } {
  return {
    productName: description,
    modelNumber: RECOVERY_PLACEHOLDER_MODEL,
    itemType: 'Other',
    supplyType: 'Other',
    quantity,
    unit: 'Pcs',
    quotedPrice: '0',
    recoveryPlaceholder: true
  };
}

export const DIRECT_ORDER_RECOVERY_TEMPLATES: readonly DirectOrderRecoveryTemplate[] = [
  {
    id: 'OD1052011226_437',
    shopName: 'LIME LIGHT-BARDOLI',
    piRequired: false,
    incomplete: true,
    items: [recoveryPlaceholder(87)]
  },
  {
    id: 'OD1131011226_438',
    shopName: 'LIME LIGHT-BARDOLI',
    piRequired: false,
    incomplete: true,
    items: [recoveryPlaceholder(87)]
  },
  {
    id: 'OD1145011226_439',
    shopName: 'Vespa lighting',
    piRequired: false,
    incomplete: true,
    factoryInstructions: 'SMALL size',
    items: [{
      productName: '13-18W 300MA IP Driver',
      modelNumber: '13-18W 300MA IP Driver',
      itemType: 'Driver',
      supplyType: 'Driver',
      quantity: 20,
      unit: 'Pcs',
      quotedPrice: '95'
    }, recoveryPlaceholder(30, 'RECOVERY PLACEHOLDER — REPLACE MISSING 30 PCS')]
  },
  {
    id: 'OD1157011226_440',
    shopName: 'SHREE LIGHT HOUSE-ADAJAN',
    piRequired: true,
    incomplete: true,
    items: [recoveryPlaceholder(2283)]
  },
  {
    id: 'OD1231011226_441',
    shopName: 'ANANT LIGHTS',
    piRequired: false,
    incomplete: true,
    items: [
      {
        productName: '221 3W CP',
        modelNumber: '221 3W CP',
        itemType: 'Housing',
        supplyType: 'Housing',
        quantity: 500,
        unit: 'Pcs',
        quotedPrice: '41'
      },
      {
        productName: '221 3W M.BK',
        modelNumber: '221 3W M.BK',
        itemType: 'Housing',
        supplyType: 'Housing',
        quantity: 500,
        unit: 'Pcs',
        quotedPrice: '39'
      },
      {
        productName: '3W COB\\DOB BOX',
        modelNumber: '3W COB\\DOB BOX',
        itemType: 'Other',
        supplyType: 'Other',
        quantity: 1,
        unit: 'Pcs',
        quotedPrice: '2.25'
      }
    ]
  },
  {
    id: 'OD1310011226_442',
    shopName: 'NISCO LIGHTING UP LIVES',
    piRequired: true,
    incomplete: true,
    items: [recoveryPlaceholder(60)]
  }
] as const;

function normalizedText(value: unknown): string {
  return String(value || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

export interface DirectOrderRecoveryContext {
  notifications: any[];
  salesReps: any[];
  customers: any[];
  now?: Date;
}

export function buildDirectOrderRecoveryDraft(
  orderId: string,
  context: DirectOrderRecoveryContext
): OrderRecord {
  const template = DIRECT_ORDER_RECOVERY_TEMPLATES.find(entry => entry.id === String(orderId || '').trim());
  if (!template) throw new Error('This order ID is not in the approved direct-order recovery set.');

  const related = (Array.isArray(context.notifications) ? context.notifications : [])
    .filter(row => String(row?.masterOrderId || row?.orderId || '') === template.id);
  const shopNotice = related.find(row =>
    String(row?.type || '').toLowerCase() === 'order' &&
    normalizedText(row?.customerShopName || row?.shopName) === normalizedText(template.shopName)
  );
  const salesRepNotice = related.find(row =>
    String(row?.recipientRole || '').toUpperCase() === 'SALES_REPRESENTATIVE'
  );
  const workflowNotice = related.find(row =>
    ['factory', 'pi'].includes(String(row?.type || '').toLowerCase())
  );
  if (!shopNotice || !salesRepNotice || !workflowNotice) {
    throw new Error(`Required notification metadata is missing for ${template.id}.`);
  }
  if ((String(workflowNotice.type).toLowerCase() === 'pi') !== template.piRequired) {
    throw new Error(`The PI/Factory notification does not match the approved recovery data for ${template.id}.`);
  }

  const repNoticeId = String(salesRepNotice.recipientId || salesRepNotice.recipient_id || '').trim();
  const rep = (Array.isArray(context.salesReps) ? context.salesReps : []).find(candidate =>
    String(candidate?.id || '').trim() === repNoticeId ||
    String(candidate?.mobile || '').trim() === repNoticeId
  );
  if (!rep) throw new Error(`The assigned Sales Representative could not be resolved for ${template.id}.`);

  const partyName = String(shopNotice.customerShopName || shopNotice.shopName || template.shopName).trim();
  const customer = (Array.isArray(context.customers) ? context.customers : []).find(candidate =>
    normalizedText(candidate?.shopName || candidate?.fullName || candidate?.name) === normalizedText(partyName)
  );
  if (!customer) throw new Error(`The existing customer account could not be resolved for ${template.id}.`);
  const createdAt = String(workflowNotice.createdAt || shopNotice.createdAt || context.now?.toISOString() || new Date().toISOString());
  const createdDate = new Date(createdAt);
  const indianDate = createdDate.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' });
  const indianTime = createdDate.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  const items = template.items.map((item, index) => ({
    ...item,
    name: item.productName,
    itemName: item.productName,
    id: `${template.id}_recovery_line_${index + 1}`,
    variant: item.itemType || 'Unspecified',
    status: 'active' as const,
    isCustom: false,
    isRejected: false
  }));
  const totalQty = items.reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0), 0);
  const piRequired = template.piRequired;
  const contactName = String(shopNotice.customerName || partyName).trim();

  return {
    id: template.id,
    masterOrderId: template.id,
    version: 1,
    customerId: String(customer?.id || `recovered-${template.id}`),
    customerName: contactName,
    customerShopName: partyName,
    shopName: partyName,
    customerMobile: String(customer?.mobile || ''),
    customerCity: String(customer?.city || ''),
    customerAddress: String(customer?.address || ''),
    salesRepId: String(rep.id),
    salesRepName: String(rep.name || rep.fullName || rep.id),
    salesRepMobile: String(rep.mobile || ''),
    referenceId: String(rep.mobile || ''),
    items,
    totalQuantity: totalQty ? `${totalQty} Units` : '0 Units',
    totalOrderedQty: totalQty,
    totalDeliverableQty: totalQty,
    acceptedQuantity: totalQty,
    readyStockQty: 0,
    toManufactureQty: totalQty,
    orderStatus: 'pending',
    date: indianDate,
    time: indianTime,
    createdAt,
    updatedAt: createdAt,
    piRequired,
    piStatus: piRequired ? 'PI_PENDING' : 'PI_NOT_REQUIRED',
    factoryStage: piRequired ? 'new_order' : 'order_confirmed',
    factoryInstructions: template.factoryInstructions,
    notes: template.incomplete
      ? 'Recovery placeholder: add order item details before routing or processing this order.'
      : undefined,
    recoveryIncomplete: template.incomplete,
    recoveryIncompleteAt: template.incomplete ? createdAt : undefined,
    orderEntrySource: 'DIRECT_FACTORY',
    orderEntryAt: createdAt,
    billingStatus: 'NOT_TRIGGERED',
    approvalPendingStatus: 'NONE',
    deliveryTimeline: 4,
    dueDate: new Date(new Date(createdAt).getTime() + 4 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    emergencyProduction: false,
    orderAuditTrail: [],
    stockJvRecords: [],
    holdHistory: []
  } as OrderRecord;
}

export function isRecoveryOrderMutationBlocked(order: any, method: string, path: string): boolean {
  if (!order?.recoveryIncomplete) return false;
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(method || '').toUpperCase())) return false;
  const normalizedPath = String(path || '').split('?')[0].replace(/\/+$/, '');
  if (normalizedPath.endsWith('/edit-pre-factory')) return false;
  return true;
}
