# Order persistence and dashboard performance

This PR removes redundant snapshot work and a cross-tab refresh loop, and preserves newer queued relational snapshots when background synchronization fails. The existing primary snapshot remains the recovery source until record-level writes can safely replace it.

## Baseline

Record p50 and p95 for order and inquiry creation and edit, cancellation and modification requests and decisions, PI generation and approval, billing, stock journals, and photo attachments. Break each request into server work, persistence queue wait, MySQL commit, browser refresh, and any separate media upload. Measure concurrent staff and a single user. Compare MySQL lock wait and Node event-loop delay to Hostinger resource percentages.

## Record-level migration

1. Inventory existing SQL columns and JSON-only fields. Reconcile orders, lines, inquiries, parties, revisions, requests, billing, journals, photos, audit and notification counts and references on a staging restore.
2. Pilot inquiry creation with a single durable SQL transaction for header, lines and required side effects. Use an idempotency key scoped to the actor and action, and verify retries return the same committed record. Move startup and reads to the new source for the pilot before removing the corresponding snapshot writes.
3. Migrate order create/edit, then stock, billing and PI, then requests and approvals. For each order, acquire its row lock during status-sensitive commits, reload current state, and modify only fields the operation owns. Store PI revisions, photos and journals as separate child records. Use line or order versions to reject stale edits that change the same data. Upload media before entering the SQL transaction and publish dashboard revisions only after commit.
4. Change dashboard queries to return paginated projections and invalidate the affected order, queue, and counters. Filter by party, assigned user, or stage through indexed queries. Keep backups independent of the submission path, and ensure legacy synchronization cannot overwrite migrated rows.
5. Rehearse rollback and restore on staging. Validate four to five concurrent actions on one order: PI, photo attachment, stock, edit and approval. Assert all compatible changes survive, invalid transitions report a conflict, no retries create duplicates, unrelated orders can commit independently, and authorized dashboards see the latest committed state.

Deploy in workflow-sized steps after staging validation. Compare measured latency and record integrity at each step before proceeding.

## Storage boundaries

| Domain | Proposed source | Read pattern |
| --- | --- | --- |
| Orders and inquiries | Existing relational headers and line tables where available | Scoped list projections, then lines and timeline by record ID |
| Customers and assignments | Customer and staff tables with stable IDs | Own-account or assigned-party queries |
| PI, billing, stock, approvals and media | Child records linked to the order/inquiry | Load the relevant stage; store media bytes outside the order payload |
| Audit and notifications | Indexed append-only audit and recipient-scoped notification records | Cursor pagination by time and durable event ID |
| Configuration and recovery | Small keys for settings; separately generated recovery snapshot | Load configuration by key; consume bulk snapshots in recovery |

These are logical MySQL table boundaries. Keep the same order ID across departments. Choose indexes from actual query plans, starting with account or assignee plus sort cursor and stage plus sort cursor. Page-level copies and physical MySQL partitioning are unnecessary unless measurements identify a need. Keep role checks on every query and mutation, including counts, cached responses and media links.

## Account and dashboard load

- Public site: paginated browse and search, versioned assets, lazy product images, review cold and warm loads separately.
- Customer: first load only that account's order and inquiry summaries. Open details, PI, photos and history on demand.
- Sales and Admin: load the active queue, scalar counts and the current result page. Refresh affected records after commit and reconcile after reconnect.
- Accounting, Factory, Production, Store, Warehouse and PCB partner: request only the authorized stage or assignment. Load the item matrix and documents when opened.
- Verify that live-update bursts do not start overlapping refreshes or transfer full order history. Use cache keys scoped to the account, role and query. Publish committed change notifications and support refresh after missed events.

## Capacity tests and acceptance

Use an anonymized staging restore on a production-like Hostinger topology with representative historical data. Start with a single-user baseline, then ramp to 100, 200 and 500 concurrently connected sessions with a mix of public browsing, customer account reads, and staff writes. Record actual actions per second and think time. Run a 15-minute steady period per tier and a longer soak at the highest passing tier. Add a separate five-user same-order scenario and a burst of submissions on distinct orders.

Initial acceptance targets, to revise against the baseline:

| Metric | Proposed target |
| --- | --- |
| Scoped list/read API p95 | ≤ 750 ms |
| Durable submit and approval API p95 | ≤ 2 s, measuring media upload separately |
| First usable dashboard data p95 | ≤ 3 s on the agreed mobile test profile |
| Unexpected HTTP 5xx and timeouts | < 1% of requests; investigate every persistence failure |
| Integrity | Zero lost confirmed changes, duplicate commits, or cross-account results |

Record API p50/p95/p99, DB lock and connection wait, snapshot bytes, Node event-loop delay, response sizes, browser rendering time and failure rates by role and operation. Check that performance recovers after the burst and queue depth does not grow during the steady period. These are validation targets, not observed production capacity.

## Review checkpoints

1. Baseline instrumentation and current refresh/snapshot optimizations.
2. Inquiry pilot behind a staging-only rollout flag, with parity and restore evidence.
3. Order workflow migration and five-user concurrency evidence.
4. Dashboard projections and load test results at all three tiers before expanding rollout.

For each domain, document the authoritative read/write path and the rollback procedure. A rollback after SQL-only writes must preserve those commits through reconciliation or restore of a newly exported snapshot; avoid reverting to a stale pre-migration snapshot.


## Prior diagnostic evidence and root cause

The following measurements were reported in the HOC Light project diagnostics on 24 November 2026. The exact deployment/database identity for those earlier logs was not independently established in this browser session. Treat them as a historical baseline to reproduce on the isolated Testing deployment, not as a current benchmark or a live-site measurement.

| Observation | Earlier diagnostic |
|---|---:|
| Canonical JSON snapshot in `hoc_kv_store.v` for key `hoc_app_db` | 7,995,001 bytes (about 7.63 MiB) |
| Snapshot orders collection | 345 orders; the relational `orders` table was reported as 344 (one-record parity discrepancy to investigate before any load run) |
| Notifications included in the snapshot | 5,001 |
| Serialized order data | about 4.21 MB |
| Serialized notification data | about 2.39 MB |
| Orders + notifications share of snapshot | about 83% |
| Persistence latency observed across operations | 1.006–10.874 s |
| PI / QC / factory-order examples | PI 8.906 s; QC 10.887 s; factory order 5.046–6.112 s |
| Notification mark-read example | 13.411 s, including 3.192 s waiting in the MySQL write queue |
| Deletion/tombstone synchronization example | up to 7.328 s |

The primary write path still persists the whole application document as one `LONGTEXT` value in `hoc_kv_store`. The `orders`, `order_items`, `enquiries`, `products`, `categories`, `members`, `customers`, and `settings` tables are relational mirrors/projections synchronized from that snapshot; the snapshot remains the canonical persistence source for ordinary mutations. The MySQL adapter's relational-sync collection list does not include notifications, so notification records remain embedded in the large JSON document.

Consequently, a small action such as marking one notification read still serializes, queues, and writes the full application snapshot before the request can confirm durable success. The request must continue to wait for confirmed persistence; removing that wait would report success before data is durable. Snapshot-size reduction and reduced redundant synchronization are useful first steps, but they do not by themselves remove this O(total document size) write cost.

The reported 345-versus-344 order count must be reconciled on a read-only Testing diagnostic before seeding or comparing 1k/2k/5k datasets. Do not use the admin Sync/Restore controls to fix it during benchmarking. No historical count, latency, or snapshot-size value above is a claim about the current Testing database.

## Current PR boundary

This PR contains the first low-risk reduction step: serialize the request snapshot once for the local write, avoid redundant relational-record upserts/tombstones, retain the queued relational snapshot on retry, and stop the cross-tab manual-refresh rebroadcast loop while batching adjacent revision notifications.

It does **not** yet make record-level SQL the authoritative source for orders, PI, notifications, photos, audit, billing, or stock. It does not prove a speedup at 1,000, 2,000, or 5,000 orders. Full relational cutover remains gated on the phases below and on an isolated Testing MySQL benchmark.

## Recommended implementation phases

1. **Reproduce and instrument on Testing.** Capture snapshot bytes, JSON serialization time, local file-write time, MySQL queue wait, `hoc_kv_store` write/commit time, background relational-sync duration, and HTTP response time separately. Record the site commit and Testing DB row counts with each run. Reconcile snapshot/table counts read-only before load data is inserted.
2. **Normalize notifications first.** Add recipient-scoped notification rows and indexed unread/time cursors. Make mark-read idempotent and update only the selected notification; preserve current authorization and unread-count behavior. Dual-read/compare against the JSON snapshot in Testing before changing the authoritative read path. Keep the full snapshot as recovery until parity and rollback evidence pass.
3. **Move order mutations to record transactions.** Route create/edit/cancel/approve flows through per-order SQL transactions using the existing `orders` and `order_items` IDs. Write only the affected order and children; use version checks/row locks for overlapping edits and idempotency keys for retries. Keep the existing durable-success contract. Audit, PI revisions, stock journals, and photos must be durable child records or durable media references linked by stable IDs; do not place image bytes in the order payload.
4. **Paginate role-scoped reads.** Fetch only the active page, summary counts, and stage-specific projection; load lines, PI, timeline, audit, and media on demand. Apply party/assignee/role predicates in SQL before counting or paging, and use cursor pagination and measured composite indexes.
5. **Retire snapshot writes per domain only after cutover evidence.** For each migrated domain, verify read parity, retries, duplicate prevention, cross-account isolation, concurrent same-order behavior, and restore/rollback. Then stop writing that domain into the large snapshot. Keep a separately scheduled recovery export that cannot block a normal submit.
6. **Verify the attachment route correction.** The smoke check found the client calling `/api/crm/orders/:id/replace-dispatch-photos` while the CRM router exposes `/api/orders/:id/replace-dispatch-photos`. This PR changes the client to the server's mounted path. Confirm authorized photo replacement and reload persistence on the PR Testing preview before claiming the workflow passes. PI issuance/storage still requires an authorized Testing Accounting account; the Admin-only attempt was rejected.

## Matched benchmark gate

Run the same anonymized fixture on Main Testing and the PR preview at 1,000, 2,000, and 5,000 stored orders. Keep stored-record volume separate from concurrent-session load. Use the same order/line/photo metadata distribution, roles, hardware/topology, cache state, browser profile, test duration, and action mix. Run a cold pass and a warm pass at each size, plus a separate concurrency ramp.

For every pass record p50/p95/p99 for first usable dashboard data, scoped list/read, order create/edit, notification mark-read, PI workflow, and photo attachment; requests/second; queue wait; SQL query/commit and lock wait; snapshot bytes; CPU/memory/event-loop delay; 5xx/timeouts; and exact row-count/integrity deltas. Acceptance targets below are gates to validate, not performance already achieved. Do not expand rollout or merge based on the current 3 ms connection test or homepage rendering alone.

## Testing-only volume harness

The PR preview contains an Admin-only **Testing-only Order Load Lab**. It is rendered only on the current PR preview hostname, reads the current Admin session inside the browser, and calls a test seeder available only in this PR code. The seeder is not deployed on the Main Testing site or live sites.

Safety gates:

- The server route requires a Main Admin/Admin session, a Hostinger preview hostname, and a connected MySQL database whose exact name is `u615518074_Testing`. Otherwise it returns 404 before creating data.
- It accepts only active customer records whose name or shop explicitly contains “Test”.
- It creates target totals of exactly 1,000, 2,000, or 5,000 active orders. It refuses to reduce a dataset already above the requested target.
- Each fixture is labeled `HOC LOAD TEST ONLY` and `DO NOT PROCESS`. No notifications or audit events are created; the seeder writes the snapshot once after the batch.
- Fixtures persist in Testing MySQL. The panel does not delete orders and never dispatches, invoices, bills, or changes live-site data.

The panel benchmarks the `window=initial&limit=50` and `window=summary` order reads on the PR preview, excluding one warm-up sample and reporting p50/p95, response bytes, and current active-order count. The standalone `scripts/testingOrderLoad.mjs` additionally preflights Main Testing and PR preview against the same database and row count, seeds through the PR-only gate, then measures those reads on both deployments.

For CLI runs, keep the Admin session token in a local environment variable; never paste it into chat or commit it. Use:

```bash
export HOC_TESTING_BASE_URL='https://linear-greenyellow-jay-14.hostingersite.com'
export HOC_TESTING_PREVIEW_URL='https://parallel-whitesmoke-octopus-12.hostingersite.com'
export HOC_TESTING_AUTH_TOKEN='<Testing Admin session token>'
node scripts/testingOrderLoad.mjs --target=1000 --run-id=HOCLOAD-20261125-A
node scripts/testingOrderLoad.mjs --target=2000 --run-id=HOCLOAD-20261125-A
node scripts/testingOrderLoad.mjs --target=5000 --run-id=HOCLOAD-20261125-A
```

The bulk fixture path measures read performance at realistic stored order counts; it does not measure individual customer-submit latency. Do not claim 1k/2k/5k results until those runs complete and preserve each JSON output with Hostinger CPU/memory and MySQL metrics.


## Expanded workload: customer access and CRM activity

The current HOCLOAD fixtures are not representative of the requested workload: each seeded order has one line, no enquiries, and no PI or stage workflow records. The current database inspection reported 5,000 snapshot orders, 0 enquiries, and 5 notifications; earlier read-only reconciliation found one snapshot line per order and stale/duplicate relational `order_items` rows. Treat the earlier 5,000-order read run as an order-list fixture only, not a full workflow benchmark. Correct and reconcile the fixture before replacing it.

Code-path review at the PR head also found:

- `crmCalls` and `crmVisits` are arrays embedded in the canonical application snapshot; no dedicated relational tables for these records were found in the adapter schema.
- `GET /crm/calls` and `GET /crm/visits` filter the in-memory collections and return all accessible records without cursor pagination.
- `POST /crm/visits` accepts a JPEG Base64 data URL as `photoUrl`, stores it on the visit record, then calls `saveDatabase()`. That path serializes and persists the entire application snapshot. The server JSON body limit is 150 MB; stage-photo validation permits an image payload up to 20 MB.
- Therefore, photo-heavy visits can enlarge the snapshot and every later snapshot write. This is a code-path risk supported by source inspection, not yet a measured runtime bottleneck. Do not infer that every workflow hang has this single cause.

### CRM data-volume model

Use the user's expected operating range as the initial workload, then replace it with actual anonymized activity rates if available:

| Activity | Daily assumption | Annualized at 365 days |
| --- | ---: | ---: |
| Sales representatives | 5–10 | — |
| Call logs (50 per representative/day) | 250–500 | 91,250–182,500 |
| Shop visits (15–20 per representative/day) | 75–200 | 27,375–73,000 |
| Visit photo references/uploads | 75–200 | 27,375–73,000 |

These estimates exclude follow-up rows, enquiries, edits, PI revisions, stage photos, billing and notifications. For media capacity, record actual compressed photo-size distributions and compute bytes/day from them; do not guess an image size. A Base64 data URL stored in the snapshot increases JSON/storage and request-body volume; image bytes should be measured separately from metadata.

### Required fixture and scenario matrix

Pair the order and line targets as 1,000 orders / 5,000 lines, 2,000 / 10,000, and 5,000 / 15,000. Use realistic line counts and item shapes, not one line per order. Add enquiry records and lifecycle states, order edits, PI revisions with line prices, billing records, and stage metadata for packing, dispatch and bilty. Each fixture must be clearly marked as test data and excluded from real workflow side effects.

For stage and visit photos, use Testing-only generated valid images and keep two measurements distinct:

1. **Metadata/reference load:** representative photo references on fixture records, without embedding large Base64 blobs in every order snapshot.
2. **Upload/media load:** actual valid uploads with recorded file sizes and timings, including visit photos and PI/packing/dispatch/bilty attachments. Measure upload, object-store persistence, metadata commit and authorized reload separately. Never use public/live customer photos or production storage.

Include customer-dashboard account isolation and role-scoped reads alongside CRM. Use at least 5 and then 10 separate Sales Rep identities for daily call/visit generation, plus the relevant customer, Accounting, Factory/Production and Storekeeper sessions for concurrent workflow testing. Keep each dashboard tab open during a separate multi-tab scenario. Test a 1-day page, a 30-day page, and a long-history request to expose unbounded list reads. Mix concurrent writes on distinct records with conflicts on the same order or visit; verify no cross-account visibility, lost edits, or duplicate follow-ups.

For every tier, capture per-endpoint p50/p95/p99, response bytes, successful and failed requests, upload sizes and durations, JSON serialization/local-file time, MySQL queue wait/commit and lock wait, event-loop delay, process CPU/memory, and record-count/integrity deltas. Record cache-cold and cache-warm results separately. Stop a tier if errors, queue depth, latency, or integrity worsen materially; resume only after identifying the cause.

### Storage decision for CRM and media

Do not split the current JSON document into multiple local JSON files as the first storage change. That would still require concurrency control, recovery, indexing and multi-file consistency, while leaving list endpoints and snapshot writes unresolved. Prefer logical MySQL tables with stable IDs and indexed owner/customer/time cursors for CRM calls, CRM visits, follow-ups, notifications, orders/lines, inquiries, PI revisions and workflow-stage records. Store photo bytes in object/file storage and keep only object keys/URLs plus size, MIME type, stage, uploader, timestamp and owning record in SQL. Visit photos contain GPS-linked business data: enforce the same sales/customer authorization on upload and retrieval.

Migrate one domain at a time: backfill in bounded batches, compare counts/checksums and authorized reads, dual-read or shadow-compare, switch the domain's authoritative reads/writes, then stop copying that domain into the full snapshot only after rollback and restore checks pass. Keep the recovery export off the request path. Start with CRM visits/media and notifications only if the measured profile confirms they dominate; choose migration order from actual timing and growth, not assumptions. Physical MySQL table partitioning is not an initial requirement; consider it only if query plans and measured table growth justify it.
