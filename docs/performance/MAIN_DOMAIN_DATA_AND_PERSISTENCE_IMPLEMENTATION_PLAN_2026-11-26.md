# Main Domain Data Partitioning and Persistence Implementation Plan

**Purpose:** Reduce repeated reads and writes of the large combined application snapshot while preserving existing business workflows, IDs, permissions, and data. Orders, enquiries, CRM activity, notifications, dashboard state, and media should use focused storage and reads.

**Current status:** PR #456 was merged on 2026-11-26. This plan is the implementation baseline; live rollout measurements remain unverified.

**Part 1 — Master Data Audit:** PR #493 (`https://github.com/pareshcv/HOC-LIGHT-1/pull/493`) merged on 2026-11-30 from `perf/pr4a-column-mismatch-diagnostics`. It added safe column/payload mismatch counts and timestamp comparison buckets to the read-only master-data reconciliation CLI. The source audit remains in `PR4A_MASTER_DATA_AUDIT.md`; live production parity is not verified by that merge.

## 1. Goals and boundaries

1. Store each major record type in a table that matches its ownership and access pattern.
2. Avoid serializing and writing the full business snapshot when one record changes, where the existing persistence design permits.
3. Load only the records needed for the current dashboard, user, or page.
4. Keep photo binaries outside relational rows and JSON snapshots; use durable media references.
5. Preserve record identifiers, business rules, role permissions, and current API response shapes.
6. Keep the website user interface and website-authored documentation in English.
7. Keep the local JSON recovery snapshot complete even after relational cutover.

## 2. Data model

Use domain tables for order headers and entries, enquiry headers and entries, customers, sales representatives, CRM calls, visits, contacts, prospects, opportunities, follow-ups and targets, notifications, approval and material requests, stock and stock journals, compatibility settings, and other mapped business domains.

Order and enquiry headers should not duplicate their entry arrays. Entry tables use stable record IDs and parent IDs. Add indexes for ownership, status, and time filters used by dashboards. Do not treat a key-value snapshot as a queryable substitute for these domain tables.

Media records should keep durable object references and metadata. Upload, replacement, authorization, and download behavior must remain intact.

## 3. Read behavior

- Customer order history uses a customer-scoped relational read and loads associated order entries.
- Sales Representative and Sales Head CRM activity reads use their permitted representative scope.
- Sales order reads use indexed representative, customer, and normalized reference-mobile ownership columns after the order-list backfill completes. The existing access checks remain in place.
- Sales Representative and Sales Head dashboards, sales reports, month options, Customer 360, and other ownership-scoped sales reads use the scoped sales order set. Universal Order Search retains its authorized cross-department results while reading relational order rows.
- Admin Universal Order Search retains all open and in-production records in the initial response, then pages completed history using a stable keyset cursor.
- The staff `/orders` response, admin Universal Order Search, and accounting master tracking read the order domain from relational headers and entries after cutover. Operational queues retain their existing cross-department visibility.
- If cutover is disabled, MySQL is unavailable, or a scoped SQL read fails, use the current in-memory snapshot path. Do not return partial data as if the SQL read were complete.

## 4. Writes, consistency, and rollback

Persist changed domain rows before removing their mapped arrays or settings from the MySQL key-value snapshot. Keep the local recovery snapshot complete. Writes must retain the current ID and tombstone behavior so deleted records do not return during hydration.

Each domain backfill is idempotent and checkpointed. It resumes from a durable primary-key checkpoint after restart. A domain remains in the full snapshot until exact row IDs and stored JSON content pass parity. Duplicate IDs, missing IDs, content differences, SQL errors, or interruption must block that domain's cutover.

Set `HOC_DOMAIN_SNAPSHOT_CUTOVER=0` to stop cutover and rehydrate/save the full key-value snapshot on startup. Preserve this switch through rollout. Never run a backfill against a live database as part of code review.

Order ownership indexes have their own versioned checkpoint. When indexed ownership columns are added or changed, increment that checkpoint key so an older completed checkpoint cannot incorrectly skip the new values.

## 5. Notifications and refresh events

Emit revision events with a domain list such as `orders`, `enquiries`, `crm`, `notifications`, `catalogue`, `operations`, or `settings`. Unknown write paths must emit `global` so clients refresh safely.

Pages may subscribe only to domains they display. Manual refresh continues to notify every listener. The Sales Representative dashboard subscribes to order, CRM, and notification changes; the admin order dashboard subscribes to order and notification changes. Legacy listeners without a domain filter continue to receive all revision events.

Keep notification delivery idempotent. A notification remains unread until the recipient visits or marks it read. Domain filtering must not suppress a refresh required by a role or workflow.

## 6. Validation and acceptance

Before approving the code change:

- Confirm TypeScript compilation and the repository's required CI checks on the latest PR head.
- Inspect migration setup for idempotency, ordered writes, checkpoint resume, exact parity, and rollback behavior.
- Confirm each domain read retains the existing permission checks and has an in-memory fallback.
- Check the website and PR-authored documentation for non-English UI copy; website user-facing language must remain English.
- Keep the PR open until the owner explicitly approves merge.

After an approved deployment, capture live before/after timings with the same accounts, data volume, network, and workflow. Record timestamp, role, record count, endpoint/action, sample count, median, p95, failures/timeouts, and relevant request/database log timings. At minimum measure login and dashboard load, order list and detail, customer history, CRM dashboard/report reads, and a representative save. Compare the before and after results; do not claim a speed percentage without comparable measurements. Live data and configuration remain untouched until the owner authorizes rollout.

## 7. Current PR #456 state

Implemented in this PR: domain tables and checkpointed backfill; ID/content parity gates; write ordering and full-snapshot rollback; customer-scoped order history; role-scoped CRM reads; indexed sales order reads after the ownership-column backfill; sales dashboard, report, month-option, and Universal Order Search scoping; completed-history keyset paging for admin Universal Order Search; and domain-tagged revision refreshes for selected order dashboards.

Still requiring live rollout evidence: actual before/after speed measurements and observed operational behavior under the live workload. Those measurements require the approved merge and deployment, and cannot be truthfully reported from code review alone.


## 8. Part 2B — Products and Categories SQL cutover

- Implementation is prepared on `perf/pr4b-catalog-sql-cutover` for owner review; the PR remains unmerged and both catalog gates default off. The independent switches are `HOC_SQL_CUTOVER_PRODUCTS=true` and `HOC_SQL_CUTOVER_CATEGORIES=true`; no Orders, CRM, or broad snapshot gate behavior is changed.
- Reuses existing InnoDB tables without DDL. `products` uses `id` (primary key), `model_number`, `name`, `category_id`, `category_name`, `wattage`, `price`, `status`, `main_image`, `data_json`, and auto-maintained `updated_at`. `categories` uses `id` (primary key), `name`, `slug`, `description`, `data_json`, and auto-maintained `updated_at`. Existing keys `products`, `categories`, and untyped legacy `deletedRecordIds` remain intact. Variants, pricing, tax, images, and other product attributes stay inside the complete product `data_json`; no separate variant or price-list table exists in the inspected adapter schema.
- Gated `/api/products` and `/api/categories` reads use SQL row payloads. Product writes cover create, update, duplicate, reorder, configuration clear, view count, and delete. Category writes cover create, update, and delete. Successful writes await short transactions on the shared pool; deletes insert typed `deleted_records` tombstones. Product edits and deletes, bulk product edits, category edits and deletes, and product duplication check loaded versions before changing rows. Revision events and existing Firestore/image side effects occur after SQL commit. The category JSON response shape stays unchanged; SQL edit versions travel in response headers.
- The owner-provided read-only live `--catalog-reconcile` output for PR #494 showed categories 11/11 with zero payload or mapped-column differences. Products were 36/36 with no missing or payload differences; all 36 SQL `updated_at` values were newer than the embedded/KV product `updatedAt`. Relationship orphans and product/tombstone collisions were zero. The revised comparator treats this timestamp-only condition as informational parity while keeping payload, other column, ID, relationship, and tombstone mismatches blocking. No KV-to-SQL backfill or overwrite path is added.
- Product/category gates are still off; no production environment variable, live DDL, data write, backfill, merge, or deployment was performed. Keep both flags off until owner review, a fresh verified SQL backup and code hash, and a fresh read-only production reconciliation confirm no material catalog mismatch. If enabled later, rollback by reverting only the code/flag change after confirming application health; do not restore an older SQL dump over newer live business data.