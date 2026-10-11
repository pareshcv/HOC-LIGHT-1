# Revised Implementation Plan - Recharts Order Status Distribution Pie Chart on Admin & Sales Rep Dashboards

## Overview
Add interactive Recharts Pie / Donut charts to:
1. **Admin Dashboard** (`CrmManagementTab.tsx`) for system-wide order status distribution.
2. **Sales Representative Dashboard** (`SalesRepDashboardPage.tsx`) for that specific sales rep's running factory orders status distribution.
- Clicking any status slice/legend on either chart will instantly filter and display the running order list for that particular stage.

## Proposed Changes

### 1. Admin Dashboard (`CrmManagementTab.tsx`)
- Compute order stage / status distribution counts from the existing `orders` list.
- Define a professional color palette for factory stages (`new_order`, `order_confirmed`, `material_skd`, `material_requested`, `material_issued`, `in_production`, `qc`, `packing`, `dispatch`, `completed`).
- Integrate Recharts `ResponsiveContainer`, `PieChart`, `Pie`, `Cell`, `Tooltip`, `Legend`.
- Add click handler on chart segments (`onClick`) to filter `orderStatusFilter` or stage filter and scroll to the order list.

### 2. Sales Representative Dashboard (`SalesRepDashboardPage.tsx`)
- Compute order status distribution specifically for orders belonging to the logged-in Sales Representative.
- Render the matching Recharts Pie / Donut chart widget in the Sales Rep Dashboard view.
- Add click handler on chart segments to filter the sales rep's order list by that clicked stage.

## Verification Plan
- Compile and lint applet.
- Test Admin Dashboard pie chart and click-to-filter stage list.
- Test Sales Rep Dashboard pie chart and click-to-filter stage list.
