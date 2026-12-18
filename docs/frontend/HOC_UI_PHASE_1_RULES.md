# HOC Light ERP frontend redesign rules

## Scope

Phase 1 covers shared item presentation, compact item expansion and inquiry-to-order line handling. The remaining page redesigns require owner review. Preserve existing backend/API contracts, permissions, data and workflow transitions. Keep the UI redesign PR open until the owner explicitly authorizes merging by PR number.

## Shared rules

- Use the existing configured supply types from `useOrderSupplyTypes`. Preserve stored labels, including legacy SKD and separately configured PCB and Chip & PCB. Do not infer the supply type from another line when an explicit value exists.
- Preserve Production Line, SKD Line and Mixed Line routing, including Mixed Line partitions and shared packing/dispatch gates. A supply label is not a workflow route.
- Reuse `formatOrderItemLine` and the shared item matrices. Suppress repeated display fragments within a line; never combine separate lines merely because their names match. Preserve IDs, quantity, unit, tax, rejection status and workflow fields.
- Retain existing quantity calculations and theme metric tokens for ordered, ready stock, to-manufacture and final bill quantities. Keep supply badges, urgent stamps and edit/cancellation colors.
- Keep prices hidden in Factory Head, Production Line Manager and Store Keeper views. Retain existing authorized Admin, Sales and Accounting price views. UI visibility does not replace server-side authorization.
- Preserve theme configuration, including Black Gold, and validate readable contrast across themes. Keep review blockers, permissions, notifications, PI approvals, timelines and history accessible.

## Review sequence

1. Review compact shared cards and item expansion on mobile and desktop. Test all supply labels and duplicate descriptions, inquiry conversion, rejected rows and quantity/unit preservation.
2. Review operational dashboards and order details, including per-role pending actions, notification links, Mixed Line parts and timeline/history.
3. Review Accounting, PCB job work, Admin, Customer and CRM screens, including PI, approval, cancellation and dispatch actions.
4. Review public storefront, login and authentication screens. Check theme contrast, touch targets, keyboard navigation, loading/empty/error states and responsive layouts.

Pending action counts and notification indicators must use existing role-scoped action data. Do not invent counts or mark notifications read on expansion. Track each screen and action in a review checklist before claiming full coverage.

## Operational review batch

- Factory Head: open the existing routing control from the pending action.
- Production Line Manager: open the existing stock, material acceptance, production, QC, packing and dispatch controls when available.
- Store Keeper: open the existing material issue, packing and dispatch controls when available.
- Mixed Line order details: filter item rows and totals by part. Keep stored supply labels visible.
- Mixed Line history: retain each part's factory acceptance and filter part and shared events.
- Review these changes on mobile and desktop across themes. Check the existing confirmation flows and role permissions before accepting the batch.
- Remaining page review sequence includes Accounting, PCB job work, Admin, Customer, CRM, public storefront and authentication.
