# PR #456 Review and Implementation Status — 2026-11-26

## Implemented in the current PR branch

- Product and category runtime state starts empty and is loaded from the configured API/database. Browser-local catalogue copies are no longer treated as the startup source.
- Customer account creation requires an explicit password and an active sales representative. Mobile numbers are not used as passwords, and fictional representative assignments are not generated.
- Prospect conversion creates a pending customer without fabricated email, address, postal code, location, or password values.
- CRM activity ownership does not substitute a fabricated representative ID when the session has no identity.
- Business contact settings resolve from persisted website settings. Hardcoded contact numbers were removed from the main product, enquiry, customer, brochure-sharing, and PDF contact paths.
- Removed legacy scripts that recreated fake customers or seeded accounts with known fallback passwords.
- Added schema migration locking, checksums, and versioned domain-list indexes.
- Added idempotent, checkpointed backfills for mapped domains and settings. Parity checks compare exact IDs and stored JSON content, including order entries, enquiry entries, and setting values. Missing/duplicate IDs, mismatched content, or interrupted work block cutover.
- Changed-row writes persist to relational domain tables before mapped arrays/settings are removed from the MySQL key-value snapshot. The local JSON recovery snapshot stays complete. Setting `HOC_DOMAIN_SNAPSHOT_CUTOVER=0` stops cutover and restores the complete key-value value on startup.
- Added a versioned order ownership backfill checkpoint for the sales representative and normalized reference-mobile index columns. The checkpoint was advanced so a previous completed v1 run cannot skip the newly required values.
- Added customer-scoped order history with relational order entries and an indexed customer/time path. After cutover, staff `/orders`, accounting master tracking, and Universal Order Search read relational order headers and entries. Sales roles use the narrower indexed ownership query. Customer GET requests skip the global approval/cancellation repair scan; staff order requests retain the existing repair behavior.
- Added SQL-scoped reads for Sales Representative and Sales Head CRM activity and sales-owned orders after backfill and cutover. Scope checks remain on returned records; SQL errors and incomplete backfill use the in-memory fallback.
- Applied the scoped sales order set to Sales Representative and Sales Head dashboards, CRM analytics/reports, month options, and inactive-customer reports. Universal Order Search retains authorized cross-department visibility while reading relational order rows. Admin and operational queues retain their existing required visibility.
- Admin Universal Order Search pages completed history by a stable keyset cursor while keeping non-terminal orders visible in the initial result.
- Revision events now include a domain list. Customer changes notify CRM, orders, and notification listeners; unknown paths use a global event for safe refresh. Sales Representative and admin order dashboards subscribe only to the relevant order/CRM/notification domains; manual refresh remains global.
- Removed the built-in credential encryption key. Password reveal encryption requires `CREDENTIAL_ENCRYPTION_KEY`; login hashing does not depend on that key.
- Restored dynamic brochure generation from persisted active products and addressed TypeScript issues raised by earlier CI.

## First-deployment administrator

No shared administrator password is committed. For a fresh deployment, set `INITIAL_ADMIN_USERNAME` and a unique `INITIAL_ADMIN_PASSWORD` of at least 16 characters before the first application initialization. Optional identity fields are `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_MOBILE`. The server stores only a password hash and records that bootstrap is complete. Supply `CREDENTIAL_ENCRYPTION_KEY` from the deployment secret store if authorized password reveal is required. Never commit these values.

Previously encrypted password-reveal values created with the removed built-in key cannot be decrypted using a new deployment key; affected accounts must set a new password before reveal is available again. Login hashes are unaffected.

## Live speed evidence still pending

No comparable live before/after measurement has been collected. The measurements require an approved merge and deployment, which have not occurred. After authorization, use the same accounts, data volume, network, and workflows before and after. Record timestamp, user role, record count, endpoint/action, sample count, median, p95, failures/timeouts, and relevant request/database timings. Do not report a speed percentage without comparable samples.

## Safety and rollout status

PR #456 remains open and unmerged. No live database connection, backfill, data rewrite, deployment, or merge was performed. Keep the complete local JSON snapshot and retain `HOC_DOMAIN_SNAPSHOT_CUTOVER=0` as the immediate rollback switch. Confirm a recoverable backup and inspect parity/checkpoint results before any authorized rollout. A domain that fails parity must remain in the full key-value snapshot.
