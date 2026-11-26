# Source/Function Index — Seed Data, Build and Test Scripts

Baseline: `583d553475cc779cf9cc72d0f907429288316e4e`; static file sizes and exported/named operations. Seed values and photo URLs intentionally not copied into this overview.

## `src/data/catalogueData.ts` (19 lines)

**Named functions (0):** No named functions matched.

**Named exports:** `initialProducts` L6

## `src/data/categoriesData.ts` (16 lines)

**Named functions (0):** No named functions matched.

**Named exports:** `initialCategories` L3

## `src/data/defaultSettings.ts` (345 lines)

**Named functions (0):** No named functions matched.

**Named exports:** `initialSettings` L3

## `src/data/productVisuals.ts` (121 lines)

**Named functions (8):** `getProductVisualSvg` L2; `isDriver` L3; `isStrip` L4; `isPower` L5; `isTrack` L6; `isCylinder` L7; `isLaser` L8; `isPanel` L9

**Named exports:** `getProductVisualSvg` L2

## `src/data/productsChunk1.ts` (614 lines)

**Named functions (0):** No named functions matched.

**Named exports:** `productsChunk1` L4

## `src/data/productsChunk2.ts` (620 lines)

**Named functions (0):** No named functions matched.

**Named exports:** `productsChunk2` L4

## `src/data/productsChunk3.ts` (650 lines)

**Named functions (0):** No named functions matched.

**Named exports:** `productsChunk3` L4

## `src/data/reviewsData.ts` (89 lines)

**Named functions (0):** No named functions matched.

**Named exports:** `initialCustomerReviews` L3

## `scripts/add_endpoints.cjs` (460 lines)

**Named functions (12):** `member` L16; `dup` L26; `cleanMobile` L63; `idx` L81; `order` L110; `reqItem` L225; `issueQty` L230; `trackingList` L368; `elapsedHours` L372; `totalOrderedQty` L383; `approvedPi` L388; `biltyPhoto` L389

**Named exports:** None extracted.

## `scripts/build_icons.js` (96 lines)

**Named functions (1):** `buildIcons` L5

**Named exports:** None extracted.

## `scripts/cleanDatabase.ts` (142 lines)

**Named functions (1):** `performDatabaseCleanup` L4

**Named exports:** None extracted.

## `scripts/enhance_crm_server.cjs` (261 lines)

**Named functions (6):** `registerSession` L37; `authenticateToken` L56; `requireRoles` L121; `user` L123; `ensureCrmDataInitialized` L155; `migratePass` L172

**Named exports:** `AuthSession` L26; `activeSessions` L35

## `scripts/generate-icons.js` (62 lines)

**Named functions (1):** `generate` L8

**Named exports:** None extracted.

## `scripts/generatePwaIcons.ts` (248 lines)

**Named functions (4):** `getHocLogoSvg` L6; `offsetX` L16; `offsetY` L17; `generateAllIcons` L178

**Named exports:** None extracted.

## `scripts/generate_pwa_icons.js` (101 lines)

**Named functions (1):** `buildIcons` L5

**Named exports:** None extracted.

## `scripts/runTests.ts` (336 lines)

**Named functions (5):** `savedSessions` L22; `customerToken` L94; `attempt` L115; `merged` L243; `runAllTests` L311

**Named exports:** None extracted.

**Test cases (19):** L20 name: 'emergency logout revokes staff and admin sessions but preserves customers',; L37 name: 'settings values trim strings and preserve legacy non-string values',; L46 name: 'bad, inactive, and globally locked login attempts share one generic response',; L132 name: 'global lock duration accepts hour values from 0.1 through 100 and converts exactly',; L143 name: 'suggestions normalize supply type and values',; L153 name: 'suggestion catalogues contain non-empty, unique normalized entries',; L166 name: 'legacy HOC-DIRECT order lines preserve the actual product specification',; L174 name: 'both cancelled spellings and approved cancellation flags are terminal',; L186 name: 'only an administrator can delete a cancelled order and its durable tombstone is saved',; L219 name: 'cancelled orders have their own CRM chart slice, not an active stage',; L232 name: 'order card backgrounds alternate predictably',; L240 name: 'deleted record tombstones prevent stale rows from returning after a merge',; L252 name: 'deleted order audit entries yield durable tombstone IDs',; L261 name: 'relational edits override stale snapshot values without losing unrelated fields',; L275 name: 'persistence snapshots are isolated copies',; L277 const source = { customer: { name: 'Before' } };; L284 name: 'Hostinger deployment path resolves durable uploads outside version folders',; L295 name: 'required static assets exist without requiring runtime or production data folders',; L303 name: 'product PDF generator exports its public entry point',

## `scripts/testLightingSimulator.ts` (53 lines)

**Named functions (1):** `pngHeader` L19

**Named exports:** None extracted.

## `src/index.css` (132 lines)

**Named functions (0):** No named functions matched.

**Named exports:** None extracted.

## Safeguard

All seed data, initial settings, test assertions, and generation scripts are covered as source files, not exercised during this static audit. Never execute destructive `scripts/cleanDatabase.ts` against production without explicit approval and backup.
