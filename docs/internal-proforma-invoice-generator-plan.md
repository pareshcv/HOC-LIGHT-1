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

## Clarified user requirements (2026-11-23)
- All seven existing supply types: default and required 18% per newly added order line.
- Only explicit empty packaging boxes entered in Other Items may be assigned 5%; do not treat driver enclosures as boxes.
- Tax selection is mandatory at the point of adding a new Other Items row; persist on the order line and propagate through sales, accounting, history and PI revisions.
- Payment split is a percentage entered per line. Preserve both bank and cash allocations for image sharing.
- Order PI and Inquiry PI should both support generation and immutable revision history.
- Every revision should preserve its own generated image, editor snapshot, actor name, dashboard role, timestamp and parent revision reference.
- Reopening a revision starts a new editable draft; do not mutate prior images or historical records.
- Customer-facing document should resemble the supplied minimal Excel example: plain PROFORMA INVOICE heading, party, mobile, payment, item/qty/rate/amount and totals; no branding or internal instructions.
- Preserve manual upload and sales approval routes.

## Critical boundary
The requested bank-only GST calculation cannot be represented as a tax-compliant invoice merely because the remainder is collected in cash. Do not implement tax suppression on the cash portion. Keep bank/cash commercial payment allocation separate from the GST liability; an accountant can verify any genuinely non-taxable items before invoice issue.

## Implementation progress
- Added shared calculator (full line tax and bank/cash allocation).
- Added explicit line-tax selection validator, PI revision record types and share caption helper.
- **Not yet wired** into order-entry forms, server persistence, Accounting modal, image generator, approval or revision endpoints. No tests or build run.

## Payment calculation UI review (2026-11-23)
- Screenshot showed ₹25,600 base, 50% bank and 50% cash with incorrect equal payable amounts.
- Commercial estimate: bank base ₹12,800, cash base ₹12,800; bank-portion rate calculation ₹1,979 (₹2,500 × 5% + ₹10,300 × 18%), bank payable ₹14,779, cash payable ₹12,800, combined ₹27,579.
- Added Transportation Charges before adjustments: 18% added to bank mode and split bank side; cash-only transportation is entered as the final cash amount without an additional tax uplift.
- Added signed Round Off, Old Bank Amount, Old Cash Amount; all displayed with two decimals.
- For bank-only and split, round off applies to bank; cash-only applies to cash.
- Bank/cash figures included in generated image and accompanying share caption.
- Taxable liability cannot be inferred from payment medium: the above is a commercial split estimate, not verified GST treatment.
- Pending: browser/device verification, image attachment persistence, approval/revision integration, suggestion tax master, and build/tests.
