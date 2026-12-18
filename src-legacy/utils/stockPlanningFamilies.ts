type PlanningItem = {
  id?: string; productName?: string; modelNumber?: string; supplyType?: string; variant?: string;
  wattage?: string; shape?: string; bodyColor?: string; reflectorColor?: string;
  cct?: string; driverType?: string; unit?: string; quantity?: number; isRejected?: boolean;
};
type PlanningOrder = {
  id: string; masterOrderId?: string; customerShopName?: string; salesRepName?: string;
  factoryStage?: string; items?: PlanningItem[];
};
type PlanningLine = { order: PlanningOrder; item: PlanningItem; kind: string; detail: string };
type PlanningFamily = {
  key: string; productName: string; supplyType: string; unit: string; quantity: number;
  orderIds: Set<string>; lines: PlanningLine[];
};

const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
const driverLabels = /\b(?:finished?|finish|bare|circuit|driver)\b/gi;
const lightingOptions = /\b(?:housing|finished?|finish|[2-9](?:\.\d+)?\s*k|[2-9]\d{3}\s*k|3[\s-]*(?:in[\s-]*1|n1)|dimmable|tunable|tuneable|smart|cct|rgbw?)\b/gi;
const normalized = (value: string) => clean(value.toUpperCase()
  .replace(/\b(?:GUN[\s-]*BLACK|G[.\s]*BK)\b/g, 'GBK')
  .replace(/\b(?:MATT?E?[\s-]*BLACK|M[.\s]*BK)\b/g, 'MBK')
  .replace(/\bBLACK\b/g, 'BK').replace(/\bWHITE\b/g, 'WH')
  .replace(/\b(?:CONSILE?|CONCEAL(?:ED)?)\b(?=\s+208\b)/g, 'CONCEAL')
  .replace(/(\d)\s+(W|MA|V|K)\b/g, '$1$2'));

// Legacy variant descriptions often contain the entire name after a supply label.
function combine(values: (string | undefined)[], remove: RegExp) {
  let words: string[] = [];
  for (const value of values) {
    for (const part of (value || '').split(/[·|]/)) {
      if (/^(?:strip|smps|finish|housing|driver|skd)$/i.test(part.trim()) && value !== values.find(Boolean)) continue;
      const next = normalized(part.replace(remove, ' ')).split(' ').filter(Boolean);
      if (!next.length) continue;
      const current = ' ' + words.join(' ') + ' ';
      const addition = ' ' + next.join(' ') + ' ';
      if (current.includes(addition)) continue;
      if (addition.includes(current)) words = next;
      else {
        let overlap = Math.min(words.length, next.length);
        while (overlap && words.slice(-overlap).join(' ') !== next.slice(0, overlap).join(' ')) overlap--;
        words.push(...next.slice(overlap));
      }
    }
  }
  return words.join(' ');
}

export type ModelFinishes = { model: string; colors: string[] };
function finishOptions(catalog: ModelFinishes[]) {
  const options = new Map<string, Set<string>>();
  for (const { model, colors } of catalog) {
    const key = normalized(model);
    if (!key) continue;
    const keys = new Set([key, key.match(/\b\d{3}\b/)?.[0] || key]);
    for (const alias of keys) {
      const finishes = options.get(alias) || new Set<string>();
      for (const color of colors) {
        for (const black of normalized(color).match(/\b[GM]BK\b/g) || []) finishes.add(black);
      }
      options.set(alias, finishes);
    }
  }
  return options;
}

function housingName(name: string, model: string, options: Map<string, Set<string>>) {
  const number = name.match(/\b\d{3}\b/)?.[0];
  if (number === '213') {
    // The first colour is the body. Only the following reflector resolves BK to gun black.
    return name.replace(/\b(BK|MBK|GBK|WH)(?:\s+(BK|GBK))?\b/, (_, body: string, reflector?: string) =>
      (body === 'WH' ? 'WH' : 'BK') + (reflector ? ' GBK' : ''));
  }
  if (number === '209' || number === '214') return name;
  const finishes = options.get(normalized(model)) || options.get(number || '');
  if (finishes?.size === 1) return name.replace(/\bBK\b/g, [...finishes][0]);
  return name;
}

function identify(item: PlanningItem, options: Map<string, Set<string>>) {
  const name = item.productName || '';
  const model = /^(?:hoc[- ]?)?custom$/i.test(item.modelNumber || '') ? '' : item.modelNumber || '';
  const supply = item.supplyType || 'Finish';
  if (/^extra items?$/i.test(supply.trim())) {
    const productName = combine([model, name, item.variant], /(?:^|\s)extra items?\s*$/gi);
    return { productName, detail: productName, supplyType: 'Extra Item', kind: 'Extra Item' };
  }
  const fields = [model, name, item.variant];
  const physical = [item.wattage, item.bodyColor, item.reflectorColor, item.shape].filter(Boolean).join(' ');
  const driver = /driver/i.test(supply) || (!item.bodyColor && !item.reflectorColor && !/housing/i.test(supply) &&
    (/\bdriver\b/i.test(name) || (/\d\s*mA\b/i.test(name) && /\d\s*W\b/i.test(name))));
  if (driver) {
    const productName = combine([...fields, item.wattage, item.driverType], driverLabels);
    const finish = /\bfinish(?:ed)?\b/i.test([name, item.variant, item.driverType, /driver/i.test(supply) ? supply : ''].join(' '));
    return { productName, detail: productName, supplyType: 'Driver', kind: finish ? 'Finish driver' : 'Bare driver' };
  }
  const electronics = /\b(SMPS|STRIP)\b/i.exec(name)?.[1]?.toUpperCase();
  const kind = electronics === 'STRIP' ? 'Strip' : electronics || supply;
  const detail = combine([...fields, physical, item.cct, item.driverType], /\b(?:finished?|finish|housing)\b/gi);
  if (!electronics && /^(?:housing|finish(?:ed)?)$/i.test(supply)) {
    const source = model && item.wattage && item.bodyColor && item.reflectorColor ? [model, physical] : [...fields, physical];
    const physicalName = combine(source.map(value => item.driverType ? value?.replace(item.driverType, '') : value), lightingOptions);
    return { productName: housingName(physicalName, model, options), detail, supplyType: 'Housing', kind: /^housing$/i.test(supply) ? 'Housing' : 'Finish' };
  }
  return { productName: detail, detail, supplyType: kind, kind };
}

export function stockPlanningFamilies(orders: PlanningOrder[], catalog: ModelFinishes[] = []): PlanningFamily[] {
  const options = finishOptions(catalog);
  const families = new Map<string, PlanningFamily>();
  for (const order of orders) {
    for (const item of order.items || []) {
      if (item.isRejected) continue;
      const { productName, supplyType, kind, detail } = identify(item, options);
      const unit = item.unit || 'PCS';
      const key = JSON.stringify([supplyType, productName, unit].map(normalized));
      let family = families.get(key);
      if (!family) {
        family = { key, productName, supplyType, unit, quantity: 0, orderIds: new Set(), lines: [] };
        families.set(key, family);
      }
      family.quantity += Number(item.quantity) || 0;
      family.orderIds.add(order.id);
      family.lines.push({ item, order, kind, detail });
    }
  }
  return [...families.values()].sort((a, b) => b.quantity - a.quantity || a.productName.localeCompare(b.productName));
}
