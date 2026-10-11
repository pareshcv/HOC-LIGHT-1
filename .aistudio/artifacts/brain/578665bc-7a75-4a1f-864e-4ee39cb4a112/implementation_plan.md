# Implementation Plan - Sales Rep 'Can Edit Orders' Permission & Targeted Notification

## Overview
Enable Admin to grant or revoke a 'Can Edit Orders' permission for individual Sales Representatives in the Member Management dashboard. When a Sales Rep with this permission edits any order, it notifies the running department with a siren alarm, prompts the Sales Rep with confirmation, and highlights the target order in the department's dashboard with a **light green background (`bg-green-100`)** (unlike admin edits which use light blue).

## Proposed Changes

### 1. User Model & Member Management (`src/types/user.ts` or wherever users are defined & `AdminMemberManagement.tsx`)
- Add `canEditOrders?: boolean` to user / team member records.
- In Admin Member Management, add a toggle checkbox for Sales Representatives: "Can Edit Orders".
- Save/persist this permission state.

### 2. Sales Rep Order Editing Check (`SalesRepDashboardPage.tsx` or Order Edit Modal)
- Check if the current logged-in Sales Representative has `canEditOrders === true`.
- If true, allow editing at any stage.
- If false, display an alert/restriction: "You do not have permission to edit orders at this stage. Please contact Admin."

### 3. Order Modification & Notification Dispatch (`Server / API / Frontend state`)
- When a Sales Rep with `canEditOrders` edits a running order:
  - Trigger notification to the running department (e.g. Factory Manager, Production Manager, Storekeeper, Accounting, etc.).
  - Play siren alarm on the department's dashboard.
  - Store edit metadata with `editedByRole: 'sales_rep'` and highlight color (`bg-green-100`).
  - Show confirmation modal to the Sales Rep ("Changes notification sent to [Department Name] - OK").

### 4. Department Dashboard Highlighting (`FactoryManagerDashboardPage.tsx`, etc.)
- When department user clicks OK on the notification modal:
  - Navigate/scroll to the order in the pipeline.
  - Highlight the order row/card with light green background (`bg-green-100`) for Sales Rep edits (distinguished from admin light blue).
  - Clear highlight after a few seconds or when viewed.

## Verification Plan
- Compile and lint applet.
- Test Admin granting 'Can Edit Orders' to a Sales Rep.
- Test Sales Rep with permission editing an order and verifying department notification with siren alarm, confirmation popup, and light green highlight upon clicking OK.
- Test Sales Rep without permission being blocked from editing.
