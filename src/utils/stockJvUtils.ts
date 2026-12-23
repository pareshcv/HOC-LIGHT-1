/** Normalize a single Stock JV reference; multiple voucher identifiers may be space/comma separated. */
export function normalizeStockJvReference(value: unknown, fallback = ''): string {
  const normalized = String(value ?? fallback).trim().replace(/\s+/g, ' ');
  if (!normalized || normalized.length > 120 || !/^[A-Za-z0-9][A-Za-z0-9 /,-]*$/.test(normalized)) {
    throw new Error('Enter a valid Stock JV reference (up to 120 letters, numbers, spaces, slashes, hyphens or commas).');
  }
  return normalized;
}

/** Canonical JV rows shared by the verification UI and server posting route. */
export function stockJvItems(order: any) {
  const source = Array.isArray(order.items) && order.items.length ? order.items : [{
    id: `order-${order.id}-item-1`,
    modelNumber: order.modelNumber || order.orderType || 'Assembly',
    productName: order.customerProductTitle || order.shopName || `${order.orderType || 'SKD'} Component Assembly Kit`,
    description: order.materialNotes || '', unit: 'units',
    quantity: order.totalOrderedQty ?? (Number.parseFloat(String(order.totalQuantity)) || (Number(order.readyStockQty) || 0) + (Number(order.materialIssuedQty ?? order.producedQty) || 0)),
    readyStockQty: order.readyStockQty,
    issuedQuantity: order.materialIssuedQty ?? order.producedQty ?? 0,
    isRejected: order.isRejected || order.status === 'rejected'
  }];
  const readyStockBypass = Number(order.toManufactureQty) === 0 && Number(order.readyStockQty) > 0;
  const activeItems = source.filter((item: any) => !(item.isRejected || item.rejected || item.status === 'rejected'));
  const orderIssueTotal = Math.max(0, Number(order.materialIssuedQty ?? order.stockJournalQuantity ?? order.producedQty) || 0);
  const orderReadyTotal = Math.max(0, Number(order.readyStockQty) || 0);
  const hasItemReady = activeItems.some((item: any) => item.readyStockQty !== undefined && item.readyStockQty !== null);
  const itemReadyTotal = activeItems.reduce((sum: number, item: any) => sum + Math.max(0, Number(item.readyStockQty) || 0), 0);
  const needsReadyFallback = orderReadyTotal > 0 && (!hasItemReady || itemReadyTotal === 0);
  const readyWeights = activeItems.map((item: any) => Math.max(0, Number(item.quantity) || 0));
  const readyWeightTotal = readyWeights.reduce((sum: number, value: number) => sum + value, 0);
  let assignedReady = 0;
  const hasItemIssue = activeItems.some((item: any) =>
    item.issuedQuantity !== undefined || item.actualIssuedQty !== undefined || item.producedQuantity !== undefined
  );
  const itemIssueTotal = activeItems.reduce((sum: number, item: any) =>
    sum + Math.max(0, Number(item.issuedQuantity ?? item.actualIssuedQty ?? item.producedQuantity) || 0), 0
  );
  // Some legacy and partially hydrated SQL orders contain the authoritative
  // order total but no item-level issue splits. Rebuild display rows from the
  // saved manufacturing plan in that case so the accounting matrix is usable.
  const needsIssueFallback = !readyStockBypass && orderIssueTotal > 0 && (!hasItemIssue || itemIssueTotal === 0);
  const issueWeights = activeItems.map((item: any) => Math.max(0, Number(item.toManufactureQty ?? item.quantity) || 0));
  const issueWeightTotal = issueWeights.reduce((sum: number, value: number) => sum + value, 0);
  let assignedIssue = 0;
  return source.map((item: any, index: number) => {
    const rejected = Boolean(item.isRejected || item.rejected || item.status === 'rejected');
    const ordered = Number(item.quantity) || 0;
    // A zero-manufacturing order went straight to QC from finished ready stock.
    // Its top-level deliverable quantity is not material issued to the factory.
    // Explicit saved issue quantities still take precedence if present.
    const explicitIssue = item.issuedQuantity ?? item.actualIssuedQty;
    const legacyProducedIssue = !readyStockBypass ? item.producedQuantity : 0;
    const orderIssueFallback = source.length === 1 && !readyStockBypass
      ? order.materialIssuedQty ?? order.producedQty ?? 0
      : 0;
    let issued = rejected ? 0 : Number(explicitIssue ?? legacyProducedIssue ?? orderIssueFallback);
    let readyStockQty = rejected ? 0 : Math.max(0, Number(item.readyStockQty) || 0);
    if (!rejected && needsReadyFallback) {
      const activeIndex = activeItems.indexOf(item);
      const isLastActiveItem = activeIndex === activeItems.length - 1;
      const share = readyWeightTotal > 0 ? orderReadyTotal * (readyWeights[activeIndex] / readyWeightTotal) : 0;
      readyStockQty = isLastActiveItem ? Math.max(0, orderReadyTotal - assignedReady) : Math.max(0, Math.floor(share));
      assignedReady += readyStockQty;
    }
    if (!rejected && needsIssueFallback) {
      const activeIndex = activeItems.indexOf(item);
      const isLastActiveItem = activeIndex === activeItems.length - 1;
      const share = issueWeightTotal > 0 ? orderIssueTotal * (issueWeights[activeIndex] / issueWeightTotal) : 0;
      issued = isLastActiveItem ? Math.max(0, orderIssueTotal - assignedIssue) : Math.max(0, Math.floor(share));
      assignedIssue += issued;
    }
    return {
      id: String(item.id || `item-${index}`), modelNumber: item.modelNumber || 'Item',
      productName: item.productName || item.name || item.modelNumber || 'Component',
      description: item.description || item.formattedLine || '', itemType: item.itemType || order.orderType || 'SKD',
      orderedQuantity: ordered, readyStockQty, actualIssuedQty: issued, unit: item.unit || 'pcs',
      isRejected: rejected, checked: !rejected && issued > 0, rawItem: item
    };
  });
}

/** The client selects rows; it cannot supply ledger identities or quantities. */
export function verifiedStockJvItems(order: any, selection?: any) {
  const rows = stockJvItems(order);
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Order item IDs must be unique before posting a JV.');
  if (rows.some(row => !Number.isFinite(row.actualIssuedQty) || row.actualIssuedQty < 0)) throw new Error('Invalid saved issued quantity.');
  if (selection !== undefined) {
    if (!Array.isArray(selection) || !selection.length) throw new Error('Select valid order items.');
    rows.forEach(row => { row.checked = false; });
    const seen = new Set<string>();
    for (const entry of selection) {
      const id = String(entry?.id || entry?.itemId || '');
      const row = rows.find(row => row.id === id);
      if (!row || seen.has(id) || typeof entry.checked !== 'boolean') throw new Error('Select each saved order item only once.');
      seen.add(id);
      if (row.isRejected && entry.checked) throw new Error('Rejected items cannot be posted.');
      for (const field of ['actualIssuedQty', 'issuedQuantity', 'quantity']) {
        if (entry[field] !== undefined && (entry[field] === null || entry[field] === '' || !Number.isFinite(Number(entry[field])) || Math.abs(Number(entry[field]) - row.actualIssuedQty) > 0.000001)) {
          throw new Error('Issued quantities changed or do not match the saved order. Reopen verification.');
        }
      }
      row.checked = !row.isRejected && entry.checked;
    }
  }
  if (!rows.some(row => row.checked && row.actualIssuedQty > 0)) throw new Error('Check at least one item with issued material.');
  return rows.map(({ rawItem, actualIssuedQty, itemType, ...row }) => ({
    ...row, quantity: actualIssuedQty, issuedQuantity: actualIssuedQty, materialType: itemType
  }));
}
