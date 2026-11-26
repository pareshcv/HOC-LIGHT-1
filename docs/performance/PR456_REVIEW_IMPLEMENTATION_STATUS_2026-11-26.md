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
- Added separate relational storage for order items, enquiry items, CRM activity/contact domains, notifications, sales representatives, OTP/audit histories, order/approval/material requests, stock and stock-JV records, compatibility rules, push subscriptions, and mounting-PCB master, transaction, return-submission, payable, payment, and stock-journal arrays. Order and enquiry headers no longer duplicate their entry arrays inside the corresponding relational JSON rows.
- Added an idempotent per-domain backfill with durable checkpoints for all mapped top-level arrays and settings. Cutover checks exact IDs and stored JSON content for domain rows, order items, enquiry entries, and setting values; duplicate or missing IDs, content differences, or interrupted domains keep the full snapshot in place.
- After parity succeeds, saves persist changed rows to domain tables before removing those migrated top-level arrays from the MySQL KV snapshot. Set `HOC_DOMAIN_SNAPSHOT_CUTOVER=0` to stop cutover and rehydrate/save a full KV snapshot on startup. The local JSON snapshot remains full.
- Added role-scoped SQL reads after cutover for sales-representative and Sales Head CRM contacts, calls, visits, prospects, opportunities, and follow-ups, plus the Customer 360 activity collections and authenticated-user notifications. Existing scope checks still run on returned rows, and reads fall back to the in-memory snapshot if MySQL is unavailable.
- Removed the built-in credential encryption key. Password reveal encryption requires `CREDENTIAL_ENCRYPTION_KEY`; password hashing and login verification do not depend on that key.

## First-deployment administrator

There is no shared hardcoded administrator password. On a fresh deployment, set `INITIAL_ADMIN_USERNAME` and a unique `INITIAL_ADMIN_PASSWORD` of at least 16 characters before the first application initialization. Optional identity fields are `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_MOBILE`. The server stores only a password hash and marks the bootstrap complete so removing an administrator later does not silently recreate the account. Supply `CREDENTIAL_ENCRYPTION_KEY` from the deployment secret store to enable authorized password reveal; never commit these values to the repository. Previously encrypted password-reveal values created with the removed built-in key cannot be decrypted with the new deployment key; affected accounts must set a new password before reveal is available again. Login hashes are unaffected.

## Remaining work before the performance goal is met

- Small non-array state remains in `hoc_app_db` (for example counters, admin/bootstrap state, global compatibility logic, and business settings stored outside the settings map). The local JSON snapshot is intentionally full for local recovery.
- SQL keyset paging currently covers completed history in admin Universal Order Search. Other order dashboards still filter the reconciled in-memory order set, SSE event narrowing is not covered here, and live before/after measurements remain pending. The owner has directed that workflow observation happen incrementally on the live site after merge; no separate Testing DB cycle is required.
- Existing public logo/PWA assets are application chrome assets. Removing them safely requires moving all consumers to configured durable media references first; no files were deleted based on a static scan alone.

## Data safety

No tests, build, database connection, backfill, live deployment, or merge was performed by this code update. The backfill starts after startup reconciles the KV snapshot with existing relational rows. The `hoc_app_db` key remains full until every mapped domain passes ID and content parity. The owner wants to observe migrated behavior incrementally on the live site after merge; no separate Testing DB cycle is required. Before rollout, confirm a recoverable backup and retain the ability to set `HOC_DOMAIN_SNAPSHOT_CUTOVER=0` as the snapshot rollback switch; rollback rehydrates the full KV value on startup. Any domain that fails parity stays in the KV snapshot.
