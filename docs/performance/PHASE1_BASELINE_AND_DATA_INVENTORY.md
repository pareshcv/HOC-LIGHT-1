# Phase 1 — Baseline and Read-Only Data Inventory

**Audit snapshot:** GitHub `main` at `e02c974946b4e5e2329aeb33178a7d11eaa0b722` (2026-12-02; PR #530).  
**Purpose:** Prepare the first performance-plan phase without changing application behavior or production data.  
**Status:** Source-level inventory prepared. Live runtime flags, current production parity, and a comparable live performance baseline are not verified by this document.

## Safety boundary

- This is an audit/runbook only. It does not perform DDL, migrations, backfills, flag changes, live writes, or deployment.
- A SQL table or generic relational mirror does not prove that a domain's application routes use row-level SQL reads and writes.
- Do not treat missing keys in a compacted snapshot as empty collections.
- Do not expose customer/staff values, credentials, settings secrets, invoice details, photo URLs, or full business payloads in diagnostic output.
- Do not disable `HOC_DOMAIN_SNAPSHOT_CUTOVER` as an immediate rollback. First establish whether SQL contains writes newer than KV and whether an approved reconciliation path exists. Never restore an old SQL backup over newer production data.
- Before a later merge, the owner records a fresh full SQL backup and code hash and gives explicit merge approval.

## Source-level domain inventory

This matrix describes the known repository design at the audit snapshot. Production flag values and live parity remain separate verification items.

| Domain | Source-level status | Phase 1 disposition |
| --- | --- | --- |
| Orders and order items | Dedicated SQL cutover, row-level writes, versions/idempotency, reconciliation and recovery paths are present in the merged Orders work. | Do not rebuild. Verify current route/gate behavior and obtain current read-only parity/runtime evidence. |
| Enquiries | Dedicated CRM SQL route path is present for the merged Enquiries cutover. | Do not rebuild. Verify current route/gate and current parity. |
| CRM Calls, Visits and Follow-ups | Dedicated SQL paths were added for these activity domains. | Do not rebuild. Verify current routes, access scope, media references, and current parity. |
| Products and Categories | Independent gated SQL route paths were merged in PR #495 using existing tables. | Do not rebuild. Confirm current code and run an owner-authorized read-only reconciliation before any later flag or data action. Live gate values are unknown here. |
| Customers, Members, Sales Reps and Settings | Relational tables and generic snapshot synchronization exist. The source audit describes current CRUD/save paths and cross-domain side effects; table presence alone is not a dedicated row-level route cutover. | Inventory every read and write route, permission/session side effect, tombstone, and KV dependency. Treat dedicated cutover as pending only where route-level evidence confirms it is absent. |
| Order and enquiry counters | The source audit identifies `orderCounters` and `inquiryCounters` as snapshot state without a confirmed independent domain-table mapping. | Design atomic, collision-safe numbering and recovery before proposing a change. Do not infer counters from record counts or reset them. |
| CRM Contacts, Prospects, Opportunities and Targets | Generic tables/mirroring are present in the repository map; prior CRM cutover scopes did not include these domains. | Verify each route's actual read/write path and parity. Propose cutover only for domains confirmed to remain snapshot-backed. |
| Stock, Stock JV, Material Requests, Approvals, PCB/Mounting, PI/Billing | Existing relational tables or order-transaction side effects exist for some paths; other routes may still use snapshot synchronization. | Perform route-by-route inventory. Do not label the entire group pending or migrate it as one batch. Preserve order-linked histories and accounting transitions. |
| Reviews, admin/access-lock state, accounting bank details, compatibility logic and other KV-only fields | The prior source audit did not identify an independent relational mapping for several such fields; compatibility rules and broader settings have separate mappings/paths. | Confirm exact ownership and consumers. Keep intentionally KV-only state untouched unless a separately reviewed design proves a need to migrate it. |
| Notifications and audit logs | Existing SQL/read paths and 72-hour retention behavior are present in the code history. | Verify recipient/role scoping, unread counts, cursor behavior, retention and deleted-order tombstones; do not broaden the purge scope. |

## Existing read-only tools

The repository already includes:

- `npm run reconcile:master-data -- --dry-run` and `--reconcile`
- `npm run reconcile:orders-sql` read-only reconciliation/preflight modes
- `npm run reconcile:crm` read-only reconciliation modes
- `npm run benchmark:orders-read -- --base-url <url>` for owner-run GET-only timing/payload collection

Inspect each command's current implementation and options before use. Do not invoke a mode that writes, applies, backfills, or changes production state. A past result is not a substitute for a fresh production scan.

## Read-only production evidence to collect

Only use owner-authorized access and redacted/aggregate output.

1. **Runtime state:** timestamp, deployed commit if available, active `HOC_*` cutover flags, MySQL connection/readiness state. Do not change flags.
2. **Domain parity:** for each domain, KV/SQL counts, IDs and full-payload parity status, child-row counts, typed tombstones, and relationship/orphan counts. Never print the values themselves.
3. **Indexes and query plans:** `SHOW INDEX` for the actual production tables; `EXPLAIN` only for identified slow read queries. No index creation or schema change in this phase.
4. **HTTP/network baseline:** endpoint/action, user role, sample count, response bytes, P50/P95/P99, status codes, and whether a request came from SSE, fallback polling, or manual refresh.
5. **Frontend delivery:** response `Cache-Control` and `Content-Encoding` headers for index, built assets, APIs and uploaded media. Record bundle sizes from the current build report if available.
6. **Photo behavior:** use existing authorized operational evidence for upload failures, retries, and 422s. Do not create fake orders or test records in production.

### Baseline worksheet

| Timestamp / role | Workflow / endpoint | Samples | P50 | P95 | P99 | Payload bytes | 2xx / 409 / 422 / 5xx | DB/query timing | Notes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| Fill from authorized live evidence | Login/dashboard |  |  |  |  |  |  |  |  |
| Fill from authorized live evidence | Orders list/detail |  |  |  |  |  |  |  |  |
| Fill from authorized live evidence | Accounting queues |  |  |  |  |  |  |  |  |
| Fill from authorized live evidence | CRM reads |  |  |  |  |  |  |  |  |
| Fill from authorized live evidence | Representative save |  |  |  |  |  |  |  |  |

Use comparable real workflows before and after any approved change. If no valid earlier baseline exists, say so and establish a new baseline; do not claim an improvement percentage.

## Phase 1 completion criteria

Phase 1 is complete only when:

1. Latest code/PR status is confirmed.
2. The domain matrix distinguishes dedicated SQL route cutover, generic mirror, snapshot-backed behavior, and unknown production state.
3. Owner-authorized read-only live parity and active-flag evidence is recorded or explicitly marked unavailable.
4. A comparable pre-change baseline is recorded or its absence is documented.
5. No production write, DDL, migration, backfill, flag change, or deployment occurred.

Any implementation PR must be a later, separately reviewed scope based on the evidence above.