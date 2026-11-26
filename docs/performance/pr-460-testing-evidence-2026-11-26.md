# PR #460 Testing Evidence — 26 November 2026

**Repository:** pareshcv/HOC-LIGHT-1  
**PR:** #460 — [Measure Testing API and snapshot persistence performance](https://github.com/pareshcv/HOC-LIGHT-1/pull/460)  
**Application code head inspected:** `99d7798fe4cb655cdae2d70ec762b636b332cd13`  
**Database:** `u615518074_Testing`  
**Scope:** Read-only database inspection and read-only load test. No application data, schema, indexes, Testing settings, or Live systems were changed.

## Confirmed status

- PR #460 is open, Draft, not merged, and reported mergeable.
- Hostinger's PR preview comment identifies `broad-azure-quetzal-27.hostingersite.com` as serving application commit `99d7798`.
- Option B Workflow Regression run #1234 completed successfully on application code head `99d7798`.
- GitHub currently shows no review submissions.
- A documentation-only evidence commit was added to the PR branch after that application head. It does not change runtime code.

## Read-only Testing database evidence

### Current row counts

| Table / snapshot measure | Rows |
|---|---:|
| Snapshot orders | 5,003 |
| SQL `orders` | 5,003 |
| Snapshot distinct order lines | 5,017 |
| SQL `order_items` | 10,016 |
| SQL `products` | 36 |
| SQL `enquiries` | 0 |

A JSON_TABLE-based read-only comparison found no snapshot order IDs missing from SQL and no snapshot line IDs missing from SQL. The SQL order-line row count exceeds the snapshot distinct-line count by 4,999. The exact SQL-only line IDs and whether each is stale, duplicated semantically, or otherwise explainable have not yet been enumerated. Preserve all rows; do not delete or reseed.

### Existing relevant indexes

- `orders`: `PRIMARY(id)`, `idx_orders_archived(archived_at)`, `idx_orders_status_created(order_status, created_at, id)`, `idx_orders_terminal_at(terminal_at, id)`
- `order_items`: `PRIMARY(id)`, `idx_order(order_id)`

### EXPLAIN findings

1. Initial order page, filtering `archived_at IS NULL`, ordered by `created_at DESC, id DESC`, limit 51:
   - Selected `idx_orders_archived`
   - Estimated 4,389 rows
   - `Using index condition; Using filesort`

2. Cursor order page with the same sort and a timestamp/ID cursor:
   - Selected `idx_orders_archived`
   - Estimated 4,389 rows
   - `Using index condition; Using where; Using filesort`

3. Order summary grouped by `order_status` over non-archived rows:
   - Selected `idx_orders_status_created`
   - Estimated 4,389 rows
   - `Using where`; no filesort reported

These plans support investigating a sort-compatible order-page index, but they do not by themselves prove the best index or a runtime speed gain. Any schema/index change still needs the data-integrity and recoverable-backup gates, plus an equivalent before/after workload.

## Read-only load-test attempt

- Preview: `broad-azure-quetzal-27.hostingersite.com`
- Run ID: `HOCLOAD-MWXDGI60-K4K3M`
- Selected runner: Testing Load Lab, 1/3/5/10/15 concurrent role sessions, read-only GET endpoints.
- Result: setup stopped before the request ramp; UI returned `SESSION_STORE_UNAVAILABLE`.
- Therefore no valid latency percentiles, response-size samples, or concurrency results were produced. The preview also showed “Reconnecting to HOC Lighting sign-in service…”. The load-test runner's session-creation endpoint depends on persistent Testing MySQL session storage; its failure must be diagnosed before retrying.

This is an environment/session-store failure, not a measured slow/fast result. Do not represent it as a completed speed test.

## Remaining merge gates

- Enumerate and explain all 4,999 SQL-only order-line IDs; reconcile duplicates/stale rows without deleting records before restore verification.
- Verify a Testing backup by restoring to an isolated target and checking counts and checksums.
- Restore reliable session-store availability for the PR preview, then rerun the read-only load ramp.
- Capture sanitized runtime telemetry from the PR preview itself; hPanel currently exposes Main Testing and Live, not a separately selectable PR preview runtime log view.
- Run the same controlled workload before/after and record endpoint status/error rate, p50/p95/p99, rows, bytes, SQL timing, pool wait, queue depth, and role-visible correctness.
- Continue the planned Factory queue / approvals investigation and later measured SQL pagination for CRM and notifications.

## Decision

Keep PR #460 in Draft and unmerged. The application code CI and read-only EXPLAIN checks passed, but line-integrity, restore, session-store/load-test, preview runtime-log, and matched-workload gates remain open. No speed-improvement percentage is supported. No action in this report affects Live.
