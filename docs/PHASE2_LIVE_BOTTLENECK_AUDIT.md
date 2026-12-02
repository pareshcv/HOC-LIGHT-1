# Phase 2 — Live Bottleneck Audit (Evidence Checkpoint)

**Code snapshot:** Application source is from GitHub `main` at `e02c974946b4e5e2329aeb33178a7d11eaa0b722` (PR #530); documentation baseline includes PR #531, merged as `44a25cd6bb6aadf0d494387c7474870781ed0ba1`.  
**Audit date:** 2026-12-02.  
**Scope:** Read-only performance and production evidence review. No application code, workflow, database, or hosting configuration was changed.  
**Status:** Partial. This checkpoint records verified signals and the evidence still needed before any optimization PR.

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

No verified production `EXPLAIN` output, complete live `SHOW INDEX` inventory, endpoint-level request counts/latencies, P50/P95/P99, response payload sizes, cache/compression headers, current deployed commit, or current browser SSE-versus-polling profile is recorded here. Do not infer any of these from source code or dashboard aggregates.

## Required continuation before proposing performance code changes

1. Obtain an owner-authorized, redacted runtime-log export for the spike window, grouped by route, status, and timestamp; identify top failing endpoints and correlate with deployed commit/restarts if available.
2. Capture a comparable real-workflow baseline by role: sample count, P50/P95/P99, response bytes, and 2xx/409/422/5xx counts for login/dashboard, Orders list/detail, Accounting queues, CRM reads, and representative saves. No synthetic writes.
3. Run read-only `SHOW INDEX` for the actual hot tables and read-only `EXPLAIN` for the exact slow SELECT statements identified from logs/profiling. No `EXPLAIN ANALYZE` or schema changes in this phase.
4. Record current public asset/API/upload response `Cache-Control` and `Content-Encoding`, current Vite build chunk sizes, and actual SSE/fallback/polling requests from authorized browser network evidence.
5. Reconcile the observed 54-table count against the repository schema and identify whether the difference is expected. Do not change the schema to force a target count.
6. For each observed bottleneck, state the evidence, affected role/workflow, expected behavior-preserving change, rollback approach, and post-change acceptance metric before opening an implementation PR.

## Phase 2 exit criteria

Phase 2 is complete only after the endpoint-level 5xx cause and material performance bottlenecks are evidence-backed, the live index/query-plan review covers identified hot queries, the current network/build delivery profile is recorded, and comparable pre-change metrics are saved. Until then, this PR is an audit checkpoint only; it makes no speed-improvement claim and authorizes no production change.
