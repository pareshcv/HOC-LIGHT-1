# Implementation Plan: Full-Circle Pie Chart Redesign with Inside-Slice Labels

## Proposed Changes

### 1. Transform Donut Chart to Full Solid Pie Chart
- Change `innerRadius={65}` to `innerRadius={0}` in both Sales Rep Dashboard (`SalesRepDashboardPage.tsx`) and Admin Dashboard (`CrmManagementTab.tsx`).
- Remove inner ring hole so the chart becomes a full-filled pizza slice pie chart without any cutouts.

### 2. Custom Inside-Slice Label Rendering (`labelLine={false}`)
- Implement custom SVG label rendering directly inside the pie wedges (`renderCustomizedPieLabel`).
- Compute coordinates based on `cx`, `cy`, `midAngle`, and `outerRadius` to precisely position text along the central radial line of each slice.
- Format labels as: **`Stage Name (Count, Percentage%)`** e.g., `"Inquiry (5, 25%)"`.

### 3. Smart Handling for Narrow / Small Slices
- Calculate wedge angle/percentage.
- If percentage < 8% or angle < 25°, render a compact label (e.g. `"5 (25%)"` or count only) to prevent text overflow or truncation outside the wedge boundary.
- Full details (Stage Name, Order Count, and Exact Percentage) remain accessible via the rich hover tooltip and interactive legend.

### 4. Color Palette & Typography Polish
- Map distinct, vibrant pipeline stage status colors to each slice (Amber, Cyan, Blue, Indigo, Emerald, Rose, Purple).
- Style inside-slice text with crisp white (`fill="#FFFFFF"`), bold weight, subtle SVG text-shadow for maximum readability over any slice background color.

---

## Targeted Files
1. `src/pages/SalesRepDashboardPage.tsx` - Update `PieChart` component in Sales Rep Running Orders distribution.
2. `src/components/admin/CrmManagementTab.tsx` - Update `PieChart` component in Admin CRM Management tab.

---

## Verification Plan
1. Run `compile_applet` to ensure TypeScript compilation passes.
2. Test both Admin and Sales Representative dashboards to verify full pie chart rendering, inside-slice labels, small wedge fallback text, and click-to-filter interaction.
