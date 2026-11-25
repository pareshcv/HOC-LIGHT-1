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

The companion `scripts/testingOrderLoad.mjs` is an opt-in harness; it is not a server route and does not run during deployment. It creates orders through the existing authenticated order API, so it exercises the real submit and MySQL persistence path. That endpoint also creates its normal audit and staff notification records; load-test staff may see these notifications, and the fixture data persists in Testing MySQL.

Safety gates:

- Seeding accepts only the exact main Testing hostname `linear-greenyellow-jay-14.hostingersite.com`.
- Before any write it requires the authenticated DB status to report both `connected: true` and database `u615518074_Testing`.
- It selects the sole active customer whose name or shop explicitly contains “Test”; if multiple exist, pass the intended ID locally as `HOC_TESTING_CUSTOMER_ID`.
- It blocks `hoclight.in` and `hoclive.in`; preview URLs are accepted only for the Hostinger `.hostingersite.com` domain and must pass the same DB identity check.
- Each record is marked `HOC LOAD TEST ONLY` and `DO NOT PROCESS`. Orders are sequential, capped at 5,000 total active orders, with no production/dispatch/billing action and no automatic delete.
- Keep the staff session token in a local environment variable; never commit or paste it into chat. Set `HOC_TESTING_CUSTOMER_ID` only if more than one active Test-named customer exists. Do not put database or login secrets in the PR.

Run the same load ID cumulatively on the main Testing deployment with targets 1,000, 2,000, then 5,000. The script first verifies the current active-order count and stops rather than deleting any records if a target is already exceeded. It then records sequential order-submit p50/p95 and benchmarks the same `window=initial&limit=50` and `window=summary` API reads on Main Testing and the PR preview. Since both deployments share the Testing DB, the read comparison uses the same stored dataset.

Example (run locally from a checked-out PR branch; values stay in the local shell):

```bash
export HOC_TESTING_BASE_URL='https://linear-greenyellow-jay-14.hostingersite.com'
export HOC_TESTING_PREVIEW_URL='https://<current-pr-preview>.hostingersite.com'
export HOC_TESTING_AUTH_TOKEN='<Testing staff session token>'
node scripts/testingOrderLoad.mjs --target=1000 --run-id=HOCLOAD-20261125-A
node scripts/testingOrderLoad.mjs --target=2000 --run-id=HOCLOAD-20261125-A
node scripts/testingOrderLoad.mjs --target=5000 --run-id=HOCLOAD-20261125-A
```

These are persistent fake orders in Testing MySQL. Confirm the test user and that the expected staff roles are idle before starting. At each target, preserve the JSON output and separately capture Hostinger CPU/memory and MySQL metrics. Compare warm-up-excluded timings, status/error counts, response sizes, and final active-order totals. Do not call this endpoint from PR preview to seed; the script refuses preview-based writes. No 1k/2k/5k result is claimed until these runs complete.
