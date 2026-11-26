# Live data persistence and load reduction

## Purpose

This document tracks the work in PR #456 for the live HOC application. The detailed Gujarati implementation plan is in [MAIN_DOMAIN_DATA_AND_PERSISTENCE_IMPLEMENTATION_PLAN_2026-11-26.md](performance/MAIN_DOMAIN_DATA_AND_PERSISTENCE_IMPLEMENTATION_PLAN_2026-11-26.md).

## Live MySQL configuration

The live Hostinger runtime is the source of the existing MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, and MYSQL_DATABASE values. Keep actual values in Hostinger only; do not copy credentials, database names, customer information, row dumps, or production identifiers into Git.

When any canonical MYSQL_* value is provided, the complete environment configuration is authoritative. An incomplete set fails closed and does not fall back to an older saved database target. A saved complete config is used only when no MYSQL_* values are configured. The application does not invent a live host or database name.

## Data and performance objective

Move domain data away from repeated whole-snapshot operations in safe, reviewable stages:

- Orders and order items, enquiries and enquiry items, CRM calls/visits/follow-ups, notifications and recipient read state, audit events, and media metadata use scoped relational records.
- Customer/party and staff/member IDs remain stable and continue to enforce existing access rules.
- Photo binaries remain in the existing authorized media storage; SQL stores metadata and entity links.
- List APIs use deterministic cursor pagination and query indexes justified by live query plans.
- Dashboard responses contain authorized summaries and pages; entity details, history, PI, and photos load on demand.
- Writes use transactions, versions/row locks and idempotency; notifications and refresh events publish only after commit.

Do not announce a speed percentage until the same live workload is measured before and after with p50/p95/p99, payload bytes, query plans, rows examined, queue wait, and error/integrity counts.

## Safe implementation sequence

1. Inventory the current live schema and code paths without changing rows. Map current IDs and every field in the canonical snapshot.
2. Confirm recoverable live backup and restore procedure. Record the live baseline; do not use historical or synthetic counts as current production data.
3. Add versioned, backward-compatible schema and resumable, checkpointed backfill. Reconcile counts, IDs, child rows, permissions and media references before switching reads.
4. Implement one domain at a time: repositories and transactional writes, scoped list/detail APIs, cursor pagination, measured indexes, then targeted dashboard refresh.
5. Keep snapshot fallback during parity and rollback window. Retire snapshot writes per domain only after committed data, retries, concurrency, restore and rollback are verified.
6. Deploy additive migrations only after review and a confirmed backup; keep an operator runbook and stop conditions with the PR.

## Current change boundary

Main already contains the single-serialization snapshot path and refresh-loop improvements. This PR now also removes bundled business catalogue/review records, default staff/member/test-customer accounts and credential seeds, fixture-specific product behavior, and the temporary fixture-generation UI/routes/scripts. Order-item suggestions are read from and written to MySQL; startup no longer imports a hardcoded catalogue, truncates the live suggestions table, or falls back to an in-memory source of business suggestions.

The PR still does **not** implement the KV-to-domain-table migration, resumable backfill, domain-scoped read/write APIs, cursor pagination across all domains, or per-domain cutover. The existing snapshot remains part of the persistence path. Do not merge or deploy this as completion of the full performance migration until those pieces, schema inventory, backup/restore, reconciliation, rollback and measured workload evidence are reviewed.

## Code audit status

| Work item | Status in this PR |
|---|---|
| Remove bundled products/categories/reviews from runtime fallback | Implemented; runtime catalogue fallback is empty and business catalogue rows must come from persistence |
| Remove default/demo staff, member, customer accounts and default credentials | Implemented; no account is re-created from code |
| Remove hardcoded product fixture/status/diagnostic logic | Implemented; product status now follows persisted values |
| Stop seeding suggestions and destructive startup reset | Implemented; existing suggestion rows are preserved on startup |
| Keep explicit suggestion edits database-backed | Implemented; writes fail clearly when MySQL is unavailable instead of silently using memory |
| Remove temporary synthetic load-generation endpoints/UI/scripts | Implemented |
| Convert the whole KV snapshot into normalized domain tables | Pending |
| Backfill existing live rows and switch reads/writes one domain at a time | Pending |
| Add measured indexes and pagination to all required domains | Pending |
| Compare the same workload and report p50/p95/p99 and errors | Pending; no speed percentage is claimed |
| Inspect or modify live database rows/schema | Not performed by this PR work |
