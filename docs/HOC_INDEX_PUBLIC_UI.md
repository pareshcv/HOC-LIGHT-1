# Source/Function Index — Public Catalogue and Navigation

Baseline: `583d553475cc779cf9cc72d0f907429288316e4e`. Static extraction, not a runtime test. Line numbers reference baseline commit.

## `src/pages/HomePage.tsx` (406 lines)

**Named handlers/functions (4):** `HomePage` L30; `handleCategorySelect` L45; `cardsToDisplay` L300; `renderAdvIcon` L304

**Backend links:** None detected as literal /api paths.

## `src/pages/ProductsPage.tsx` (766 lines)

**Named handlers/functions (12):** `ProductsPage` L28; `activeProducts` L52; `uniqueWattages` L54; `uniqueShapes` L66; `uniqueCcts` L78; `uniqueBodyColors` L90; `uniqueReflectors` L102; `filteredProducts` L115; `hasWatt` L139; `hasShape` L146; `hasCct` L153; `handleResetFilters` L192

**Backend links:** None detected as literal /api paths.

## `src/pages/CategoriesPage.tsx` (107 lines)

**Named handlers/functions (2):** `CategoriesPage` L10; `handleCategorySelect` L13

**Backend links:** None detected as literal /api paths.

## `src/pages/ProductDetailPage.tsx` (2236 lines)

**Named handlers/functions (18):** `ProductDetailPage` L57; `options` L106; `parseOptStr` L118; `activeModelCctRule` L212; `activeModelDriverRule` L222; `activeWattRule` L232; `activeCctDriverRule` L262; `compatibleCcts` L272; `compatibleDrivers` L283; `handleWattageSelect` L292; `handleCctSelect` L323; `cleanOption` L414; `handleRepAddToCart` L437; `handleSelectCustomerFromModal` L467; `handleWhatsAppEnquiry` L493; `cleanModel` L517; `renderSealIcon` L668; `n` L931

**Backend links:** `/api/products/compatibility-logic`, `/api/products/compatibility-rules`, `/api/crm/enquiries`

## `src/pages/AboutPage.tsx` (199 lines)

**Named handlers/functions (1):** `AboutPage` L23

**Backend links:** None detected as literal /api paths.

## `src/pages/ContactPage.tsx` (349 lines)

**Named handlers/functions (2):** `ContactPage` L17; `handleSubmit` L30

**Backend links:** None detected as literal /api paths.

## `src/pages/PrivacyPage.tsx` (129 lines)

**Named handlers/functions (1):** `PrivacyPage` L5

**Backend links:** None detected as literal /api paths.

## `src/pages/TermsPage.tsx` (138 lines)

**Named handlers/functions (1):** `TermsPage` L5

**Backend links:** None detected as literal /api paths.

## `src/components/Header.tsx` (431 lines)

**Named handlers/functions (3):** `Header` L27; `handleClickOutside` L66; `handleSelectProduct` L82

**Backend links:** None detected as literal /api paths.

## `src/components/Footer.tsx` (369 lines)

**Named handlers/functions (3):** `Footer` L25; `highlightsToDisplay` L52; `renderHighlightIcon` L56

**Backend links:** None detected as literal /api paths.

## `src/components/HeroProductHighlightCarousel.tsx` (387 lines)

**Named handlers/functions (9):** `HeroProductHighlightCarousel` L30; `highlightItems` L50; `getOrFallback` L54; `goToNext` L157; `goToPrev` L161; `handleOpenDetail` L165; `handleTouchStart` L170; `handleTouchMove` L175; `handleTouchEnd` L179

**Backend links:** None detected as literal /api paths.

## `src/components/WhyChooseUsSection.tsx` (224 lines)

**Named handlers/functions (4):** `getFeatureIcon` L30; `FeatureCard` L48; `WhyChooseUsSection` L80; `featuresToDisplay` L144

**Backend links:** None detected as literal /api paths.

## `src/components/ProductCard.tsx` (287 lines)

**Named handlers/functions (2):** `ProductCard` L14; `handleWhatsAppClick` L28

**Backend links:** None detected as literal /api paths.

## `src/components/ProductGalleryModal.tsx` (676 lines)

**Named handlers/functions (22):** `ProductGalleryModal` L22; `resetView` L71; `handlePopState` L97; `closePreview` L108; `goToNext` L118; `goToPrev` L124; `clampPan` L131; `imgAspect` L139; `triggerDoubleTapZoom` L167; `handleKeyDown` L191; `handleWheel` L209; `handleTouchStart` L222; `handleTouchMove` L247; `handleTouchEnd` L277; `handleMouseDown` L331; `handleMouseMove` L338; `zoomIn` L352; `zoomOut` L358; `handleMouseUp` L368; `handleDownload` L388; `prevIdx` L408; `nextIdx` L409

**Backend links:** None detected as literal /api paths.

## `src/components/LightingSimulatorSection.tsx` (225 lines)

**Named handlers/functions (8):** `fetchPublicSimulators` L5; `LightingSimulatorSection` L16; `notifyInitialLoadComplete` L30; `refresh` L40; `sceneNumber` L62; `beginTransition` L74; `playClick` L110; `updateWidth` L136

**Backend links:** `/api/lighting-simulators`

## `src/components/WhatsAppFloatingButton.tsx` (84 lines)

**Named handlers/functions (2):** `WhatsAppFloatingButton` L6; `handleOpenWhatsApp` L59

**Backend links:** None detected as literal /api paths.

## `src/components/MobileBottomNav.tsx` (142 lines)

**Named handlers/functions (1):** `MobileBottomNav` L11

**Backend links:** None detected as literal /api paths.

## `src/components/OfflineIndicator.tsx` (37 lines)

**Named handlers/functions (4):** `useOnlineStatus` L4; `handleOnline` L10; `handleOffline` L11; `OfflineIndicator` L25

**Backend links:** None detected as literal /api paths.

## Caveats

Inline anonymous event callbacks and computed API addresses may not appear here. Review full source and related providers before editing.

## `src/components/SidebarMenuDrawer.tsx` (495 lines)

**Named handlers/functions (3):** `SidebarMenuDrawer` L38; `handleDownloadBrochure` L74; `downloadUrl` L80

**Backend links:** `/api/brochure/download`
