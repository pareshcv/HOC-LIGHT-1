# Internal Proforma Invoice Generator – implementation plan

## Entry point and preservation
- Accounting Dashboard > Order PI Pending > existing order PI modal.
- Keep the current RichWhatsAppPasteBox manual upload, immutable PI revisions and Sales Representative / Sales Head verification flow.
- Reuse order party, mobile, items, quantities, quoted prices, sales instructions and existing backend revision/upload endpoint.
- Add a Generate PI editor and preview; never overwrite the original order lines while editing an invoice draft.

## Draft fields
- PI number, date, order ID, party name, mobile and city; no issuer brand, company name or logo in the rendered invoice.
- Item description, quantity, unit, rate, line amount, GST rate and tax mode.
- Payment mode Cash / Bank / Split, optional bank percentage, bank details only when applicable, commercial terms and remarks.
- Default rates from sales quotation; Accounting can edit. Flag missing rates and block final issue until resolved.
- GST 5% / 18% per line, with a user-reviewed HSN mapping. Box-related products described by the business may be proposed as 5%, but must not be hardcoded as legally verified; ambiguous items require manual classification.

## Calculations
- Inclusive tax: taxable = entered total / (1 + GST rate).
- Exclusive tax: GST = taxable total × GST rate.
- Mixed-rate lines calculated individually, then summed.
- Payment percentage allocates the amount due between bank and cash; it does NOT change the taxable supply or remove GST on the cash portion.
- Round currency at line level, reconcile the final allocation and display a separate 5%/18% breakdown.

## Preview and workflow
- Responsive form and print-ready A4 invoice with a separate image/PDF export path.
- Generate -> preview -> confirm/upload -> PI revision -> sales review/approval.
- Keep previous upload route as fallback and persist immutable document revisions and audit fields.
- Validate party, positive quantities, finite rates, payment percentage, file size and authorization.
- Tests: mixed 5/18 rates, inclusive/exclusive, zero, invalid percentages, decimal rounding, cash-only, bank-only and split.

## Status
Initial draft PR: shared calculation module added. UI, export, persistence, approval integration and automated tests are **not implemented yet**. Do not merge until implemented and reviewed.
