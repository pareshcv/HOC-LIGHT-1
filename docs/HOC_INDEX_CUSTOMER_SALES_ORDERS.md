# Source/Function Index — Customer, Sales and Order Journey

Baseline: `583d553475cc779cf9cc72d0f907429288316e4e`. Source-level names, route references and line numbers. Static inspection only.

## `src/pages/CustomerDashboardPage.tsx` (1427 lines)

**Named operations (8):** `CustomerDashboardPage` L51; `handleRequestCancellation` L103; `fetchUserData` L156; `safeJson` L160; `handleProfileSave` L188; `handleCreateOrder` L200; `handleChangePassword` L249; `approvedPi` L662

**API references:** `/api/orders/${cancelOrderId}/requests`, `/api/crm/enquiries?customerId=${currentUser.id}`, `/api/orders?customerId=${currentUser.id}`, `/api/orders`, `/api/auth/customer/change-password`

## `src/pages/SalesRepDashboardPage.tsx` (4813 lines)

**Named operations (55):** `parseCleanQty` L126; `parseInquiryItemsFromText` L139; `extractOrderInstructions` L321; `extractEstimatePiInfo` L326; `SalesRepDashboardPage` L342; `saved` L397; `handleSetOrderSortMethod` L405; `handleStartEditItem` L412; `handleCancelEditItem` L420; `isPendingFactoryAcceptance` L431; `handleStartEditOrder` L437; `handleSaveOrderEdit` L454; `handleToggleEditOrderItemReject` L495; `handleAddEditOrderItem` L507; `handleSaveItemEdit` L523; `updated` L526; `handleToggleItemReject` L571; `handleAddNewItemToInquiry` L618; `handleSaveInstruction` L661; `handleCopyPiPhotoAndOpenWhatsApp` L687; `handleSaveReminder` L778; `handleCompleteReminder` L796; `handleClearReminder` L812; `playNotificationSound` L829; `handleOrderNavigation` L857; `orderId` L858; `loadRepData` L886; `safeJson` L890; `updateInquiryStatus` L958; `handleOpenRejectModal` L1003; `handleConfirmRejection` L1009; `getNextStage` L1017; `getNextStageLabel` L1029; `updateOrderStatus` L1041; `handleWonDecision` L1056; `handleVerifyPi` L1078; `handleRejectPi` L1107; `handleVerifyInquiryPi` L1143; `handleConfirmInquiryPiReject` L1166; `handleShareApprovedPiWhatsApp` L1201; `cleanMobile` L1208; `copyToClipboard` L1220; `handleOpenEditCustomer` L1225; `handleSaveCustomerEdit` L1248; `updatedPlainPass` L1290; `handleToggleCustomerStatus` L1308; `handleRepChangePassword` L1334; `monthInquiries` L1401; `monthOrders` L1406; `orderStatusDistributionData` L1411; `filteredOrders` L1413; `convertedInquiries` L1465; `rejectedInquiries` L1469; `currentStatus` L2196; `radius` L3130

**API references:** `/api/admin/orders/${editingOrder.id}/modify-items`, `/api/orders/${editingOrder.id}/edit-pre-factory`, `/api/crm/enquiries/${inq.id}/items`, `/api/crm/enquiries/${targetInquiryForNewItem.id}/items`, `/api/crm/enquiries/${inquiryId}/reminder`, `/api/crm/enquiries/${inquiryId}/complete-reminder`, `/api/customers?salesRepId=${salesRepUser.id}`, `/api/crm/enquiries?salesRepId=${salesRepUser.id}`, `/api/orders?salesRepId=${salesRepUser.id}`, `/api/crm/enquiries/${inquiryId}/status`, `/api/orders/${orderId}/status`, `/api/orders/${orderId}/won-decision`, `/api/orders/${orderId}/pi-decision`, `/api/orders/${rejectingPiOrder.id}/pi-decision`, `/api/crm/enquiries/${inq.id}/pi-decision`, `/api/crm/enquiries/${rejectingInquiryForPi.id}/pi-decision`, `/api/orders/${order.id}/pi/share-data`, `/api/customers/${editingCustomer.id}`, `/api/customers/${cust.id}/status`, `/api/auth/sales-rep/change-password`

## `src/pages/SalesHeadDashboardPage.tsx` (177 lines)

**Named operations (4):** `loadData` L35; `repNames` L53; `filtered` L54; `assignCustomer` L59

**API references:** `/api/sales-head/dashboard`, `/api/customers/${encodeURIComponent`

## `src/pages/SalesHeadTeamOverview.tsx` (178 lines)

**Named operations (7):** `loadData` L44; `repNames` L62; `filterRows` L63; `assignCustomer` L66; `startOrderEdit` L88; `saveOrderEdit` L94; `scopedOrders` L111

**API references:** `/api/sales-head/dashboard`, `/api/customers/${encodeURIComponent`, `/api/orders/${encodeURIComponent`, `/api/admin/orders/${encodeURIComponent`

## `src/pages/OrderDetailHistoryPage.tsx` (2030 lines)

**Named operations (13):** `OrderDetailHistoryPage` L54; `fStage` L110; `oStatus` L111; `status` L112; `fetchOrderDetails` L130; `handleHoldOrder` L154; `handleResumeOrder` L187; `handleRequestCancellation` L216; `handleAdminDecision` L250; `handlePrint` L277; `activeItems` L313; `logoUrl` L405; `nonRejectedItems` L1252

**API references:** `/api/orders/${orderId}`, `/api/orders/${order.id}/hold`, `/api/orders/${order.id}/resume`, `/api/orders/${order.id}/request-approval`, `/api/orders/${order.id}/admin-approval-decision`

## `src/pages/UniversalOrderSearchPage.tsx` (594 lines)

**Named operations (9):** `UniversalOrderSearchPage` L34; `getRoleInfo` L58; `fetchAllOrders` L84; `fetchSalesReps` L107; `handleCopy` L125; `handleNavigateBack` L131; `handleOpenOrderDetail` L141; `filteredOrders` L150; `getStatusBadge` L212

**API references:** `/api/orders/universal-search?status=ALL`, `/api/orders`, `/api/crm/reps`

## `src/components/CustomOrderFloatingModal.tsx` (1562 lines)

**Named operations (22):** `WhatsAppBrandIcon` L29; `OrderItemSuggestionInput` L50; `addSuggestion` L87; `CustomOrderFloatingModal` L157; `getInitialCustomPermission` L220; `getInitialDirectPermission` L229; `updatedRep` L271; `updatedMember` L275; `handleOpen` L323; `createDefaultRow` L339; `loadCrmData` L389; `handleRowChange` L422; `handleAddRow` L434; `handleRemoveRow` L439; `rememberOrderSuggestions` L444; `resetForm` L461; `handleClose` L486; `getCompiledOrderLines` L502; `validateInputs` L515; `handleSubmitToCrm` L552; `handlePlaceDirectFactoryOrder` L669; `handleAddOrderToCart` L792

**API references:** `/api/crm/order-item-suggestions?${params}`, `/api/crm/order-item-suggestions`, `/api/members`, `/api/sales-reps`, `/api/customers?salesRepId=${salesRepUser.id}`, `/api/customers`, `/api/sales-reps?all=true`, `/api/crm/custom-order`, `/api/crm/direct-factory-order`

## `src/components/DirectFactoryOrderModal.tsx` (812 lines)

**Named operations (9):** `DirectFactoryOrderModal` L51; `loadCustomers` L101; `handleAddItem` L144; `handleRemoveItem` L156; `handleItemChange` L169; `advanceToNextInput` L177; `handleKeyDownNav` L187; `handleChangeWithSpaceNav` L194; `handleSubmit` L205

**API references:** `/api/customers?salesRepId=${repId}`, `/api/customers`, `/api/crm/direct-factory-order`

## `src/components/ConvertInquiryModal.tsx` (619 lines)

**Named operations (7):** `ConvertInquiryModal` L45; `handleUpdateItem` L132; `handleToggleReject` L140; `handleAddItem` L154; `handleRemoveItem` L170; `handleSubmit` L175; `isSel` L329

**API references:** `/api/crm/enquiries/${enquiry.id}/convert-to-order`

## `src/components/EnquiryModal.tsx` (604 lines)

**Named operations (5):** `EnquiryModal` L9; `handleWhatsAppSubmit` L80; `handleOnlineSubmit` L174; `adminWattages` L340; `validVariants` L346

**API references:** `/api/crm/enquiries`

## `src/components/EnquiryReminderModal.tsx` (322 lines)

**Named operations (5):** `EnquiryReminderModal` L14; `formattedDate` L39; `handleSubmit` L74; `handleComplete` L91; `handleClear` L104

**API references:** No literal /api references detected.

## `src/components/WishlistDrawer.tsx` (827 lines)

**Named operations (8):** `stop` L40; `start` L51; `WishlistDrawer` L86; `buildWishlistMessage` L130; `handleShareEntireWishlistWhatsApp` L185; `rawModel` L249; `desc` L318; `getSupplyBadge` L353

**API references:** `/api/crm/enquiries`

## `src/components/SelectCustomerForCartModal.tsx` (355 lines)

**Named operations (4):** `SelectCustomerForCartModal` L14; `fetchCustomers` L36; `handleSelectAssigned` L72; `handleDirectSubmit` L85

**API references:** `/api/customers?salesRepId=${salesRepUser.id}&status=active`, `/api/customers?status=active`

## `src/components/ShareBrochureModal.tsx` (281 lines)

**Named operations (3):** `ShareBrochureModal` L25; `generateWhatsAppUrl` L62; `handleShareToCustomPhone` L84

**API references:** `/api/customers${query}`, `/api/brochure/download`

## `src/components/ShareProductModal.tsx` (622 lines)

**Named operations (8):** `ShareProductModal` L37; `loadCustomers` L69; `senderName` L89; `buildShareMessage` L93; `handleShareToCustomer` L121; `handleShareCustom` L173; `handleCustomerInquiryToRep` L237; `handleCopyText` L272

**API references:** `/api/customers`, `/api/customers?salesRepId=${salesRepUser?.id}`, `/api/crm/enquiries`

## `src/components/auth/AuthPortal.tsx` (584 lines)

**Named operations (6):** `AuthPortal` L28; `handleClose` L65; `handleKeyDown` L73; `handleLoginSubmit` L100; `handleForgotPassRequest` L135; `handleForgotPassReset` L174

**API references:** No literal /api references detected.

## `src/components/dashboard/FollowupReminderBanner.tsx` (221 lines)

**Named operations (1):** `FollowupReminderBanner` L13

**API references:** No literal /api references detected.

## `src/components/dashboard/NotificationCenter.tsx` (245 lines)

**Named operations (11):** `NotificationCenter` L30; `identity` L41; `authHeaders` L49; `readToken` L51; `load` L67; `requestOptions` L70; `loadOlder` L95; `onFocus` L129; `openNotifications` L138; `acknowledge` L150; `markRead` L175

**API references:** `/api/notifications?limit=100&offset=0`, `/api/admin/alerts?role=${encodeURIComponent`, `/api/notifications?limit=100&offset=${notifications.length}`, `/api/admin/alerts/${encodeURIComponent`, `/api/notifications/${encodeURIComponent`

## Contract reminder

Customer accounts remain independent of staff-only bulk controls. Editing any role/order form requires verifying auth, saved records, sale/PI, order stages, derived quantities, notifications, rendering and legacy SKD records. These function names are a navigation aid, not behavioral certification.
