# HOC LIGHT — Protected implementation plan (2026-10-22)

Branch: `hoc-improvements-2026-10-22`. Base: `4058047b573dcfbfc3ca081ae282ef7156c25215`.
**Do not merge, deploy, migrate production data, or overwrite the current Google AI Studio workspace without owner review.**

## Phase gates
0. Baseline: inspect latest commit, role rules, existing components, API contracts, DB shape; record tests and regressions.
1. Security: universal order search authorization before query/filter/return; CRM record ownership/team scope on read/write; PDF export auth and token transport; pricing access control; uploads/photo editor attribution; session and notification permission audit. Deny when team membership cannot be proven.
2. Canonical item mapping: preserve item IDs, quantities and historical rows; model number must not derive from mobile or supply type; unify item formatting with distinct model/type/specification; remove *display-only* duplicated Finish/Custom/variant descriptions.
3. Order synchronization: latest authorized saved item version shown in Admin CRM, History, Sales Rep/Head, Factory, Production, Storekeeper, Accounting. Preserve previously issued stock, posted JV, approved PI and invoice snapshots; notify only authorized affected roles; no automatic rewrite of downstream finalized transactions.
4. Accounting: reuse shared item matrix in Stock JV, Billing, Enquiry PI, Order PI and other appropriate stages. Accounting-only authorized rate/quantity/amount columns; distinguish quoted, approved PI, and invoiced prices; show actual approved PI version and historical JV/invoice references; never infer approval from drafts.
5. Enquiries and identity: WhatsApp requested items one item per row, horizontal + vertical scroll, sticky flush header, accurate persisted price/qty/amount; shared presentation in Admin overview and Enquiries tab. Shop/business name first across customer displays, including Active Sessions; internal IDs remain unchanged.
6. Sales Activity CRM: Calls, Visits, Prospects/Conversion, Customer 360, Opportunities, Today/Overdue/Upcoming Follow-ups with alerts/history, inactive recovery, team/admin monitoring, targets and historical attribution; complete paginated Gujarati-capable summary/full PDF. No silent changes to existing workflows.
7. Regression: TypeScript/build, unit/integration/role-negative tests, desktop/mobile visual checks, complete order→production→stock JV→billing→dispatch flows, persistence/redeploy tests in non-production environment. Compare against the 40-point audit checklist, marking PASS/PARTIAL/FAIL with evidence.

## Screenshot fixes
- FIX-01 Accounting Stock JV duplicated item labels and shared matrix.
- FIX-02 Accounting Billing duplicated labels and shared matrix.
- FIX-03 Shared Accounting matrix across all relevant stages, price columns only where authorized.
- FIX-04 Model mapping, order history duplicates, edited order consistency and department notifications.
- FIX-05 WhatsApp Enquiry item row, sticky header, dual scroll, item rate/amount and consistent Admin displays.
- FIX-06 Customer shop name first, including Active Sessions, all dashboards and reports.

## Previously agreed 40 audit checks
1 CRM Running/Completed/Cancelled; 2 Running-only pie; 3 100% finished→QC; 4 LR/Bilty resolver; 5 staff permissions; 6 walk-in validation; 7 sticky history header; 8 universal accounting matrix; 9 supply-type/duplicate labels; 10 desktop font; 11 return navigation; 12 IST notification grouping; 13 Sales Rep active-only orders; 14 Sales Head active-only orders; 15 Accounting read-only running orders; 16 enquiry creator name; 17 shop name; 18 duplicate enquiry variant; 19 Android push; 20 exact notification deep links; 21 auto-read; 22 completed dispatch photo replacement; 23 photo audit/recovery; 24 persistent login; 25 invalid-session logout; 26 calls; 27 visits; 28 prospects; 29 Customer 360; 30 opportunities; 31 follow-up register; 32 Today/Overdue/Upcoming; 33 smart alerts; 34 reschedule history; 35 inactive recovery; 36 universal search; 37 role security; 38 admin monitoring; 39 monthly targets/analytics; 40 summary/full PDF.

## Risk/acceptance policy
- No destructive migrations or changes to production DB, stock ledger, posted JV, invoices, customer identities or order audit history.
- Preserve working legacy UI and workflows; changes must be surgical, additive and covered by regression tests.
- Price visibility requires server-side authorization, not merely hidden columns.
- Existing PI revision/approval and historical references must be inspected before any schema change.
- Any incomplete/unsafe requirement must be reported, not represented as done.
- **Main branch merge and Hostinger deployment require separate explicit user approval.**

## Progress
- [x] Protected feature branch created from audited commit.
- [x] Follow-up status mutation now checks authenticated record ownership (admins retain override); verify Sales Head team policy before extending access.
- [ ] Remaining code fixes and full tests are pending. No build or runtime test has been executed yet.



## Work Mode follow-up — 2026-10-22 (current status)

- Implementation commit: `0dd6c7074fa9f1fb69a3cfa633bfb5e331dd62d9` on `hoc-improvements-2026-10-22`.
- Draft PR: https://github.com/pareshcv/HOC-LIGHT-1/pull/59 . Do not merge or deploy.
- TypeScript, full frontend/backend build, lighting simulator suite and 33 isolated regression groups pass. Node 22 push/PR CI for the implementation commit succeeded.
- Shared Accounting/Enquiry matrices, stock fact preservation, financial history/PI provenance, CRM owner/team scopes, Customer 360, follow-up history/alerts, monthly targets and Gujarati multipage PDF are implemented. Missing team assignments fail closed; no actual teams were guessed.
- Complete evidence and all 40 item statuses: `docs/HOC_WORK_MODE_IMPLEMENTATION_REPORT_2026-10-22.md`.
- NOT MERGE READY: browser/device acceptance, staging MySQL/restart/full workflow, actual push/photo recovery and exhaustive role/document audit remain unverified. Structured PI line-rate capture/representative verification and Admin team-assignment UI are now implemented with API/SSR checks. Legacy document-only rates/references are not guessed or backfilled; their staging reconciliation remains pending.
- Earlier unchecked progress entries describe the historical starting point; this follow-up and the implementation report describe the current verified state. No production data or main branch changes were made.
