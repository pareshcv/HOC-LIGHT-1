/** Compact column headings shared by operational and order-history matrices. */
export const ITEM_MATRIX_LABELS = {
  order: { short: 'Order QTY', full: 'Order quantity' },
  ready: { short: 'Ready STK', full: 'Total finished quantity / ready stock' },
  produce: { short: 'Produce QTY', full: 'Actual produce quantity' },
  issued: { short: 'Material Issued', full: 'Material issued by storekeeper' },
  bill: { short: 'Bill QTY', full: 'Total bill quantity' },
  total: { short: 'Total QTY', full: 'Total acceptable quantity' }
} as const;
