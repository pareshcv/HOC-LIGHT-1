/**
 * Remove internal pricing/billing fields from customer-facing order responses.
 * This function is immutable: never mutate the canonical order or MySQL records.
 * Customer-accessible audit timelines retain events and timestamps, while
 * nested commercial values and invoice identifiers are hidden.
 */
const PRIVATE_KEY = /(invoice|billing|stockjv|payment|gst|taxable|discount|subtotal|grandtotal|unitprice|totalprice|quotedprice|costprice|sellingprice|purchaseprice|rateper|price|amount|jvnumber|deliveryparts|pirevisions)/i;

const concealFinancialText = (value: string): string => {
  // Leave image/document URLs and inline image data untouched; permissioned
  // PI document sharing is still managed by customerVisiblePi separately.
  if (value.startsWith('data:') || value.startsWith('http://') || value.startsWith('https://')) return value;
  return value
    .replace(/(?:₹|INR\s*|Rs\.?\s*)[\d,]+(?:\.\d+)?/gi, '[financial details hidden]')
    .replace(/(Tax\s+Invoice\s+(?:No\.?\s*|#\s*|number\s*)?)[A-Za-z0-9][A-Za-z0-9/_-]*/gi, '$1[hidden]');
};

export function sanitizeCustomerOrderNestedFinancials<T>(value: T): T {
  if (typeof value === 'string') return concealFinancialText(value) as T;
  if (Array.isArray(value)) return value.map(v => sanitizeCustomerOrderNestedFinancials(v)) as T;
  if (!value || typeof value !== 'object') return value;
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (PRIVATE_KEY.test(key)) continue;
    result[key] = sanitizeCustomerOrderNestedFinancials(entry);
  }
  return result as T;
}

/**
 * Factory/Production/Store operational projection.
 * Financial PDFs/JVs/prices are private to commercial staff, but stages,
 * quantities and billingStatus remain so existing workflow boards still work.
 */
const INTERNAL_FINANCIAL_KEY = /^(?:invoice(?:Amount|Number|Date|PdfUrl|Total)?|finalInvoiceAmount|billedAmount|totalAmount|totalBilledAmount|taxableAmount|gstAmount|cgstAmount|sgstAmount|paymentTerms|paymentStatus|price|costPrice|unitPrice|totalPrice|sellingPrice|purchasePrice|quotedPrice|stockJvRecords|stockJv|lastJvNumber|piFileUrl|piFileName|piRevisions|currentApprovedPi|approvedPi|customerVisiblePi|inquiryPiFileUrl|inquiryPiFileName)$/i;

export function sanitizeOperationalOrderFinancials<T>(value: T): T {
  if (typeof value === 'string') return concealFinancialText(value) as T;
  if (Array.isArray(value)) return value.map(item => sanitizeOperationalOrderFinancials(item)) as T;
  if (!value || typeof value !== 'object') return value;
  const safe: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (INTERNAL_FINANCIAL_KEY.test(key)) continue;
    safe[key] = sanitizeOperationalOrderFinancials(entry);
  }
  return safe as T;
}
