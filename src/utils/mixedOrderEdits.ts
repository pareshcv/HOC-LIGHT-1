const editableFields = [
  'productId', 'productName', 'name', 'modelNumber', 'variant', 'orderLine',
  'description', 'isCustom', 'itemType', 'supplyType', 'supply_type', 'supplyPrefix',
  'quantity', 'unit', 'taxPercentage', 'quotedPrice', 'notes', 'wattage', 'shape',
  'bodyColor', 'reflectorColor', 'cct', 'driverType', 'isRejected', 'rejected',
  'status', 'rejectionReason', 'workflowDivision'
] as const;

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
      if ((Number(master.quantity) || 0) < committed || ((master.isRejected || master.status === 'rejected') && committed > 0)) {
        return { children, error: 'An edited line cannot be reduced below its processed quantity or rejected after processing.' };
      }
      for (const field of editableFields) {
        if (master[field] !== undefined) item[field] = master[field];
      }
      item.mixedSourceItemId = sourceId;
      item.workflowDivision = division;
      master.workflowDivision = division;
    }
  }
  for (const [id, master] of masterItems as Map<string, any>) {
    if (linked.has(id) || master.isRejected || master.status === 'rejected') continue;
    const part = parts.find(p => (p.mixedPartCode === 'A' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE') === master.workflowDivision);
    if (!id || !part) return { children, error: 'Assign each new Mixed Line item to SKD or Production before saving.' };
    part.items = [...(part.items || []), { ...structuredClone(master), id: `mixed-${part.mixedPartCode}-${id}`, mixedSourceItemId: id }];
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
