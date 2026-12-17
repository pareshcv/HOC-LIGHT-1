/** Resolve the party city by its linked customer ID without changing the order. */
export function withLinkedCustomerCity<T extends Record<string, any>>(order: T, customers: any[]): T {
  const id = String(order?.customerId || '').trim();
  const customer = id ? customers.find(row => String(row?.id || '').trim() === id) : undefined;
  const city = String(customer?.city || '').trim() || String(order?.customerCity || order?.city || '').trim();
  return city ? { ...order, customerCity: city } : order;
}
