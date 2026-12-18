type OrderPartyFields = {
  customerShopName?: unknown;
  shopName?: unknown;
  companyName?: unknown;
  customerName?: unknown;
  fullName?: unknown;
  masterOrderId?: unknown;
  id?: unknown;
};

const PLACEHOLDER_PARTY_NAMES = new Set([
  'customer',
  'direct customer',
  'trade client',
  'direct factory order client',
  'direct enterprise client',
  'direct client',
  'walk-in client',
  'walk-in customer',
  'undefined',
  'null'
]);

function cleanOrderName(value: unknown): string {
  const name = String(value ?? '').trim();
  return name && !PLACEHOLDER_PARTY_NAMES.has(name.toLowerCase()) ? name : '';
}

export function getOrderPartyDisplayName(order: OrderPartyFields, fallback = 'Walk-in Customer'): string {
  const partyName = [order.customerShopName, order.shopName, order.companyName]
    .map(cleanOrderName)
    .find(Boolean);
  if (partyName) return partyName;

  return [order.customerName, order.fullName].map(cleanOrderName).find(Boolean) || fallback;
}

export function formatOrderReceivedSubtitle(order: OrderPartyFields): string {
  const orderId = cleanOrderName(order.masterOrderId) || cleanOrderName(order.id) || 'Pending ID';
  return `Order #${orderId} · ${getOrderPartyDisplayName(order)}`;
}
