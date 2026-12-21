# Old / New / Gemini View Parity Audit — Phase 1

## Architecture observed
See [`SHARED_ERP_CORE_RULES.md`](./SHARED_ERP_CORE_RULES.md) for the required future change workflow and layer boundaries.

- Old View is built from `src-legacy/`.
- New View and Gemini View share the `src/` application; Gemini presentation is selected by the view setting and scoped styles.
- Both application trees contain matching relative paths, but matching paths are not necessarily the same implementation.

## Inventory snapshot
At the `main` revision audited for Phase 1, there are **60 divergent relative source files** shared by path between `src/` and `src-legacy/`. A difference is not automatically a defect: presentation files can intentionally differ. Every difference must be classified as one of:
1. **Presentation-only** — intentionally view-specific layout, typography, colors, navigation, or view composition.
2. **Shared software behavior** — business rules, validation, calculations, permissions, data mapping, API/cache/auth behavior, media handling, or workflow state. These must have one canonical implementation.
3. **Mixed responsibility** — split presentation from software logic before parity is enforced.

## Divergent-file inventory
The list is a review inventory, not an instruction to overwrite Legacy with New/Gemini. Each file needs behavior-level review and relevant regression tests before reconciliation.

- `App.tsx`
- `components/ConvertInquiryModal.tsx`
- `components/CustomOrderFloatingModal.tsx`
- `components/Header.tsx`
- `components/ShareBrochureModal.tsx`
- `components/ShareProductModal.tsx`
- `components/SidebarMenuDrawer.tsx`
- `components/admin/AdminMemberManagementTab.tsx`
- `components/admin/AdminOrderRequestsTab.tsx`
- `components/admin/CatalogueStudio.css`
- `components/admin/CrmManagementTab.tsx`
- `components/common/MatrixScrollContainer.tsx`
- `components/common/OrderItemSuggestionInput.tsx`
- `components/common/RichWhatsAppPasteBox.tsx`
- `components/common/SelectPopupHandler.tsx`
- `components/crm/SalesCrmMasterHub.tsx`
- `components/dashboard/CompanyRunningOrdersTab.tsx`
- `components/dashboard/EnquiryItemTable.tsx`
- `components/dashboard/InternalProformaInvoiceGenerator.tsx`
- `components/dashboard/MonthSelect.tsx`
- `components/dashboard/MountingPcbLedgerExplorer.tsx`
- `components/dashboard/MountingPcbTab.tsx`
- `components/dashboard/NotificationCenter.tsx`
- `components/dashboard/OrderCardItemMatrix.tsx`
- `components/dashboard/OrderEditItemsEditor.tsx`
- `components/dashboard/OrderItemMatrixTable.tsx`
- `components/dashboard/OrderQuantityRevisionPanel.tsx`
- `components/dashboard/OrderRouteBadge.tsx`
- `components/dashboard/OrderStagePhotosGrid.tsx`
- `components/dashboard/PhotoUploadModal.tsx`
- `components/dashboard/UrgentStamp.tsx`
- `context/CustomerAuthContext.tsx`
- `index.css`
- `main.tsx`
- `pages/AccountingDashboardPage.tsx`
- `pages/CustomerDashboardPage.tsx`
- `pages/FactoryManagerDashboardPage.tsx`
- `pages/MountingPcbPartyDashboardPage.tsx`
- `pages/OrderDetailHistoryPage.tsx`
- `pages/ProductionManagerDashboardPage.tsx`
- `pages/SalesHeadTeamOverview.tsx`
- `pages/SalesRepDashboardPage.tsx`
- `pages/StoreKeeperDashboardPage.tsx`
- `pages/UniversalOrderSearchPage.tsx`
- `pages/admin/AdminDashboardPage.tsx`
- `pages/admin/AdminEnquiriesPage.tsx`
- `pages/admin/AdminLayout.tsx`
- `pages/admin/AdminProductsPage.tsx`
- `pages/admin/ThemeController.tsx`
- `theme-ui-fixes.css`
- `utils/accountingBillingQueue.ts`
- `utils/accountingOrderQueuePredicates.ts`
- `utils/crmOrderStatusUtils.ts`
- `utils/dashboardSnapshotState.ts`
- `utils/inquiryPiHistory.ts`
- `utils/mixedOrderWorkflow.ts`
- `utils/orderEditReview.ts`
- `utils/orderQuantityRevision.ts`
- `utils/orderQuantityUtils.ts`
- `utils/universalOrderItemUtils.ts`

## Phase 2 progress — shared domain and cross-view behavior

The initial 60-file divergence inventory has now been reconciled for these 10 shared-software modules. Their Old and New/Gemini entry points re-export one canonical implementation from `shared/erp/`:

- `accountingBillingQueue.ts`
- `accountingOrderQueuePredicates.ts`
- `crmOrderStatusUtils.ts`
- `inquiryPiHistory.ts`
- `mixedOrderWorkflow.ts`
- `orderEditReview.ts`
- `orderQuantityRevision.ts`
- `orderQuantityUtils.ts`
- `universalOrderItemUtils.ts`
- `dashboardSnapshotState.ts`

Additional modules that were already byte-identical across both app trees have also been moved behind shared entry points: `orderVersionSync`, `dashboardApiCache`, `safeStorage`, `privateMedia`, `appDataRefresh`, `pipelineDateUtils`, `accountingStockJvQueue`, and the secure fetch interceptor.

Cross-view behavior alignment in the Legacy UI (without replacing its visual design):
- Notification Center now isolates cached notification state by signed-in identity and publishes durable blocking alerts to the same pending-action card channel as New/Gemini.
- Quantity Revision issue submissions now validate against the selected batch's remaining quantities and submit only that batch's line IDs.
- Order editing preserves stored custom supply labels and existing supply-type options.
- Order card and metric matrices preserve supply labels and display/group quantities by their actual units instead of assuming every quantity is pieces.

Regression coverage now checks shared export identity, representative billing/mixed-line/quantity/inquiry-PI behavior, notification identity isolation, and Legacy/New matrix/editor parity.

Additional Legacy behavior parity work in this continuation:
- Shared order-photo extraction now covers audit metadata, stage previews, thumbnails, and Mixed Line child photos; the Legacy gallery uses the same extractor.
- Legacy inquiry list now uses server-owned search/status filtering, total counts from the same response, stale-request guards, and visible retry errors.
- Legacy order-approval hub now uses the dedicated approval-center API, abortable transient-read retry, safe field matching, and visible retry errors.
- Legacy Accounting dashboard now gates external PI upload behind the explicit member permission, supports compact Excel PI import, clears stale generated PI attachments after edits, and opts into the same Accounting PI calculation mode.
- Legacy order search and running-order/customer search now use shared normalized party matching.
- Legacy CRM editor, order matrices, inquiry item table, and route badges preserve stored supply labels, SKD identity, duplicate-free item specifications, and actual quantity units.
- Legacy item-suggestion and native select menus now participate in the same dropdown ownership/dismissal coordination.
- Legacy member-management UI now exposes the external PI permission in create/edit flows and defaults it to disabled.

Additional Phase 3 parity work:
- Shared inquiry/custom-order line normalization (`inquiryOrderLines`) is now used by Old, New, and Gemini; Legacy inquiry conversion now preserves structured source lines and custom supply labels.
- Legacy custom-order creation uses the canonical custom line builder, and customer search in custom-order, product-share, brochure-share, CRM, running-order, and Universal Order Search flows uses normalized matching.
- Legacy Accounting now uses the shared transient read retry helper; Legacy admin enquiry and order-approval screens also use stale-request protection and retry/error feedback.
- Legacy month selector, select popup, and order-item suggestion dropdown now participate in the shared dropdown ownership/dismissal protocol.
- Legacy PI generator and Accounting page now match New/Gemini draft invalidation, reference ID propagation, server receipt metadata, and accounting tax-calculation mode.
- Legacy external PI upload UI is hidden unless the member's explicit `canUploadExternalPi` permission is enabled; member creation defaults this permission off and the admin create/edit forms expose it.

Additional Phase 5 operational dashboard parity:
- Legacy Factory Head, Production Manager and Storekeeper initial queue reads now use the same 20-order limit as New/Gemini while retaining Legacy's existing load-more behavior.
- Legacy Production Manager and Storekeeper now display the shared parent billing-clearance state for operational Mixed Line/SKD rows.
- Legacy Sales Rep / Sales Head now expose pending actions for order PI, inquiry contact/PI/follow-up, and durable notification notices; the existing status update, PI review, reminder and notification workflows are reused. Role regression tests ensure Factory Head, Production Line Manager and Storekeeper do not get this Sales Pending Action panel.

Additional Phase 4 work:
- Approved PI provenance is now a shared module; both applications use the same rule that a pending/unverified revision cannot replace the approved PI or its payment terms.
- Legacy matrix scroll containers now expose the same accessible matrix region semantics and gesture behavior as New/Gemini; the order, inquiry, and metric matrix call sites opt into that mode.
- Legacy inquiry conversion and custom-order flows use shared inquiry line mapping, exact stored supply-type recognition, and normalized customer matching.
- External PI upload permission is represented in the Legacy member editor and Accounting UI. Server-side enforcement is already present in both inquiry and order PI submission routes through `canSubmitExternalAccountingPi`: Accounting members require `canUploadExternalPi === true`, unless the attachment carries a verified system-generated PI receipt.

## Current source-difference snapshot

At the latest tree comparison, **198 of 242 matching source-file pairs are byte-identical, while 44 remain different**. The original 60-file divergence set has therefore reduced by 16 pairs. This is not a count of 45 unresolved bugs: several components were deliberately updated only in their behavior/data sections while keeping their Old View markup and styling distinct.

Known intentional differences:
- `CustomerAuthContext.tsx` has identical authentication/session logic; only the Old View's hash-based role destinations differ.
- `App.tsx`, headers, sidebar, admin shell, theme controller, CSS, and dashboard page composition are view-specific.
- CRM master hub, mounting-PCB screens, photo upload presentation, and urgent/status badges retain their separate layouts.
- The order/inquiry/Accounting/admin components listed in the parity sections above remain structurally different because their UI is intentionally not being overwritten; their reviewed business/data behavior has been aligned where covered by the new shared helpers and tests.

Still requiring explicit workflow review (not yet declared complete): the role-specific dashboard page data-loading paths, Accounting dashboard tab/queue transitions, production/stock handoffs, customer portal actions, and the remaining admin/CRM mutation flows. The final audit must validate the behavior contract for each role, not just compare file hashes.
- Sales Rep and Sales Head now expose the same order PI, inquiry contact/PI/follow-up, and notification pending actions in Legacy as New/Gemini. Legacy reuses the existing inquiry stage, PI review, reminder, and notification-shade workflows rather than introducing alternate business transitions. Factory Head, Production Line Manager, and Storekeeper remain excluded from the Sales Pending Action panel; regression checks enforce this role boundary.


## Current remaining source-difference inventory

These 44 relative source paths still differ between `src/` and `src-legacy/`. This list is a review queue, **not** an instruction to copy one view over the other. Many are intentionally view-specific; each needs a behavior-vs-presentation classification.

- `App.tsx`
- `components/ConvertInquiryModal.tsx`
- `components/CustomOrderFloatingModal.tsx`
- `components/Header.tsx`
- `components/SidebarMenuDrawer.tsx`
- `components/admin/AdminMemberManagementTab.tsx`
- `components/admin/AdminOrderRequestsTab.tsx`
- `components/admin/CatalogueStudio.css`
- `components/admin/CrmManagementTab.tsx`
- `components/common/OrderItemSuggestionInput.tsx`
- `components/common/RichWhatsAppPasteBox.tsx`
- `components/common/SelectPopupHandler.tsx`
- `components/crm/SalesCrmMasterHub.tsx`
- `components/dashboard/CompanyRunningOrdersTab.tsx`
- `components/dashboard/EnquiryItemTable.tsx`
- `components/dashboard/InternalProformaInvoiceGenerator.tsx`
- `components/dashboard/MountingPcbLedgerExplorer.tsx`
- `components/dashboard/MountingPcbTab.tsx`
- `components/dashboard/NotificationCenter.tsx`
- `components/dashboard/OrderCardItemMatrix.tsx`
- `components/dashboard/OrderItemMatrixTable.tsx`
- `components/dashboard/OrderQuantityRevisionPanel.tsx`
- `components/dashboard/OrderStagePhotosGrid.tsx`
- `components/dashboard/PhotoUploadModal.tsx`
- `components/dashboard/UrgentStamp.tsx`
- `context/CustomerAuthContext.tsx`
- `index.css`
- `main.tsx`
- `pages/AccountingDashboardPage.tsx`
- `pages/CustomerDashboardPage.tsx`
- `pages/FactoryManagerDashboardPage.tsx`
- `pages/MountingPcbPartyDashboardPage.tsx`
- `pages/OrderDetailHistoryPage.tsx`
- `pages/ProductionManagerDashboardPage.tsx`
- `pages/SalesHeadTeamOverview.tsx`
- `pages/SalesRepDashboardPage.tsx`
- `pages/StoreKeeperDashboardPage.tsx`
- `pages/UniversalOrderSearchPage.tsx`
- `pages/admin/AdminDashboardPage.tsx`
- `pages/admin/AdminEnquiriesPage.tsx`
- `pages/admin/AdminLayout.tsx`
- `pages/admin/AdminProductsPage.tsx`
- `pages/admin/ThemeController.tsx`
- `theme-ui-fixes.css`

## Remaining inventory and classification

The other divergent files remain intentionally under review. Many are view composition or presentation components and must not be wholesale copied. The next audit should prioritize:
1. Authentication/session behavior and role transitions (`CustomerAuthContext`), keeping only route destinations view-specific.
2. Remaining order/stock/PI data mapping and validation embedded in dashboard components.
3. Photo/media history and upload behavior.
4. Inquiry/CRM notification workflows and admin actions.
5. Finally classify CSS, page composition, and view-specific components as presentation-only.

Do not mark all remaining files as defects merely because their source differs. Each change needs a specific behavior contract and regression test.

## Phase 1 change delivered
- Added `shared/erp/accountingBillingQueue.ts` as the canonical implementation.
- Both `src/utils/accountingBillingQueue.ts` and `src-legacy/utils/accountingBillingQueue.ts` now re-export that same implementation.
- Aligned Legacy Mixed Line parent-billing projection with the canonical completed-billing recognition, matching New/Gemini behavior.
- Added automated parity tests for Old, New, and Gemini entry points, including completed invoices, explicit billing review, partial delivery, cancellation, and mixed-part billing state.

## Safety / remaining work
- No database schema, SQL, persisted data, role permissions, API contracts, or business workflow transitions were changed in this phase.
- The billing parity change is a read-model / queue-state recognition alignment only.
- Remaining divergent files are not bulk-copied. Continue by reviewing one cohesive domain at a time, extracting pure shared logic first, and adding parity tests before migrating callers.
- UI differences remain intentional unless separately requested; this audit does not unify view-specific CSS or layout.
- The expanded/collapsed Gemini order-heading typography issue remains a separate presentation fix and still requires mobile + desktop verification.
## Follow-up role workflow audit — 2026-12-21

### Storekeeper QR / barcode order navigation
- Reviewed the Old and New/Gemini Storekeeper scan-to-order path.
- Fixed both views to map a matched order to the supported queue stage IDs (new, issued, packing, dispatch, completed, or all) and to update the active navigation tab and active stage together.
- Removed the retired new_requests, issued_requests, and all_orders tab IDs from this scan path. Those values were not present in the Storekeeper navigation model and could leave the user on an unrecognized tab / wrong queue after scanning.
- Added regression assertions in scripts/operationalUiRegressionTests.ts for both view implementations.
- This is a navigation-only correction: it does not change order status, workflow transitions, permissions, persistence, or dashboard layout.

### Static workflow checks completed
- Rechecked the role dashboard API endpoint patterns for Accounting, Factory Head, Production Manager, Storekeeper, Customer Portal, Sales Rep, and Sales Head; no new Old/New endpoint mismatch was confirmed in the reviewed paths.
- Rechecked the Accounting history selected-tab query and pagination behavior. Legacy initial and older-page history requests now carry accountingHistoryTab for PI Revisions, Billing History, and Delivery With Bill History.
- Rechecked stage-photo upload parity: Old and New/Gemini use the same StagePhotoPicker implementation; the client encodes the fixed 1920 × 2560 stage-photo frame under the 400 KiB cap and the server validates the stage-photo contract before saving.
- These checks are static source/API contract reviews, not substitutes for authenticated live workflow verification.

### Remaining external verification
- Authenticated mobile and desktop preview verification is still required for each critical role and for Gemini expanded/collapsed order headers and Recorded Instructions inset spacing. Do not treat source tests or a successful bundle as visual sign-off.
- Final merge remains blocked until the latest PR-head CI is green and the owner has checked the live preview on mobile and desktop.

## Cross-view order, history matrix and notification parity — 2026-12-21

### Admin — Order Approval & Requests
- Added shared/erp/orderApprovalMatching.ts and switched both Old and New/Gemini AdminOrderRequestsTab components to the same order-reference resolver for division approval gates and modification requests.
- The resolver matches by exact order ID, master order ID, or a returned order's masterOrderId. This closes the Old-view gap where a returned master order whose id equaled the approval's masterOrderId (but whose own masterOrderId was empty) could not be attached to the approval card, even though the API had returned it.
- Approval Timeline links now resolve an available order ID rather than relying only on app.orderId.
- The shared helper has direct regression cases for master-only and child/master references; the test also asserts both views use the same resolver.

### Order History / Universal Order Search Timeline
- New/Gemini already used the canonical src/components/dashboard/OrderHistoryItemMatrix and OrderHistoryMetricColumns.
- Migrated the Old OrderDetailHistoryPage to use those same canonical components and MatrixScrollContainer instead of its separate inline table.
- Old now shares the same ordered quantity, quoted-price, ready/finished stock, Storekeeper-issued, and acceptable/billed quantity columns and the same grouped total-row calculation.
- Added regression assertions that Old and New/Gemini both render the shared matrix and shared horizontal-scroll frame. This is a presentation/data-display reuse only; order quantities and persisted order data are not changed.

### Notification Center date label
- Corrected the Old view's Yesterday heading from the literal dollar-prefixed date expression to the same date interpolation already used by New/Gemini.
- Added cross-view regression assertions preventing a currency symbol from appearing before the date.

### Scope and verification
- Gemini and New are the same redesigned application tree selected by the website-level view setting; therefore changes to src/ apply to both New and Gemini. Old loads src-legacy/.
- The shared approval resolver and matrix components are explicitly imported by both application trees where required. The notification date label is now identical in both.
- These fixes do not change database schema, persisted order data, permissions, or business workflow transitions.
- Authenticated live verification is still required to confirm Admin Order Approval cards and Timeline navigation against the actual production-like dataset, and to visually inspect the Old matrix on mobile and desktop.
## Cross-view parity follow-up — Admin approvals, item matrix and notifications (2026-12-21)

### Admin Order Approvals & Requests
- Confirmed both applications call the same protected endpoint: /api/admin/order-approval-center. The server projects only related orders and their approval / modification ledgers; the shared resolver handles child and master order references.
- Found a concrete Old-view state-presentation gap: after a failed initial read, Legacy could show the empty-queue state alongside its existing loadError alert. Updated the loading branch so a failed empty read is not presented as a successful empty queue; the existing visible alert and Retry action remain.
- Centralized the endpoint read, response-shape validation and pending-first ordering in shared/erp/adminOrderApprovalCenter.ts. Both Old and New/Gemini now use the same loader through their utility entry points.
- Added regression coverage for API URL, response validation, queue ordering, Old/New shared-loader use, and visible load-error handling. The server endpoint and role authorization were not changed.

### Universal Order Search / Order History item matrix
- The dedicated OrderDetailHistoryPage in both applications already uses the same OrderHistoryItemMatrix and OrderHistoryMetricColumns renderer, including order quantity, quoted price (role-gated), ready/physical quantity, issued/produced quantity and total/billed quantity.
- Found that Old Universal Order Search still showed a reduced chip-only Items Breakdown instead of the shared matrix. Replaced that desktop preview with the canonical matrix renderer and MatrixScrollContainer, using the same mixed-line row mapping and quoted-price role visibility as New/Gemini. The compact Old mobile card remains unchanged; the full matrix remains available from Timeline on smaller screens.
- Added regression checks that both Universal Order Search implementations use the shared matrix, mixed-line mapping, scroll contract and price visibility rule.

### Notification Center date label
- New/Gemini already rendered Today with the date correctly. Old still contained a literal dollar sign before the date expression. Removed it and extended regression checks for both Today and Yesterday labels across Old and New/Gemini.

### Verification boundary
- These changes are source-level parity corrections. Final authenticated preview checks are still required for Admin approvals and Universal Order Search on mobile and desktop; latest CI must pass on the final PR head before merge.


## Final static review of the 44-path divergence inventory — 2026-12-21

This section supersedes the earlier statement that the 44-path inventory had not yet received a final static review. The inventory was reviewed against the Old (src-legacy/) and New/Gemini (src/) implementations without attempting to make their presentation files identical.

### Review classification

- **View shell and presentation:** App.tsx, Header.tsx, SidebarMenuDrawer.tsx, index.css, main.tsx, theme-ui-fixes.css, CatalogueStudio.css, AdminLayout.tsx, and ThemeController.tsx. Differences here include view selection, route destinations, branding, CSS, responsive layout, and theme composition. These are intentionally view-specific; no bulk copy is appropriate.
- **Role dashboards and navigation:** Accounting, Customer, Factory Head, Production Manager, Storekeeper, Sales Rep, Sales Head, Mounting PCB Party, Admin Dashboard, and Universal Order Search pages. Their API endpoint families and the shared server contract were checked side-by-side. No additional Old-only or New-only operational endpoint was found in the reviewed role paths. The New Accounting pipeline-count endpoint is an additional aggregate-count optimization; Old obtains its navigation counts from the existing order response payload and keeps its own presentation.
- **Admin, CRM, inquiry and customer flows:** Admin member management, Admin order approvals, Admin enquiries, Admin products, CRM management, Sales CRM master hub, inquiry conversion, custom-order creation, customer authentication, product/brochure sharing and running-order surfaces. Authentication request paths and payload patterns were compared; the customer auth provider retains view-specific route destinations. Admin approval reads now use the shared loader and matching resolver. The reviewed Old/New API route families match; differences in card markup and page composition remain intentional.
- **Order, quantity, PI, stock and media surfaces:** Enquiry item table, internal PI generator, order card/item matrices, order quantity revision panel, order history, stage-photo grid, photo upload modal, mounting-PCB ledger/tab, and urgent stamp. Shared canonical logic and the regression suites cover the common quantity/unit mapping, mixed-line history, PI provenance, revision validation, photo extraction, and matrix display contracts. Their remaining markup and styling differences are not treated as defects by source-hash comparison.
- **Shared interaction primitives:** Order item suggestion input, Rich WhatsApp paste box and select popup handler retain their own view markup while using the shared dropdown coordination protocol where applicable.

### Defect found and corrected during this review

- The Old public Header.tsx search dropdown was not participating in the shared dropdown ownership protocol. Unlike New/Gemini, it only listened for mouse-down outside the desktop search container; it did not announce ownership when search received focus, close when another shared dropdown opened, or close on Escape. Its mobile sticky search was also outside the desktop search ref.
- Updated Old Header to use the existing src-legacy/utils/dropdownCoordination.ts re-export, mark both desktop and mobile search surfaces as header dropdown owners, coordinate focus/menu actions, and use pointer, Escape and shared-dropdown dismissal listeners.
- This preserves Old layout and styling; it changes only dropdown interaction behavior.
- Added regression assertions in scripts/orderLoadingRegressionTests.ts for the Old header's shared ownership, pointer dismissal, Escape handling, mobile marker, focus announcement and menu dismissal.

### Static-review conclusion and verification boundary

- The 44 paths are a mix of intentionally view-specific presentation and behavior-bearing components; they are not 44 outstanding bugs.
- The API path comparison found no additional role-specific Old/New endpoint mismatch beyond the Accounting aggregate-count implementation described above. Customer authentication endpoints are aligned; route destinations remain intentionally view-specific.
- No other concrete code defect was confirmed in this static pass. Shared workflow logic remains centralized under shared/erp/ and covered by the existing regression suite.
- This is a static source/API contract review, not an authenticated live-data test. Accounting queue transitions, production/stock handoffs, Customer Portal actions, Admin/CRM mutations, and mobile/desktop visual behavior still require owner verification on the preview.
- No production SQL DDL, database schema change, data migration, production deployment, or live-site edit was performed.
