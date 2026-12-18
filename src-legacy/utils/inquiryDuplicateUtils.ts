const normalize = (value: unknown): string =>
  String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

const mobileOf = (record: any): string =>
  String(record?.customerMobile || record?.customerPhone || record?.phone || '').replace(/\D/g, '').slice(-10);

const customerIdOf = (record: any): string => String(record?.customerId || '').trim();

const itemSignature = (record: any): string => {
  const rows = Array.isArray(record?.items) && record.items.length ? record.items : [record];
  const signatures = rows.map((row: any) => [
    row?.supplyType || row?.itemType,
    row?.modelNumber || row?.productModel || row?.model,
    row?.productName || row?.description || row?.itemName,
    row?.variant,
    row?.wattage,
    row?.quantity ?? record?.quantity,
    row?.unit
  ].map(normalize));
  if (!signatures.some(parts => parts.some(Boolean))) return '';
  return signatures.map(parts => parts.join('|')).sort().join('||');
};

/** Exact same customer and item details created within a day count as a duplicate inquiry. */
export function hasDuplicateInquiryRecord(records: any[], target: any): boolean {
  if (!target) return false;
  const targetCustomerId = customerIdOf(target);
  const targetMobile = mobileOf(target);
  const targetSignature = itemSignature(target);
  if ((!targetCustomerId && !targetMobile) || !targetSignature) return false;
  const targetTime = new Date(target.createdAt || target.timestamp || target.date || 0).getTime();

  return (records || []).some(other => {
    if (!other || String(other.id) === String(target.id)) return false;
    const sameCustomer = Boolean(
      (targetCustomerId && customerIdOf(other) === targetCustomerId) ||
      (targetMobile && mobileOf(other) === targetMobile)
    );
    if (!sameCustomer || itemSignature(other) !== targetSignature) return false;
    const otherTime = new Date(other.createdAt || other.timestamp || other.date || 0).getTime();
    return !targetTime || !otherTime || Math.abs(targetTime - otherTime) <= 24 * 60 * 60 * 1000;
  });
}
