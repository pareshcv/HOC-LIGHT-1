# Phase 2 — Live Bottleneck Audit (Evidence Checkpoint)

**Code snapshot:** Application source is from GitHub `main` at `e02c974946b4e5e2329aeb33178a7d11eaa0b722` (PR #530); documentation baseline includes PR #531, merged as `44a25cd6bb6aadf0d494387c7474870781ed0ba1`.  
**Audit date:** 2026-12-02.  
**Scope:** Read-only performance and production evidence review. The original checkpoint was documentation only. The follow-up changes the client-side notification guard and the fixed-size photo compressor.  
**Status:** Request baseline recorded. The PR also includes scoped notification and stage-photo fixes. The cause of the earlier 503 responses remains open.

## Safety and workflow boundary

- Preserve existing IDs, permissions, history, photos, business workflows, and all application features.
- Do not run synthetic load tests or create test orders/records in live production.
- Do not perform DDL, migrations, backfills, writes, or feature-flag changes as part of this audit.
- No index should be added based only on schema or source inspection.
- If a later bottleneck is proven, prepare a small, single-scope implementation PR and compare the same real workflow before and after.
- Before merge, record a fresh full SQL backup and code hash; merge only after explicit owner instruction.
- Never use an older SQL backup to overwrite newer live business data. Do not blindly disable a snapshot cutover after SQL-first writes.

## Findings verified in this checkpoint

| Area | Evidence | Finding | Status |
| --- | --- | --- | --- |
| Live database structure | Read-only phpMyAdmin database structure view | 54 InnoDB tables are present in this database (the previous project inventory referred to 52 relational tables). Treat this as a count discrepancy to reconcile against the current schema; do not assume tables are missing or add schema. | Verified count; table-by-table reconciliation pending |
| Orders indexes | Read-only `SHOW INDEX FROM orders` output | Primary key on `id`; composite indexes include `(order_status, created_at, id)`, `(customer_id, created_at, id)`, `(sales_rep_id, created_at, id)`, `(reference_mobile, created_at, id)`, `(terminal_at, id)`, and `(archived_at)`. | Verified metadata; query-plan usage unverified |
| Production HTTP errors | Hostinger 24-hour dashboard previously observed during this audit | Dashboard showed 815 errors (+110%). The 5xx graph had bursts of 89 at 04:30, 296 at 05:00, and 270 at 05:30; the latest displayed bucket was 0. These are dashboard aggregates, not endpoint-level diagnosis. Preserve Hostinger's displayed time labels; timezone was not established. | Verified aggregate symptom; root cause unknown |
| Application behavior | Latest source review summary through PR #530 | Existing pagination, debounce, SSE fallback/hidden-tab behavior, build minification, and upload compression already exist in parts of the app. Do not repeat those changes without evidence that a specific screen or request remains a bottleneck. | Source-level only; live performance not measured |
| PR #531 | GitHub merge result | Phase 1 was a documentation-only inventory/runbook PR; it was merged after the owner confirmed the fresh SQL backup. No workflow or runtime code changed. | Merged as `44a25cd6bb6aadf0d494387c7474870781ed0ba1` |

## Important limitations

A subsequent attempt to inspect Hostinger runtime logs was blocked by the browser URL policy before the log page could be observed. No workaround or alternate browser route was used. Therefore this checkpoint does **not** identify which endpoint or deployment generated the 5xx spike.

The request export below supplies endpoint counts, timings and logged byte sizes. Live query plans, headers and browser-level request attribution still need verification. Do not infer any of these from source code or dashboard aggregates.

## Required continuation before proposing performance code changes

1. Obtain an owner-authorized, redacted runtime-log export for the spike window, grouped by route, status, and timestamp; identify top failing endpoints and correlate with deployed commit/restarts if available.
2. Capture a comparable real-workflow baseline by role: sample count, P50/P95/P99, response bytes, and 2xx/409/422/5xx counts for login/dashboard, Orders list/detail, Accounting queues, CRM reads, and representative saves. No synthetic writes.
3. Run read-only `SHOW INDEX` for the actual hot tables and read-only `EXPLAIN` for the exact slow SELECT statements identified from logs/profiling. No `EXPLAIN ANALYZE` or schema changes in this phase.
4. Record current public asset/API/upload response `Cache-Control` and `Content-Encoding`, current Vite build chunk sizes, and actual SSE/fallback/polling requests from authorized browser network evidence.
5. Reconcile the observed 54-table count against the repository schema and identify whether the difference is expected. Do not change the schema to force a target count.
6. For each observed bottleneck, state the evidence, affected role/workflow, expected behavior-preserving change, rollback approach, and post-change acceptance metric before opening an implementation PR.

## Phase 2 exit criteria

Phase 2 is complete only after the endpoint-level 5xx cause and material performance bottlenecks are evidence-backed, the live index/query-plan review covers identified hot queries, the current network/build delivery profile is recorded, and comparable pre-change metrics are saved. There is no measured post-deployment speed improvement yet.


## December 2 request export and runtime correlation

The export contains 9,127 requests from 12:13:28 through 18:12:15 UTC. Status counts were 9,015 HTTP 200, 14 HTTP 304, 61 HTTP 400, one HTTP 401, two HTTP 409, six HTTP 422, and 28 HTTP 503. Metrics below use nearest-rank percentiles of successful HTTP 200 requests, grouping by method and path across query variants. Logged bytes describe the access log measurement, which may differ from uncompressed JSON size.

| Endpoint (GET) | HTTP 200 | HTTP 503 | P50 / P95 / P99 (s) | Median logged bytes |
| --- | ---: | ---: | --- | ---: |
| `/api/orders` | 845 | 5 | 11.13 / 33.84 / 54.40 | 271,953 |
| `/api/settings` | 417 | 4 | 5.72 / 21.36 / 29.78 | 15,567 |
| `/api/notifications` | 861 | 2 | 5.00 / 22.21 / 45.65 | 4,144 |
| `/api/accounting/mounting-pcb` | 233 | 3 | 6.16 / 25.52 / 49.27 | 8,004 |
| `/api/accounting/stock-jv-history` | 466 | 3 | 5.92 / 21.64 / 36.93 | 3,662 |
| `/api/crm/enquiries` | 179 | 2 | 11.06 / 35.39 / 52.96 | 39,785 |

- **503:** All 28 were recorded from 12:24:45 through 14:43:49 UTC and logged 113 bytes each. The other nine were Admin Alerts (3), Categories (2), Products (1), Customers (1), CRM Audit Logs (1) and CRM Inquiry PIs (1). Hostinger's runtime view shows the latest deployment only. Its startup entries at 18:06 and 18:07 show successful hydration and backfill parity, followed by an idle shutdown at 18:13. The six CSV requests from 18:06 onward all returned 200. The shown restarts and shutdown therefore do not explain the earlier failures. Obtain the earlier runtime window or response error codes before modifying startup gating, database readiness behavior or Orders queries.
- **400:** All 61 were on `POST /api/notifications/mark-read-by-category`. The logged 42-byte size matches the current invalid-category response. The Accounting tab mappings send categories outside the server's allowlist. The client now skips bulk read requests for those navigation-only categories while retaining the existing supported category requests. The CSV lacks POST bodies, so individual failures cannot be assigned to categories.
- **422:** Six of 27 `POST /api/upload/stage-photo` requests failed. The server rejects stage photos outside its JPEG/WebP, 1920×2560 and 400 KiB contract. PR #530 added 1536×2048 and 1440×1920 client compression fallbacks, while the server still enforces exactly 1920×2560. Any stage caller that submits one of those fallback outputs will fail validation. The export does not identify the caller, actual dimensions or deployed client commit for the six requests. The fixed-size preset now encodes only at 1920×2560 and surfaces the existing size failure before upload if it cannot stay under the limit. The document preset retains its resize behavior.
- **409:** Both were on `POST /api/accounting/mounting-pcb/transactions`. The handler returns 409 for inward returns or calculated SMD consumption exceeding the party's pending quantity. The CSV cannot establish which rule fired or whether the displayed balance was stale. Compare the submitted quantities and pending ledger state for the failed vouchers before changing the guard.
- **401:** One request to `GET /api/crm/order-item-suggestion-types` returned 401. The export has no session context to distinguish an expired or missing session from an authenticated workflow problem.

For the notification fix, verify that visiting the Accounting tabs for finished stock, PCB mounting, billing history and billed dispatch emits no unsupported bulk-read requests, and that supported tabs still mark their matched notifications read. For stage photos, verify a normal capture reaches the API with the required dimensions and an over-limit capture surfaces a client error without sending a request. Re-measure Orders and CRM by query variant and role before choosing an optimization.
