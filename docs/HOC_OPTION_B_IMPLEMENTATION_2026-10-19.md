# HOC Website — Option B Implementation Record (Draft PR)

Date: 19 October 2026  
Source baseline: `main` at `71b93a31f0c6515b95dcc3927990496152519875`  
Feature branch: `feature/workflow-option-b-2026-10-19`

**Release status:** code proposed on a feature branch only. No merge to main, database migration, MySQL update, Hostinger deployment or live role-by-role verification.

## Implemented changes

| ID | Option B implementation | Legacy invariant |
| --- | --- | --- |
| F01 | Legacy catalogue POST creates an assigned Sales Rep notification or Admin unassigned-enquiry notice | Legacy enquiry schema/response and product enquiry count unchanged |
| F02 | Conversion/direct/Won capture informational entry source and audit; conversion/direct notify Rep/Admin/Sales Head | PI decision, factory stage, Won and invoice workflows unchanged |
| F03 | Factory New Orders PI status badge/routing warning; on PI approval Factory Head informational notice | Routing remains permitted while PI pending; no new HTTP block |
| F06 | Production UI accepts separate supervisor-reported quantity; variance noticed in Factory/Production with QC review advisory | Original producedQty, Stock JV, deliverable and billing remain issued-based |
| F08 | Nonblocking Billing Pending warning in Store dispatch and Accounting notification when dispatched pending | Mandatory parcel/bilty photos and dispatch completion intact |
| F13 | PI Review Recommended metadata and Accountant/Rep notice after real item changes (including Admin and pre-factory path) | piStatus approval and customer-visible approved PI untouched |
| F14 | Explicit signed-in CUSTOMER excluded from four staff-operational API endpoints; existing nested order financial sanitizer retained | Staff route response and expressly approved PI sharing untouched |
| F16 | Optional active staff owner assignment + one personal notification; Factory Inspector selector | Existing department-wide alerts and account/session controls untouched |
| F17 | New Admin Archive/Restore UI/API for completed/cancelled orders; archived records filtered from active staff list and excluded from History Cleaner order purge | Hard Delete route, order status and linked financial history untouched; customer keeps archived order history |
| F18 | Independent Delivery Confirmation action, tracking metadata and customer read-only indicator | Dispatch still sets factoryStage/orderStatus completed immediately |

## F14 — unresolved security gap / NOT FULLY FIXED

`/api/orders`, `/api/members`, financial/tracking endpoints and direct media links historically support unauthenticated/loosely authenticated calls. Many existing staff dashboards also fetch orders without an Authorization header. Requiring authentication on all those routes without first updating the relevant frontend fetch callers would break current functionality, contrary to the approved Option B constraints. This PR only prevents *recognized CUSTOMER sessions* from calling the four staff API paths and preserves customer order response sanitization. An unauthenticated request can still reach some legacy endpoints. **Do not present F14 as a complete authorization fix or deploy this as privacy-safe until the remaining routes and media permissions are comprehensively addressed in a separate reviewed, backwards-compatible authentication migration.** No PDFs/images have been rewritten or redacted.

## Risk / notes

- F03/F08/F13 are advisories: they do not enforce hard PI or billing blocks.
- F06 mismatch cannot be used as financial quantity adjustment without new Option C approval.
- F17 Archive differs from Delete: Archive retains the order and its audit history and protects it from the old order purge. Other explicitly selected categories in the History Cleaner (like general notifications) still follow original cleanup policy.
- F18 staff confirmation is optional; old completed orders are **not** auto-marked Delivered.
- F16 assignment is to a named active operational staff member; role-wide cancellation acknowledgement remains intact.
- Optional metadata fields have no required migration/backfill.

## Test gate

New endpoint scenario tests were added to `scripts/runTests.ts` for staff directory, assignment, archive/restore, customer archived history, customer financial staff-view denial, and delivery confirmation idempotency. Previous tests include F01–F18 prior baseline regressions. CI workflow `.github/workflows/option-b-regression.yml` requests TypeScript, integration/unit tests, lighting simulator tests and production bundle on PR. **These are not declared passed without actual GitHub Actions run results.**

Before merge or live deployment: check CI, snapshot MySQL, validate all role dashboards + customer login + staff-only Inactivate All + old orders + approved PI sharing, and perform a controlled staging rollout. No live deployment has been attempted.

## GitHub Actions verified results

- Run: https://github.com/pareshcv/HOC-LIGHT-1/actions/runs/39212493247
- Status: **SUCCESS** (all four steps passed)
  - TypeScript `bun run lint`: passed
  - Regression `bun run test`: passed
  - Lighting `bun run test:lighting-simulator`: passed
  - Bundle `bun run build`: passed
- No real Hostinger/live-MySQL staging or browser E2E run is claimed. Existing customer privacy risk under F14 remains a release blocker, despite green CI.
