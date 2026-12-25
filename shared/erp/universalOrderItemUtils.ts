export const ORDER_SUPPLY_TYPES = [
  'Housing',
  'Finish',
  'Strip',
  'SMPS',
  'Chip & PCB',
  'Driver',
  'Extra Item'
] as const;

export type OrderSupplyType = typeof ORDER_SUPPLY_TYPES[number] | (string & {});
export type SupplyType = OrderSupplyType | 'SKD';

export const SUPPLY_TYPES: SupplyType[] = [...ORDER_SUPPLY_TYPES, 'SKD'];

export type OrderItemSuggestionInputResolution = {
  prefixType: string | null;
  query: string;
};

/**
 * Removes only an explicitly delimited supply-type prefix, and only when it
 * agrees with the selected supply type. Plain "Finish ..." text can be a real
 * description in another category such as Driver.
 */
export function resolveOrderItemSuggestionInput(
  value: unknown,
  explicitSupplyType?: unknown
): OrderItemSuggestionInputResolution {
  const normalized = String(value ?? '').trim();
  const match = normalized.match(/^(chip\s*(?:&|and|_)\s*pcb|extra\s*item|finish(?:ed)?|housing|skd|strip|smps|driver)\s*[·•|:-]\s*/i);
  if (!match) return { prefixType: null, query: normalized };

  const prefixType = match[1];
  const explicitType = tryNormalizeSupplyType(explicitSupplyType);
  const parsedPrefixType = tryNormalizeSupplyType(prefixType);
  const mayStripPrefix = !explicitType || explicitType === parsedPrefixType;
  return {
    prefixType,
    query: mayStripPrefix
      ? normalized.slice(match[0].length).replace(/^[\s·•|:,-]+/, '')
      : normalized
  };
}

export const DEFAULT_UNITS = [
  'Pcs',
  'Mtr',
  'Ft',
  'Kgs',
  'Gms',
  'Set',
  'Box',
  'Pair'
];

/**
 * Strips every non-digit character so quantity fields strictly accept whole integers (0-9 only).
 */
export function sanitizeIntegerQuantityInput(raw: unknown): string {
  return String(raw ?? '').replace(/[^0-9]/g, '');
}

/**
 * Prevents typing decimals, signs, letters, or exponential notation in integer-only quantity inputs.
 */
export function blockNonIntegerQuantityKeys(event: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  preventDefault: () => void;
}): void {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.length === 1 && !/^[0-9]$/.test(event.key)) {
    event.preventDefault();
  }
}

/**
 * Returns the canonical unit options list, preserving any custom non-standard unit if present.
 */
export function getOrderUnitOptions(currentUnit?: string): string[] {
  const normalized = normalizeShortUnit(currentUnit);
  return DEFAULT_UNITS.includes(normalized) ? DEFAULT_UNITS : [...DEFAULT_UNITS, normalized];
}

/**
 * Normalizes standard aliases and explicit custom supply types.
 * Pass false when checking free text for a known supply type.
 */
export function tryNormalizeSupplyType(type?: unknown, allowCustom = true): SupplyType | null {
  if (!type) return null;
  const t = String(type)
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[_/]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!t) return null;
  if (t === 'skd' || t === 'complete skd' || /\bskd\b/.test(t)) return 'SKD';
  if (t === 'housing' || t === 'house' || t === 'housing only' || /\bhousing\b/.test(t)) return 'Housing';
  if (t === 'strip' || t === 'strips' || t === 'led strip' || t === 'led strips') return 'Strip';
  if (t === 'smps' || t === 'power supply') return 'SMPS';
  if (
    t === 'chip & pcb' ||
    t === 'chip and pcb' ||
    t === 'chip pcb' ||
    t === 'chip&pcb' ||
    t === 'chip' ||
    t === 'pcb'
  ) {
    return 'Chip & PCB';
  }
  if (t === 'driver' || t === 'drivers') return 'Driver';
  if (t === 'extra item' || t === 'extra items' || t === 'extra' || t === 'extras' || t === 'other item' || t === 'other items' || t === 'other' || t === 'others' || t === 'misc' || t === 'miscellaneous') return 'Extra Item';
  if (t === 'finish' || t === 'finished' || t === 'finishing' || t === 'complete' || t === 'full finish' || /\bfinish\b/.test(t)) {
    return 'Finish';
  }
  if (allowCustom && /^[\p{L}\p{N}][\p{L}\p{N} &-]{1,63}$/u.test(t)) return t.replace(/\b\p{L}/gu, letter => letter.toUpperCase()) as SupplyType;
  return null;
}

/**
 * Normalizes any supply type to one of the 7 divisions or legacy 'SKD' (defaults to 'Finish').
 */
export function normalizeSupplyType(type?: string): SupplyType {
  return tryNormalizeSupplyType(type) || 'Finish';
}

/**
 * Returns a clean CSS data-attribute token for supply type badges.
 */
export function getSupplyTypeBadgeKey(type?: unknown): string {
  const normalized = tryNormalizeSupplyType(type) || 'Finish';
  switch (normalized) {
    case 'Housing':
      return 'housing';
    case 'Finish':
      return 'finish';
    case 'Strip':
      return 'strip';
    case 'SMPS':
      return 'smps';
    case 'Chip & PCB':
      return 'chip-pcb';
    case 'Driver':
      return 'driver';
    case 'Extra Item':
      return 'extra-item';
    case 'SKD':
      // Legacy SKD orders now share the Strip badge; SKD is no longer a separate category.
      return 'strip';
  }
}

/**
 * Production Line assembles every Finish supply item and only Driver items whose
 * specification explicitly says Finish. Other supply types are issued as ready-made
 * material and must not be counted as manufacturing output.
 */
export function isProductionLineManufacturedItem(item: any): boolean {
  const supplyType = [
    item?.supplyType,
    item?.supply_type,
    item?.supplyPrefix,
    item?.itemType,
    item?.orderType
  ].map(value => tryNormalizeSupplyType(value, false)).find(Boolean) || null;

  if (supplyType === 'Finish') return true;
  if (supplyType !== 'Driver') return false;

  const specification = [
    item?.modelNumber,
    item?.productName,
    item?.name,
    item?.variant,
    item?.orderLine,
    item?.description
  ].filter(Boolean).join(' ');
  return /\bfinish(?:ed)?\b/i.test(specification);
}

/**
 * Extracts the affected-piece count from a free-form finished-stock change note.
 * A count must be unambiguous and within the available ready quantity.
 */
export function parseFinishedStockChangeQuantity(description: unknown, maxReadyQty: number): number | null {
  const text = String(description || '').normalize('NFKC').replace(/,/g, '');
  if (!text.trim() || /^\s*-\s*\d+/.test(text) || /\b(?:qty|quantity|change(?:d)?)\s*[:=]?\s*-\s*\d+/i.test(text) || /\bnegative\s+\d+/i.test(text)) return null;

  const ratioMatch = text.match(/\b(\d+)\s*(?:\/|out\s+of)\s*\d+\b/i);
  const allMatch = text.match(/\ball\s+(\d+)\b/i);
  const changedPhraseMatch = text.match(/\b(\d+)\s*(?:(?:pcs?|pieces?|units?)\s*)?(?:changed|modified|converted|replaced|reworked)\b/i);
  const quantities = Array.from(text.matchAll(/\d+/g), match => ({
    value: Number(match[0]),
    index: match.index ?? 0
  })).filter(entry => Number.isSafeInteger(entry.value));

  if (quantities.length === 0) return null;
  const totalMatch = text.match(/\btotal\b[^.\n]{0,40}?(\d+)\s*(?:pcs?|pieces?|units?)?\b/i);
  const explicitPieceCounts = Array.from(
    text.matchAll(/\b(\d+)\s*(?:(?:ready|finished|affected|changed|requiring)\s+){0,2}(?:pcs?|pieces?|units?)\b/gi),
    match => ({ value: Number(match[1]), index: match.index ?? 0 })
  ).filter(entry => Number.isSafeInteger(entry.value));
  const actions = Array.from(text.matchAll(/\b(?:change(?:d)?|convert(?:ed)?|replace(?:d)?|rework(?:ed)?|modify(?:ed)?)\b/gi), match => match.index ?? 0);
  const actionCounts = new Map<number, number>();
  for (const actionIndex of actions) {
    const nearest = explicitPieceCounts
      .map(entry => ({ ...entry, distance: Math.abs(entry.index - actionIndex) }))
      .filter(entry => entry.distance <= 64)
      .sort((left, right) => left.distance - right.distance)[0];
    if (nearest) actionCounts.set(nearest.index, nearest.value);
  }

  let affected: number | null = ratioMatch
    ? Number(ratioMatch[1])
    : allMatch
      ? Number(allMatch[1])
      : changedPhraseMatch
        ? Number(changedPhraseMatch[1])
        : null;
  if (affected === null && actionCounts.size === 1) {
    affected = Array.from(actionCounts.values())[0];
  } else if (affected === null && actionCounts.size > 1) {
    return null;
  } else if (affected === null && totalMatch) {
    affected = Number(totalMatch[1]);
  } else if (affected === null && explicitPieceCounts.length === 1) {
    affected = explicitPieceCounts[0].value;
  } else if (affected === null && explicitPieceCounts.length > 1) {
    return null;
  } else if (affected === null && quantities.length === 1) {
    affected = quantities[0].value;
  }

  if (affected === null || !Number.isSafeInteger(affected) || affected <= 0 || affected > maxReadyQty) return null;
  return affected;
}

/**
 * Removes an explicit leading supply-type prefix (e.g. "Finish · ", "Chip & PCB · ",
 * "Strip · ", or duplicated "Strip STRIP ...") while keeping real item names like
 * "STRIP ECO 12V..." or "SMPS 12V 3 amp 36W" intact.
 */
export function stripSupplyTypePrefix(value: unknown): string {
  let text = String(value || '').trim();
  if (!text) return '';
  // Explicit delimiter-separated prefixes for any division
  text = text.replace(
    /^(?:Complete\s+|Full\s+)?(?:Chip\s*(?:&|and|_)\s*PCB|Extra\s*Item|Extra|Housing(?:\s+Only)?|Finish(?:ed)?|Complete|SKD|Strip|SMPS|Driver)\s*[·•|:-]\s*/i,
    ''
  ).trim();
  // Duplicated prefix for Strip / SMPS (e.g. "Strip STRIP ECO..." -> "STRIP ECO...")
  text = text.replace(/^Strip\s+(?=STRIP\b)/i, '').trim();
  text = text.replace(/^SMPS\s+(?=SMPS\b)/i, '').trim();
  // Space-separated prefixes for non-product-leading divisions
  text = text.replace(
    /^(?:Complete\s+|Full\s+)?(?:Chip\s*(?:&|and|_)\s*PCB|Extra\s*Item|Housing(?:\s+Only)?|Finish(?:ed)?|Complete|SKD)\s+/i,
    ''
  ).trim();
  return text;
}

/**
 * Removes a leading supply type only when it matches the item's actual type.
 * A different leading word such as "Finish" may be part of the product name.
 */
export function stripMatchingSupplyTypePrefix(value: unknown, expectedSupplyType?: unknown): string {
  const text = String(value ?? '').trim();
  if (!text) return '';
  const expected = tryNormalizeSupplyType(expectedSupplyType, false);
  if (!expected) return text;

  const match = text.match(/^(?:complete\s+|full\s+)?(chip\s*(?:&|and|_)\s*pcb|extra\s*item|extra|housing(?:\s+only)?|finish(?:ed)?|complete|skd|strip|smps|driver)\s*(?:[·•|:-]\s*|\s+)/i);
  if (!match || tryNormalizeSupplyType(match[1], false) !== expected) return text;
  return text.slice(match[0].length).trim();
}

export interface UniversalOrderItem {
  seq?: number;
  supplyType?: SupplyType | string;
  isCustom?: boolean;
  modelNumber?: string;
  customName?: string;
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
 * Normalizes units to canonical Title-Case short codes:
 * Pcs, Mtr, Ft, Kgs, Gms, Set, Box, Pair
 */
export function normalizeShortUnit(unit?: string): string {
  if (!unit) return 'Pcs';
  const u = unit.trim().toLowerCase();
  if (!u || u === 'piece' || u === 'pieces' || u === 'pc' || u === 'pcs') return 'Pcs';
  if (u === 'meter' || u === 'meters' || u === 'mtr' || u === 'mtrs' || u === 'm') return 'Mtr';
  if (u === 'foot' || u === 'feet' || u === 'ft') return 'Ft';
  if (u === 'kilogram' || u === 'kilograms' || u === 'kg' || u === 'kgs') return 'Kgs';
  if (u === 'gram' || u === 'grams' || u === 'gm' || u === 'gms') return 'Gms';
  if (u === 'set' || u === 'sets') return 'Set';
  if (u === 'box' || u === 'boxes') return 'Box';
  if (u === 'pair' || u === 'pairs' || u === 'pr') return 'Pair';
  const trimmed = unit.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

/**
 * Formats a quantity and unit. Existing callers keep the compact form by default;
 * table cells can request a separator for easier reading.
 */
export function formatQuantityUnit(qty: number | string, unit?: string, separator = ''): string {
  const cleanQty = !isNaN(Number(qty)) && qty !== '' && qty !== undefined ? qty : '1';
  const cleanUnit = normalizeShortUnit(unit);
  return cleanUnit ? `${cleanQty}${separator}${cleanUnit}` : String(cleanQty);
}

/**
 * Helper to clean a single attribute token (stripping redundant labels like "Body", "Reflector", slashes)
 */
function cleanAttr(val?: string, stripWord?: string): string | undefined {
  if (!val) return undefined;
  let str = val.trim();
  // If multiple slash/comma separated options, take first
  if (str.includes('/') || str.includes(',')) {
    str = str.split(/[\/,]/)[0].trim();
  }
  if (stripWord) {
    str = str.replace(new RegExp(`\b${stripWord}\b`, 'gi'), '').trim();
  }
  // Strip Housing notices
  str = str.replace(/Housing Only\s*\(Without LED\/Driver\)/gi, '')
           .replace(/\(Without LED\/Driver\)/gi, '')
           .replace(/Without LED\/Driver/gi, '')
           .trim();
  return str || undefined;
}

/**
 * Parses any legacy item record or structured item into UniversalOrderItem format.
 */
export function parseToUniversalItem(item: any): UniversalOrderItem {
  if (!item) {
    return {
      supplyType: 'Finish',
      modelNumber: '',
      quantity: 1,
      unit: 'PCS'
    };
  }

  // Determine supply type with robust contextual detection across all 7 divisions + legacy SKD
  let rawSupply: string | undefined =
    tryNormalizeSupplyType(item.supplyType) ||
    tryNormalizeSupplyType(item.supply_type) ||
    tryNormalizeSupplyType(item.supplyPrefix) ||
    tryNormalizeSupplyType(item.itemType) ||
    (item.supplyMode === 'skd' ? 'SKD' : item.supplyMode === 'housing' ? 'Housing' : (item.supplyMode === 'finished' || item.supplyMode === 'finish' ? 'Finish' : undefined)) ||
    tryNormalizeSupplyType(item.orderType) ||
    undefined;

  if (!rawSupply) {
    const modelSupply = tryNormalizeSupplyType(item.modelNumber, false);
    if (modelSupply) {
      rawSupply = modelSupply;
    } else {
      // Check explicit prefixed variant or contextual strings
      const leadingVariant = String(item.variant || item.orderLine || '').trim();
      const leadingMatch = leadingVariant.match(/^(Chip\s*(?:&|and|_)\s*PCB|Extra\s*Item|Extra|Housing|Finish(?:ed)?|SKD|Strip|SMPS|Driver)\s*[·•|:-]/i);
      if (leadingMatch) {
        rawSupply = tryNormalizeSupplyType(leadingMatch[1]) || 'Finish';
      } else {
        const textToCheck = [item.variant, item.description, item.productName, item.name, item.selectedVariant, item.configSummary].filter(Boolean).join(' ');
        if (/\b(?:Housing)\b/i.test(textToCheck)) {
          rawSupply = 'Housing';
        } else if (/\b(?:SKD)\b/i.test(textToCheck)) {
          rawSupply = 'SKD';
        } else {
          rawSupply = 'Finish';
        }
      }
    }
  }

  const supplyType = normalizeSupplyType(rawSupply);

  // Check if item is Custom / Non-Catalog
  const isCustom = Boolean(
    item.isCustom || 
    item.isCustomItem ||
    item.categoryId === 'custom-factory-order' ||
    item.categoryName?.toLowerCase().includes('custom') ||
    item.modelNumber === 'Custom' ||
    Boolean(tryNormalizeSupplyType(item.modelNumber, false)) ||
    // Legacy direct-order records used this sentinel as modelNumber even though
    // the actual model/specification is stored in productName/description.
    item.modelNumber?.toUpperCase() === 'HOC-DIRECT' ||
    item.modelNumber?.toUpperCase().startsWith('CUSTOM-') ||
    item.productModel?.toUpperCase().startsWith('CUSTOM-') ||
    (!item.modelNumber && (item.productName || item.description || item.name))
  );

  const rawQty = item.quantity !== undefined ? item.quantity : (item.orderedQuantity || item.orderQuantity || 1);
  const quantity = Number.isFinite(Number(rawQty)) ? Math.max(0, Number(rawQty)) : 1;
  const unit = normalizeShortUnit(item.unit || item.customUnit);

  if (isCustom) {
    let customName = (item.customName || item.productName || item.name || item.description || item.variant || '').trim();
    // Strip leading supply prefixes, custom model noise, and trailing supply suffixes
    customName = stripMatchingSupplyTypePrefix(customName, supplyType)
      .replace(/^Model\s+custom-[\w-]+\s*[·•|-]?\s*/i, '')
      .replace(/^CUSTOM-FACTORY-ORDER\s*[·•|-]?\s*/i, '')
      .replace(/^HOC-DIRECT\s*[·•|-]?\s*/i, '')
      .replace(/\s*[·•|-]\s*(?:Finish|SKD|Housing|Complete|Strip|SMPS|Chip\s*&\s*PCB|Driver|Extra\s*Item)$/i, '')
      .trim();
    if (!customName) customName = 'Custom Luminaire Specification';

    return {
      isCustom: true,
      supplyType,
      customName,
      modelNumber: 'Custom',
      quantity,
      unit
    };
  }

  // Standard Catalog item. Treat a customer mobile or supply sentinel as invalid
  // display metadata, without modifying the original persisted record.
  const rawModel = String(item.modelNumber || item.model || item.productModel || '').trim();
  const sanitizedModel = stripMatchingSupplyTypePrefix(rawModel.replace(/^Model\s+/i, ''), supplyType).trim();
  const isInvalidModel = Boolean(tryNormalizeSupplyType(sanitizedModel, false)) ||
    /^Custom$/i.test(sanitizedModel) ||
    isPhoneLikeModel(sanitizedModel);
  const cleanModel = !isInvalidModel && sanitizedModel ? sanitizedModel : 'HOC-ITEM';

  const wattage = cleanAttr(item.wattage || item.selectedWattage);
  const shape = cleanAttr(item.shape || item.selectedShape);
  const bodyColor = cleanAttr(item.bodyColor || item.selectedBodyColor, 'Body');
  const reflectorColor = cleanAttr(item.reflectorColor || item.selectedReflector, 'Reflector');
  const cct = cleanAttr(item.cct || item.selectedCct || item.ledColor);
  const driverType = cleanAttr(item.driverType || item.selectedDriver || item.driverOption);

  // Fallback parsing from configSummary or text if individual specs are absent
  let parsedWatt = wattage;
  let parsedShape = shape;
  let parsedBody = bodyColor;
  let parsedReflector = reflectorColor;
  let parsedCct = cct;
  let parsedDriver = driverType;

  const rawText = [item.configSummary, item.variant, item.description, item.notes].filter(Boolean).join(' ');

  if (rawText && (!parsedWatt || !parsedBody)) {
    const wMatch = rawText.match(/(\d+)\s*(?:W|Watt|watt)/i);
    if (wMatch && !parsedWatt) parsedWatt = `${wMatch[1]}W`;

    const shapesList = ['Square', 'Round', 'Rectangle', 'Panel', 'Linear', 'Cylinder'];
    if (!parsedShape) {
      for (const s of shapesList) {
        if (new RegExp(`\b${s}\b`, 'i').test(rawText)) {
          parsedShape = s;
          break;
        }
      }
    }

    const driversList = ['HPF', 'LPF', 'Philips', 'BAG', 'Osram', 'Non-Isolated', 'Isolated'];
    if (!parsedDriver) {
      for (const d of driversList) {
        if (new RegExp(`\b${d}\b`, 'i').test(rawText)) {
          parsedDriver = d;
          break;
        }
      }
    }

    const cctList = ['3000K', '4000K', '5000K', '6000K', '6500K', '3K', '4K', '5K', '6K', '3-in-1', 'RGB'];
    if (!parsedCct) {
      for (const c of cctList) {
        if (new RegExp(`\b${c}\b`, 'i').test(rawText)) {
          parsedCct = c;
          break;
        }
      }
    }
  }

  return {
    isCustom: false,
    supplyType,
    modelNumber: cleanModel,
    wattage: parsedWatt,
    shape: parsedShape,
    bodyColor: parsedBody,
    reflectorColor: parsedReflector,
    cct: supplyType === 'Housing' ? undefined : parsedCct,
    driverType: supplyType === 'Housing' ? undefined : parsedDriver,
    quantity,
    unit
  };
}

/**
 * Formats an order/inquiry item into the universal single-space separated string.
 *
 * A) Standard Catalog Product:
 *    [#]. [Supply Type] [Model No] [Watts] [Shape] [Body Color] [Reflector] [CCT Color] [Driver] [Quantity][Unit]
 *
 * B) Custom / Non-Catalog Product:
 *    [#]. [Supply Type] [Item Name / Technical Specification] [Quantity][Unit]
 *
 * Omits any missing or blank attributes completely without leaving extra spaces or middle dots.
 */
export function formatUniversalItemLine(
  item: any,
  options?: {
    index?: number;
    includeIndex?: boolean;
    includeQuantity?: boolean;
    includeSupplyType?: boolean;
  }
): string {
  const u = parseToUniversalItem(item);
  const parts: (string | undefined | null)[] = [];

  // Prefix index if requested: e.g. "1."
  if (options?.includeIndex && options?.index !== undefined) {
    parts.push(`${options.index}.`);
  }

  // Supply Type is mandatory: Finish, SKD, or Housing
  const supply = u.supplyType || 'Finish';
  if (options?.includeSupplyType !== false) parts.push(supply);

  if (u.isCustom) {
    // Format B: [Supply Type] [Custom Name / Technical Spec] [Quantity][Unit]
    let spec = stripMatchingSupplyTypePrefix(u.customName || 'Custom Luminaire Specification', u.supplyType).replace(/^Custom\s*[·•|-]?\s*/i, '').trim();
    if (!spec) spec = 'Custom Luminaire Specification';
    parts.push(spec);
  } else {
    // Format A: [Supply Type] [Model] [Watts] [Shape] [Body] [Reflector] [CCT] [Driver] [Quantity][Unit]
    let cleanModel = stripMatchingSupplyTypePrefix(u.modelNumber || '', u.supplyType).trim();
    if (cleanModel) parts.push(cleanModel);
    if (u.wattage) parts.push(u.wattage);
    if (u.shape) parts.push(u.shape);
    if (u.bodyColor) parts.push(u.bodyColor);
    if (u.reflectorColor) parts.push(u.reflectorColor);
    if (u.cct) parts.push(u.cct);
    if (u.driverType) parts.push(u.driverType);
  }

  // Add Quantity & Unit joined without spaces (e.g. 50PCS)
  if (options?.includeQuantity !== false && u.quantity !== undefined && u.quantity !== null) {
    parts.push(formatQuantityUnit(u.quantity, u.unit));
  }

  // Filter out empty tokens and join with single space
  return parts
    .filter(p => p !== undefined && p !== null && String(p).trim() !== '')
    .map(p => String(p).trim())
    .join(' ');
}

/** Display the stored supply label without collapsing configured types into aliases. */
export function getOrderItemSupplyLabel(item: any): string {
  const explicit = [item?.supplyType, item?.supply_type, item?.supplyPrefix, item?.itemType]
    .find(value => typeof value === 'string' && value.trim());
  return explicit ? explicit.trim() : parseToUniversalItem(item).supplyType;
}

/** Remove repeated display fragments within one line, without merging order rows. */
export function deduplicateItemDisplayText(value: string, supplyType?: unknown): string {
  const fragments = value.split(/\s*[·•]\s*/).map(part => part.trim()).filter(Boolean);
  const supplyLabel = String(supplyType || '').trim().toLocaleLowerCase();
  if (fragments.length > 1 && fragments[0].toLocaleLowerCase() === supplyLabel) fragments.shift();
  else if (fragments.length) fragments[0] = stripMatchingDisplayBadge(fragments[0], String(supplyType || ''));
  const seen = new Set<string>();
  return fragments.filter(part => {
    const key = part.replace(/\s+/g, ' ').toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join(' · ');
}

/** Remove a separate supply badge once, preserving the remaining specification. */
export function stripMatchingDisplayBadge(value: string, supply: string): string {
  const text = value.trim();
  if (!supply.trim()) return text;
  const escaped = supply.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const prefix = new RegExp('^' + escaped + '(?:\\s*[·•|:-]\\s*|\\s+)', 'i');
  return text.replace(prefix, '').trim();
}

/** Current order display only. Commercial approval fingerprints keep their original formatter. */
export function formatOrderItemLine(item: any, options?: { includeSupplyType?: boolean }): string {
  const u = parseToUniversalItem(item);
  const supplyLabel = getOrderItemSupplyLabel(item);
  const variant = String(item?.variant || '').trim();
  const meaningful = variant && !/^(standard|default)$/i.test(variant) && !tryNormalizeSupplyType(variant, false);
  // Older editors saved the entire corrected line in variant, without updating parsed attributes.
  const fullVariant = meaningful && (u.isCustom || u.modelNumber === 'HOC-ITEM' ||
    /^(?:finish(?:ed)?|complete|skd|housing|strip|smps|chip\s*(?:&|and|_)\s*pcb|driver|extra(?:\s+item)?)\b/i.test(variant) || /^\d+\s/.test(variant) ||
    Boolean(u.modelNumber && variant.toLowerCase().includes(u.modelNumber.toLowerCase())));
  const saved = String(item?.orderLine || (fullVariant ? variant : '')).trim();
  // An explicitly saved description is authoritative. Only remove the separate
  // display badge prefix; words inside the specification remain untouched.
  const explicitDescription = [item?.description, item?.customName, item?.productName]
    .find(value => typeof value === 'string' && value.trim() &&
      !/^(custom|standard|default|hoc-direct)$/i.test(value.trim()));
  const savedDescription = typeof item?.description === 'string' && item.description.trim() &&
    !/^(custom|standard|default|hoc-direct)$/i.test(item.description.trim()) ? item.description.trim() : '';
  const source = saved || savedDescription || (u.isCustom && explicitDescription ? String(explicitDescription).trim() : '');
  if (source) {
    const withoutSupply = source.includes(' · ')
      ? deduplicateItemDisplayText(source, supplyLabel)
      : stripMatchingDisplayBadge(source, supplyLabel);
    return options?.includeSupplyType === false ? withoutSupply : `${supplyLabel} ${withoutSupply}`.trim();
  }
  const description = formatUniversalItemLine(item, { includeQuantity: false, includeSupplyType: false });
  return options?.includeSupplyType === false ? description : `${supplyLabel} ${description}`.trim();
}

/** Persist free-text edits separately from old parsed fields; quantity-only saves keep the line. */
export function editedOrderItemLine(previous: any, update: any): string | undefined {
  const merged = { ...previous, ...update };
  const changed = ['modelNumber', 'variant', 'productName', 'name', 'description', 'customName',
    'wattage', 'shape', 'bodyColor', 'reflectorColor', 'cct', 'driverType'].filter(key =>
      Object.prototype.hasOwnProperty.call(update, key) && update[key] !== previous?.[key]);
  if (!changed.length) return previous?.orderLine;
  const descriptionEdit = ['description', 'customName', 'productName', 'name'].find(key =>
    changed.includes(key) && String(update[key] || '').trim());
  if (descriptionEdit) return String(update[descriptionEdit]).trim();
  if (changed.includes('variant')) {
    const variant = String(update.variant || '').trim();
    if (variant && !/^(standard|default)$/i.test(variant)) {
      const u = parseToUniversalItem(merged);
      const full = u.isCustom || u.modelNumber === 'HOC-ITEM' || /^\d+\s/.test(variant) ||
        /^(?:finish(?:ed)?|complete|skd|housing|strip|smps|chip\s*(?:&|and|_)\s*pcb|driver|extra(?:\s+item)?)\b/i.test(variant) ||
        Boolean(u.modelNumber && variant.toLowerCase().includes(u.modelNumber.toLowerCase()));
      return full ? variant : `${u.modelNumber} ${variant}`;
    }
  }
  if (changed.includes('modelNumber') && String(update.modelNumber || '').trim()) {
    const model = String(update.modelNumber).trim();
    // The Sales Head editor also accepts an entire line in its Item / Model field.
    if (isPhoneLikeModel(model)) return formatUniversalItemLine(merged, { includeQuantity: false, includeSupplyType: false });
    if (/\s/.test(model)) return model;
    const parsed = parseToUniversalItem(merged);
    return [model, parsed.wattage, parsed.shape, parsed.bodyColor, parsed.reflectorColor, parsed.cct, parsed.driverType].filter(Boolean).join(' ');
  }
  const customEdit = ['customName', 'productName', 'name', 'description'].find(key => changed.includes(key));
  if (customEdit && parseToUniversalItem(merged).isCustom && String(update[customEdit] || '').trim()) return String(update[customEdit]).trim();
  // A model/attribute edit must invalidate any earlier free-text override.
  return formatUniversalItemLine({ ...merged, orderLine: undefined }, { includeQuantity: false, includeSupplyType: false });
}

/**
 * Shared filter helper for Stock Planning across Sales Rep, Sales Head, and Accounting.
 * Returns true if an order is active in production/fulfillment.
 * Excludes cancelled, rejected, and fully billed + dispatched + delivered / completed orders.
 * Preserves partially pending orders.
 */
export function isStockPlanningActiveOrder(order: any): boolean {
  if (!order || isOrderCancelled(order)) return false;

  const statuses = [order.status, order.orderStatus, order.factoryStage, order.stage,
    order.dispatchStatus]
    .filter(Boolean)
    .map(value => String(value).trim().toLowerCase());
  const terminalStatuses = new Set(['completed', 'complete', 'cancelled', 'canceled',
    'rejected', 'dispatched', 'delivered', 'fulfilled']);
  if (statuses.some(status => terminalStatuses.has(status)) || order.isRejected === true ||
      order.isDispatched === true || order.isFullyFulfilled === true ||
      order.isCompletedAndBilled === true) return false;

  return true;
}

/** True for approved cancellation records, including older rows with stale stages. */
export function isOrderCancelled(order?: any): boolean {
  if (!order) return false;
  const terminal = new Set(['cancelled', 'canceled', 'cancel', 'cancelled_order', 'canceled_order']);
  const orderStatus = String(order.orderStatus || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const factoryStage = String(order.factoryStage || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const cancellationStatus = String(order.cancellationStatus || '').trim().toUpperCase();
  const approvalStatus = String(order.approvalPendingStatus || '').trim().toUpperCase();
  return terminal.has(orderStatus) || terminal.has(factoryStage) ||
    ['APPROVED', 'CANCELLED', 'CANCELED'].includes(cancellationStatus) ||
    ['CANCELLED', 'CANCELED', 'CANCELLATION_APPROVED'].includes(approvalStatus) ||
    order.isCancelled === true || order.cancelled === true || order.canceled === true;
}

/** True for fully rejected orders, including orders whose rows were all rejected. */
export function isOrderRejected(order?: any): boolean {
  if (!order || isOrderCancelled(order)) return false;
  const status = String(order.orderStatus || order.status || '').trim().toLowerCase();
  return status === 'rejected' || String(order.rejectionStatus || '').trim().toUpperCase() === 'APPROVED' ||
    (Array.isArray(order.items) && order.items.length > 0 && order.items.every((item: any) =>
      Boolean(item.isRejected || item.status === 'rejected' || item.rejected)
    ));
}

/** Shared status attributes keep the order-card appearance consistent on every dashboard. */
export function getOrderCardStateAttributes(order?: any): {
  'data-order-cancelled': 'true' | undefined;
  'data-order-rejected': 'true' | undefined;
  'data-order-edit-actor': 'sales' | 'admin' | undefined;
} {
  const cancelled = Boolean(order && (isOrderCancelled(order) || String(order.approvalPendingStatus || '').trim().toUpperCase() === 'PENDING_CANCELLATION'));
  const rejected = !cancelled && isOrderRejected(order);
  const actor = cancelled || rejected ? undefined : order?.isModifiedBySalesRep ? 'sales' : order?.isModifiedByAdmin ? 'admin' : undefined;
  return {
    'data-order-cancelled': cancelled ? 'true' : undefined,
    'data-order-rejected': rejected ? 'true' : undefined,
    'data-order-edit-actor': actor
  };
}

/** Shared white surface class for order and inquiry cards across dashboard stages. */
export function getAlternatingOrderCardClass(_index: number, cancelled = false): string {
  const statusClass = cancelled ? 'cancelled-order-row ' : '';
  return `${statusClass}bg-white shadow-sm dashboard-card-outline`;
}

/**
 * Formats a list of items into universal numbered lines.
 */
export function formatUniversalItemList(
  items: any[],
  options?: { startIndex?: number; includeQuantity?: boolean }
): string {
  if (!Array.isArray(items) || items.length === 0) return '';
  const start = options?.startIndex ?? 1;
  return items
    .map((item, idx) =>
      formatUniversalItemLine(item, {
        index: start + idx,
        includeIndex: true,
        includeQuantity: options?.includeQuantity !== false
      })
    )
    .join('\n');
}

/**
 * Parses a universal string line back into item attributes.
 * Handles both Format A and Format B.
 */
export function parseUniversalItemLine(line: string): Partial<UniversalOrderItem> | null {
  if (!line || !line.trim()) return null;
  let text = line.trim();

  // Extract index if present (e.g. "1. ")
  let seq: number | undefined;
  const seqMatch = text.match(/^(\d+)\.\s+/);
  if (seqMatch) {
    seq = parseInt(seqMatch[1], 10);
    text = text.substring(seqMatch[0].length).trim();
  }

  // Extract trailing quantity+unit (e.g. "50PCS", "100MTR")
  let quantity: number = 1;
  let unit: string = 'PCS';
  const qtyUnitMatch = text.match(/\s+(\d+)\s*([A-Za-z]+)$/);
  if (qtyUnitMatch) {
    quantity = parseInt(qtyUnitMatch[1], 10) || 1;
    unit = normalizeShortUnit(qtyUnitMatch[2]);
    text = text.substring(0, text.length - qtyUnitMatch[0].length).trim();
  }

  // Extract leading or embedded supply type across all 7 divisions + legacy SKD
  let supplyType: SupplyType = 'Finish';
  const supplyMatch = text.match(/^(?:Complete\s+|Full\s+)?(Chip\s*(?:&|and|_)\s*PCB|Extra\s*Item|Extra|Finish(?:ed)?|SKD|Housing(?:\s+Only)?|Strip|SMPS|Driver)\b/i);
  if (supplyMatch) {
    supplyType = normalizeSupplyType(supplyMatch[1]);
    const restAfter = text.substring(supplyMatch[0].length);
    // Keep "STRIP ..." or "SMPS ..." inside text if not followed by explicit delimiter or duplicated
    const isSelfNamedProduct = /^(?:Strip|SMPS)$/i.test(supplyMatch[1]);
    const hasExplicitDelimiter = /^\s*[·•|:-]/.test(restAfter);
    const isDuplicated = isSelfNamedProduct && new RegExp(`^\s+${supplyMatch[1]}\b`, 'i').test(restAfter);
    if (!isSelfNamedProduct || hasExplicitDelimiter || isDuplicated) {
      text = restAfter.trim().replace(/^[\s·•|:,-]+/, '').trim();
    }
  } else {
    // If not at the very start, check if Housing or SKD is in the line
    if (/\b(?:Housing)\b/i.test(text)) {
      supplyType = 'Housing';
    } else if (/\b(?:SKD)\b/i.test(text)) {
      supplyType = 'SKD';
    }
  }

  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { seq, supplyType, quantity, unit, modelNumber: 'HOC-ITEM' };
  }

  // Heuristic: If first token looks like model code (contains DL, BL, CL, SL, PL, HOC, or numbers/hyphens)
  const firstToken = tokens[0];
  const isCatalogModel = /^[A-Za-z0-9]+-[A-Za-z0-9-]+$/i.test(firstToken) || 
                         /^(HOC|DL|BL|CL|PL|SL|GL|TL|ML|NL|RL|WL)\b/i.test(firstToken) ||
                         /^\d{2,4}$/.test(firstToken);

  if (isCatalogModel) {
    const modelNumber = firstToken;
    let wattage: string | undefined;
    let shape: string | undefined;
    let bodyColor: string | undefined;
    let reflectorColor: string | undefined;
    let cct: string | undefined;
    let driverType: string | undefined;

    const remaining = tokens.slice(1);
    for (const t of remaining) {
      if (/^\d+W$/i.test(t)) {
        wattage = t.toUpperCase();
      } else if (/^(Round|Square|Linear|Rectangle|Panel|Cylinder)$/i.test(t)) {
        shape = t;
      } else if (/^(3000K|4000K|5000K|6000K|6500K|3K|4K|5K|6K|3-in-1|RGB)$/i.test(t)) {
        cct = t;
      } else if (/^(HPF|LPF|Philips|BAG|Osram|Isolated|Non-Isolated)$/i.test(t)) {
        driverType = t;
      } else if (!bodyColor) {
        bodyColor = t;
      } else if (!reflectorColor) {
        reflectorColor = t;
      }
    }

    return {
      seq,
      supplyType,
      isCustom: false,
      modelNumber,
      wattage,
      shape,
      bodyColor,
      reflectorColor,
      cct,
      driverType,
      quantity,
      unit
    };
  }

  // Custom / Non-Catalog
  return {
    seq,
    supplyType,
    isCustom: true,
    customName: text,
    quantity,
    unit
  };
}

/**
 * Safely extracts genuine order/factory instructions, excluding raw auto-generated order-line lists.
 * Auto-generated lists typically start with `#1` or `#1 [` or match raw order line lists.
 */
export interface CleanOrderInstructionEntry {
  label: string;
  text: string;
}

/**
 * Returns the order-creation instructions and any later Factory Head routing
 * note as separate, de-duplicated entries. Raw generated item lists are not
 * instructions and are excluded.
 */
export function getCleanOrderInstructionEntries(orderOrEnquiry?: any): CleanOrderInstructionEntry[] {
  if (!orderOrEnquiry) return [];

  const normalizeInstruction = (value: unknown) =>
    String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

  const instructionHistory = Array.isArray(orderOrEnquiry.instructionHistory)
    ? orderOrEnquiry.instructionHistory
    : [];

  const authorFromHistory = (text: string, source: 'ORDER_CREATION' | 'FACTORY_ROUTING') => {
    const key = normalizeInstruction(text);
    if (!key) return '';
    const matches = instructionHistory.filter((entry: any) =>
      normalizeInstruction(entry?.instruction) === key && String(entry?.createdBy || '').trim()
    );
    const preferred = source === 'FACTORY_ROUTING'
      ? matches.filter((entry: any) => /FACTORY_ROUTING/i.test(String(entry.stage || '')))
      : matches.filter((entry: any) => /INQUIRY|ORDER_CREATION|FACTORY_ROUTING|ORDER_EDIT/i.test(String(entry.stage || '')));
    const historyMatch = (source === 'FACTORY_ROUTING' ? preferred.slice().reverse() : preferred)[0]
      || (source === 'FACTORY_ROUTING' ? matches.slice().reverse() : matches)[0];
    if (historyMatch?.createdBy) return String(historyMatch.createdBy).trim();

    const auditTrail = Array.isArray(orderOrEnquiry.orderAuditTrail)
      ? orderOrEnquiry.orderAuditTrail
      : Array.isArray(orderOrEnquiry.auditTrail) ? orderOrEnquiry.auditTrail : [];
    const auditMatch = (source === 'FACTORY_ROUTING'
      ? auditTrail.slice().reverse()
      : auditTrail
    ).find((entry: any) => {
      const details = String(entry?.description || entry?.details || '');
      const stage = String(entry?.stage || '');
      return String(entry?.actorName || entry?.createdBy || '').trim()
        && (source === 'FACTORY_ROUTING'
          ? /DIVISION_ROUTED|FACTORY_ROUTING/i.test(stage) && details.toLocaleLowerCase().includes(text.trim().toLocaleLowerCase())
          : /ORDER_PLACED|INQUIRY/i.test(stage) && details.toLocaleLowerCase().includes(text.trim().toLocaleLowerCase()));
    });
    return String(auditMatch?.actorName || auditMatch?.createdBy || '').trim();
  };

  const isRawOrderLineList = (text: string) => {
    const trimmed = text.trim();
    if (/^#1\s*(\[|\w+|-|\(|\d)/i.test(trimmed)) return true;
    if (trimmed.includes('#1 ') && trimmed.includes('#2 ') && !trimmed.includes('📝 Instructions:')) return true;
    if (trimmed.includes('· #2') && !trimmed.includes('📝 Instructions:')) return true;
    if (trimmed.includes('Unlisted Factory Model') || trimmed.includes('CUSTOM-FACTORY-ORDER')) return true;
    return false;
  };

  const candidates: Array<{ text: unknown; source: 'ORDER_CREATION' | 'FACTORY_ROUTING' }> = [
    { source: 'ORDER_CREATION', text: orderOrEnquiry.orderInstructions },
    { source: 'ORDER_CREATION', text: orderOrEnquiry.factoryInstructions },
    { source: 'ORDER_CREATION', text: orderOrEnquiry.shareInstructions },
    { source: 'ORDER_CREATION', text: orderOrEnquiry.notes },
    { source: 'FACTORY_ROUTING', text: orderOrEnquiry.factoryRoutingNotes }
  ];
  const message = orderOrEnquiry.message;
  if (typeof message === 'string') {
    const match = message.match(/(?:\*Order Instructions:\*|📝 Instructions:)\s*([^\n|]+)/i);
    if (match?.[1]) candidates.push({ source: 'ORDER_CREATION', text: match[1] });
  }

  const seen = new Set<string>();
  return candidates.flatMap(({ source, text }) => {
    if (typeof text !== 'string' || !text.trim()) return [];
    const cleaned = text.trim();
    if (isRawOrderLineList(cleaned)) return [];
    const author = source === 'FACTORY_ROUTING'
      ? String(orderOrEnquiry.factoryRoutingNoteBy || '').trim() || authorFromHistory(cleaned, source) || 'Unknown'
      : authorFromHistory(cleaned, source)
        || String(orderOrEnquiry.createdByName || orderOrEnquiry.createdBy || orderOrEnquiry.salesRepName || orderOrEnquiry.visitorName || orderOrEnquiry.customerName || 'Unknown').trim();
    const key = normalizeInstruction(cleaned);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ label: author, text: cleaned }];
  });
}

/** Backward-compatible plain-text reader; includes distinct routing notes. */
export function getCleanOrderInstructions(orderOrEnquiry?: any): string | undefined {
  const entries = getCleanOrderInstructionEntries(orderOrEnquiry);
  return entries.length ? entries.map(entry => entry.text).join('\n') : undefined;
}


/** Phone numbers accidentally saved as models must never be displayed as models. */
export function isPhoneLikeModel(value: unknown): boolean {
  return /^(?:\+?91)?[6-9]\d{9}$/.test(String(value || '').replace(/[()\s-]/g, ''));
}
