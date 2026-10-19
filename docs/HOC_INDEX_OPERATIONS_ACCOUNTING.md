# Source/Function Index — Factory, Warehouse, Production and Accounting

Baseline: `583d553475cc779cf9cc72d0f907429288316e4e`. Source-level names, route references and line numbers. Static inspection only.

## `src/pages/FactoryManagerDashboardPage.tsx` (1580 lines)

**Named operations (18):** `FactoryManagerDashboardPage` L64; `handleScanSuccess` L82; `handleConfirmCancellationRequest` L153; `fetchActiveAlerts` L196; `handleAcknowledgeAlert` L210; `handleOrderNavigation` L235; `orderId` L236; `fetchOrders` L243; `handleSyncData` L278; `handleConfirmRouting` L360; `matrixElement` L870; `activeItems` L1212; `rejectedItems` L1213; `calculatedInspectingDeliverable` L1225; `activeItemsForTotals` L1268; `modelStr` L1308; `nameStr` L1309; `varStr` L1310

**API references:** `/api/orders/${cancellingOrder.id}/request-approval`, `/api/admin/alerts?role=FACTORY_MANAGER`, `/api/admin/alerts/${alertId}/acknowledge`, `/api/orders`, `/api/orders/${routingOrder.id}/route-division`

## `src/pages/StoreKeeperDashboardPage.tsx` (1993 lines)

**Named operations (26):** `StoreKeeperDashboardPage` L70; `handleScanSuccess` L86; `fetchActiveAlerts` L190; `handleAcknowledgeAlert` L204; `handleOrderNavigation` L229; `orderId` L230; `fetchOrders` L237; `handleSyncData` L272; `isStoreCompleted` L280; `isStoreNew` L304; `isStoreIssued` L314; `isStorePacking` L321; `isStoreDispatch` L328; `handleOpenMaterialIssue` L396; `splits` L400; `handleItemIssuedQtyChange` L426; `handleConfirmMaterialIssue` L440; `activeItems` L446; `handleConfirmCancellationRequest` L502; `handleConfirmPacking` L537; `handleConfirmDispatch` L571; `modelStr` L1097; `nameStr` L1098; `varStr` L1099; `rejectedItems` L1625; `activeItemsForTotals` L1682

**API references:** `/api/admin/alerts?role=STORE_KEEPER_WAREHOUSE`, `/api/admin/alerts/${alertId}/acknowledge`, `/api/orders`, `/api/orders/${issuingOrder.id}/store-issue-material`, `/api/orders/${cancellingOrder.id}/request-approval`, `/api/orders/${packingOrder.id}/packing-done`, `/api/orders/${dispatchOrder.id}/dispatch-done`, `/api/upload`

## `src/pages/ProductionManagerDashboardPage.tsx` (2214 lines)

**Named operations (22):** `ProductionManagerDashboardPage` L59; `handleScanSuccess` L78; `fetchActiveAlerts` L177; `handleAcknowledgeAlert` L191; `handleOrderNavigation` L216; `orderId` L217; `fetchOrders` L224; `handleSyncData` L259; `handleOpenStockCheck` L387; `initialSplits` L389; `handleConfirmStockCheck` L416; `handleConfirmAcceptMaterial` L467; `handleConfirmCompleteProduction` L495; `handleConfirmQc` L526; `handleConfirmPacking` L570; `handleConfirmDispatch` L603; `activeItems` L811; `rejectedItems` L812; `processedItems` L1952; `modelStr` L1979; `nameStr` L1980; `varStr` L1981

**API references:** `/api/admin/alerts?role=PRODUCTION_TEAM`, `/api/admin/alerts/${alertId}/acknowledge`, `/api/orders`, `/api/orders/${stockCheckOrder.id}/production-stock-check`, `/api/orders/${acceptingMaterialOrder.id}/production-accept-material`, `/api/orders/${completingOrder.id}/production-complete`, `/api/orders/${qcOrder.id}/qc-verify`, `/api/orders/${packingOrder.id}/packing-done`, `/api/orders/${dispatchOrder.id}/dispatch-done`, `/api/upload`

## `src/pages/AccountingDashboardPage.tsx` (3451 lines)

**Named operations (28):** `AccountingDashboardPage` L68; `handleScanSuccess` L89; `handleOrderNavigation` L134; `orderId` L135; `loadData` L222; `handleSyncData` L287; `handleFileUpload` L294; `monthFilteredOrders` L331; `monthFilteredInquiryPis` L336; `handleSubmitInquiryPi` L473; `handleOpenJvModal` L515; `handleToggleJvItem` L613; `handleToggleAllJvItems` L623; `handleExecuteStockJv` L631; `handlePostStockJv` L687; `handleCreatePiRevision` L696; `handleExecuteBilling` L743; `handleOpenEditBillingModal` L818; `handleSaveEditBilling` L831; `matchesSearch` L895; `activeItems` L1086; `rejectedItems` L1087; `activeBillingItems` L2050; `getItemQuantities` L2067; `modelStr` L2176; `nameStr` L2177; `varStr` L2178; `isSkdItem` L2180

**API references:** `/api/orders`, `/api/crm/inquiry-pis`, `/api/accounting/stock-jv-history`, `/api/upload`, `/api/crm/inquiries/${selectedInquiryForPi.id}/pi`, `/api/accounting/stock-jv/${selectedOrderForJvPosting.id}/post`, `/api/orders/${selectedOrderForPi.id}/pi`, `/api/orders/${selectedOrderForBilling.id}/billing`, `/api/orders/${editingBillingOrder.id}/billing`

## `src/components/admin/AdminOrderRequestsTab.tsx` (642 lines)

**Named operations (4):** `AdminOrderRequestsTab` L25; `loadData` L40; `handleDecision` L101; `handleApprovalGateDecision` L140

**API references:** `/api/orders`, `/api/orders/requests/${reqId}/decision`, `/api/orders/${orderId}/admin-approval-decision`

## `src/components/dashboard/OperationalDashboardLayout.tsx` (218 lines)

**Named operations (1):** `OperationalDashboardLayout` L38

**API references:** No literal /api references detected.

## `src/components/dashboard/OrderItemMatrixTable.tsx` (209 lines)

**Named operations (2):** `OrderItemMatrixTable` L20; `processedItems` L41

**API references:** No literal /api references detected.

## `src/components/dashboard/OrderStagePhotosGrid.tsx` (336 lines)

**Named operations (5):** `extractAllOrderPhotos` L31; `addPhoto` L37; `stUpper` L165; `OrderStagePhotosGrid` L196; `handlePhotoClick` L219

**API references:** No literal /api references detected.

## `src/components/dashboard/PhotoUploadModal.tsx` (311 lines)

**Named operations (4):** `PhotoUploadModal` L18; `handleFilesChange` L49; `handleRemovePhoto` L91; `handleSave` L95

**API references:** `/api/upload`

## `src/components/dashboard/PipelineDistributionCards.tsx` (191 lines)

**Named operations (7):** `PipelineDistributionCards` L22; `checkScroll` L36; `scroll` L49; `handleMouseDown` L64; `handleMouseLeaveOrUp` L72; `handleMouseMove` L76; `walk` L82

**API references:** No literal /api references detected.

## `src/components/dashboard/PipelineStageTabs.tsx` (91 lines)

**Named operations (1):** `PipelineStageTabs` L23

**API references:** No literal /api references detected.

## `src/components/dashboard/PrintOrderSelectorModal.tsx` (448 lines)

**Named operations (14):** `PrintOrderSelectorModal` L14; `eligibleOrders` L28; `filteredOrders` L52; `id` L68; `shop` L69; `cust` L70; `city` L71; `handleToggleOrder` L90; `handleSelectAll` L96; `selectedOrders` L105; `handlePrintSingle` L110; `handlePrintSelected` L115; `handleDownloadSelectedPdf` L121; `totalPcs` L289

**API references:** No literal /api references detected.

## `src/components/dashboard/ProformaInvoiceMatrixView.tsx` (190 lines)

**Named operations (1):** `ProformaInvoiceMatrixView` L39

**API references:** No literal /api references detected.

## `src/components/dashboard/ShopCardTitle.tsx` (72 lines)

**Named operations (1):** `ShopCardTitle` L12

**API references:** No literal /api references detected.

## `src/components/dashboard/ThermalPackingSlip.tsx` (398 lines)

**Named operations (5):** `ThermalPackingSlip` L14; `checkIsRejected` L57; `rejectedItemsCount` L73; `shopName` L92; `cityName` L93

**API references:** No literal /api references detected.

## `src/components/dashboard/ThermalPrintModal.tsx` (276 lines)

**Named operations (3):** `ThermalPrintModal` L13; `handleBrowserPrint` L30; `handleDownloadPdf` L34

**API references:** No literal /api references detected.

## `src/components/dashboard/UrgentStamp.tsx` (50 lines)

**Named operations (1):** `UrgentStamp` L10

**API references:** No literal /api references detected.

## `src/components/common/QrCodeScannerModal.tsx` (251 lines)

**Named operations (6):** `QrCodeScannerModal` L11; `startCamera` L40; `stopCamera` L78; `tick` L90; `handleFileUpload` L116; `handleManualSubmit` L145

**API references:** No literal /api references detected.

## Contract reminder

Preserve order transition guards, canceled/held orders, per-item rejection and quantity math, QC, stock JV, packing, dispatch, billing, audit/history, role permissions, photo attachments and print/PDF outputs. Source inspection does not certify any workflow as passing.
