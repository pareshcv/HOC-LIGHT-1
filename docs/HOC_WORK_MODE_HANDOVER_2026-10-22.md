# HOC LIGHT — WORK MODE PROJECT HANDOVER
Updated: 2026-10-22
Status: DEVELOPMENT IN PROGRESS — NOT MERGE READY

## Project and strict boundaries
- Production site: https://hoclight.in
- Repository: pareshcv/HOC-LIGHT-1
- Working branch: hoc-improvements-2026-10-22
- Base/target: main
- Architecture: React 19 + TypeScript SPA, Express/Node 22, Hostinger MySQL and disk-based uploads.
- User grants standing approval for analysis, code changes, tests, commits and draft PR on working branch. Do not repeatedly request permission.
- NEVER merge into main, deploy to Hostinger, or alter production data without separate explicit authorization.
- Preserve all historical orders, PI approvals, inventory, production, Stock JV, invoice/billing, CRM, customer, staff, uploaded photos and access control. No destructive migrations.
- Avoid 100% assurances unless independently verified with actual tests.

## Verified GitHub snapshot
Compared working branch with main on 2026-10-22: ahead 8, behind 0, 6 changed files:
- docs/HOC_2026-10-22_IMPLEMENTATION_PLAN.md
- server/crmServer.ts
- src/components/crm/SalesCrmMasterHub.tsx
- src/pages/OrderDetailHistoryPage.tsx
- src/pages/admin/AdminEnquiriesPage.tsx
- src/utils/universalOrderItemUtils.ts
Read current GitHub state again before starting; snapshot may change.

## Changes actually committed (not proof of runtime correctness)
1. 8b3b124b — /crm/followups/:id/status actor ownership guard; potential SALES_HEAD team permission regression requires review.
2. 9067f3b3 — docs/HOC_2026-10-22_IMPLEMENTATION_PLAN.md.
3. 73f069d8 — universal item model display validation; review mobile regex and edge cases.
4. 4cc8f697 — OrderDetailHistoryPage displays full custom item description rather than first token, avoids sentinel/mobile model labels.
5. c9e9f6ac — AdminEnquiriesPage two-axis scroll and one-row item layout; verify mobile and field completeness.
6. 9d94659c — follow-up status and reschedule date validation; check accepted statuses against existing UI and historical values.
7. 3f22b713 — /orders/universal-search requireRoles and representative ownership scope; verify all actual role names, SALES_HEAD visibility and factory roles.
8. 23a521aa — Follow-up Center All/Overdue/Today/Upcoming UI filters; test timezone and empty/invalid dates.
All these commits are on the development branch only. No verified full build, integration or regression test results.

## Six user-requested screenshot/new fixes
FIX-01 Accounting Stock JV Verification modal: remove duplicated FINISH, [Custom], and descriptions; use canonical order item matrix, preserve checked items, quantities, voucher, remarks, posting.
FIX-02 Accounting Billing Pending modal: remove duplicate labels, use same matrix, preserve invoice no, amount, PDF upload, Billing Done.
FIX-03 Accounting all stages: quoted rate/price, approved PI price, invoiced amount visible where relevant; correctly associate latest APPROVED PI version to Stock JV and Billing, retain history and permissions.
FIX-04 Order History: prevent phone numbers, '213', Finish etc incorrectly shown as models; canonical item identity and edit propagation across admin/rep/head/factory/production/store/accounting; no stock/history resets; exact notification deep link.
FIX-05 Admin WhatsApp Enquiry and Enquiry tabs: eliminate excessive header gap, sticky header, horizontal and vertical inner scrolling, one item per row with all fields, qty and prices; preserve actions.
FIX-06 Shop Name First everywhere, especially Admin Active Logged-in Users/Sessions currently showing customer IDs like CUST-3606-53; resolve from Customer Master, staff real names, safe fallback, no auth behavior change.

## Prior 40-point audit scope (verify each individually)
1 CRM Running/Completed/Cancelled tabs.
2 Running-only pie.
3 Finished stock to QC.
4 LR/Bilty photo resolver.
5 Staff permissions.
6 Walk-in validation.
7 Sticky order history header.
8 Accounting matrix.
9 Supply type and duplicate fields.
10 Desktop font sizing.
11 Exact return navigation.
12 IST notification grouping.
13 Sales Rep active orders.
14 Sales Head active orders.
15 Accounting read-only running orders.
16 Enquiry creator name.
17 Shop name.
18 Duplicate enquiry variant.
19 Android push.
20 Notification deep links.
21 Notification auto-read.
22 Completed dispatch photo replacement.
23 Photo audit/recovery.
24 Persistent login.
25 Invalid-session logout.
26 Calls.
27 Visits.
28 Prospects.
29 Customer 360.
30 Opportunities.
31 Follow-up register.
32 Today/Overdue/Upcoming follow-ups.
33 Smart alerts.
34 Reschedule history.
35 Inactive recovery.
36 Universal search.
37 Role security.
38 Admin monitoring.
39 Monthly targets/analytics.
40 Summary/full PDF.

## Known code hotspots
- server/crmServer.ts universal search ~11267; CRM follow-ups ~11599; reports/pdf ~11676; applyOrderEditsAndAudit ~930.
- src/pages/AccountingDashboardPage.tsx Billing modal ~2205-2400, JV modal ~2676 onward, existing matrices ~1930/~3256.
- src/components/dashboard/OrderItemMatrixTable.tsx shared matrix with showQuotedPrice.
- src/utils/universalOrderItemUtils.ts parseToUniversalItem/formatUniversalItemLine.
- src/pages/OrderDetailHistoryPage.tsx ~1214.
- src/pages/admin/AdminEnquiriesPage.tsx ~248.
- src/components/admin/CrmManagementTab.tsx active sessions, /api/admin/active-sessions.
- src/components/crm/SalesCrmMasterHub.tsx follow-up center ~440.
- src/App.tsx, public/sw.js, photoResolver and other role dashboards.

## Work Mode execution instructions
1. Read this handover AND docs/HOC_2026-10-22_IMPLEMENTATION_PLAN.md, inspect repository and dependencies.
2. Implement ALL pending items on hoc-improvements-2026-10-22, not main; keep a per-item PASS/PARTIAL/FAIL/NOT TESTED matrix.
3. Prioritize security and historical data preservation, canonical order item identity, Accounting PI version/price provenance, edit propagation, customer name resolution, CRM and notification UX.
4. For each change review relevant backend/frontend/data contracts, use non-destructive migrations, add automated tests and verify role permissions. Do not fabricate amounts, PI approvals or historic records.
5. Run install, typecheck, build, tests, and targeted regression; fix failures. If production-dependent verification is impossible, mark NOT TESTED and list exact manual steps.
6. Open a DRAFT PR to main once useful, but do not merge/deploy. Final report must include commit SHAs, actual tests with outputs, every audit point, remaining blockers, merge readiness verdict.
7. User already authorized all development-branch changes; request approval only for merge, deployment or truly new irreversible actions.

## Acceptance criteria
No critical missing features, role leaks, production regressions, data loss, or untested high-risk financial changes. Main and Hostinger unchanged. Merge-ready only after evidence-backed tests and review.



## Work Mode follow-up — 2026-10-22 (current status)

- Implementation commit: `0dd6c7074fa9f1fb69a3cfa633bfb5e331dd62d9` on `hoc-improvements-2026-10-22`.
- Draft PR: https://github.com/pareshcv/HOC-LIGHT-1/pull/59 . Do not merge or deploy.
- TypeScript, full frontend/backend build, lighting simulator suite and 33 isolated regression groups pass. Node 22 push/PR CI for the implementation commit succeeded.
- Shared Accounting/Enquiry matrices, stock fact preservation, financial history/PI provenance, CRM owner/team scopes, Customer 360, follow-up history/alerts, monthly targets and Gujarati multipage PDF are implemented. Missing team assignments fail closed; no actual teams were guessed.
- Complete evidence and all 40 item statuses: `docs/HOC_WORK_MODE_IMPLEMENTATION_REPORT_2026-10-22.md`.
- NOT MERGE READY: browser/device acceptance, staging MySQL/restart/full workflow, actual push/photo recovery and exhaustive role/document audit remain unverified. Structured PI line-rate capture/representative verification and Admin team-assignment UI are now implemented with API/SSR checks. Legacy document-only rates/references are not guessed or backfilled; their staging reconciliation remains pending.
- Earlier unchecked progress entries describe the historical starting point; this follow-up and the implementation report describe the current verified state. No production data or main branch changes were made.
