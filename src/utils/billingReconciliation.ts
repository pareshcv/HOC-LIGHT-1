export type SplitInvoicePart = {
  quantity: number;
  invoiceAmount: number;
  status?: string;
};

export type SplitBillingProgress = {
  billedQuantity: number;
  totalInvoiceAmount: number;
  complete: boolean;
};

/** Aggregate only recorded split invoices; old receivables are intentionally excluded. */
export function calculateSplitBillingProgress(
  parts: SplitInvoicePart[],
  targetQuantity: number,
): SplitBillingProgress {
  const included = (Array.isArray(parts) ? parts : []).filter(part =>
    ['billed', 'dispatched'].includes(String(part?.status || 'billed').toLowerCase())
  );
  const billedQuantity = Math.round(included.reduce(
    (sum, part) => sum + Math.max(0, Number(part.quantity) || 0), 0
  ) * 1000) / 1000;
  const totalInvoiceAmount = Math.round(included.reduce(
    (sum, part) => sum + Math.max(0, Number(part.invoiceAmount) || 0), 0
  ) * 100) / 100;
  const target = Math.max(0, Number(targetQuantity) || 0);
  return { billedQuantity, totalInvoiceAmount, complete: target > 0 && billedQuantity >= target };
}

export function compareFinalInvoiceToPi(expectedPiAmount: number, finalInvoiceAmount: number) {
  const expected = Math.round((Number(expectedPiAmount) + Number.EPSILON) * 100) / 100;
  const actual = Math.round((Number(finalInvoiceAmount) + Number.EPSILON) * 100) / 100;
  const difference = Math.round((actual - expected + Number.EPSILON) * 100) / 100;
  return { expected, actual, difference, matched: Math.abs(difference) < 0.01 };
}
