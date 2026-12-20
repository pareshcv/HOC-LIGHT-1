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
