type FactoryOrderWhatsAppItem = {
  productName?: unknown;
  supplyType?: unknown;
  quantity?: unknown;
  unit?: unknown;
  quotedPrice?: unknown;
};

type FactoryOrderWhatsAppDetails = {
  id?: unknown;
  customerName?: unknown;
  customerShopName?: unknown;
  shopName?: unknown;
  customerMobile?: unknown;
  mobile?: unknown;
  shareInstructions?: unknown;
  items?: FactoryOrderWhatsAppItem[];
};

/** Builds the same WhatsApp text and phone target used by the direct order form. */
export function buildFactoryOrderWhatsAppUrl(order: FactoryOrderWhatsAppDetails, fallbackMobile?: unknown): string | null {
  const rawMobile = order.customerMobile || order.mobile || fallbackMobile || '';
  const cleanDigits = String(rawMobile).replace(/\D/g, '');
  if (!cleanDigits) return null;
  const whatsappNumber = cleanDigits.length > 10 ? cleanDigits : `91${cleanDigits}`;

  const orderId = String(order.id || 'Created');
  const targetShop = String(order.customerShopName || order.shopName || 'Trade Client');
  const targetName = String(order.customerName || targetShop);
  const orderItems = Array.isArray(order.items) ? order.items : [];
  const shareInstructions = String(order.shareInstructions || '').trim();
  const message = [
    `Direct Factory Order #${orderId}`,
    `Shop: ${targetShop}`,
    `Contact: ${targetName}`,
    ...orderItems.map(item => `${item.supplyType}: ${item.productName} — ${item.quantity} ${item.unit}${item.quotedPrice ? ` — ₹${item.quotedPrice}` : ''}`),
    shareInstructions ? `Instructions: ${shareInstructions}` : ''
  ].filter(Boolean).join('\n');

  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
}
