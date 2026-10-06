# Implementation Plan - Completed Order Performance Badges & Timeline Decoupling

## User Goal
Differentiate between active running orders and completed orders across all dashboards and timeline pages. For active orders, display the running delivery timeline and urgency stamps. For completed orders, replace the active timeline countdown with action-oriented performance badges (such as "Great Job! Delivered Early", "Perfect Timing! Delivered On Schedule", "Overdue Completion (+X Days)") rendered immediately after the Order ID.

## User Alignment & Clarifying Decisions
Based on the answers provided:
1. **Wording Style**: Action-oriented badges (e.g. *Great Job! Delivered Early*, *Perfect Timing! Delivered On Schedule*, *Overdue Completion (+X Days)*).
2. **Placement**: Placed **immediately after the Order ID** on completed order cards, department dashboard rows, and the main product timeline page headers.

---

## Proposed Changes

### 1. Delivery & Completion Utility (`src/utils/urgencyUtils.ts`)
- Add a dedicated function `getCompletedOrderPerformanceInfo(order: OrderRecord)`:
  - Calculate target SLA timeline (defaults to 4 days if unspecified).
  - Calculate actual completion duration in days (time elapsed from `createdAt`/`date` to completion timestamp).
  - Determine performance delta: `daysSaved = targetSlaDays - actualDurationDays`.
  - Provide 5 distinct performance classification tags:
    1. **`GREAT_JOB_EARLY`** (Delivered 2+ Days Early): `"Great Job! Delivered Early"` (Emerald badge with check/star)
    2. **`DELIVERED_EARLY`** (Delivered 1 Day Early): `"Great Job! Delivered 1 Day Early"` (Emerald badge)
    3. **`ON_SCHEDULE`** (Delivered Exactly on Schedule): `"Perfect Timing! Delivered On Schedule"` (Teal / Blue badge)
    4. **`SLIGHT_DELAY`** (Delivered 1-2 Days Late): `"Delayed Completion (+X Days Over SLA)"` (Amber badge)
    5. **`SEVERE_DELAY`** (Delivered 3+ Days Late): `"Overdue Completion (+X Days Over SLA)"` (Rose badge)

### 2. Department Dashboard Order Cards & Lists
- **`ProductionManagerDashboardPage.tsx`**:
  - Check if order is completed (`order.factoryStage === 'completed'` or `order.orderStatus === 'completed'`).
  - If completed: suppress `UrgentStamp` and running timeline countdown badge. Render the action-oriented completion performance badge immediately after the Order ID badge.
  - If active/running: continue showing the running timeline countdown and urgent stamps.
- **`StoreKeeperDashboardPage.tsx`**:
  - Apply identical logic: render completion performance badge immediately after Order ID for completed orders; show running timeline badge for active orders.
- **`FactoryManagerDashboardPage.tsx`**:
  - Sync order cards to render completion performance badges after Order ID when viewing completed factory orders.

### 3. Dedicated Timeline Header (`src/pages/OrderDetailHistoryPage.tsx`)
- In the top navigation header and order overview card:
  - Check order completion state.
  - Render the completion performance badge immediately after the Order ID badge when completed.

---

## Verification Plan

### Automated Build & Code Quality
1. **Compilation**: Execute `compile_applet` to confirm zero build or module transformation errors.
2. **Linting**: Execute `lint_applet` (`npm run lint`) to ensure strict TypeScript type safety.

### Functional Behavior Verification
1. Verify active orders display running delivery timeline countdowns and urgent stamps where applicable.
2. Verify completed orders hide running countdowns and display the appropriate action-oriented performance badge immediately after the Order ID.
