# Implementation Plan: Mobile CRM Pipeline Redesign, Universal Specification Standards & 4-Tier Product Compatibility Logic Engine

Preserve all existing platform workflows (Factory workflow, Estimate PIs, Order conversion) while implementing a dedicated edge-to-edge mobile view for the Sales Representative CRM pipeline. Establish universal standardized definitions for Wattages, CCTs, and Drivers across the entire application, and construct a comprehensive 4-Tier Compatibility Logic Engine in Admin and the live Product Detail Page.

---

## User Specifications & Core Architectural Decisions

### 1. Sales Rep CRM Mobile View (Desktop Untouched)
- **Desktop View Preserved**: The current desktop CRM pipeline view is approved and will remain 100% intact.
- **Edge-to-Edge Mobile Display**:
  - Remove wide blank margins/gutters (`p-4 sm:p-6` reduced to minimal 1mm–2mm `p-1 sm:p-4`) on mobile screens to utilize full screen width.
- **9-Stage Single-Line Dropdown on Mobile**:
  - Replace the 9 bulky button cards on mobile with a single-line left-to-right dropdown showing all 9 stages with inquiry counts (`md:hidden`).
  - Keep the 9-button grid on desktop (`hidden md:grid`).
- **Compact Inquiry Card Header**:
  - Re-arrange in a single row without awkward multi-line wrapping: `[new]` circle badge + store name label + WhatsApp icon + Call icon + status dropdown.
- **Horizontally Scrollable Item Table with Full Column Visibility**:
  - Place inquiry item rows in an internal horizontally scrollable container (`overflow-x-auto min-w-[520px]`) so Model Number, specifications, Wattage, Quantity, Unit, and Actions are clearly visible.
- **Restore Row Reject Action**:
  - Ensure the Reject (`X`) button is rendered and functional on mobile rows alongside Edit and Save.

---

### 2. Universal Standardized Specification Formats Across Website
Eliminate inconsistent variations (e.g. `3000K` vs `3K`, `Tunable White` vs `SMART TUNEABLE`) by enforcing single universal formats everywhere (Product details, catalogue, logic engine, cart, inquiries, orders):

- **Universal Wattage Options (16 Standard Ratings)**:
  - `2W`, `3W`, `4W`, `6W`, `7W`, `8W`, `10W`, `12W`, `15W`, `18W`, `20W`, `22W`, `24W`, `30W`, `40W`, `50W`
- **Universal CCT Color Options (6 Standard Options)**:
  - `3K`
  - `4K`
  - `5K`
  - `6K`
  - `3 in 1`
  - `SMART TUNEABLE`
- **Universal Driver Options (9 Standard Options)**:
  - `HPF Driver`
  - `LPF Driver`
  - `Common Driver`
  - `3 In 1 DRIVER`
  - `SMART DRIVER`
  - `Philips Driver`
  - `Fulham Drivers`
  - `EagleRise Driver`
  - `B.A.G Drivers`

---

### 3. Comprehensive 4-Tier Product Compatibility Logic Engine
Construct four independent yet seamlessly integrated compatibility logic strategies in Admin and live product pages:

1. **Strategy 1: Model Number &rarr; Allowed CCT**
   - Certain fixtures cannot physically accommodate multi-color boards or tunable LEDs. Restrict allowed CCTs by Model Number (e.g. Model 101 only supports `3K`, `4K`, `6K`; excludes `3 in 1` and `SMART TUNEABLE`).
2. **Strategy 2: Model Number &rarr; Allowed Driver**
   - Certain fixture chassis cannot fit large drivers or specific brands. Restrict allowed Drivers by Model Number (e.g. Model 105 only supports `HPF Driver`, `LPF Driver`; excludes bulky `Philips Driver`, `Fulham Drivers`, `EagleRise Driver`).
3. **Strategy 3: Wattage &rarr; Allowed CCT**
   - Restrict allowed CCT options based on the chosen Wattage rating.
4. **Strategy 4: CCT &rarr; Allowed Driver**
   - Restrict allowed Driver options based on the chosen CCT (e.g. `3 in 1` requires `3 In 1 DRIVER`; `SMART TUNEABLE` requires `SMART DRIVER`).

---

## Proposed Changes

### 1. Universal Standards Configuration (`src/constants/universalSpecs.ts`)
Create a single authoritative source of truth for all specifications:
- `UNIVERSAL_WATTAGES = ['2W', '3W', '4W', '6W', '7W', '8W', '10W', '12W', '15W', '18W', '20W', '22W', '24W', '30W', '40W', '50W']`
- `UNIVERSAL_CCTS = ['3K', '4K', '5K', '6K', '3 in 1', 'SMART TUNEABLE']`
- `UNIVERSAL_DRIVERS = ['HPF Driver', 'LPF Driver', 'Common Driver', '3 In 1 DRIVER', 'SMART DRIVER', 'Philips Driver', 'Fulham Drivers', 'EagleRise Driver', 'B.A.G Drivers']`
- Helper sanitizer function `normalizeSpecValue(type, val)` to automatically map legacy strings (e.g., `3000K Warm White` &rarr; `3K`, `0-10V Analogue` &rarr; `HPF Driver`, etc.) so existing product records remain clean and fully backward-compatible.

---

### 2. Mobile CRM Pipeline & Inquiry Card Redesign (`src/pages/SalesRepDashboardPage.tsx`)

- **Edge-to-Edge Container (1mm–2mm mobile margin)**:
  - Change `main` padding to `px-1.5 py-3 sm:p-6 lg:p-8`.
  - Change inquiry card container padding to `p-2 sm:p-4` on mobile.
- **Mobile Single-Line Stage Dropdown Selector**:
  - Render an `md:hidden` single-line `<select>` with full-width layout showing all 9 stages with current inquiry counts.
  - Maintain the 9-button grid on desktop (`hidden md:grid grid-cols-9`).
- **Compact Single-Row Card Header**:
  - Layout: `[new]` circle badge (shrink-0) + Store Name (truncated cleanly) + WhatsApp icon + Call icon + Stage dropdown.
- **Horizontally Scrollable Item Table**:
  - Wrap table in `<div className="overflow-x-auto min-w-full">` with inner `min-w-[500px]` width.
  - Ensure all columns `#`, `Description (Model, Specs)`, `Qty`, `Unit`, and `Action` (Edit, Save, Reject) are completely visible and never squashed.
- **Restore Row Reject Button on Mobile**:
  - Render Edit, Save, and Reject (`X`) action buttons in both edit and view mode, ensuring proper touch targets and no hidden buttons.

---

### 3. 4-Tier Compatibility Logic Schema & Server Endpoints (`src/types.ts`, `server.ts`)

- **TypeScript Definitions (`src/types.ts`)**:
  ```typescript
  export interface ModelCctRule {
    id: string;
    modelNumber: string;
    allowedCcts: string[];
    notes?: string;
    isActive?: boolean;
  }

  export interface ModelDriverRule {
    id: string;
    modelNumber: string;
    allowedDrivers: string[];
    notes?: string;
    isActive?: boolean;
  }

  export interface WattageCctRule {
    id: string;
    wattage: string;
    allowedCcts: string[];
    notes?: string;
    isActive?: boolean;
  }

  export interface CctDriverRule {
    id: string;
    cct: string;
    allowedDrivers: string[];
    notes?: string;
    isActive?: boolean;
  }

  export interface ComprehensiveCompatibilityLogic {
    modelCctRules: ModelCctRule[];
    modelDriverRules: ModelDriverRule[];
    wattageCctRules: WattageCctRule[];
    cctDriverRules: CctDriverRule[];
  }
  ```
- **Backend API (`server.ts`)**:
  - Extend `/api/products/compatibility-rules` to store and retrieve the complete 4-tier rule set with database & Firestore persistence.

---

### 4. Admin 4-Tier Compatibility Logic Manager (`src/components/admin/ProductCompatibilityLogicManager.tsx`)

- **4-Tab Rule Navigation**:
  - Tab 1: **Model &rarr; CCT**
  - Tab 2: **Model &rarr; Driver**
  - Tab 3: **Wattage &rarr; CCT**
  - Tab 4: **CCT &rarr; Driver**
- **Streamlined Rule Builder**:
  - Target selection dropdown (Model Number selector for Tabs 1 & 2; Universal Wattage selector for Tab 3; Universal CCT selector for Tab 4).
  - Multi-select checkboxes populated from the universal standardized lists.
  - Clean table listing existing rules with edit and delete capabilities.

---

### 5. Live Product Detail Page 4-Tier Cascade (`src/pages/ProductDetailPage.tsx`)

- **Dynamic Cascading Intersection**:
  - **Available CCTs** = Intersection of:
    1. Base product CCT options
    2. Model &rarr; CCT rules (if defined for this model)
    3. Wattage &rarr; CCT rules (for currently selected Wattage)
  - **Available Drivers** = Intersection of:
    1. Base product Driver options
    2. Model &rarr; Driver rules (if defined for this model)
    3. CCT &rarr; Driver rules (for currently selected CCT)
- **Auto-Fallback & Selection Integrity**:
  - If a user changes Wattage and the currently selected CCT is not in the allowed set, automatically pick the first allowed CCT.
  - If a user changes CCT and the currently selected Driver is not in the allowed set, automatically pick the first allowed Driver.

---

## Verification Plan

### Automated Checks
- `compile_applet`: Verify clean TypeScript compilation across all updated files.
- `lint_applet`: Verify zero lint errors.

### Manual & Responsive Verification
1. **Sales Rep CRM Mobile View (375px & 412px viewport)**:
   - Check edge-to-edge layout with minimal 1–2mm margins.
   - Test single-line 9-stage dropdown filter.
   - Verify inquiry card header alignment in single row.
   - Verify item table internal horizontal scroll showing full model details, qty, unit, and Edit, Save, and Reject buttons.
2. **Sales Rep CRM Desktop View (1280px+)**:
   - Verify desktop view is completely preserved with 9 buttons.
3. **Admin 4-Tier Compatibility Manager**:
   - Test adding, editing, and deleting rules across all 4 tabs: Model&rarr;CCT, Model&rarr;Driver, Wattage&rarr;CCT, and CCT&rarr;Driver.
4. **Live Product Detail Page Cascading**:
   - Test configuring a model on the live site:
     - Changing Wattage filters CCTs.
     - Changing CCT filters Drivers.
     - Selecting a model with Model-level restrictions limits CCT and Driver options accordingly.
