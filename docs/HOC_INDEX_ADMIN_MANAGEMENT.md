# Source/Function Index — Admin and Site Management

Baseline: `583d553475cc779cf9cc72d0f907429288316e4e`. Named operations and line numbers are extracted from source; inline callbacks may not be named.

## `src/pages/admin/AdminDashboardPage.tsx` (1789 lines)

**Named operations (18):** `AdminDashboardPage` L54; `loadOrders` L76; `getAdminAuthHeaders` L131; `fetchDbStatus` L140; `loadSavedConfig` L152; `handleTestConnection` L168; `handleSaveConfig` L187; `handlePullFromMySQL` L211; `handleDownloadBackup` L233; `handleImportBackup` L243; `handleCopyIp` L271; `handleRunReconciliation` L284; `handleCopyReport` L305; `handleRecoverMissingRecords` L314; `confirmMsg` L316; `handleManualSync` L352; `handleSyncRequest` L376; `handleConfigureRequest` L377

**API references:** `/api/orders`, `/api/admin/hostinger-db-status`, `/api/admin/mysql-config`, `/api/admin/mysql-test`, `/api/admin/mysql-pull`, `/api/admin/database-export?token=${encodeURIComponent`, `/api/admin/database-import`, `/api/admin/mysql-reconciliation`, `/api/admin/mysql-reconciliation-recover`, `/api/admin/mysql-sync`

## `src/pages/admin/AdminEnquiriesPage.tsx` (289 lines)

**Named operations (3):** `AdminEnquiriesPage` L24; `handleDeleteEnquiry` L32; `handleExportCSV` L58

**API references:** No literal /api references detected.

## `src/pages/admin/AdminProductsPage.tsx` (2556 lines)

**Named operations (23):** `AdminProductsPage` L47; `showToast` L70; `filteredProducts` L81; `handleStartEdit` L97; `initialImages` L100; `handleStartCreate` L179; `handleToggleStatus` L271; `handleDuplicate` L277; `handleDelete` L282; `handleSaveModal` L289; `finalImages` L300; `handleAddCustomBlock` L409; `handleUpdateCustomBlock` L426; `handleRemoveCustomBlock` L432; `current` L433; `handleAddSpec` L438; `handleUpdateSpec` L442; `updated` L443; `handleRemoveSpec` L448; `handleAddVariant` L453; `handleUpdateVariantField` L457; `handleRemoveVariant` L463; `handleAppendOption` L468

**API references:** No literal /api references detected.

## `src/pages/admin/AdminCategoriesPage.tsx` (288 lines)

**Named operations (6):** `AdminCategoriesPage` L6; `triggerToast` L17; `handleStartCreate` L22; `handleStartEdit` L31; `handleSave` L40; `handleDelete` L75

**API references:** No literal /api references detected.

## `src/pages/admin/AdminSettingsPage.tsx` (3326 lines)

**Named operations (12):** `AdminSettingsPage` L38; `getPwaIconStatus` L40; `triggerToast` L394; `handlePwaIconFileChange` L400; `renderPwaPng` L418; `handleApplyPwaIcon` L458; `confirmReset` L460; `handleFileUpload` L509; `handlePdfUpload` L544; `handleRemovePdf` L644; `handleSaveSettings` L673; `handlePasswordChange` L842

**API references:** `/api/brochure/status`, `/api/settings/pwa-icon`, `/api/upload`, `/api/brochure/upload-chunk`, `/api/brochure`, `/api/brochure/download`

## `src/pages/admin/AdminLayout.tsx` (205 lines)

**Named operations (2):** `AdminLayout` L38; `handleNavClick` L79

**API references:** No literal /api references detected.

## `src/pages/admin/AdminLightingSimulatorTab.tsx` (189 lines)

**Named operations (16):** `authHeaders` L5; `apiRequest` L10; `readAndValidateImage` L17; `AdminLightingSimulatorTab` L38; `load` L50; `previewSceneNumber` L67; `run` L71; `createSimulator` L78; `saveDraft` L85; `toggleMaster` L94; `setPublished` L103; `duplicate` L108; `archive` L115; `reorder` L121; `uploadScene` L131; `statusLabel` L143

**API references:** `/api/admin/lighting-simulators`, `/api/admin/lighting-simulators/${selected.id}`, `/api/admin/lighting-simulators/visibility`, `/api/admin/lighting-simulators/${selected.id}/duplicate`, `/api/admin/lighting-simulators/${selected.id}/archive`, `/api/admin/lighting-simulators/reorder`, `/api/admin/lighting-simulators/${selected.id}/scenes/${sceneNumber}/image`

## `src/pages/admin/AdminQuickControls.tsx` (233 lines)

**Named operations (9):** `tokenHeaders` L17; `AdminQuickControls` L25; `shouldShowInactivate` L37; `refreshStatus` L39; `formatLockEnd` L64; `runDashboardAction` L69; `handlePiMasterChange` L78; `handleInactivateAll` L87; `handleActivateAll` L118

**API references:** `/api/admin/quick-controls`, `/api/admin/hostinger-db-status`, `/api/admin/quick-controls/inactivate-all`, `/api/admin/quick-controls/activate-all`

## `src/components/admin/CrmManagementTab.tsx` (2813 lines)

**Named operations (44):** `CrmManagementTab` L44; `handleSaveReminder` L68; `handleCompleteReminder` L86; `handleClearReminder` L102; `handleAdvanceInquiryStage` L118; `isOrderLocked` L134; `handleDeleteOrder` L141; `handleDeleteInquiry` L160; `handleStartEditOrderItems` L182; `handleAddModifiedItemRow` L198; `handleRemoveModifiedItemRow` L214; `handleUpdateModifiedItemField` L218; `handleSaveModifiedItems` L226; `masterId` L308; `inqId` L309; `shop` L310; `custName` L311; `mobile` L312; `rep` L313; `nameA` L363; `nameB` L364; `repA` L368; `repB` L369; `resetOrderFilters` L384; `loadAllCrmData` L426; `safeJson` L429; `handleOpenAddRep` L483; `handleOpenEditRep` L506; `handleSaveRep` L529; `handleDeleteRep` L558; `handleReassignCustomer` L573; `handleToggleCustomerStatus` L593; `handleDeleteCustomer` L616; `exportCustomersCsv` L635; `exportInquiriesCsv` L664; `converted` L891; `firstType` L1244; `radius` L1411; `d` L1708; `convertedInqs` L2243; `rejectedInqs` L2244; `rejectionReasonCounts` L2253; `quoted` L2503; `noteText` L2504

**API references:** `/api/crm/enquiries/${inquiryId}/reminder`, `/api/crm/enquiries/${inquiryId}/complete-reminder`, `/api/crm/enquiries/${inquiryId}/status`, `/api/orders/${orderId}`, `/api/crm/enquiries/${inquiryId}`, `/api/admin/orders/${modifyingOrder.id}/modify-items`, `/api/crm/stats`, `/api/sales-reps?all=true`, `/api/customers`, `/api/crm/enquiries`, `/api/orders`, `/api/crm/audit-logs`, `/api/sales-reps/${editingRep.id}`, `/api/sales-reps`, `/api/sales-reps/${id}`, `/api/customers/${reassignModalCustomer.id}/reassign-rep`, `/api/customers/${cust.id}/status`, `/api/customers/${id}`

## `src/components/admin/AdminMemberManagementTab.tsx` (1506 lines)

**Named operations (12):** `AdminMemberManagementTab` L45; `fetchMembers` L96; `handleOpenAdd` L118; `handleCreateMember` L141; `handleOpenEdit` L190; `defaultHistoryAccess` L194; `handleUpdateMember` L216; `handleToggleStatus` L275; `handlePromoteToSalesHead` L301; `handleBulkStatus` L320; `handleResetPassword` L342; `handleDeleteMember` L383

**API references:** `/api/members`, `/api/members/${editingMember.id}`, `/api/members/${member.id}/status`, `/api/members/${member.id}`, `/api/members/bulk-status`, `/api/members/${resettingMember.id}/reset-password`, `/api/members/${deletingMember.id`

## `src/components/admin/AdminHistoryCleanerTab.tsx` (665 lines)

**Named operations (4):** `AdminHistoryCleanerTab` L42; `fetchPreview` L81; `handleExecutePurge` L105; `toggleCategory` L153

**API references:** `/api/admin/history-cleaner/preview?days=${days}&protectActive=${protect}`, `/api/admin/history-cleaner/execute`

## `src/components/admin/AddCustomerModal.tsx` (516 lines)

**Named operations (3):** `AddCustomerModal` L30; `handleSubmit` L64; `copyCredentials` L128

**API references:** `/api/customers`

## `src/components/admin/ProductCompatibilityLogicManager.tsx` (1066 lines)

**Named operations (16):** `ProductCompatibilityLogicManager` L40; `catalogueModelNumbers` L80; `loadLogicData` L88; `resetForm` L112; `handleStartAdd` L125; `handleStartEdit` L139; `toggleAllowedCct` L172; `toggleAllowedDriver` L178; `handleSaveRule` L184; `requestDelete` L245; `confirmAndExecuteDelete` L249; `handleDeleteRule` L324; `filteredModelCct` L329; `filteredModelDriver` L338; `filteredWattageCct` L347; `filteredCctDriver` L356

**API references:** `/api/products/compatibility-logic`, `/api/products/compatibility-logic/${tab}/${encodeURIComponent`, `/api/products/compatibility-logic/delete`

## `src/components/admin/ProductImageUploader.tsx` (425 lines)

**Named operations (13):** `ProductImageUploader` L24; `handleFiles` L49; `savedUrls` L68; `updatedList` L121; `handleFileChange` L138; `handleDragOver` L144; `handleDragLeave` L150; `handleDrop` L156; `handleSetCover` L165; `handleDeleteImage` L172; `updated` L174; `handleMoveImage` L182; `handleAddFromUrl` L196

**API references:** `/api/upload/image`

## `src/components/admin/SectionCustomizationManager.tsx` (1961 lines)

**Named operations (15):** `SectionCustomizationManager` L48; `renderIcon` L301; `handleToggleFeatureVisibility` L319; `handleDeleteFeature` L323; `handleSaveFeatureEdit` L330; `handleAddNewFeature` L336; `created` L341; `handleToggleAdvantageVisibility` L357; `handleDeleteAdvantage` L361; `handleSaveAdvantageEdit` L368; `handleAddNewAdvantage` L374; `handleToggleCustomLinkVisibility` L393; `handleDeleteCustomLink` L397; `handleAddNewCustomLink` L402; `handleSaveAll` L421

**API references:** No literal /api references detected.

## `src/components/common/PhotoUploadInput.tsx` (192 lines)

**Named operations (4):** `PhotoUploadInput` L15; `handleFileSelect` L29; `handleRemove` L47; `handleApplyUrl` L56

**API references:** No literal /api references detected.

## `src/components/common/RichWhatsAppPasteBox.tsx` (626 lines)

**Named operations (9):** `RichWhatsAppPasteBox` L27; `uploadDataUrl` L84; `handleFile` L102; `parseTSV` L141; `renderTableToImage` L147; `processPastedText` L166; `handlePasteEvent` L221; `handleDirectClipboardPaste` L297; `clearAttachment` L346

**API references:** `/api/upload`

## `src/components/common/WhatsAppToggleCheckbox.tsx` (67 lines)

**Named operations (1):** `WhatsAppToggleCheckbox` L13

**API references:** No literal /api references detected.

## Contract reminder

Product/section settings updates must preserve existing customer-facing presentation and product configuration. Admin member changes must not leak into customer account state. Destructive cleaners and database recovery require backup, explicit authorization, and independent verification.
