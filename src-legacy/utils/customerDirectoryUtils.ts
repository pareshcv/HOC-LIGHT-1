export type CustomerNameFields = { shopName?: unknown; fullName?: unknown; id?: unknown };

const customerSortName = (customer: CustomerNameFields) =>
  String(customer.shopName || customer.fullName || customer.id || '').trim();

export function sortCustomersAZ<T extends CustomerNameFields>(customers: readonly T[]): T[] {
  return [...customers].sort((a, b) =>
    customerSortName(a).localeCompare(customerSortName(b), 'en-IN', { sensitivity: 'base', numeric: true }) ||
    String(a.fullName || '').localeCompare(String(b.fullName || ''), 'en-IN', { sensitivity: 'base', numeric: true }) ||
    String(a.id || '').localeCompare(String(b.id || ''), 'en-IN', { numeric: true })
  );
}
