# PR #456 review and implementation status — 2026-11-26

## Scope completed in this update

- Product and category runtime state now starts empty and is populated from the configured API/database. Old browser-local catalogue copies are no longer accepted as the startup source.
- New customer accounts require an explicit password of at least 8 characters and an explicitly selected active sales representative. The mobile number is no longer used as the password, and unassigned/fictitious representative values are not generated.
- Converting a CRM prospect creates a pending customer record without invented email, address, postal code, location, or mobile-based password. The account must be completed and activated through the normal account workflow.
- CRM activity ownership no longer substitutes the fabricated `rep-1` identity when the session has no ID.
- Business contact settings (phone, WhatsApp, email, address, location, tax number, and hours) now default to empty and resolve from persisted website settings. Hardcoded contact numbers were removed from the main product, enquiry, customer, brochure-share, and PDF contact paths.
- Removed the unreferenced legacy scripts that recreated a fake customer and seeded accounts with known fallback passwords.
- Added `hoc_schema_migrations` with a migration lock, checksums, and migration version 1 for useful domain-list indexes. This migration is schema-only; it does not copy, rewrite, or delete business rows.
- Removed the built-in credential encryption key. Password reveal encryption requires `CREDENTIAL_ENCRYPTION_KEY`; password hashing and login verification do not depend on that key.

## First-deployment administrator

There is no shared hardcoded administrator password. On a fresh deployment, set `INITIAL_ADMIN_USERNAME` and a unique `INITIAL_ADMIN_PASSWORD` of at least 16 characters before the first application initialization. Optional identity fields are `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_MOBILE`. The server stores only a password hash and marks the bootstrap complete so removing an administrator later does not silently recreate the account. Supply `CREDENTIAL_ENCRYPTION_KEY` from the deployment secret store to enable authorized password reveal; never commit these values to the repository. Previously encrypted password-reveal values created with the removed built-in key cannot be decrypted with the new deployment key; affected accounts must set a new password before reveal is available again. Login hashes are unaffected.

## Remaining work before the performance goal is met

- The core `hoc_app_db` snapshot still participates in runtime persistence. Replacing this with per-domain repositories is not complete.
- CRM calls, visits, notifications, order entries, and enquiry entries have not yet completed the staged relational backfill/cutover. Those require a Testing DB backup, source/target counts and checksums, resumable checkpoints, parity checks, shadow reads, and a tested rollback before enabling writes.
- Completed-only pagination, scoped dashboard reads, measured before/after workload results, SSE event narrowing, and 13-user concurrent workflow tests remain pending verification.
- Existing public logo/PWA assets are application chrome assets. Removing them safely requires moving all consumers to configured durable media references first; no files were deleted based on a static scan alone.

## Data safety

No database connection, backfill, Testing deployment, live deployment, or merge was performed by this code update. The migration framework must be exercised on the isolated Testing DB with a verified backup and parity report before any production rollout.
