type PlanningItem = {
  id?: string; productName?: string; modelNumber?: string; supplyType?: string; variant?: string;
  wattage?: string; shape?: string; bodyColor?: string; reflectorColor?: string;
  cct?: string; driverType?: string; unit?: string; quantity?: number; isRejected?: boolean;
};
type PlanningOrder = {
  id: string; masterOrderId?: string; customerShopName?: string; salesRepName?: string;
  factoryStage?: string; items?: PlanningItem[];
};
type PlanningLine = { order: PlanningOrder; item: PlanningItem; kind: string };
type PlanningFamily = {
  key: string; productName: string; supplyType: string; unit: string; quantity: number;
  orderIds: Set<string>; lines: PlanningLine[];
};

const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
const driverLabels = /\b(?:finished?|finish|bare|circuit|driver)\b/gi;
const lightingOptions = /\b(?:housing|finished?|finish|[2-9](?:\.\d+)?\s*k|[2-9]\d{3}\s*k|3[\s-]*(?:in[\s-]*1|n1)|dimmable|tunable|tuneable|smart|cct|rgbw?)\b/gi;
const normalized = (value: string) => clean(value.toUpperCase().replace(/(\d)\s+(W|MA|V|K)\b/g, '$1$2').replace(/\bBLACK\b/g, 'BK').replace(/\bWHITE\b/g, 'WH'));

function identify(item: PlanningItem) {
  const name = item.productName || '';
  const variant = item.variant || '';
  const model = /^(?:hoc[- ]?)?custom$/i.test(item.modelNumber || '') ? '' : item.modelNumber || '';
  const supply = item.supplyType || 'Finish';
  const spec = [item.wattage, item.bodyColor, item.reflectorColor, item.shape].filter(Boolean).join(' ');
  const electricalDriverName = /\bdriver\b/i.test(name) || (/\d\s*mA\b/i.test(name) && /\d\s*W\b/i.test(name));
  const driver = /^(?:(?:bare|finish(?:ed)?|circuit)\s+)?driver$/i.test(supply) || (electricalDriverName && !item.bodyColor && !item.reflectorColor && !/\bhousing\b/i.test(supply));
  if (driver) {
    const base = clean(name.replace(driverLabels, ' '));
    const detail = clean(variant.replace(driverLabels, ' '));
    const productName = clean([model, base, item.wattage, detail && !normalized(base).includes(normalized(detail)) ? detail : '', item.driverType?.replace(driverLabels, ' ')].filter(Boolean).join(' '));
    return { productName: productName || name, supplyType: 'Driver', kind: /\bfinish(?:ed)?\b/i.test([name, variant, supply === 'Finish' ? '' : supply, item.driverType].join(' ')) ? 'Finish driver' : 'Bare driver' };
  }
  if (/^(?:housing|finish(?:ed)?)$/i.test(supply) && !/\b(?:strip|smps)\b/i.test(name)) {
    // Catalog lines have separate physical fields. Legacy custom lines carry these in the name.
    const physicalName = clean(name.replace(lightingOptions, ' ').replace(/[·|,]+/g, ' '));
    let physicalVariant = clean(variant.replace(lightingOptions, ' ').replace(/[·|,]+/g, ' '));
    if (item.driverType) physicalVariant = clean(physicalVariant.replace(item.driverType, ''));
    const fallback = [physicalName, physicalVariant && !normalized(physicalName).includes(normalized(physicalVariant)) ? physicalVariant : ''].filter(Boolean).join(' ');
    const base = model && item.wattage && item.bodyColor && item.reflectorColor ? model : fallback || model;
    const identity = model && !normalized(base).includes(normalized(model)) ? clean([model, base].join(' ')) : base;
    const productName = normalized(identity).includes(normalized(spec)) ? identity : clean([identity, spec].join(' '));
    return { productName: productName || name, supplyType: 'Housing', kind: /^housing$/i.test(supply) ? 'Housing' : 'Finish' };
  }
  return { productName: clean([name, model, spec, item.cct, variant, item.driverType].filter(Boolean).join(' ')), supplyType: supply, kind: supply };
}

export function stockPlanningFamilies(orders: PlanningOrder[]): PlanningFamily[] {
  const families = new Map<string, PlanningFamily>();
  for (const order of orders) {
    for (const item of order.items || []) {
      if (item.isRejected) continue;
      const { productName, supplyType, kind } = identify(item);
      const unit = item.unit || 'PCS';
      const key = JSON.stringify([supplyType, productName, unit].map(normalized));
      let family = families.get(key);
      if (!family) {
        family = { key, productName, supplyType, unit, quantity: 0, orderIds: new Set(), lines: [] };
        families.set(key, family);
      }
      family.quantity += Number(item.quantity) || 0;
      family.orderIds.add(order.id);
      family.lines.push({ item, order, kind });
    }
  }
  return [...families.values()].sort((a, b) => b.quantity - a.quantity || a.productName.localeCompare(b.productName));
}
