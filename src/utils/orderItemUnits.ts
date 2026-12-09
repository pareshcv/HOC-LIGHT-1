import { DEFAULT_UNITS, normalizeShortUnit, tryNormalizeSupplyType } from './universalOrderItemUtils';

export { DEFAULT_UNITS, DEFAULT_UNITS as ORDER_UNITS };

export function normalizeOrderUnit(value: unknown, fallback = 'Pcs'): string {
  const normalized = normalizeShortUnit(String(value ?? '').trim());
  return DEFAULT_UNITS.includes(normalized) ? normalized : fallback;
}

export function getDefaultOrderUnit(supplyTypeValue: unknown, descriptionValue: unknown): string {
  const supplyType = tryNormalizeSupplyType(supplyTypeValue);
  const description = String(descriptionValue ?? '').normalize('NFKC').toLocaleLowerCase('en');

  if (supplyType === 'Strip') return 'Mtr';
  if (supplyType !== 'Extra Item') return 'Pcs';

  if (/profile/.test(description) || /heat\s*sink\s*sleeve|sleeve/.test(description)) return 'Mtr';
  if (/solder\s*wire/.test(description)) return 'Gms';
  if (/heat\s*sink|thermal\s*paste/.test(description)) return 'Kgs';

  return 'Pcs';
}

