import type { ItemTaxPercentage } from './orderItemTax';
/** Business-configured tax selection for order-entry lines.
 * A supplied tax rate is metadata, not proof of tax classification.
 * Never infer 5% from COB/DOB/driver descriptions.
 */
export type OrderLineTaxRate = ItemTaxPercentage;
export const DEFAULT_ORDER_LINE_TAX_RATE: OrderLineTaxRate = 18;
export const ORDER_LINE_TAX_OPTIONS = [0, 5, 12, 18, 28] as const;
export function parseOrderLineTaxRate(value: unknown, _supplyType?: string): OrderLineTaxRate {
  const rate = Number(value);
  if (ORDER_LINE_TAX_OPTIONS.includes(rate as OrderLineTaxRate)) return rate as OrderLineTaxRate;
  throw new Error('Choose a valid GST slab: 0%, 5%, 12%, 18%, or 28%.');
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
