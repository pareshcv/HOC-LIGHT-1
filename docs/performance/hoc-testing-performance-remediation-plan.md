# HOC Light Testing Performance & Persistence Remediation Plan

**Date:** 26 November 2026  
**Scope:** Testing deployment and the isolated `u615518074_Testing` database only.  
**Baseline:** main commit `b68d83f28f4cd1921ef4f852f9386653c931984b` (includes merged Testing PR #459).  
**Purpose:** turn the observed latency, queue, persistence, bundle, and data-integrity findings into a gated implementation and verification sequence. This document does not change runtime behavior or migrate production data.

## 1. What the evidence says today

1. **KV snapshot is still the canonical application state.** Startup reads and parses the full `hoc_app_db` snapshot into application memory. Each `saveDatabase()` serializes the whole in-memory object, writes the local snapshot, and enqueues a whole-snapshot MySQL write. This is confirmed by code review. Per-request re-download of the complete file is not established; the confirmed amplification is full-snapshot work on saves plus full-array work in some route handlers.
2. **Normalized SQL mirrors already exist.** The application has tables including `orders` and `order_items`, but SQL is not yet the sole source of truth. Existing mirror rows do not yet prove safe authority for reads or writes.
3. **Order / line parity is a release blocker.** The recorded read-only comparison found 5,000 snapshot orders and 5,000 snapshot lines, versus 5,000 SQL orders and 9,999 SQL `order_items`. For the 4,999 marked synthetic orders, SQL had two lines each while the snapshot had one. Three later synthetic multi-line orders raised the Testing order count to 5,003. Do not clean, reseed, or use this dataset as an integrity baseline until exact parent/line IDs and a recoverable restore are verified.
4. **Small dashboard actions can still do large work.** Notifications and CRM routes scan/sort full in-memory arrays; a notification read receipt calls the whole-snapshot save path. Factory Manager previously issued two overlapping order-list reads; merged PR #459 removed the duplicate read, but the Factory queue still showed zero while Admin showed 5,003 orders. The cause remains open.
5. **Other measured candidates remain open.** Settings retrieval timed out repeatedly in the browser console; the Order Approvals screen remained in a loading state; 10/15-session role ramps had enquiry errors and long tails; the built main JavaScript was about 5.33 MB. These are symptoms or candidate contributors, not yet proven causes of the freezes.
6. **No measured before/after server attribution exists yet.** Existing browser click-to-toast durations are not server latency. We need API status, response size, server/DB timings, and a stable matched workload before ranking root causes.

## 2. Target architecture

Move from a single canonical whole-application JSON document to **domain-owned relational reads and writes**, one domain at a time:

- `orders` stores order identity, customer, status/stage, assignment, timestamps, and indexed queue fields.
- `order_items` stores one row per stable line ID, with a unique key on `(order_id, line_id)`; add indexes for product/order lookups only when query plans show they are needed.
- Enquiries, CRM calls, visits, follow-ups, notifications, and user-specific notification read state get separate tables as their measured workflows are migrated.
- Photos and other large binary media live in object storage; SQL stores object key, content type, byte size, checksum, owner/record reference, and upload timestamps. Do not put Base64 bytes in snapshot JSON or relational `data_json`.
- Keep JSON only for bounded, genuinely flexible per-record fields during transition. Do not embed a complete collection or large media in one JSON column.
- Add a versioned migration ledger and explicit migration runner. Migrations must be repeatable and must not execute table DDL on every application startup.
- For any dual-write period, use a transactional outbox or another retryable, idempotent mechanism. A successful API response must not silently imply that a background mirror is current.
- Replace whole-array dashboard reads with role-scoped, indexed, cursor-paginated SQL queries and lightweight count/summary endpoints. Keep stage and authorization filters on the server.

## 3. Implementation sequence and merge gates

### Phase 0 — Establish trustworthy baselines (this PR)

- Document the evidence, uncertainty, safety boundaries, and implementation sequence below.
- Add sanitized Testing-only API timing for selected orders, enquiries, CRM, notifications, and settings routes: normalized route, role, status, server duration, and response bytes. This is end-to-end server handling time, not SQL-only query time.
- Split snapshot persistence timing into JSON serialization/size and local file write. Measure the MySQL snapshot clone/parse cost, write-queue wait, and persistence duration separately.
- Measure the named SQL order-summary and order-page queries on the exact Testing database, logging only query labels, elapsed time, returned row count, and success; never log SQL text or bound values.
- Keep identifiers sanitized in reports. Do not log passwords, session tokens, customer contact details, photo contents, SQL parameters, or full request URLs.
- SQL timings currently cover the two named order-list queries only. They include pool acquisition plus execution, but do not capture query count, rows examined, EXPLAIN plans, or pool wait separately; those remain follow-up measurements. Add no schema migration or destructive cleanup in this PR.

**Exit gate:** the Testing preview serves the reviewed commit against exact database u615518074_Testing; sanitized timings are visible in its runtime logs and can be correlated with the same controlled workload.

### Phase 1 — Repair the data-integrity baseline (Testing only)

- Produce exact snapshot order IDs and line IDs compared with SQL `orders` and `order_items`; identify missing, duplicate, and stale rows.
- Verify a recoverable Testing backup by restoring it to an isolated target and reading back counts and checksums.
- Trace the three 2/5/10-line smoke orders through the Factory eligibility predicates, role scope, stage/division filters, and the approvals request. Record the exact API response and persisted fields.
- Inspect how line edits/deletes reconcile child rows. Make parent and child changes atomic; remove stale child rows only as part of an explicitly scoped order update/reset.
- Preserve the existing 5,003 records until backup, exact synthetic-ID selection, and restore/readback gates pass.

**Exit gate:** zero unexplained parent/line parity differences for the selected cohort, and the restore/readback is verified. No generic order-delete rule is weakened.

### Phase 2 — Remove avoidable request and persistence work

- Fix the Factory queue count/list mismatch using the verified order fields and eligibility rules; add regression coverage for the 2/5/10-line cohort.
- Replace unbounded CRM calls/visits responses with server-side role scope, indexed filters, and cursor pagination.
- Change notification list/read operations so one user's read state updates one indexed row; do not call `saveDatabase()` for a receipt.
- Deduplicate settings fetches and capture its status/duration; address the approvals loading state with request-level evidence.
- Use the existing role load lab only after validating its read paths and exact Testing guards. Keep read-only concurrency runs separate from workflow writes.

**Exit gate:** each changed endpoint has before/after status, p50/p95/p99, bytes, DB query count, and correct role-visible results; no data loss or permission-scope change.

### Phase 3 — Make orders and order lines authoritative in SQL

- Introduce the versioned schema/migration path, stable line keys, required indexes, and idempotent backfill for orders and lines.
- Backfill in bounded batches with checkpointing. Compare count, IDs, and checksums; report mismatches rather than overwriting either source.
- Enable shadow SQL reads first and compare results against the current snapshot without serving them to users.
- Switch one Testing queue/read endpoint at a time, with a feature flag and fast rollback to the prior read path.
- Write order plus line edits transactionally. Ensure line deletion, approval changes, and stage updates preserve audit history and do not create stale mirrors.
- Do not remove the legacy snapshot while any required domain still depends on snapshot-only fields.

**Exit gate:** repeated parity checks remain exact after create/edit/approve/reject/stage workflows; rollback has been exercised; p95 improves or stays within the baseline guardrail.

### Phase 4 — Migrate remaining domains and media

- Migrate enquiries, CRM calls, visits, follow-ups, notifications, and session/audit data independently, prioritized by measured cost and request volume.
- For notifications, use indexed recipient rows and per-user read timestamps; page by `(created_at, id)`.
- Store photo bytes in object storage and keep only references/metadata in SQL. Verify upload, authorized reload, content checksum, and deletion lifecycle.
- Retain an export/backup path and a monitored compatibility window for each domain.

**Exit gate:** each domain has row-level reconciliation, authorization tests, rollback evidence, and its own load results.

### Phase 5 — Retire whole-snapshot persistence

- Only after all active domains are migrated, parity is stable, and restoration is proven, stop writing the full canonical snapshot on normal requests.
- Keep a deliberately invoked, versioned export for backup/diagnostics, not as a request-time write dependency.
- Remove legacy fallback only in a separate reviewed change after a Testing soak period.

**Exit gate:** restart/recovery tests and multi-role workflows pass with SQL-backed reads/writes; snapshot export is no longer on the normal write path.

### Phase 6 — Browser startup and multi-session improvements

- Analyze the 5.33 MB main bundle; split dashboard routes and lazy-load heavy editors/tools where code and interaction tests allow.
- Measure cold/warm first usable dashboard, JS download/parse/execute, and mobile performance.
- Test 1/3/5/10/15 sessions with matching Hostinger runtime windows, pool wait, DB duration, event-loop delay, errors, and queue depth. Validate cross-tab refresh and SSE reconnect separately.
- Do not label a browser automation timeout as a site failure without matching HTTP/runtime evidence.

## 4. Benchmark and acceptance protocol

For each role and dashboard, use the same Testing commit, dataset, browser conditions, and run window before and after a change. Capture:

- p50 / p95 / p99 and max for each endpoint and user-visible action;
- HTTP status/error rate, response bytes, rows examined/returned, and pagination cursor;
- app CPU/event-loop delay, MySQL duration, pool wait/active connections, and write queue depth;
- snapshot serialization duration/size and local-write/MySQL-commit duration until those paths are retired;
- upload bytes and separate storage upload, metadata commit, and authorized reload timings;
- visible dashboard readiness and table render duration, separate from browser automation protocol time;
- record counts, order/line IDs, approval/stage state, and role authorization before and after.

Workflow coverage after the integrity gate: enquiry creation; order create with 1/2/5/10 lines; edit; submit; approve/reject; stage progression across Factory, Production, Store, Accounting, and Dispatch; PI/revisions; call and visit logs; packing, parcel, and billty photo upload/reload. Use run-tagged synthetic records and idempotency checks after any timeout. Run multi-user concurrency as a separate scenario before combining workflows under load.

**Acceptance rule:** zero unexplained data-parity or authorization differences; no increase in 5xx/timeouts; and a measured p95 improvement for the changed path under the same workload. Set numerical latency targets only after the valid baseline exists. Do not infer a speed gain from fewer requests or a passed build alone.

## 5. Testing-to-Production parity

- This PR is Testing planning only and does not touch Live code, database, settings, or data.
- Implement and validate each phase against the Testing preview first.
- After Testing acceptance, create the Production PR by cherry-picking the exact reviewed implementation commit(s), preserving the same diff and commit IDs where branch ancestry permits. Do not copy Testing-only flags, identities, database names, generated records, secrets, or preview host guards into Production.
- Review environment-specific configuration separately. No Production merge or deployment is implied by Testing approval; it requires the user's explicit Production instruction.

## 6. Current known open items

- Exact snapshot ↔ SQL parent/line identity reconciliation and verified restore.
- Factory queue zero-count vs Admin 5,003 count and approvals page loading state.
- Per-layer persistence timings and MySQL pool/query evidence for the 10/15-session errors.
- Settings request timeout and cross-tab behavior.
- CRM, notification, real media upload, and full order-stage workflow timings.
- Valid cold/warm order read baseline with cache policy and safe preflight.
- Bundle route-splitting impact on first usable dashboard.

## PR scope

This PR adds the plan and guarded, sanitized Testing performance telemetry for API response duration, snapshot serialization/local write, snapshot cloning, MySQL queue wait, persistence duration, and the named order summary/page SQL queries. It does not change business behavior, add database tables/indexes, mutate Testing records, or alter Production configuration. Broader query-plan measurement and any further index/pagination changes follow only after the Testing baseline and data-integrity gates.


## 7. Logical table layout for the proposed domain model

The unit is **one table per entity/workflow type, with many records as rows**. Do not create one physical table per order, item, customer, or employee; that creates schema sprawl and makes queries/migrations harder. The following is a logical target map, not an instruction to create duplicate tables blindly. First map each entity to the existing schema, reuse compatible tables, and document required changes.

| Domain | Logical tables | Row granularity and important links |
|---|---|---|
| User identity | users (or reuse the current account tables after auth mapping), staff_profiles, customer_profiles, user_roles only if roles are genuinely many-to-many | One identity per row; staff/customer profile rows reference the identity. Keep login/session secrets out of general profile payloads. Preserve current login IDs and role scopes through migration. |
| Catalog | products, categories, optional product_media | One product/category per row. These SQL tables already exist; verify current indexes and use them rather than creating parallel copies. |
| Orders | orders, order_items, order_events, order_approvals where approval state is independently queried | One order per orders row; one product line per order_items row; one stage/status transition per append-only event row. Lines use stable IDs and a unique (order_id, line_id) key. |
| Inquiries | enquiries, enquiry_items if inquiries can contain multiple products, enquiry_events for history where needed | One inquiry per row; each requested model/line is a child row. Link to customer/user by stable IDs, not copied full account objects. |
| CRM | crm_calls, crm_visits, crm_followups | One call, visit, or follow-up per row. Index owner, customer, created time, and next-follow-up fields according to measured filters. |
| Notifications | notifications, notification_recipients | One notification per row; one recipient/read-state row per user and notification. This allows one user's read action to update one row. |
| Media | media_assets metadata table plus object storage for bytes | One uploaded object per metadata row. Keep object key, checksum, MIME type, size, uploader, entity link, and timestamps in SQL; do not store Base64 image bytes in the application snapshot. |
| Audit/approvals | audit_events, approval_requests where not already represented | Append durable events for edits, cancellations, approvals, rejections, and deletions. Use business status/soft-delete fields where history must remain; do not hard-delete placed orders as a speed shortcut. |
| Migration/reliability | schema_migrations, app_outbox only if transactional dual-write is required | Record applied schema versions. Outbox rows are idempotent and retryable; they are not a substitute for a transaction/parity check. |

### Table/column design rules

- Use stable primary keys, explicit foreign references, timestamps, and status enums/validated values. Add foreign-key constraints only after orphan detection and restore tests; first enforce the same invariants in application code and reconciliation.
- Add composite indexes that match actual role-scoped filters and sort order, for example (factory_stage, factory_division, updated_at, id) or (customer_id, created_at, id), only after checking the real queue predicates and SQL query plan. Avoid speculative indexes that make every write slower.
- Return only needed columns and a bounded page. Use cursor pagination with a stable tie-breaker such as (created_at, id); calculate counts with dedicated indexed queries instead of transferring every row.
- Keep parent/order and child/line writes in one transaction. An edit that removes a line must delete or soft-delete exactly that child row and append the appropriate audit event; retries must be idempotent.
- Keep authorization filters in SQL/repository query construction and verify them per role. Do not load all domains and filter them in the browser.
- Use prepared statements and a measured connection pool. Separate tables distribute data organization and allow indexes; they do not create extra database servers or guarantee parallel capacity by themselves. Pool saturation, locks, missing indexes, N+1 queries, or the old full-snapshot write can still make the site slow.
- Do not keep both a new normalized write and the old whole-snapshot write on the critical request path indefinitely. During transition use a measured, observable, idempotent dual-write/shadow-read window; retire the KV write for a domain only after exact parity and rollback checks.

### Migration order

1. Inventory current fields, SQL tables, roles, write routes, audit expectations, and relations. Decide whether current members/customers tables can be reused before introducing a shared users table.
2. Take and restore-verify a Testing backup; export exact order and line IDs; resolve the current mirror mismatch without touching protected/non-test records.
3. Add versioned, additive migrations on Testing. Backfill one domain at a time in bounded batches; checkpoint and report conflicts instead of overwriting.
4. Dual-write atomically or through a transactional outbox; compare snapshot and SQL with counts, IDs, and checksums. Add shadow reads and alert on divergence.
5. Switch one API/dashboard domain at a time to bounded SQL reads/writes. Exercise create, edit, delete/cancel, approval, rejection, stage change, retry, and concurrent roles; measure the same workload before/after.
6. Keep an immediate feature-flag rollback to the old read path during Testing soak. If SQL is selected as canonical, first prove SQL backup/restore and record the authoritative migration watermark.
7. Stop the whole-snapshot write only after all active domains no longer depend on it. Keep a deliberate export/recovery tool for the transition period.
8. Once Testing acceptance is recorded, prepare the Production PR from those exact reviewed implementation commits and apply environment configuration separately. No live migration or cutover is part of this planning PR.
