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
