# Source/Function Index — App Core, Contexts and Shared Utilities

Baseline: `583d553475cc779cf9cc72d0f907429288316e4e`; extracted named handlers/exports with line positions.

## `src/App.tsx` (937 lines)

**Named functions (18):** `getInitialViewFromHash` L55; `hashRoutes` L63; `CatalogueAppContent` L94; `handleHashChange` L130; `isAuthed` L184; `navigateTo` L256; `handleOpenProduct` L274; `isAccountingOrAdmin` L470; `isFMOrAdmin` L485; `isSKOrAdmin` L500; `isPMOrAdmin` L515; `isFactoryStaff` L530; `isOrderAuthed` L550; `isStaffAuthed` L621; `AlertsOverlayWrapper` L793; `showLoginSuccessToast` L802; `fetchAlerts` L822; `handleAcknowledgeAlert` L845

**API references:** `/api/admin/alerts?role=${roleForAlerts}`, `/api/admin/alerts/${alertId}/acknowledge`

## `src/main.tsx` (18 lines)

**Named functions (0):** No named functions matched.

**API references:** None detected as literal /api strings.

## `src/context/CatalogueContext.tsx` (883 lines)

**Named functions (32):** `CatalogueProvider` L69; `saved` L95; `parsed` L97; `fetchRemoteData` L210; `checkDbVersion` L261; `openEnquiryModal` L308; `closeEnquiryModal` L314; `openGallery` L321; `closeGallery` L326; `addProduct` L332; `updateProduct` L392; `deleteProduct` L427; `duplicateProduct` L437; `toggleProductStatus` L464; `reorderProducts` L470; `clearAllProductConfigurations` L495; `updated` L496; `name` L512; `addCategory` L528; `updateCategory` L550; `deleteCategory` L573; `updateSettings` L584; `savedSettings` L602; `recordEnquiry` L612; `updateEnquiryStatus` L658; `deleteEnquiry` L671; `loginAdmin` L689; `logoutAdmin` L741; `updateAdminPassword` L767; `requestResetOtp` L785; `verifyOtpAndResetPassword` L806; `useCatalogue` L876

**API references:** `/api/products`, `/api/categories`, `/api/settings`, `/api/enquiries`, `/api/db-version`, `/api/products/${id}`, `/api/products/${id}/duplicate`, `/api/products/reorder`, `/api/products/clear-configurations`, `/api/categories/${id}`, `/api/enquiries/${id}`, `/api/enquiries/${encodeURIComponent`, `/api/auth/login-window`, `/api/auth/login`, `/api/auth/profile`, `/api/auth/request-otp`, `/api/auth/verify-otp-reset`

## `src/context/CustomerAuthContext.tsx` (909 lines)

**Named functions (30):** `CustomerAuthProvider` L74; `saved` L77; `parsed` L89; `savedUser` L125; `isOrderingBlockedDueToRep` L139; `isAuthenticated` L154; `isMemberAuthenticated` L155; `openAuthModal` L157; `closeAuthModal` L162; `validateReferenceId` L167; `registerCustomer` L185; `verifyCustomerAccount` L211; `loginCustomer` L255; `loginSalesRep` L318; `loginMember` L367; `loginUnified` L497; `logout` L502; `requestCustomerForgotOtp` L552; `resetCustomerPassword` L572; `requestCustomerUsernameOtp` L588; `verifyCustomerUsernameRecovery` L608; `updateCustomerProfile` L629; `updated` L640; `refreshAuth` L649; `silentLogout` L666; `validateCurrentSession` L700; `isDashboardRoot` L756; `latestMemberRep` L774; `handleVisibilityChange` L840; `useCustomerAuth` L902

**API references:** `/api/sales-reps/validate-ref/${clean}`, `/api/auth/customer/register`, `/api/auth/customer/verify-account`, `/api/sales-reps?all=true`, `/api/auth/customer/login`, `/api/auth/rep/login`, `/api/auth/member-login`, `/api/auth/logout`, `/api/auth/customer/forgot-password-request`, `/api/auth/customer/forgot-password-reset`, `/api/auth/customer/forgot-username-request`, `/api/auth/customer/forgot-username-verify`, `/api/customers/${currentUser.id}`, `/api/customers?search=${currentUser.mobile}`, `/api/auth/validate-session${queryStr}`

## `src/context/WishlistContext.tsx` (467 lines)

**Named functions (22):** `WishlistProvider` L59; `hideCartToast` L67; `showCartToast` L75; `isRepOrAdmin` L87; `parsed` L98; `saveWishlist` L123; `setTargetCustomer` L132; `isInWishlist` L145; `addToWishlist` L149; `isSpecialRole` L150; `formattedLine` L179; `isCustom` L180; `updated` L188; `addMultipleToWishlist` L238; `removeFromWishlist` L317; `updateWishlistItemQuantity` L322; `adjustWishlistItemQuantity` L343; `toggleWishlist` L364; `clearWishlist` L385; `openWishlist` L390; `closeWishlist` L391; `useWishlist` L460

**API references:** None detected as literal /api strings.

## `src/context/DocumentViewerContext.tsx` (1192 lines)

**Named functions (34):** `useDocumentViewer` L52; `DocumentViewerProvider` L60; `isPdf` L111; `resetView` L118; `openDocumentViewer` L127; `openGalleryViewer` L139; `closeDocumentViewer` L141; `goToNext` L161; `goToPrev` L167; `clampPan` L174; `imgAspect` L182; `triggerDoubleTapZoom` L209; `handleKeyDown` L232; `handleWheel` L250; `handleTouchStart` L264; `handleTouchMove` L289; `handleTouchEnd` L317; `handleMouseDown` L365; `handleMouseMove` L372; `handleMouseUp` L386; `zoomIn` L404; `zoomOut` L411; `handleDownload` L422; `cleanTitle` L427; `getPhotocopyFile` L438; `loaded` L461; `handleSendAsPhotocopy` L488; `handleSendDestinationWhatsApp` L536; `handleCopyImagePhotocopy` L563; `handleSendDestinationEmail` L595; `handlePrintPhotocopy` L615; `printWindow` L617; `getDocTypeBadge` L647; `isZoomed` L668

**API references:** None detected as literal /api strings.

## `src/security/secureFetchInterceptor.ts` (54 lines)

**Named functions (1):** `installSecureFetchInterceptor` L3

**API references:** None detected as literal /api strings.

## `src/hooks/useBodyScrollLock.ts` (70 lines)

**Named functions (2):** `acquireBodyScrollLock` L15; `useBodyScrollLock` L64

**API references:** None detected as literal /api strings.

## `src/hooks/usePWAInstall.ts` (75 lines)

**Named functions (6):** `usePWAInstall` L8; `isStandalone` L15; `isIOSDevice` L24; `handleBeforeInstallPrompt` L27; `handleAppInstalled` L34; `install` L48

**API references:** None detected as literal /api strings.

## `src/utils/authMessages.ts` (3 lines)

**Named functions (0):** No named functions matched.

**API references:** None detected as literal /api strings.

## `src/utils/compatibilityEngineUtils.ts` (191 lines)

**Named functions (4):** `getCompatibleCcts` L14; `getCompatibleDrivers` L104; `getValidSelectionOrFirst` L175; `isValid` L183

**API references:** None detected as literal /api strings.

## `src/utils/crmOrderStatusUtils.ts` (166 lines)

**Named functions (2):** `getOrderStatusPresentation` L45; `getOrderStatusDistribution` L125

**API references:** None detected as literal /api strings.

## `src/utils/imageCompression.ts` (126 lines)

**Named functions (2):** `compressImageFile` L12; `copyImageToClipboard` L89

**API references:** None detected as literal /api strings.

## `src/utils/imageCompressor.ts` (75 lines)

**Named functions (2):** `compressImageFile` L11; `compressMultipleImageFiles` L56

**API references:** None detected as literal /api strings.

## `src/utils/incomingChime.ts` (46 lines)

**Named functions (1):** `playIncomingChime` L1

**API references:** None detected as literal /api strings.

## `src/utils/lightingSimulator.ts` (67 lines)

**Named functions (3):** `getLightingSceneNumber` L40; `isSixteenByNine` L49; `isCompleteLightingSimulator` L55

**API references:** None detected as literal /api strings.

## `src/utils/orderQuantityUtils.ts` (113 lines)

**Named functions (8):** `calculateItemQuantities` L34; `isRej` L35; `issuedQty` L60; `calculateOrderDeliverableQty` L86; `isSkd` L87; `activeItems` L88; `issued` L96; `calculateOrderAcceptedQty` L110

**API references:** None detected as literal /api strings.

## `src/utils/pipelineDateUtils.ts` (365 lines)

**Named functions (13):** `getCurrentYearMonth` L22; `getYearMonth` L37; `isoStr` L52; `isoMatch` L53; `isItemInSelectedMonth` L131; `isFinished` L136; `isTargetingCurrentMonth` L149; `getItemTimestamp` L207; `generateMonthOptions` L292; `isCurrent` L300; `usePipelineMonthFilter` L322; `syncCurrentMonth` L327; `handleSelectMonth` L348

**API references:** None detected as literal /api strings.

## Dependency caution

Providers and shared utils have broad effects across all roles. Changing authentication, quantity calculations, status normalization, fetch interception, route switching or storage may produce cross-dashboard regressions even if the edited UI looks correct.
