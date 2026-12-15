const editableFields = [
  'productId', 'productName', 'name', 'modelNumber', 'variant', 'orderLine',
  'description', 'isCustom', 'itemType', 'supplyType', 'supply_type', 'supplyPrefix',
  'quantity', 'unit', 'taxPercentage', 'quotedPrice', 'notes', 'wattage', 'shape',
  'bodyColor', 'reflectorColor', 'cct', 'driverType', 'isRejected', 'rejected',
  'status', 'rejectionReason', 'workflowDivision'
] as const;

const sharedOrderFields = [
  'customerId', 'customerName', 'customerShopName', 'shopName', 'customerMobile',
  'customerCity', 'city', 'customerAddress', 'salesRepId', 'salesRepName', 'salesRepMobile',
  'factoryInstructions', 'deliveryTimeline', 'dueDate'
] as const;

export function copyMixedOrderHeader(parent: any, part: any): boolean {
  let changed = false;
  for (const field of sharedOrderFields) {
    if (field in parent && part[field] !== parent[field]) {
      part[field] = parent[field];
      changed = true;
    }
  }
  return changed;
}

function newPartItem(master: any, code: 'A' | 'B', parentId: string): any {
  const item: any = { id: `mixed-${code}-${parentId}-${master.id}`, mixedSourceItemId: String(master.id) };
  for (const field of editableFields) if (field in master) item[field] = structuredClone(master[field]);
  item.workflowDivision = code === 'A' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE';
  return item;
}

/** Copy only the master specification fields; operational quantities and IDs remain on the part. */
function copyMasterSpecification(item: any, master: any, division: string): void {
  for (const field of editableFields) {
    if (field in master) item[field] = master[field];
    else if (field !== 'status') delete item[field];
  }
  item.mixedSourceItemId = String(master.id);
  item.workflowDivision = division;
}

/**
 * Present current master specifications on the linked operational rows, including
 * legacy splits whose child JSON was not updated by an earlier edit.
 * This projection never writes to storage or changes stock/production ledgers.
 */
export function projectMixedItemSpecifications(parent: any, parts: any[]): void {
  if (!Array.isArray(parent?.items)) return;
  const masters = new Map<string, any>(parent.items.filter((item: any) => item?.id)
    .map((item: any) => [String(item.id), item]));
  const positions = new Map(Array.from(masters.keys()).map((id, index) => [id, index]));
  const linked = new Set<string>();
  for (const part of parts) {
    if (!['A', 'B'].includes(part.mixedPartCode)) continue;
    copyMixedOrderHeader(parent, part);
    const division = part.mixedPartCode === 'A' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE';
    for (const item of Array.isArray(part.items) ? part.items : []) {
      const sourceId = String(item.mixedSourceItemId || item.id || '');
      const master = masters.get(sourceId);
      if (!master) continue;
      linked.add(sourceId);
      copyMasterSpecification(item, master, division);
    }
  }
  // A previously saved master may contain a new assigned line absent from its part.
  for (const [sourceId, master] of masters) {
    if (linked.has(sourceId) || master.isRejected || master.rejected || master.status === 'rejected') continue;
    const part = parts.find(candidate =>
      (candidate.mixedPartCode === 'A' ? 'RAW_MATERIAL' : candidate.mixedPartCode === 'B' ? 'PRODUCTION_LINE' : '') === master.workflowDivision);
    if (!part) continue;
    const item = newPartItem(master, part.mixedPartCode, String(parent.id || ''));
    if (!Array.isArray(part.items)) part.items = [];
    part.items.push(item);
  }
  for (const part of parts) {
    if (!Array.isArray(part.items)) continue;
    part.items.sort((a: any, b: any) =>
      (positions.get(String(a.mixedSourceItemId || a.id)) ?? Number.MAX_SAFE_INTEGER) -
      (positions.get(String(b.mixedSourceItemId || b.id)) ?? Number.MAX_SAFE_INTEGER));
    const active = part.items.filter((item: any) => !item.isRejected && !item.rejected && item.status !== 'rejected');
    part.totalOrderedQty = active.reduce((sum: number, item: any) => sum + (Number(item.quantity) || 0), 0);
    part.totalQuantity = `${part.totalOrderedQty} Units`;
  }
}

/** Reconcile editable master fields with operational lines, preserving their ledgers. */
export function reconcileMixedOrderEdits(parent: any, children: any[], previousParent?: any): { children: any[]; error?: string } {
  const parts = children.map(part => structuredClone(part));
  if (!['A', 'B'].every(code => parts.some(part => part.mixedPartCode === code))) {
    return { children, error: 'Both Mixed Line parts must be available before editing.' };
  }
  const masterItems = new Map((parent.items || []).map((item: any) => [String(item.id || ''), item]));
  const linked = new Set<string>();
  for (const part of parts) {
    const division = part.mixedPartCode === 'A' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE';
    for (const item of part.items || []) {
      const sourceId = String(item.mixedSourceItemId || item.id || '');
      const master: any = masterItems.get(sourceId);
      if (!master) continue;
      linked.add(sourceId);
      if (master.workflowDivision && master.workflowDivision !== division) {
        const previous = (previousParent?.items || []).find((line: any) => String(line.id) === sourceId);
        if (previous && previous.workflowDivision !== master.workflowDivision) {
          return { children, error: 'Use the Mixed Line transfer workflow to change a line assignment.' };
        }
      }
      const committed = Math.max(...['readyStockQty', 'issuedQuantity', 'actualIssuedQty', 'producedQuantity', 'qcPassedQuantity', 'packedQuantity', 'dispatchedQuantity']
        .map(key => Number(item[key]) || 0));
      if ((Number(master.quantity) || 0) < committed || ((master.isRejected || master.rejected || master.status === 'rejected') && committed > 0)) {
        return { children, error: 'An edited line cannot be reduced below its processed quantity or rejected after processing.' };
      }
      copyMasterSpecification(item, master, division);
      master.workflowDivision = division;
    }
  }
  for (const [id, master] of masterItems as Map<string, any>) {
    if (linked.has(id) || master.isRejected || master.status === 'rejected') continue;
    const part = parts.find(p => (p.mixedPartCode === 'A' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE') === master.workflowDivision);
    if (!id || !part) return { children, error: 'Assign each new Mixed Line item to SKD or Production before saving.' };
    part.items = [...(part.items || []), newPartItem(master, part.mixedPartCode, String(parent.id || ''))];
  }
  for (const part of parts) {
    const active = (part.items || []).filter((item: any) => !item.isRejected && item.status !== 'rejected' && !item.rejected);
    part.totalOrderedQty = active.reduce((sum: number, item: any) => sum + (Number(item.quantity) || 0), 0);
    part.totalQuantity = `${part.totalOrderedQty} Units`;
    part.acceptedQuantity = part.totalOrderedQty;
  }
  return { children: parts };
}

/** Prefer the current master specification when displaying a historical split. */
export function getMixedHistoryRows(parent: any, parts: any[]): { item: any; part?: any }[] {
  const children = parts.flatMap(part => (part.items || []).map((item: any) => ({ item, part })));
  if (!Array.isArray(parent.items) || !parent.items.length) return children;
  const used = new Set<any>();
  const rows = parent.items.map((master: any) => {
    const match = children.find(({ item }) => String(item.mixedSourceItemId || item.id) === String(master.id));
    if (!match) return { item: master, part: parts.find(part => part.factoryDivision === master.workflowDivision) };
    used.add(match);
    const item = { ...match.item };
    for (const field of editableFields) if (master[field] !== undefined) item[field] = master[field];
    return { item, part: match.part };
  });
  return [...rows, ...children.filter(row => !used.has(row))];
}
