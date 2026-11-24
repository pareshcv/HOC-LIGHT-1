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
