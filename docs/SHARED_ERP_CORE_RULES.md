# Shared ERP Core Rules

## Purpose
Old View, New View, and Gemini View are presentation variants of one ERP product. A software behavior fix must not be limited to whichever view exposed the bug first.

## Layer boundaries

### Shared software behavior
Place pure, view-independent logic in `shared/erp/`, including:
- business rules and workflow-state classification
- order, inquiry, stock, billing and PI calculations
- validation and quantity/unit normalization
- data mapping, history aggregation and deduplication
- role-independent API read/retry and cache behavior
- identity-scoped notification state and media-history extraction

Each application imports the canonical implementation through a small local re-export:
- New + Gemini: `src/utils/<module>.ts`
- Old: `src-legacy/utils/<module>.ts`

Do not fork business rules into those re-export files.

### View-specific presentation
Keep these under the respective application tree:
- layout, components, spacing, typography, colors, responsive breakpoints
- navigation and route destinations
- visual affordances and view-specific page composition

A shared behavior change must not require copying Gemini CSS into Old View or changing the New View's visual design.

### Server-owned rules
Authentication, permissions, API contracts, persistence and workflow transitions remain server-owned. A client-side permission toggle is not a substitute for the server-side authorization check.

## Required workflow for a bug fix
1. Reproduce and identify the affected role, stage, API/data path, and view.
2. Decide whether the defect is presentation-only or software behavior.
3. If behavior is shared, implement it once under `shared/erp/` and add re-export entry points for both applications.
4. Add regression tests that prove Old, New, and Gemini resolve the same shared function and verify representative business cases.
5. If a view-specific component still contains data logic, call the shared helper while preserving its own markup and styling.
6. Run TypeScript, regression, theme architecture, simulator, and bundle checks.
7. Verify the affected workflow on mobile and desktop for all relevant roles.
8. Keep the work in the current review PR; do not merge or deploy without explicit approval.

## Non-negotiable safety
- No production SQL DDL or automatic schema migration without separate approval.
- No bulk overwrite of an entire view to make source files identical.
- No workflow, data, role permission, API or database behavior changes without tests and explicit scope.
- File hash equality is not the goal. Behavior parity is the goal; presentation may intentionally differ.

## Quantity revision and material request parity

- Canonical role/action rules live in `shared/erp/orderQuantityRevisionAccess.ts`; Old, New and Gemini import the same implementation through their utility entry points.
- The server quantity-revision endpoint calls the same role/action predicate. It still performs authenticated member assignment checks independently; client visibility is never treated as authorization.
- Revision actions are available only after a quantity edit has produced a persisted `quantityRevision`. An untouched legacy order at `material_requested` / `material_skd` must not show an `Update Material Request` revision action.
- Legacy requests remain in the original material-request workflow until a quantity-changing order edit creates a revision. The revision endpoint does not synthesize a revision from an untouched order or replace its request ledger just because the order is in a material-request stage.
- New request, issue, return, production/QC/packing/dispatch, finished-stock receipt and return-correction visibility must be derived from the shared access helper. Preserve each view's presentation markup, but do not duplicate the role/action decision logic.
- Regression coverage includes untouched orders, changed Production Line quantities, changed SKD quantities, material return, QC surplus, Accounting receipt, Mixed Line dispatch and Old/New/Gemini shared-export identity.
- Revision batches track per-line production and QC progress separately from aggregate order quantities. A confirmed raw-material return during an active Production batch reduces only that batch's unproduced issued balance; the original request/issue events remain in history, and returned units must never be counted as produced when the stage is completed.
- Physical production/QC updates are allocated to active revision batches in creation order. If an older in-progress batch lacks enough per-batch progress data to identify its unproduced balance safely, the return must stop for manual review rather than guessing.
- Production/QC quantity increases request only the remaining delta after issued and produced quantities; decreases can return only the raw material balance above the required and already-produced floor. Produced material is never treated as raw material for Storekeeper return.
