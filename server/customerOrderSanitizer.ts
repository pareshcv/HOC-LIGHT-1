/**
 * Remove internal pricing/billing fields from customer-facing order responses.
 * This function is immutable: never mutate the canonical order or MySQL records.
 * Customer-accessible audit timelines retain events and timestamps, while
 * nested commercial values and invoice identifiers are hidden.
 */
const PRIVATE_KEY = /(invoice|billing|stockjv|payment|gst|taxable|discount|subtotal|grandtotal|unitprice|totalprice|quotedprice|costprice|sellingprice|purchaseprice|rateper|price|amount|jvnumber|finishedstockchange|stockchangejv|deliveryparts|pirevisions|instructionhistory|currentapprovedpi|approvedpi|sourceinquirypihistory|inquirypifile|pifile|lineprices|snapshot)/i;

const concealFinancialText = (value: string): string => {
  // Leave image/document URLs and inline image data untouched; permissioned
  // PI document sharing is still managed by customerVisiblePi separately.
  if (value.startsWith('data:') || value.startsWith('http://') || value.startsWith('https://')) return value;
  return value
    .replace(/(quoted (?:unit |reference )?price[^\n]*?)(?:from|to)\s+(?:₹|INR\s*|Rs\.?\s*)?[\d,.]+/gi, '[price details hidden]')
    .replace(/(?:₹|INR\s*|Rs\.?\s*)[\d,]+(?:\.\d+)?/gi, '[financial details hidden]')
    .replace(/(Tax\s+Invoice\s+(?:No\.?\s*|#\s*|number\s*)?)[A-Za-z0-9][A-Za-z0-9/_-]*/gi, '$1[hidden]');
};

export interface CustomerOrderSanitizerOptions {
  /** Allow staff with accounting permission to read invoice and billing data. */
  includeAccountingData?: boolean;
  /** Accounting needs quoted rates to prepare the PI. */
  includeQuotedPrice?: boolean;
  /** Allow authorized factory/production/store staff to read internal instructions. */
  includeInstructionHistory?: boolean;
}

export function sanitizeCustomerOrderNestedFinancials<T>(
  value: T,
  options: CustomerOrderSanitizerOptions = {},
  depth = 0
): T {
  if (typeof value === 'string') return (options.includeAccountingData ? value : concealFinancialText(value)) as T;
  if (Array.isArray(value)) return value
    .filter(entry => options.includeQuotedPrice || !entry || typeof entry !== 'object' ||
      !['PRICE_UPDATED', 'QUOTED_PRICE_UPDATED'].includes(String((entry as any).stage || '').toUpperCase()))
    .map(v => sanitizeCustomerOrderNestedFinancials(v, options, depth + 1)) as T;
  if (!value || typeof value !== 'object') return value;
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const operationalInstructionLedger = depth === 0 && options.includeInstructionHistory === true && key.toLowerCase() === 'instructionhistory';
    const isQuotedPrice = key.toLowerCase() === 'quotedprice';
    const protectedFromAccountingAccess = /(costprice|sellingprice|purchaseprice)/i.test(key) ||
      (/quotedprice/i.test(key) && !options.includeQuotedPrice);
    if (PRIVATE_KEY.test(key) && !operationalInstructionLedger &&
        !(isQuotedPrice && options.includeQuotedPrice === true) &&
        (!options.includeAccountingData || protectedFromAccountingAccess)) continue;
    result[key] = sanitizeCustomerOrderNestedFinancials(entry, options, depth + 1);
  }
  return result as T;
}
