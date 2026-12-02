# Main Domain Data Partitioning and Persistence Implementation Plan

**Purpose:** Reduce repeated reads and writes of the large combined application snapshot while preserving existing business workflows, IDs, permissions, and data. Orders, enquiries, CRM activity, notifications, dashboard state, and media should use focused storage and reads.

**Historical status:** PR #456 was merged on 2026-11-26. This file retains the original implementation plan and some historical status notes. For the current code-derived Phase 1 inventory, measurement worksheet, and live-evidence limitations, see [PHASE1_BASELINE_AND_DATA_INVENTORY.md](PHASE1_BASELINE_AND_DATA_INVENTORY.md). Latest verified GitHub `main` for that audit: `e02c974946b4e5e2329aeb33178a7d11eaa0b722` (2026-12-02); production flags and live parity remain unverified.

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

Keep the existing rollback control available, but do not toggle `HOC_DOMAIN_SNAPSHOT_CUTOVER=0` as an immediate rollback after SQL-first writes. First verify whether SQL has records newer than KV and whether an approved reverse-reconciliation path can preserve them. Never restore an older SQL backup over newer live business data. Do not run a live backfill during code review.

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


## 8. Products and Categories SQL cutover — status correction

The earlier text in this section described PR #495 as unmerged and both gates as off. That status is historical and is superseded: PR #495 was merged to `main` on 2026-11-30 and added independent gated SQL routes for Products and Categories using the existing tables.

The merge confirms the code path exists; it does **not** confirm current Hostinger flag values or current production parity. The prior owner-provided read-only catalog reconciliation (PR #494) reported 36/36 products and 11/11 categories with matching payloads and no relationship or tombstone collisions at that time. Treat those as historical results, not current production evidence. Before any later live flag or data action, collect a fresh owner-authorized read-only reconciliation and verify the current runtime configuration.

No flag, database state, or deployment is changed by this documentation update.
