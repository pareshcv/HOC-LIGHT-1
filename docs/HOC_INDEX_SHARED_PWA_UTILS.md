# Source/Function Index — Shared Presentation, PWA and Formatting

Baseline: `583d553475cc779cf9cc72d0f907429288316e4e`; static source inspection with line positions.

## `src/utils/safeSettingsValue.ts` (4 lines)

**Named functions (1):** `safeSettingsValue` L2

**Exports/types:** No exported type declaration.

## `src/utils/safeStorage.ts` (93 lines)

**Named functions (0):** No named functions matched.

**Exports/types:** No exported type declaration.

## `src/utils/sirenAlarm.ts` (31 lines)

**Named functions (1):** `playSirenAlarm` L1

**Exports/types:** No exported type declaration.

## `src/utils/thermalPdfGenerator.ts` (187 lines)

**Named functions (6):** `renderSlipOffscreen` L17; `slipEl` L54; `captureSlipCanvas` L75; `generateThermalPackingSlipPdf` L125; `pageHeight` L154; `downloadPdfBlob` L176

**Exports/types:** `PrintSlipOptions` L8

## `src/utils/universalOrderItemUtils.ts` (490 lines)

**Named functions (15):** `normalizeSupplyType` L22; `normalizeShortUnit` L51; `formatQuantityUnit` L67; `cleanAttr` L76; `parseToUniversalItem` L97; `isCustom` L132; `rawModel` L175; `formatUniversalItemLine` L256; `isOrderCancelled` L302; `getAlternatingOrderCardClass` L316; `formatUniversalItemList` L324; `parseUniversalItemLine` L345; `isCatalogModel` L391; `getCleanOrderInstructions` L452; `isRawOrderLineList` L460

**Exports/types:** `SupplyType` L1; `UniversalOrderItem` L31

## `src/utils/urgencyUtils.ts` (221 lines)

**Named functions (12):** `getOrderUrgencyInfo` L12; `isEmergency` L13; `created` L27; `isTodayUrgent` L35; `isVeryUrgent` L36; `isUrgent` L37; `getCompletedOrderPerformanceInfo` L70; `isCompleted` L71; `createdDate` L96; `sortOrdersByUrgency` L149; `getMobileCircleDaysBadge` L180; `isEarly` L183

**Exports/types:** `UrgencyInfo` L3; `CompletedPerformanceInfo` L62; `MobileCircleBadgeInfo` L175

## `src/lib/firebase.ts` (12 lines)

**Named functions (1):** `testFirestoreConnection` L6

**Exports/types:** No exported type declaration.

## `src/constants/universalSpecs.ts` (139 lines)

**Named functions (3):** `normalizeCct` L58; `normalizeDriver` L93; `normalizeWattage` L127

**Exports/types:** `UniversalWattage` L29; `UniversalCct` L41; `UniversalDriver` L53

## `src/components/ErrorBoundary.tsx` (98 lines)

**Named functions (0):** No named functions matched.

**Exports/types:** `ErrorBoundary` L14

## `src/components/PWAInstallButton.tsx` (244 lines)

**Named functions (2):** `PWAInstallButton` L10; `handleInstallClick` L24

**Exports/types:** No exported type declaration.

## `src/components/PwaInstallBanner.tsx` (129 lines)

**Named functions (3):** `PwaInstallBanner` L5; `handleInstallClick` L18; `handleDismiss` L29

**Exports/types:** No exported type declaration.

## `src/components/logos/DualBrandLogo.tsx` (112 lines)

**Named functions (1):** `DualBrandLogo` L12

**Exports/types:** No exported type declaration.

## `src/components/logos/DynamicBrandLogo.tsx` (57 lines)

**Named functions (1):** `DynamicBrandLogo` L13

**Exports/types:** No exported type declaration.

## `src/components/logos/HocLightLogo.tsx` (182 lines)

**Named functions (1):** `HocLightLogo` L8

**Exports/types:** No exported type declaration.

## `src/components/logos/LactoLogo.tsx` (202 lines)

**Named functions (1):** `LactoLogo` L8

**Exports/types:** No exported type declaration.

## `src/components/common/MatrixScrollContainer.tsx` (148 lines)

**Named functions (6):** `MatrixScrollContainer` L21; `isVerticalSwipeRef` L31; `findScrollableParent` L38; `handleTouchStart` L55; `handleTouchMove` L67; `handleTouchEnd` L105

**Exports/types:** `MatrixScrollContainerProps` L3

## `src/components/common/UserAvatar.tsx` (109 lines)

**Named functions (4):** `UserAvatar` L33; `initials` L52; `handleClick` L61; `isClickable` L76

**Exports/types:** No exported type declaration.

## Contract reminder

Don't remove historical SKD behavior from shared order formatters solely because the custom form now offers Finish/Housing. Preserve image/PDF/printing and mobile PWA flows, branding assets and legacy stored data.
