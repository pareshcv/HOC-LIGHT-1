/** Business-configured tax selection for order-entry lines.
 * A supplied tax rate is metadata, not proof of tax classification.
 * Never infer 5% from COB/DOB/driver descriptions.
 */
export type OrderLineTaxRate = 5 | 18;
export const DEFAULT_ORDER_LINE_TAX_RATE: OrderLineTaxRate = 18;
export const ORDER_LINE_TAX_OPTIONS = [5, 18] as const;
export function parseOrderLineTaxRate(value: unknown, supplyType?: string): OrderLineTaxRate {
  if (value === 5 || value === '5') {
    if (String(supplyType || '').trim().toLowerCase() !== 'other items') {
      throw new Error('5% selection is restricted to Other Items');
    }
    return 5;
  }
  if (value === 18 || value === '18') return 18;
  throw new Error('A 5% or 18% tax selection is required for each new order line');
}
export interface PiAuditIdentity {
  userId: string;
  displayName: string;
  dashboardRole: string;
}
export interface PiRevisionRecord {
  revisionId: string;
  parentRevisionId?: string;
  orderId: string;
  invoiceNumber: string;
  createdAt: string;
  createdBy: PiAuditIdentity;
  imageUrl: string;
  sourceSnapshot: {
    partyName: string;
    mobile?: string;
    lines: Array<{
      id: string;
      description: string;
      quantity: number;
      unitRate: number;
      gstRate: OrderLineTaxRate;
    }>;
    bankAmount: number;
    cashAmount: number;
  };
}
export function makePiShareCaption(bankAmount: number, cashAmount: number): string {
  const money = (n: number) => {
    if (!Number.isFinite(n) || n < 0) throw new Error('Invalid PI amount');
    return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  return `Bank Amount: ${money(bankAmount)}\nCash Amount: ${money(cashAmount)}`;
}
