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

/** Builds the order details that can be shared through the device's native share sheet. */
export function buildFactoryOrderWhatsAppMessage(order: FactoryOrderWhatsAppDetails): string {
  const orderId = String(order.id || 'Created');
  const targetShop = String(order.customerShopName || order.shopName || 'Trade Client');
  const targetName = String(order.customerName || targetShop);
  const orderItems = Array.isArray(order.items) ? order.items : [];
  const shareInstructions = String(order.shareInstructions || '').trim();
  return [
    `Direct Factory Order #${orderId}`,
    `Shop: ${targetShop}`,
    `Contact: ${targetName}`,
    ...orderItems.map(item => `${item.supplyType}: ${item.productName} — ${item.quantity} ${item.unit}${item.quotedPrice ? ` — ₹${item.quotedPrice}` : ''}`),
    shareInstructions ? `Instructions: ${shareInstructions}` : ''
  ].filter(Boolean).join('\n');
}

/** Builds a WhatsApp deep link for callers that explicitly need direct WhatsApp navigation. */
export function buildFactoryOrderWhatsAppUrl(order: FactoryOrderWhatsAppDetails, fallbackMobile?: unknown): string | null {
  const rawMobile = order.customerMobile || order.mobile || fallbackMobile || '';
  const cleanDigits = String(rawMobile).replace(/\D/g, '');
  if (!cleanDigits) return null;
  const whatsappNumber = cleanDigits.length > 10 ? cleanDigits : `91${cleanDigits}`;

  const message = buildFactoryOrderWhatsAppMessage(order);

  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
}

/** Builds a platform link that hands order details to WhatsApp or WhatsApp Business. */
export function buildFactoryOrderWhatsAppLaunchUrl(message: string, userAgent: string): string {
  const encodedMessage = encodeURIComponent(message);

  if (/Android/i.test(userAgent)) {
    const appStoreFallback = encodeURIComponent('https://play.google.com/store/search?q=WhatsApp&c=apps');
    const whatsappFallback = encodeURIComponent(
      `intent://send?text=${encodedMessage}#Intent;scheme=whatsapp;action=android.intent.action.VIEW;package=com.whatsapp;S.browser_fallback_url=${appStoreFallback};end`
    );
    return `intent://send?text=${encodedMessage}#Intent;scheme=whatsapp;action=android.intent.action.VIEW;package=com.whatsapp.w4b;S.browser_fallback_url=${whatsappFallback};end`;
  }

  return `whatsapp://send?text=${encodedMessage}`;
}
