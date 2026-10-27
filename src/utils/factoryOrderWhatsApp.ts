type FactoryOrderWhatsAppItem = {
  productName?: unknown;
  name?: unknown;
  description?: unknown;
  modelNumber?: unknown;
  supplyType?: unknown;
  itemType?: unknown;
  variant?: unknown;
  quantity?: unknown;
  unit?: unknown;
  quotedPrice?: unknown;
  status?: unknown;
  isRejected?: unknown;
};

type FactoryOrderWhatsAppDetails = {
  id?: unknown;
  masterOrderId?: unknown;
  customerName?: unknown;
  customerShopName?: unknown;
  shopName?: unknown;
  customerMobile?: unknown;
  mobile?: unknown;
  customerCity?: unknown;
  date?: unknown;
  time?: unknown;
  dueDate?: unknown;
  items?: FactoryOrderWhatsAppItem[];
};

function normalizeWhatsAppPhone(value: unknown): string {
  const digits = String(value ?? '').replace(/\\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return digits.length >= 8 && digits.length <= 15 ? digits : '';
}

/** Builds a WhatsApp click-to-chat URL with customer-facing factory order details. */
export function buildFactoryOrderWhatsAppUrl(order: FactoryOrderWhatsAppDetails, fallbackMobile?: unknown): string | null {
  const phone = [order.customerMobile, order.mobile, fallbackMobile]
    .map(normalizeWhatsAppPhone)
    .find(Boolean);
  if (!phone) return null;

  const orderId = String(order.masterOrderId || order.id || '').trim();
  const customerName = String(order.customerName || '').trim();
  const shopName = String(order.customerShopName || order.shopName || '').trim();
  const city = String(order.customerCity || '').trim();
  const items = Array.isArray(order.items) ? order.items : [];
  const itemLines = items.map((item, index) => {
    const name = String(item.productName || item.name || item.description || item.modelNumber || 'Custom item').trim();
    const type = String(item.supplyType || item.itemType || item.variant || '').trim();
    const rawQuantity = Number(item.quantity);
    const quantity = Number.isFinite(rawQuantity) && rawQuantity > 0 ? rawQuantity : 1;
    const unit = String(item.unit || 'PCS').trim();
    const quotedPrice = String(item.quotedPrice ?? '').trim();
    const rejected = item.isRejected || String(item.status || '').toLowerCase() === 'rejected';
    return `${index + 1}. ${name}${type ? ` (${type})` : ''} — ${quantity} ${unit}${quotedPrice ? ` — ₹${quotedPrice}` : ''}${rejected ? ' (Rejected)' : ''}`;
  });

  const message = [
    customerName ? `Hello ${customerName},` : 'Hello,',
    'Here are the details of your HOC Lighting factory order:',
    orderId ? `Order ID: #${orderId}` : '',
    shopName ? `Shop: ${shopName}` : '',
    city ? `City: ${city}` : '',
    order.date ? `Placed: ${String(order.date)}${order.time ? ` ${String(order.time)}` : ''}` : '',
    'Items:',
    ...(itemLines.length ? itemLines : ['Order items are being confirmed.']),
    order.dueDate ? `Expected delivery date: ${String(order.dueDate)}` : ''
  ].filter(Boolean).join('\\n');

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
