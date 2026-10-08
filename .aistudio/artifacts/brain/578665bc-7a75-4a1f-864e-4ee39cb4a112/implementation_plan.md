# Master Implementation Plan: Universal Inquiry & Order System

This document provides the complete, cumulative master specification of all features, formatting rules, UI refinements, and navigation behaviors implemented across the entire HOC Lighting Solutions platform.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> **Cumulative Summary of All Requirements & Confirmed Rules:**
> 1. **Universal Item Specification Sequence & Omission Rule**:
>    - 1. `[Model Number]` (e.g., `209`, `101`)
>    - 2. `[Wattage]` (e.g., `12W`, `15W`)
>    - 3. `[Shape]` (e.g., `Round`, `Square` — **Omitted entirely if missing/not applicable**)
>    - 4. `[Body Color]` (e.g., `White`, `Black`)
>    - 5. `[Reflector Color]` (e.g., `Black`, `Chrome` — **Omitted entirely if missing/not applicable**)
>    - 6. `[CCT / LED Color]` (e.g., `4K`, `3K`, `3-in-1`)
>    - 7. `[Driver Type]` (e.g., `HPF`, `LPF`)
>    - 8. `[Quantity + Unit]` (**NO space** between quantity and unit, e.g., `100PCS`, `500MTR`, `10KG`, `50FT`, `100GM`, `10SET`, `5BOX`)
>    - **Delimiter**: Single space only between present attributes. Zero extra spaces or blank tokens when an attribute is missing.
> 2. **Direct Factory Order Modal Refinements**:
>    - **Blank Initial State**: New item rows start completely empty with zero pre-filled default data.
>    - **Proportional Input Widths**: Input fields sized appropriately for data length.
>    - **Mobile 2-Row Grid Alignment**: Row 1 (Model, Watt, Shape, Body); Row 2 (Reflector, LED, Driver, Qty + Unit).
>    - **Fast Space/Enter Navigation**: Pressing **Space** or **Enter** in any input field instantly shifts cursor focus to the next field in sequence.
> 3. **Custom Factory Order Modal Refinements**:
>    - Removed the Finish/SKD dropdown from order item rows for a clean, direct specification flow.
> 4. **Dashboard Matrix & Thermal Packing Slip Parity**:
>    - Unifies Factory Head, Production Manager, Storekeeper, and Accounting dashboards (`OrderItemMatrixTable.tsx`, `ThermalPackingSlip.tsx`, `ProformaInvoiceMatrixView.tsx`) to render the exact universal string format.

---

## 1. Overview & Core Concept

- **What It Does**: Unifies every manufacturing order and customer inquiry into an identical, standardized data syntax and provides ultra-fast data entry workflows for sales reps and factory staff.
- **Target Audience**: Sales Representatives, Admin Team, Accounting Officers, Factory Head, Production Supervisors, Storekeepers, and Customers.

---

## 2. Technical Architecture & Data Strategy

### Centralized Utility (`src/utils/universalOrderItemUtils.ts`)
- `formatUniversalItemLine(item)`: Automatically sequences present attributes, filters out missing ones, and joins them with single spaces.
- `formatQuantityUnit(qty, unit)`: Combines quantity and normalized short unit without spaces (`100PCS`, `500MTR`, etc.).

---

## 3. Scope of Implemented Components

| Component / File | Purpose & Implemented Features |
| :--- | :--- |
| `src/utils/universalOrderItemUtils.ts` | Core parsing, short unit normalization, and single-space string builder. |
| `src/types.ts` | Expanded `OrderItem` and `InquiryItemRow` with universal attribute fields. |
| `src/components/DirectFactoryOrderModal.tsx` | Blank initial rows, proportional inputs, 2-row mobile grid, and **Space/Enter key navigation**. |
| `src/components/CustomOrderFloatingModal.tsx` | Clean multi-row specification table without Finish/SKD dropdowns. |
| `src/components/dashboard/OrderItemMatrixTable.tsx` | Universal string rendering across manager dashboards. |
| `src/components/dashboard/ThermalPackingSlip.tsx` | Exact 1-row item specification matching thermal printer specs. |
