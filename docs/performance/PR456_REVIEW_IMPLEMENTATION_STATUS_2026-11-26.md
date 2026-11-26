# PR #456 review and implementation status — 2026-11-26

## Scope completed in this update

- Product and category runtime state now starts empty and is populated from the configured API/database. Old browser-local catalogue copies are no longer accepted as the startup source.
- New customer accounts require an explicit password of at least 8 characters and an explicitly selected active sales representative. The mobile number is no longer used as the password, and unassigned/fictitious representative values are not generated.
- Converting a CRM prospect creates a pending customer record without invented email, address, postal code, location, or mobile-based password. The account must be completed and activated through the normal account workflow.
- CRM activity ownership no longer substitutes the fabricated `rep-1` identity when the session has no ID.
- Business contact settings (phone, WhatsApp, email, address, location, tax number, and hours) now default to empty and resolve from persisted website settings. Hardcoded contact numbers were removed from the main product, enquiry, customer, brochure-share, and PDF contact paths.
- Removed the unreferenced legacy scripts that recreated a fake customer and seeded accounts with known fallback passwords.
- Added `hoc_schema_migrations` with a migration lock, checksums, and migration version 1 for useful domain-list indexes. This migration is schema-only; it does not copy, rewrite, or delete business rows.
- Changed the optional order-list index backfill to run in small background batches with a durable checkpoint. The indexed SQL window stays off until the backfill completes; while it runs, the existing in-memory response path remains available instead of blocking the first list request on a full-table update.
- Added keyset paging for completed history in the admin Universal Order Search window. Initial load still includes every non-terminal order and the first completed page, matching the agreed rule that pending/in-production work remains fully visible. The separate `/orders` endpoint retains its inquiry timeline and PI-history enrichment path.
- Added separate relational storage for order items, enquiry items, CRM calls, CRM visits, CRM contacts, prospects, opportunities, follow-ups, targets, and notifications. Order and enquiry headers no longer duplicate their entry arrays inside the corresponding relational JSON rows.
- Added an idempotent per-domain backfill with durable checkpoints for products, categories, orders/items, enquiries/entries, members, customers, CRM activity/contact domains, notifications, and settings. Snapshot arrays remain canonical until every domain passes exact ID/entry parity; interrupted or mismatched domains do not cut over.
- After parity succeeds, saves persist changed rows to domain tables before removing those migrated top-level arrays from the MySQL KV snapshot. Set `HOC_DOMAIN_SNAPSHOT_CUTOVER=0` to retain or restore the full KV snapshot as rollback mode. The local JSON snapshot remains full.
- Added owner-scoped SQL reads for sales-representative call/visit history and authenticated-user notifications after cutover, with an in-memory fallback if MySQL is unavailable.
- Removed the built-in credential encryption key. Password reveal encryption requires `CREDENTIAL_ENCRYPTION_KEY`; password hashing and login verification do not depend on that key.

## First-deployment administrator

There is no shared hardcoded administrator password. On a fresh deployment, set `INITIAL_ADMIN_USERNAME` and a unique `INITIAL_ADMIN_PASSWORD` of at least 16 characters before the first application initialization. Optional identity fields are `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_MOBILE`. The server stores only a password hash and marks the bootstrap complete so removing an administrator later does not silently recreate the account. Supply `CREDENTIAL_ENCRYPTION_KEY` from the deployment secret store to enable authorized password reveal; never commit these values to the repository. Previously encrypted password-reveal values created with the removed built-in key cannot be decrypted with the new deployment key; affected accounts must set a new password before reveal is available again. Login hashes are unaffected.

## Remaining work before the performance goal is met

- The base `hoc_app_db` key still stores non-migrated domains and metadata. The local JSON snapshot is intentionally full for local recovery.
- Approval/audit histories, inventory/accounting domains, and remaining application arrays still need their own mappings and scoped repositories.
- SQL paging covers admin Universal Order Search; role-scoped reads cover representative call/visit history and authenticated-user notifications. Other role-scoped dashboard reads, SSE event narrowing, and measured live before/after results remain pending. The owner has directed that workflow observation happen incrementally on the live site after merge; no separate Testing DB cycle is required.
- Existing public logo/PWA assets are application chrome assets. Removing them safely requires moving all consumers to configured durable media references first; no files were deleted based on a static scan alone.

## Data safety

No database connection, backfill, live deployment, or merge was performed by this code update. The backfill starts after startup reconciles the KV snapshot with existing relational rows. The `hoc_app_db` key remains full until the per-domain exact-parity gate succeeds. The owner wants to observe migrated behavior on the live site after merge; no separate Testing DB cycle is required. Before rollout, confirm a recoverable backup and keep `HOC_DOMAIN_SNAPSHOT_CUTOVER=0` as the immediate snapshot rollback switch. Any domain that fails parity stays in the KV snapshot.
