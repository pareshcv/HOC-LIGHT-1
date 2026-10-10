# Order History & Timeline Access Control & Seamless Financial Data Redaction

Implementation plan for restricting Order History & Timeline access across staff dashboards, introducing a configurable `Order History & Timeline Access` right in Admin Member Management, and seamlessly redacting billing/PI financial details without any warning banners or notices.

> [!IMPORTANT]
> User-confirmed requirements & adjustments:
> - **Default Role Access**: Enabled by default for **Admin**, **Sales Representatives**, and **Accounting**; disabled by default for **Factory Head / Manager**, **Production Manager**, and **Storekeeper / Warehouse**.
> - **Permission Setting**: Named **`Order History & Timeline Access`** toggle checkbox under Staff Rights in Admin Member Management and Sales Rep Settings.
> - **Seamless Redacted View (Zero Notices)**: When viewed by an unauthorized staff member (e.g. via direct link or QR scan), the page displays basic order specifications, quantities, units, and production stage progress **seamlessly**. All financial amounts, billing numbers, proforma invoices (PIs), and accounting notes are hidden with **NO warning banners, notices, or restriction alerts**.

---

## 1. Overview & Core Concept

This update establishes role-based privacy and access boundaries for the Order Detail History & Timeline page (`OrderDetailHistoryPage`):
1. **Configurable Staff Permission**: Add `canViewOrderHistory` permission setting to member models and admin editing forms, allowing Admins to explicitly grant or revoke timeline/history access for any staff member.
2. **Dashboard Navigation Cleanup**: Remove "View Timeline", "Order History", and history links from Factory Head, Production Manager, and Storekeeper pipelines and stage matrices so factory operators focus strictly on manufacturing without commercial exposure.
3. **Seamless Redacted Financial Data Mode**: On `OrderDetailHistoryPage`, check user permissions. If the user does not have `canViewOrderHistory` rights, render basic product specs, quantities, supply types, and stage completion status cleanly without rendering any billing totals, PI documents, rate notes, or restriction banners.

---

## 2. User Experience & Visual Design

### A. Staff Rights Setting in Admin Member Management (`AdminMemberManagementTab.tsx` & `CrmManagementTab.tsx`)
- Add a new permission checkbox under **Order Placement & Access Rights**:
  - Checkbox Label: **`Order History & Timeline Access`**
  - Subtext: `Allow member to view full order history timeline, uploaded PIs, and billing documents.`
- Set default value based on role:
  - `ADMIN`, `SALES_REPRESENTATIVE`, `ACCOUNTING` -> `true`
  - `FACTORY_MANAGER`, `PRODUCTION_MANAGER`, `STOREKEEPER` -> `false` (configurable by Admin).

### B. Navigation & Action Link Removal on Factory Dashboards
- **Factory Manager / Head Dashboard (`FactoryManagerDashboardPage.tsx`)**: Remove "View History / Timeline" buttons from order cards, stage modals, and matrix rows unless `canViewOrderHistory` is explicitly enabled.
- **Storekeeper / Warehouse Dashboard (`StoreKeeperDashboardPage.tsx`)**: Hide history/timeline links from dispatch and material issue rows.

### C. Seamless View in `OrderDetailHistoryPage.tsx`
- For users without `canViewOrderHistory` permission:
  - **Visible**: Order ID, Customer/Shop Name, City, Order Date, Item Specifications (Name, Quantity, Unit, Supply Type), and Stage Completion Checklist.
  - **Completely Omitted**:
    - Commercial Billing Summary (Total Amount ₹, Rate per Item, GST notes, Payment Status, Billing Invoice Number).
    - Proforma Invoice (PI) Documents & Attachment Previews.
    - Financial Revision History & Commercial Accounting Notes.
  - **Zero Restriction Banners**: Do NOT display any "Access Restricted" or "Financial Data Hidden" notices. The page renders naturally and complete for their scope.

---

## 3. Technical Architecture & Data Model Changes

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      Admin Member Management Tab                            │
│  ☑ Order History & Timeline Access (canViewOrderHistory)                    │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          User Context & Role Rights                         │
│  Admin / Rep / Accounting ──► Full Access (PIs, Billing Amounts, Timeline)   │
│  Factory Staff (Default)   ──► Clean Basic Access (Specs & Stage Progress)  │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          OrderDetailHistoryPage.tsx                         │
│  - Basic Specs & Item List               [VISIBLE TO ALL]                   │
│  - Production Stage Checklist             [VISIBLE TO ALL]                   │
│  - Financial Amounts & Payment Status    [OMITTED IF NO PERMISSION]         │
│  - Uploaded PIs & Commercial Notes       [OMITTED IF NO PERMISSION]         │
│  - Restriction Banners or Notices        [NO BANNERS / OMITTED EVERYWHERE]  │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Targeted File Modifications:
1. `src/types.ts`: Add `canViewOrderHistory?: boolean` to `StaffMember` and `User` interface definitions.
2. `src/components/admin/AdminMemberManagementTab.tsx`: Add `Order History & Timeline Access` checkbox to staff creation and edit forms.
3. `src/components/admin/CrmManagementTab.tsx`: Add `Order History & Timeline Access` checkbox to Sales Rep permission settings.
4. `src/pages/OrderDetailHistoryPage.tsx`: Check `canViewOrderHistory` right and render clean basic specs without financial blocks or banners.
5. `src/pages/FactoryManagerDashboardPage.tsx` & `src/pages/StoreKeeperDashboardPage.tsx`: Conditionally render history/timeline action buttons based on `canViewOrderHistory`.

---

## 4. Verification Plan

1. **Permission Toggle Verification**:
   - Open Admin Member Management, edit a Factory Manager or Storekeeper, and verify the `Order History & Timeline Access` checkbox is present and can be toggled on/off.
2. **Dashboard Link Verification**:
   - Log in as Factory Manager / Storekeeper: verify timeline links are hidden by default from stage cards and order matrices.
3. **Seamless History Page Verification**:
   - Open `/order/:id` as Factory Head / Storekeeper (without permission): verify basic items and stage progress are visible, billing totals, rates, and PI documents are omitted, and **zero restriction banners** appear.
   - Log in as Sales Rep / Admin / Accounting: verify full billing details and PIs remain completely accessible.
4. **Build & Compilation**: Run `compile_applet` to ensure zero compilation or type errors.
