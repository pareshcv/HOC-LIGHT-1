# 4-Tier Product Compatibility & Logic Engine - Dynamic Dropdown Options Implementation Plan

## Overview
This plan transitions the 4-Tier Product Logic & Compatibility Rules Engine (Model -> CCT, Model -> Driver, Wattage -> CCT, CCT -> Driver) from displaying informational warning/alert banners to **directly modifying and filtering the selectable options inside the product attribute dropdowns** (Wattage, CCT, LED Driver) in real-time across the application.

---

## User Requirements & Clarifications
1. **Dynamic Dropdown Option Filtering**: When rules are configured in Admin ("Product Logic & Compatibility Rules"), the dropdowns on product pages/customizers must dynamically show ONLY compatible allowed options.
2. **Quiet Auto-Selection**: All warning messages, notices, and alert banners (`cctWarning`, `AlertCircle`) are removed. If a user changes an attribute (e.g. Wattage) making the currently selected CCT or Driver invalid under the rules, the system quietly auto-selects the first valid option without displaying any popups or warning banners.
3. **Application-Wide Enforcement**: This dynamic dropdown behavior applies to `ProductDetailPage.tsx` and all product variant customizers (e.g., Quick View Modal, Share Product Modal) across the entire platform.

---

## Proposed Changes & Architecture

### 1. Unified Compatibility Engine Utility (`src/utils/compatibilityEngineUtils.ts`)
Create a central helper to evaluate the 4-tier rules and return strictly valid options for Wattage, CCT, and Driver:
- **Tier 1 (Model -> CCT)**: Filters CCT options based on Model Number.
- **Tier 2 (Model -> Driver)**: Filters Driver options based on Model Number.
- **Tier 3 (Wattage -> CCT)**: Filters CCT options based on selected Wattage.
- **Tier 4 (CCT -> Driver)**: Filters Driver options based on selected CCT.

**Key Helper Functions:**
- `getCompatibleCcts(baseCcts, modelNumber, selectedWattage, logicData)`
- `getCompatibleDrivers(baseDrivers, modelNumber, selectedCct, logicData)`
- `getValidSelectionOrFirst(currentSelection, allowedOptions)`

### 2. Product Detail Page (`src/pages/ProductDetailPage.tsx`)
- Remove all warning state (`cctWarning`, `setCctWarning`) and yellow alert banner UI components.
- Compute reactive `compatibleCcts` and `compatibleDrivers` using the 4-tier rules.
- Update `handleWattageSelect` and `handleCctSelect`:
  - When Wattage changes -> filter CCT dropdown -> if current CCT is invalid, quietly set `selectedCct = compatibleCcts[0]`.
  - When CCT changes -> filter Driver dropdown -> if current Driver is invalid, quietly set `selectedDriver = compatibleDrivers[0]`.
- Update CCT and Driver `<select>` elements to render ONLY `compatibleCcts` and `compatibleDrivers`.

### 3. Variant Customizers & Modals (`ShareProductModal.tsx`, etc.)
- Wire the 4-tier logic engine into `ShareProductModal.tsx` and any other variant selector components so dropdown options automatically adjust according to the active rules.

---

## Verification Plan

### Automated Compilation & Linting
- Execute `compile_applet` to verify zero TypeScript errors and successful Vite build.

### Functional Testing Steps
1. **Model -> CCT Rule Test**: Set a rule in Admin for Model `102` allowing only `3000K` & `4000K`. Open Model `102` Product Page -> Verify CCT dropdown contains ONLY `3000K` and `4000K` (no warning banner).
2. **Wattage -> CCT Rule Test**: Set a rule where `30W` allows only `6000K`. Select `30W` -> Verify CCT dropdown updates to show only `6000K` and quietly auto-selects `6000K`.
3. **CCT -> Driver Rule Test**: Set a rule where `RGB` allows only `Isolated Driver`. Select `RGB` -> Verify Driver dropdown updates to show only `Isolated Driver` and quietly auto-selects it.
4. **Order Placement Test**: Add configured fixture to Cart / Inquiry -> Verify selected variant details remain accurate in CRM and WhatsApp output.
