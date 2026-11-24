export type ItemTaxPercentage = 0 | 5 | 12 | 18 | 28;

/** Accept only the tax rates supported by the item suggestion master. */
export function parseItemTaxPercentage(value: unknown): ItemTaxPercentage | null {
  const rate = Number(value);
  return rate === 0 || rate === 5 || rate === 12 || rate === 18 || rate === 28 ? rate as ItemTaxPercentage : null;
}

/**
 * Apply 5% only to empty packaging boxes for the specified lighting families.
 * Driver enclosures/dabbis and products merely containing COB/DOB remain 18%.
 */
export function getDefaultItemTaxPercentage(description: unknown): ItemTaxPercentage {
  const value = String(description ?? '').normalize('NFKC').toLocaleLowerCase('en');
  const isPackaging = /\b(?:empty\s+)?(?:box|boxes|carton|cartons)\b/.test(value) ||
    /\bpackaging\s+(?:box|boxes|carton|cartons)\b/.test(value) ||
    /\bempty\s+packaging\b/.test(value);
  const isMappedFamily = /\b(?:cob|dob|panel|downlight)\b/.test(value);
  const isDriverEnclosure = /\bdriver\b/.test(value) &&
    /\b(?:enclosure|dabbi|dabbis|box|boxes)\b/.test(value);
  return isPackaging && isMappedFamily && !isDriverEnclosure ? 5 : 18;
}
