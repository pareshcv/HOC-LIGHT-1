/** Shared matching for party names, contact details and printable addresses. */
export function normalizePartySearch(value: unknown): string {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

export function matchesPartySearch(query: unknown, ...values: unknown[]): boolean {
  const needle = normalizePartySearch(query);
  if (!needle) return true;
  const candidates = values.flatMap(value => Array.isArray(value) ? value : [value])
    .filter(value => value !== null && value !== undefined).map(normalizePartySearch);
  if (candidates.some(value => value.includes(needle))) return true;
  // A pasted Indian country code can precede a stored ten-digit mobile.
  return /^91\d{10}$/.test(needle) && candidates.some(value => value.includes(needle.slice(2)));
}

export function matchesCustomerSearch(query: unknown, customer: any): boolean {
  const addresses = Array.isArray(customer?.deliveryAddresses) ? customer.deliveryAddresses : [];
  return matchesPartySearch(query, customer?.id, customer?.shopName, customer?.fullName,
    customer?.customerName, customer?.customerShopName, customer?.companyName, customer?.contactPerson,
    customer?.contactPersonName, customer?.mobile, customer?.phone, customer?.email, customer?.username,
    customer?.gstNumber, customer?.referenceId, customer?.address, customer?.area, customer?.city,
    customer?.state, customer?.pincode,
    ...addresses.flatMap((address: any) => [address?.shopName, address?.contactPerson, address?.mobile,
      address?.address, address?.area, address?.city, address?.state, address?.pincode]));
}
