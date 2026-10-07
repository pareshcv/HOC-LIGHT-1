# Accounting & PI Dashboard: Billing Detail History Tab & Edit Flow

Adds the 7th pipeline tab **"7. Billing Detail History"** into the Accounting Dashboard, allowing the accounting team to review all submitted invoice records in a rich data table and edit invoice number, total amount, attached invoice PDF, and notes.

## User Review & Critical Decisions

> [!IMPORTANT]
> The updated pipeline will feature exactly 8 ordered stages:
> 1. Inquiry PI Pending
> 2. Order PI Pending
> 3. Stock Journal Pending
> 4. Billing Pending
> 5. PI Revision History
> 6. Stock Journal History
> 7. **Billing Detail History** *(NEW)*
> 8. Delivery & Dispatch

- **Confirmed Decision 1**: Billing Detail History will display a high-density tabular view with Invoice Number, Date, Customer, Model/SKU info, Total Amount, Attached Invoice PDF Viewer button, and an Action column containing the **"Edit Details"** button.
- **Confirmed Decision 2**: The Edit Modal will allow editing Invoice Number, Total Bill Amount, uploading/replacing the Invoice PDF document, and updating accounting notes.
- **Automatic Tab Routing**: When billing details are submitted for an order in "4. Billing Pending", it immediately transitions into "7. Billing Detail History".

---

### 1. Overview & Core Concept

- **What It Does**: Provides the Accounting Department with full auditability and correction capability over generated invoices and billing submissions. If an invoice number typo occurs, an amount needs adjusting, or a revised PDF needs to be attached, accountants can make quick corrections directly from the history ledger.
- **Target Audience**: Accounting team, Finance Managers, and Operations Leads.
- **Key Value**: Streamlines post-billing modifications without needing database intervention or deleting/re-creating orders.

---

### 2. User Experience & Visual Design

- **Pipeline Stages Bar**:
  - `inquiry_pi`: 1. Inquiry PI Pending
  - `order_pi`: 2. Order PI Pending
  - `stock_jv`: 3. Stock Journal Pending
  - `billing`: 4. Billing Pending
  - `pi_revisions`: 5. PI Revision History
  - `jv_history`: 6. Stock Journal History
  - `billing_history`: **7. Billing Detail History** (Emphasized with Blue/Indigo badge)
  - `delivery_dispatch`: 8. Delivery & Dispatch
- **Rich Data Table Layout**:
  - Columns: `Order ID`, `Customer & City`, `Invoice No.`, `Invoice Date`, `Billed Qty`, `Total Amount (₹)`, `Attached Invoice PDF / Photos`, `Submitted By / Date`, `Actions (Edit / View)`.
  - Tabular numerals with `tabular-nums font-mono` for all monetary values.
  - Search & month filter integration.
- **Quick Edit Billing Modal**:
  - Modal with clean sticky header/footer.
  - Fields: Invoice Number (`text`), Total Amount (`number`), Invoice PDF upload (file picker or document viewer replacement), and Billing Notes (`textarea`).
  - Instant live refresh of the accounting dashboard upon saving.

---

### 3. Key Product Decisions & Architecture

- **Data Persistence**:
  - Dedicated API endpoint `/api/accounting/orders/:id/billing` (PUT/PATCH) to update `invoiceNumber`, `totalAmount` / `billedAmount`, `invoiceFileUrl`, `billingNotes`, and record timestamped audit logs.
- **Audit Logging**:
  - Every edit generates a history entry in `order.auditLogs` so all modifications remain traceable.

---

### 4. Technical Architecture & Component Structure

```
┌────────────────────────────────────────────────────────────────────────┐
│                      Accounting & PI Dashboard                         │
│                                                                        │
│  [1. Inquiry PI] [2. Order PI] [3. Stock JV] [4. Billing Pending] ...  │
│  ... [5. PI History] [6. Stock JV History] [7. Billing Detail History] │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ 7. Billing Detail History Table                                  │  │
│  │  • Search & Month Filtering                                      │  │
│  │  • Columns: #ID, Customer, Invoice #, Amount, PDF, Actions       │  │
│  │  • [Edit Details] Button ───────► Opens [Edit Billing Modal]     │  │
│  │  • [View Invoice PDF] Button ───► Opens Universal Doc Viewer    │  │
│  └──────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────┘
```
