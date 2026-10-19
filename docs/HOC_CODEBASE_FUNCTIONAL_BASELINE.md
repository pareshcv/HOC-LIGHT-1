# HOC Lighting — Codebase Functional Baseline and Preservation Rules

**Repository:** `pareshcv/HOC-LIGHT-1` (private)
**Static source snapshot date:** 2026-10-19
**Production-code baseline commit:** `583d553475cc779cf9cc72d0f907429288316e4e`
**Status:** Static source inspection. NOT a live end-to-end certification or production database backup.

> This document is a standing change-control reference. Treat working behavior as a contract. Future changes should be additive and minimal, with explicit approval before changing existing business rules. Compare against the baseline and re-audit after every release. The codebase is the ultimate source of truth; this record is an aid, not a substitute for checking code and tests.

## 1. System architecture

- **UI:** React 19 + TypeScript, Vite 6, TailwindCSS 4, Lucide and Recharts. `src/main.tsx` initializes the application; `src/App.tsx` manages hash-based navigation, role-based screens, global modals and operational alerts.
- **Server:** Node.js + Express in `server.ts`; CRM/member/order business routes in `server/crmServer.ts`, mounted under `/api`. `server.js` launches the production build from `dist/server.cjs`; Vite builds the frontend.
- **Shared types:** `src/types.ts`: Product, Category, WebsiteSettings, SalesRepresentative, Customer, MemberUser/MemberRole, EnquiryRecord, OrderRecord, OrderItem, OrderRequestRecord, HoldRecord, material/stock/PI/QC and compatibility rules. These are *cross-module contracts*.
- **State providers:** `CatalogueContext` for products/categories/site settings/admin and enquiry/gallery state; `CustomerAuthContext` for customer/rep/member sessions, roles and permissions; `WishlistContext` for cart/quantity/customer target; `DocumentViewerContext` for photo/document/PDF viewing, zoom, navigation, download, share, copy and print.
- **Server persistence:** `server/mysqlAdapter.ts` creates and synchronizes relational MySQL tables and the `hoc_kv_store` canonical snapshot; `server/persistenceUtils.ts` handles serialized writes/merge behavior; `server/mysqlConfigStore.ts` stores DB settings. `server.ts` hydrates MySQL before serving database-backed APIs and guards JSON success responses until MySQL confirms pending writes. Relational reconciliation/recovery and deleted-record tombstones must be preserved.
- **Uploads and attachments:** Local persistent upload location resolution in `server/uploadStorageUtils.ts`; optional Cloudflare R2 in `server/r2Storage.ts`; photo, PI, invoice, brochure and document upload routes in both server files.
- **PWA:** `public/manifest.json`, `public/sw.js`, icon utilities and site-setting-controlled application identity.
- **Compatibility:** `src/utils/compatibilityEngineUtils.ts` and `src/components/admin/ProductCompatibilityLogicManager.tsx` use backend compatibility logic to constrain catalogue product configuration.
- **Existing references:** `docs/MYSQL_DATABASE_ARCHITECTURE.md` and `HOSTINGER_DEPLOYMENT_GUIDE.md`; validate against *actual code* before acting because historic documentation may be stale.

## 2. Navigation and role entry points

The application uses URL hashes, not React Router. Preserve deep-link and reload behavior in `src/App.tsx`.

| Hash / view | Screen | Access contract |
|---|---|---|
| `#home`, `#products`, `#categories`, `#product/{slug}`, `#about`, `#contact`, `#privacy`, `#terms` | Public catalogue, product details and information | Public catalogue and appropriate logged-in sales/customer browsing; operational factory/production/store/accounting staff are redirected to their workspaces |
| `#auth`, `#login`, `#register` | `AuthPortal` | Unified customer/rep/member/admin authentication |
| `#customer-dashboard` / `#account` | `CustomerDashboardPage` | Authenticated customer |
| `#rep-dashboard` / `#seller-crm` | `SalesRepDashboardPage` | Authenticated sales representative; sales-head role has its dedicated mode |
| `#sales-head-dashboard` | Sales-head version of `SalesRepDashboardPage` | `SALES_HEAD` |
| `#factory-manager` / `#factory` | `FactoryManagerDashboardPage` | `FACTORY_MANAGER` or admin |
| `#store-keeper` | `StoreKeeperDashboardPage` | `STORE_KEEPER_WAREHOUSE` or admin |
| `#production-manager` | `ProductionManagerDashboardPage` | `PRODUCTION_TEAM` or admin |
| `#accounting-dashboard` | `AccountingDashboardPage` | `ACCOUNTING` or admin |
| `#admin` | Admin layout/dashboards | Main admin credentials |
| `#order-detail/{id}` | `OrderDetailHistoryPage` | Authorized signed-in user; back route depends on role |
| `#order-search` / `#search-orders` | `UniversalOrderSearchPage` | Authenticated staff/admin/rep |

**Important:** Screen gating in React is not sufficient on its own. Backend authentication and object-level authorization must also be checked on any new endpoint.

## 3. Public website and product purchasing journey

| Area | Source files | Present functional behavior to preserve |
|---|---|---|
| Home/branding | `HomePage`, `Header`, `Footer`, `WhyChooseUsSection`, `HeroProductHighlightCarousel`, logo components | Dynamic settings-driven branding, navigation, category/product highlights, calls-to-action, mobile and desktop layouts |
| Product listing and detail | `ProductsPage`, `CategoriesPage`, `ProductCard`, `ProductDetailPage` | Filtering and lookup, product variations/specifications, product-specific pricing/quantity/compatibility selections, images, enquiry/cart/share paths |
| Product gallery | `ProductGalleryModal`, `DocumentViewerContext` | Image navigation, zoom/pan, gestures, download, document/PDF previews and share/photocopy utilities |
| Enquiries and sharing | `EnquiryModal`, `ShareProductModal`, `ShareBrochureModal` | CRM inquiry posting, WhatsApp sharing, customer selection and brochure download |
| Cart / RFQ | `WishlistContext`, `WishlistDrawer`, `SelectCustomerForCartModal` | Multi-item cart, custom item preservation, quantities, assigned/selected customer, CRM/order entry and WhatsApp |
| PWA/site mobile | `PwaInstallBanner`, `PWAInstallButton`, `MobileBottomNav`, `OfflineIndicator` | Install guidance, mobile navigation, offline status |
| Lighting simulator | `LightingSimulatorSection`, `AdminLightingSimulatorTab`, `server/lightingSimulatorUtils.ts` | Public scene viewer and main-admin simulator records, ordering, visibility, duplicate/archive and image updates in MySQL |

## 4. Login, users, staff controls and permissions (CRITICAL)

- **Customer registration/login:** Customer account registration, verification, login, password recovery, username recovery, password change and rep-reference contact are routed in `server/crmServer.ts` and handled in `CustomerAuthContext.tsx` / `AuthPortal.tsx`.
- **Staff identities:** `MAIN_ADMIN`, `SALES_HEAD`, `SALES_REPRESENTATIVE`, `FACTORY_MANAGER`, `STORE_KEEPER_WAREHOUSE`, `PRODUCTION_TEAM`, `ACCOUNTING`; member and sales-representative records may be linked. Do not treat customers as staff.
- **Member management:** `AdminMemberManagementTab` and CRM member APIs create, update, activate/inactivate, change role, reset passwords, delete, set targets and fine-grained permissions (custom order, direct factory order, edit/order timeline).
- **Quick Controls:** `src/pages/admin/AdminQuickControls.tsx` calls `/api/admin/quick-controls/inactivate-all` and `activate-all` in `server.ts`. These operations act on **staff members and sales reps** (not `db.customers`), persist to MySQL and revoke staff sessions when locking. The temporary global sign-in lock is checked in CRM auth middleware.
- **Customer invariant:** Customer accounts must remain sign-in capable during a staff-only lock *if individually active*; customers may only be inactivated/reactivated via customer-specific admin actions. Their existing sessions should not be invalidated by staff-only bulk controls.
- **Customer-order nuance:** Customer login availability and customer order-placement availability are separate: customer ordering can be paused if their assigned rep is inactive (`/api/orders` and UI permissions). Do not conflate this with customer account deactivation.
- **Security invariant:** Every privileged mutation must verify role and ownership server-side; invalidated/inactive identities must not regain access through alternate token/storage paths.

## 5. CRM, enquiries and sales management

- `SalesRepDashboardPage.tsx`: representative's inquiries pipeline, customer directory, order list, item edits, reminders, won/rejected decisions, PI approval/rejection, customer editing/activation and account password flow.
- `SalesHeadDashboardPage.tsx`, `SalesHeadTeamOverview.tsx`: team performance, representative visibility, customer reassignment and oversight.
- `CrmManagementTab.tsx`: admin-wide CRM inquiry/order lists, filters, stages, representatives, customers, targets, reassignments, CSV exports and order modification.
- `CustomOrderFloatingModal.tsx`: multi-line custom factory form; customer inquiry, CRM submission, direct factory submission or cart depending on role/context; item autocomplete, quantities, unit and optional quoted price.
  - **Current UI contract (2026-10-19 baseline):** Supply Type dropdown choices are **Finish/Housing only**; description is disabled until one is selected; changing type clears description; suggestions use the selected supply type; quantity/unit remain; price field appears when checkbox is checked for authorized roles; all order submissions use selected supply type.
  - **Legacy compatibility:** Existing models, historical order data, the shared `SupplyType` union, and product/other inquiry flows may still have SKD. Do **not** remove historical SKD globally merely because this custom-order dropdown excludes it.
- `DirectFactoryOrderModal.tsx`: alternate multi-item direct factory modal with description, quantity and unit; submit to direct factory API.
- `ConvertInquiryModal.tsx`: converts existing enquiries to orders and preserves item details, supply modes and quantity/unit; it currently includes historic SKD support.
- `EnquiryReminderModal.tsx`: reminder set, complete and clear.
- Backend `/crm/enquiries/*`, `/crm/custom-order`, `/crm/direct-factory-order`, `/crm/inquiries/:id/pi`, `/sales-reps/*`, `/customers/*`, `/crm/stats` are part of this workflow.
- Supply-type-specific item suggestions are served by `/crm/order-item-suggestions` and MySQL tables seeded from `server/orderItemSuggestionSeed.ts`; preserve separation between Finish and Housing catalogue suggestions.

## 6. Factory + store + production + QC + dispatch lifecycle

A typical *possible* workflow, subject to mode/permissions, is:
`Customer/Rep/Custom Order` → `CRM enquiry or direct/order record` → `Sales/PI decision` → `Factory manager routing` → `Production stock check / store material issue` → `Production material acceptance and assembly` → `QC` → `Packing` → `Dispatch` → `Accounting/Billing/Stock JV` → `Order history`.

Stages may follow different paths for ready-stock, housing/SKD, rejection, partial quantities, direct orders, hold and cancellation. Do not hard-code a single linear path.

- **Factory Head** (`FactoryManagerDashboardPage.tsx`): incoming orders, department routing, inspect technical specification, stage navigation, cancellations and alerts. Route: `POST /orders/:id/route-division`.
- **Store Keeper** (`StoreKeeperDashboardPage.tsx`): material issue, per-item issued quantities, store notes, packing/dispatch where applicable, status/alerts and cancellation request. Routes: `/orders/:id/store-issue-material`, `/packing-done`, `/dispatch-done`.
- **Production** (`ProductionManagerDashboardPage.tsx`): ready-stock vs manufacture breakdown, requisition, material acceptance, production complete, QC check, packing and dispatch; upload photos. Routes: `production-stock-check`, `production-accept-material`, `production-complete`, `qc-verify`, `packing-done`, `dispatch-done`.
- **Shared order components:** `OrderItemMatrixTable`, `OrderStagePhotosGrid`, `PhotoUploadModal`, `PipelineStageTabs`, `PipelineDistributionCards`, `UrgentStamp`, `ShopCardTitle`, `OperationalDashboardLayout`.
- **Order edit and rejection:** Rejecting a line must not count it toward active ordered, accepted, manufactured, packed, dispatched or billed quantities; preserve unit and per-item state, audit and notifications.
- **Order detail and history:** `OrderDetailHistoryPage` displays complete timeline/audits, holds, resume, requested cancellations and admin decisions. Backend protects terminal cancellations from subsequent workflow mutations.
- **Requests & approvals:** `AdminOrderRequestsTab`, `/orders/:id/requests`, `/orders/requests/:reqId/decision`, `/orders/:id/request-approval`, `/orders/:id/admin-approval-decision`. Preserve status transitions and admin authority.
- **Universal search:** `UniversalOrderSearchPage` + `/orders/universal-search`, with proper filters and role visibility.
- **Notifications:** role-targeted `/notifications`, `/admin/alerts` and acknowledge/read; order ID, shop and actor must stay linked.

## 7. Accounting, invoice, PI and printing

- `AccountingDashboardPage`: inquiry estimate PIs; master order PI creation/revisions/verification; stock journal (JV) issue-posting and ledger; commercial tax billing with invoice number/amount/PDF; history and transport audit. Data comes from `/orders`, `/crm/inquiry-pis`, `/accounting/stock-jv-history` etc.
- `ProformaInvoiceMatrixView`: PI line display. `ThermalPackingSlip`, `ThermalPrintModal`, `PrintOrderSelectorModal`, `src/utils/thermalPdfGenerator.ts`: printable/thermal documents and selected orders.
- Preserve distinction between **quoted price** (custom-order reference), **PI** (commercial quotation), **billing amounts** (actual invoice), and stock consumption. Price checkbox must not silently modify manufacturing cost/amount or unit price in unrelated modules.
- Do not silently change PI versions, amount calculations, document history, financial visibility control `settings.customerFinancialDataEnabled`, stock JV or billing statuses.

## 8. Admin, catalogue, settings, audit and data tools

- `AdminDashboardPage` and `AdminLayout`: admin overview and embedded operational modules, database health/recovery, entry points and controls.
- `AdminProductsPage`, `AdminCategoriesPage`: catalogue CRUD, products/variants/specifications, statuses, categories, ordering/duplication, product photos.
- `AdminSettingsPage`, `SectionCustomizationManager`: company identity, brand logos, colors, section layouts/content, brochure, contact links, site visibility, PWA icon and application names.
- `ProductCompatibilityLogicManager`: model/CCT/driver and wattage compatibility; public ProductDetail consumes these rules.
- `AdminOrderRequestsTab`: approvals, order modifications and cancellation decisions.
- `AdminHistoryCleanerTab`: destructive history cleanup preview/execution; restrict to main admin and validate selected entity categories before deletion.
- `server.ts`: database connection test/status, snapshot import/export, reconciliation/recovery, upload storage checks, R2 migrations, product PDF and sitemap/robots endpoints.
- **Do not reset live MySQL**, remove tombstones, alter log history, or purge customer/order data in deployments.

## 9. API surface summary (source-derived)

Route families in `server.ts`: `/api/products`, `/api/categories`, `/api/settings`, `/api/enquiries`, `/api/auth/*` (admin), `/api/admin/*`, `/api/lighting-simulators`, `/api/brochure`, `/api/upload`, static/PWA routes.

Route families in `server/crmServer.ts` (mounted at `/api`): `/auth/customer/*`, `/auth/rep/login`, `/auth/member-login`, `/auth/validate-session`, `/customers/*`, `/sales-reps/*`, `/members/*`, `/crm/*`, `/orders/*`, `/accounting/*`, `/material-requests/*`, `/stock-general`, `/notifications/*`, `/admin/alerts/*`, `/admin/history-cleaner/*`, `/upload/*`.

See `HOC_API_ROUTE_BASELINE.md` for a method/path/line-number inventory. Parameter names, response shapes and permissions must be checked in actual handlers.

## 10. Data model and persistence invariants

- Primary entities: products, categories, website settings, reviews/enquiries, customers, sales reps, members, orders + items, requests, notifications, audit and OTP logs, stock/material/JV records, PI revisions, photos, billing, holds, compatibility rules, simulator records and suggestion catalogues.
- MySQL schema tables initialized in `server/mysqlAdapter.ts` include `hoc_kv_store`, `products`, `categories`, `orders`, `order_items`, `enquiries`, `members`, `customers`, `settings`, `admin_audit_logs`, `deleted_records`, simulator tables and suggestion/import tables.
- The snapshot + relational merge relies on *persistent record IDs*, revision/write ordering, deletion tombstones and migration compatibility. Modifying object keys, IDs or normalization functions can affect every dashboard and exports.
- A failed MySQL startup/hydration should not transparently replace existing live data with defaults. DB backup, schema comparison and rollback plan required before migrations.
- Uploaded assets (images, brochure and customer documents) must survive Hostinger deployment folder changes; do not change public URLs without migration.

## 11. Automated regression checks already present

`package.json`:
- `npm run lint` → `tsc --noEmit`
- `npm test` → `scripts/runTests.ts`
- `npm run test:lighting-simulator` → `scripts/testLightingSimulator.ts`
- `npm run build` → Vite frontend + esbuild backend bundle.
- `npm start` → production entry `server.js`.

The existing test script covers global staff lock vs customer authentication, lock duration, suggestion normalization/seed counts, legacy custom order formatting, terminal cancellations/admin deletion, chart status, database tombstones and merge, upload path resolution, static PWA assets and PDF generator export.

**Audit limitation:** Merely inspecting these tests does NOT mean they passed. No live Hostinger MySQL, roles, browser, uploaded media, deployment, or order posting was modified or validated during this source audit.

## 12. Areas requiring special risk review before future changes

1. **Auth middleware/token validation and object-level rights:** Several CRM routes declare no inline `requireRoles`; the global middleware and handler authorization need focused tests. Treat this as a *review task*, not a confirmed vulnerability.
2. **Customer vs staff activation:** Staff-only access locks must never mutate `db.customers`; ensure expired timer and remaining inactive status behave as intended. Test both independently.
3. **Order state machine and quantity math:** Ready-stock/partial issue, rejected items, QC, packing, billing, transport and notifications must remain mutually consistent.
4. **MySQL durability:** Write acknowledgments, startup guards, relational snapshots, tombstones, reconciliation and persistent uploads need deployment-mode testing.
5. **Historical SKD support:** Only custom-order dropdown was narrowed. Other product/catalogue and legacy SKD behaviors must not be accidentally removed.
6. **Exports, sharing and PDFs:** Print layout, WhatsApp deep links, document viewer, photo access and invoice downloads must still work on mobile.
7. **Destructive operations:** Database import, purge, cancellation and record deletion always require backup and explicit administrator intent.

## 13. Standing development agreement

For every new task:
1. Identify exact requested delta and affected screen/role.
2. Trace UI → context/state → API → data schema → notifications/PDF/export → other dashboards.
3. Capture baseline behavior and at least one positive and one negative test (including other roles).
4. Make the smallest additive change; do not reformat or rewrite unrelated code.
5. Preserve old record formats and APIs; migrations/backfills only when expressly approved.
6. Run tests, TypeScript check, build, and role/flow smoke tests; document any test not run.
7. Review `git diff`, avoid credentials/customer records in Git, push only reviewed changes.
8. Verify Hostinger deployment **separately**; GitHub push is not proof of a successful deployment.
9. Update this baseline, source index and route catalog if behavior/contracts are intentionally changed.
10. If any existing functionality must change, obtain the owner's explicit instruction and enumerate the impact *before* modifying it.

**Protected functions are not an automatic ban on bug fixes**: targeted bug fixes, security fixes and newly approved features are allowed, but each must preserve unrelated contracts and have a measurable rollback path.

## 14. 2026-10-19 — Universal sign-in keyboard flow fix

Relevant files: `src/components/auth/AuthPortal.tsx`, `src/utils/loginKeyboardUtils.ts`, `scripts/runTests.ts`.

- **User ID / mobile + Enter:** prevent implicit form submission and advance keyboard focus to the password field only.
- **Password + Enter:** submit the sign-in form. The explicit Sign In button still submits.
- **No password supplied:** do not show invalid-credentials feedback; return focus to the password field without calling authentication.
- **Credentials supplied:** keep existing unified login, role checks, disabled-account rules, and generic invalid-credentials feedback for a failed authentication attempt.
- **Composition and unrelated keys:** do not intercept IME Enter or unrelated keys.
- **Regression evidence:** the extracted, Git-blob-SHA-verified keyboard helper passed 8 isolated Node assertions. The complete npm test, Vite build and live browser tests were not executed as part of this change. Repeat full tests prior to production sign-off.

This is a keyboard/interaction change only; no backend login behavior, account activation, database schema, permissions, or historical order handling was altered.
