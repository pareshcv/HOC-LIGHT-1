export type SupplyType = 'Finish' | 'SKD' | 'Housing';

export const SUPPLY_TYPES: SupplyType[] = ['Finish', 'SKD', 'Housing'];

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
 * Normalizes any supply type to 'Finish' | 'SKD' | 'Housing'.
 * Strictly removes the word 'Complete' and normalizes:
 * - 'Complete' / 'Full Finish' / 'Finished' -> 'Finish'
 * - 'Complete SKD' / 'SKD' -> 'SKD'
 * - 'Housing' / 'Housing Only' -> 'Housing'
 */
export function normalizeSupplyType(type?: string): SupplyType {
  if (!type) return 'Finish';
  const t = type.trim().toLowerCase();
  if (t === 'skd' || t.includes('skd')) return 'SKD';
  if (t === 'housing' || t.includes('housing')) return 'Housing';
  // All finished variants (including legacy 'complete', 'finish', 'finished', etc.) normalize to 'Finish'
  return 'Finish';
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
    str = str.replace(new RegExp(`\\b${stripWord}\\b`, 'gi'), '').trim();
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

  // Determine supply type with robust contextual detection
  let rawSupply = item.supplyType || item.supply_type || item.supplyPrefix || 
    (item.supplyMode === 'skd' ? 'SKD' : item.supplyMode === 'housing' ? 'Housing' : (item.supplyMode === 'finished' || item.supplyMode === 'finish' ? 'Finish' : undefined)) ||
    (item.itemType?.toLowerCase() === 'housing' ? 'Housing' : item.itemType?.toLowerCase() === 'skd' ? 'SKD' : undefined) ||
    (item.orderType?.toLowerCase() === 'housing' ? 'Housing' : undefined);

  if (!rawSupply) {
    if (item.modelNumber === 'Housing' || item.modelNumber?.toLowerCase().includes('housing')) rawSupply = 'Housing';
    else if (item.modelNumber === 'SKD' || item.modelNumber?.toLowerCase().includes('skd')) rawSupply = 'SKD';
    else if (item.modelNumber === 'Finish') rawSupply = 'Finish';
    else {
      // Check contextual strings across variant, description, productName, name, selectedVariant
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

  const supplyType = normalizeSupplyType(rawSupply);

  // Check if item is Custom / Non-Catalog
  const isCustom = Boolean(
    item.isCustom || 
    item.isCustomItem ||
    item.categoryId === 'custom-factory-order' ||
    item.categoryName?.toLowerCase().includes('custom') ||
    item.modelNumber === 'Custom' ||
    item.modelNumber === 'Finish' ||
    item.modelNumber === 'SKD' ||
    item.modelNumber === 'Housing' ||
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
    customName = customName
      .replace(/^(?:Finish|SKD|Housing|Complete)\s*[·•|-]?\s*/i, '')
      .replace(/^Model\s+custom-[\w-]+\s*[·•|-]?\s*/i, '')
      .replace(/^CUSTOM-FACTORY-ORDER\s*[·•|-]?\s*/i, '')
      .replace(/^HOC-DIRECT\s*[·•|-]?\s*/i, '')
      .replace(/\s*[·•|-]?\s*(?:Finish|SKD|Housing|Complete)$/i, '')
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
  const sanitizedModel = rawModel.replace(/^Model\s+/i, '').replace(/^(?:Finish|SKD|Housing)\s+/i, '').trim();
  const isInvalidModel = /^(?:Finish|SKD|Housing|Custom)$/i.test(sanitizedModel) ||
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

    const cctList = ['3000K', '4000K', '5000K', '6000K', '6500K', '3K', '4K', '5K', '6K', '3-in-1', 'RGB'];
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
    let spec = (u.customName || 'Custom Luminaire Specification').trim();
    spec = spec.replace(new RegExp(`^(?:${supply}|Finish|SKD|Housing|Complete|Custom)\\s*[·•|-]?\\s*`, 'i'), '').trim();
    if (!spec) spec = 'Custom Luminaire Specification';
    parts.push(spec);
  } else {
    // Format A: [Supply Type] [Model] [Watts] [Shape] [Body] [Reflector] [CCT] [Driver] [Quantity][Unit]
    let cleanModel = (u.modelNumber || '').trim();
    cleanModel = cleanModel.replace(new RegExp(`^(?:${supply}|Finish|SKD|Housing)\\s*`, 'i'), '').trim();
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

/** Current order display only. Commercial approval fingerprints keep their original formatter. */
export function formatOrderItemLine(item: any, options?: { includeSupplyType?: boolean }): string {
  const u = parseToUniversalItem(item);
  const variant = String(item?.variant || '').trim();
  const meaningful = variant && !/^(standard|default|finish(?:ed)?|complete|skd|housing)$/i.test(variant);
  // Older editors saved the entire corrected line in variant, without updating parsed attributes.
  const fullVariant = meaningful && (u.isCustom || u.modelNumber === 'HOC-ITEM' ||
    /^(?:finish(?:ed)?|complete|skd|housing)\b/i.test(variant) || /^\d+\s/.test(variant) ||
    Boolean(u.modelNumber && variant.toLowerCase().includes(u.modelNumber.toLowerCase())));
  const saved = String(item?.orderLine || (fullVariant ? variant : '')).trim();
  if (!saved) return formatUniversalItemLine(item, { includeQuantity: false, ...options });
  const withoutSupply = saved.replace(/^(?:finish(?:ed)?|complete|skd|housing)\b\s*[·•|:-]?\s*/i, '').trim();
  return options?.includeSupplyType === false ? withoutSupply : `${u.supplyType || 'Finish'} ${withoutSupply}`;
}

/** Persist free-text edits separately from old parsed fields; quantity-only saves keep the line. */
export function editedOrderItemLine(previous: any, update: any): string | undefined {
  const merged = { ...previous, ...update };
  const changed = ['modelNumber', 'variant', 'productName', 'name', 'description', 'customName',
    'wattage', 'shape', 'bodyColor', 'reflectorColor', 'cct', 'driverType'].filter(key =>
      Object.prototype.hasOwnProperty.call(update, key) && update[key] !== previous?.[key]);
  if (!changed.length) return previous?.orderLine;
  if (changed.includes('variant')) {
    const variant = String(update.variant || '').trim();
    if (variant && !/^(standard|default)$/i.test(variant)) {
      const u = parseToUniversalItem(merged);
      const full = u.isCustom || u.modelNumber === 'HOC-ITEM' || /^\d+\s/.test(variant) ||
        /^(?:finish(?:ed)?|complete|skd|housing)\b/i.test(variant) ||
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

  // Extract leading or embedded supply type (Finish, SKD, Housing)
  let supplyType: SupplyType = 'Finish';
  const supplyMatch = text.match(/^(?:Complete\s+|Full\s+)?(Finish|SKD|Housing)(?:\s+Only)?\b/i);
  if (supplyMatch) {
    supplyType = normalizeSupplyType(supplyMatch[1]);
    text = text.substring(supplyMatch[0].length).trim();
    // Clean any separators like ":", "-", "·", "•", "|" after the supply prefix
    text = text.replace(/^[\s·•|:,-]+/, '').trim();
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
    const key = `${normalizeInstruction(cleaned)}::${normalizeInstruction(author)}`;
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
