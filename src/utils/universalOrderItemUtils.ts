export interface UniversalOrderItem {
  modelNumber: string;
  wattage?: string;
  shape?: string;
  bodyColor?: string;
  reflectorColor?: string;
  cct?: string;
  driverType?: string;
  quantity: number | string;
  unit: string;
}

/**
 * Normalizes units to standard uppercase short forms:
 * PCS, MTR, FT, KG, GM, SET, BOX
 */
export function normalizeShortUnit(unit?: string): string {
  if (!unit) return 'PCS';
  const u = unit.trim().toLowerCase();
  if (u === 'piece' || u === 'pieces' || u === 'pc' || u === 'pcs') return 'PCS';
  if (u === 'meter' || u === 'meters' || u === 'mtr' || u === 'mtrs' || u === 'm') return 'MTR';
  if (u === 'foot' || u === 'feet' || u === 'ft') return 'FT';
  if (u === 'kilogram' || u === 'kilograms' || u === 'kg' || u === 'kgs') return 'KG';
  if (u === 'gram' || u === 'grams' || u === 'gm' || u === 'gms') return 'GM';
  if (u === 'set' || u === 'sets') return 'SET';
  if (u === 'box' || u === 'boxes') return 'BOX';
  return unit.trim().toUpperCase();
}

/**
 * Combines quantity and unit without spacing, e.g. 100PCS, 500MTR
 */
export function formatQuantityUnit(qty: number | string, unit?: string): string {
  const cleanQty = !isNaN(Number(qty)) && qty !== '' && qty !== undefined ? qty : '1';
  const cleanUnit = normalizeShortUnit(unit);
  return `${cleanQty}${cleanUnit}`;
}

/**
 * Parses any legacy item record or structured item into UniversalOrderItem format.
 */
export function parseToUniversalItem(item: any): UniversalOrderItem {
  if (!item) {
    return {
      modelNumber: '',
      quantity: 1,
      unit: 'PCS'
    };
  }

  // If already structured with individual universal fields
  const modelNumber = (item.modelNumber || item.model || '').trim();
  const wattage = (item.wattage || '').trim();
  const shape = (item.shape || '').trim();
  const bodyColor = (item.bodyColor || '').trim();
  const reflectorColor = (item.reflectorColor || '').trim();
  const cct = (item.cct || item.ledColor || '').trim();
  const driverType = (item.driverType || '').trim();
  const quantity = item.quantity !== undefined ? item.quantity : (item.orderedQuantity || 1);
  const unit = normalizeShortUnit(item.unit);

  // If fields are empty, attempt parsing from variant, description, or productName string for backward compatibility
  let parsedWatt = wattage;
  let parsedShape = shape;
  let parsedBody = bodyColor;
  let parsedReflector = reflectorColor;
  let parsedCct = cct;
  let parsedDriver = driverType;

  const rawText = [item.productName, item.name, item.variant, item.description, item.notes].filter(Boolean).join(' ');

  if (rawText && (!parsedWatt || !parsedBody)) {
    // Basic smart regex heuristics if specific fields aren't populated
    const wMatch = rawText.match(/(\d+)\s*(?:W|Watt|watt)/i);
    if (wMatch && !parsedWatt) parsedWatt = `${wMatch[1]}W`;

    const shapesList = ['Square', 'Round', 'Rectangle', 'Panel', 'Linear', 'Cylinder'];
    if (!parsedShape) {
      for (const s of shapesList) {
        if (new RegExp(`\\b${s}\\b`, 'i').test(rawText)) {
          parsedShape = s;
          break;
        }
      }
    }

    const driversList = ['HPF', 'LPF', 'Philips', 'BAG', 'Osram', 'Non-Isolated', 'Isolated'];
    if (!parsedDriver) {
      for (const d of driversList) {
        if (new RegExp(`\\b${d}\\b`, 'i').test(rawText)) {
          parsedDriver = d;
          break;
        }
      }
    }

    const cctList = ['3K', '4K', '5K', '6K', '3-in-1', 'RGB'];
    if (!parsedCct) {
      for (const c of cctList) {
        if (new RegExp(`\\b${c}\\b`, 'i').test(rawText)) {
          parsedCct = c;
          break;
        }
      }
    }
  }

  return {
    modelNumber: modelNumber || (rawText ? rawText.split(' ')[0] : 'ITEM'),
    wattage: parsedWatt || undefined,
    shape: parsedShape || undefined,
    bodyColor: parsedBody || undefined,
    reflectorColor: parsedReflector || undefined,
    cct: parsedCct || undefined,
    driverType: parsedDriver || undefined,
    quantity,
    unit
  };
}

/**
 * Formats an order/inquiry item into the universal single-space separated string.
 * Omits any missing or blank attributes completely without leaving extra spaces.
 * Sequence: Model Watt Shape BodyColor ReflectorColor CCT DriverType QuantityUnit
 */
export function formatUniversalItemLine(item: any, options?: { includeQuantity?: boolean }): string {
  const u = parseToUniversalItem(item);
  const parts: (string | undefined | null)[] = [
    u.modelNumber,
    u.wattage,
    u.shape,
    u.bodyColor,
    u.reflectorColor,
    u.cct,
    u.driverType
  ];

  if (options?.includeQuantity !== false && u.quantity !== undefined && u.quantity !== null) {
    parts.push(formatQuantityUnit(u.quantity, u.unit));
  }

  // Filter out any undefined, null, or empty string attributes, then join with a single space
  return parts.filter(p => p !== undefined && p !== null && String(p).trim() !== '').join(' ');
}
