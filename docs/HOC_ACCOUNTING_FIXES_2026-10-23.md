# Accounting review and screenshot corrections — 2026-10-23

Base: main `086b8f9b754a09a84b03a16eafefde499c108745` (merged PR #59).
Owner explicitly requested these fixes, a new PR, and integration into main.

## Result

- Stock JV and Billing matrices retain Sales Representative/Sales Head quoted prices. Removed the unused Approved PI Rate / Approved PI Amount / Quantity columns and commercial-reference notice blocks from Accounting views.
- Accounting PI creation remains a photo/document upload workflow. Removed the optional manual line-price editor and its component state/payload, including the stale-price path through Upload New Revision. Historical approvals, uploaded documents, financial snapshots, and API backward compatibility remain intact.
- Stock JV posting derives model, description, unit, rejection state and issued quantities from saved order data. The browser submits selected row IDs and checkbox state. Unknown/duplicate rows, tampered quantities, rejected selections, invalid issued quantities and all-zero selections are rejected before saving. Legacy rows have deterministic fallback IDs; UI and server use the same resolver. Ready stock is excluded from issued-material JV quantities. Existing posted journals remain immutable.
- Order History and universal item formatting share one correctly escaped mobile-number detector; ordinary catalogue models such as HOC-213 and 101 are retained.
- Billing History uses the shared two-axis scrolling container. Matrix scrolling allows vertical page/modal movement and horizontal table movement. At a nested scroll boundary, a cancelable gesture is handed to the nearest scrollable ancestor without also applying native scrolling. Enquiry tables allow vertical chaining; pipeline tabs no longer restrict touch to horizontal movement.
- Accounting distribution and pipeline tabs have exactly eight operational/history stages. Factory Running Orders and Profile & Password remain sidebar entries. Embedded Admin has a separate Accounting Factory Running Orders menu entry; the existing Admin Profile menu remains available.

## Verification

- `npm run lint`: PASS.
- `npm test`: 34 groups passed, zero failed. Added canonical stock-JV, explicit-zero, ready-stock, legacy-row, duplicate/forged item, forged quantity and phone-model checks. API tests verify HTTP 400 and no save for invalid JV input, and verify document-only PI revision creation.
- `npm run test:lighting-simulator`: PASS.
- `npm run build`: PASS, frontend and backend. Existing large frontend bundle warning remains.
- `node scripts/testAccountingBrowser.mjs`: PASS against the built application, synthetic fixtures and intercepted local API responses only. Chromium 153; 390×844 mobile touch viewport and 1440×1000 desktop viewport.
  - JV/Billing omit PI columns/notices and retain quoted rates.
  - JV matrix horizontal touch scrolling works.
  - Mobile Billing History horizontal swipe and vertical page movement work from the table interior.
  - Long matrix scrolls internally, then hands an upward swipe at its bottom to the enclosing modal.
  - Desktop sidebar running-orders and profile entries work independently of the eight-stage pipeline.
  - Admin sidebar opens Accounting running orders; embedded Billing History supports horizontal swipes and vertical Admin-pane scrolling.

The optional browser runner needs Playwright installed. `HOC_PLAYWRIGHT_MODULE` may point to an available Playwright ES module and `HOC_CHROMIUM_PATH` may point to a Chromium executable. Run after building. All API requests are mocked; external requests are blocked.

## Scope limits

No production database writes, migrations or historical ledger rewrites were performed. Browser checks used emulation rather than a physical Android/iOS device. Live Hostinger/MySQL restart persistence, physical-device push/photo recovery and the wider legacy API/document-security audit were not exercised by this correction. No separate Hostinger deployment was triggered by this work; hosting configured to auto-deploy main may react to the requested merge.
