# Old / New / Gemini View Parity Audit — Phase 1

## Architecture observed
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
