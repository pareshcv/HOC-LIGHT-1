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
- Production/QC quantity increases request only the remaining delta after issued and produced quantities. During a genuinely partial production run, a reduction cannot fall below the physical produced quantity; only the unproduced raw-material balance can be returned. Once the previous manufacturing requirement is fully produced, later order increases/decreases are allocation revisions: increases request only the shortage, while reductions leave excess produced goods for QC and a separate Finished Stock receipt. Produced material is never treated as raw material for Storekeeper return. Never reduce below quantities already dispatched or billed.

### Quantity-change decision matrix

| Order state when quantity changes | Required behavior |
|---|---|
| New order; no material request exists | Keep the normal order-edit flow. Do not create or display a quantity-revision action. |
| Material requested; nothing issued | Supersede the old outstanding request balance and create a revised request for the current requirement. A request revision does not post stock. |
| Material partially issued | Preserve every confirmed issue. For an increase, request only the remaining delta. For a decrease, return only the excess issued raw material; supersede any now-obsolete pending request balance after the return is confirmed. |
| Material fully issued; Production not completed | Increase: request the additional requirement. Decrease: Production proposes the physical raw-material return and the responsible Storekeeper verifies receipt. Do not erase the original issue record. |
| In Production | Reconcile against actual produced quantity. Only unproduced excess raw material can be returned; only the remaining shortage can be requested. Never return already-produced units as raw material. |
| QC | Apply the same issued/produced balance rules. Additional raw material can be requested only for work not yet produced. A completed production quantity may exceed the revised customer requirement; allocate only the revised requirement to the customer and route QC-passed surplus through verification and the separate Accounting Finished Stock receipt. |
| Packing / Dispatch | Do not bypass the existing stage sequence, photo/bilty requirements, or Mixed Line shared-dispatch gate. Additional revision batches must complete their own required stages. |
| Completed, dispatched, or billed | Do not automatically reverse dispatched/billed quantities. Quantities already dispatched or billed are a hard reduction floor; any stock or commercial correction requires the existing separate allocation, return, credit, or voucher-correction review. |

### Supply routing

- Finish items (and Driver items explicitly specified as Finish) are Production Line manufactured items. Production output is tracked separately from raw-material issue.
- Direct SKD orders use the SKD/Storekeeper route; they do not enter the Production Line manufacturing calculation.
- Housing, PCB, Chip & PCB, Other Item, and non-Finish Driver items are treated as ready-material supply unless their existing item classification explicitly routes them through Production. Do not infer manufacturing or BOM conversions from a model name.
- Mixed Line Part A / Part B keeps its split routing, separate material ownership, shared history, and shared final dispatch rules.

### Role and ledger invariants

- Production Team requests or proposes returns for Production Line work; Storekeeper performs/records issue and verifies physical returns. SKD actions follow the direct SKD assignment.
- If the Storekeeper can issue only part of a request because the remaining stock is unavailable, the Storekeeper may explicitly close that outstanding balance as SHORTAGE with a reason. Only the confirmed issued quantity can enter Production/Stock General; the closed shortage is not treated as produced or billable.
- After shortage closure, the customer can be billed/dispatched only for ready stock plus confirmed actual production (or confirmed issue for direct SKD/ready-material supply). A later order increase reopens only the affected item line's shortage and requests the newly required net quantity; shortages on unchanged lines remain closed.
- The server must enforce the same canonical role/action rules as all three clients and independently validate authenticated member assignment.
- Request creation/supersession changes the request ledger only. Confirmed issue and confirmed physical return are separate stock events. Finished-stock surplus is a separate QC-verified Accounting receipt.
- Stock General must reconcile by the same master order, revision batch and item line. The net raw-material issue is the sum of confirmed Storekeeper issues minus verified physical returns; an unissued request balance never enters manufacturing consumption or the Stock Journal.
- If a return occurs before the original Stock Journal is posted, reduce the pending journal quantity to the net issued balance. If the original JV is already posted, preserve it and post a separately referenced negative Material Return Correction; the net ledger must equal issue less return.
- If additional material is issued after an earlier JV was posted, Accounting must receive a revised cumulative Stock Journal for the same order. The prior voucher is marked superseded/reversed in audit history; only the current pending Stock General queue row is closed by the new posting, so historical rows cannot be reactivated as current.
- Customer billing and dispatch allocation for Production Line items is Ready Stock plus confirmed actual produced quantity, capped at the revised order requirement. Material merely requested or issued is not automatically manufactured or billable. Direct SKD and ready-material routes use their confirmed Storekeeper issue quantity. Any produced surplus above the revised customer requirement remains finished stock after QC and a separate Accounting receipt.
