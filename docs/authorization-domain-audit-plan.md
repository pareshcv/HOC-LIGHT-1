# Authorization and Domain-Table Audit Plan

## Reported behavior

The supplied screen recording shows both **Custom Factory Order Button** and **Direct Factory Order Option** unchecked, followed by a save and a later staff login where the combined floating order button still appears. The reference screenshot shows the intended case: custom order access enabled, direct factory access disabled, and the staff member can send an inquiry to CRM without placing directly into the factory.

## Finding fixed in this PR

The floating modal initialized both staff permissions to `true`. It also interpreted any API value other than literal `false` as permission, so a delayed, missing, cached, or failed lookup could show order actions. `GET /api/members/me` used a separate identity lookup and defaulted custom-order permission to `true` when the authenticated session did not match a member or sales-rep row. The CRM create endpoint used a third identity lookup, so duplicated member and sales-rep records could disagree.

This PR makes unresolved order permissions fail closed, uses the same member-first resolver for the permission response and CRM create request, disables HTTP caching for the permission lookup, and aborts stale permission requests when the authenticated account context changes. Session revocation now follows actual login identity, role, or password changes; a permission-only update with unchanged credentials keeps the member signed in. Regressions cover stale linked member/rep permissions, a missing identity row, forbidden writes, and session continuity during a permission-only save.

## Current persistence facts to preserve during the wider audit

- The repository has relational `members` and `sales_reps` tables, and the row JSON carries the remaining domain fields and permission flags.
- Application request handlers still obtain a hydrated database snapshot through `getDatabase()`; the MySQL adapter keeps `hoc_kv_store` as a legacy snapshot/rollback path and turns on compact domain-snapshot cutover only after its backfill/parity gate is ready.
- Permission changes therefore must be checked against the canonical member identity and the linked sales-rep row, and the relational data must remain in parity during any migration. Do not replace snapshot reads or change cutover behavior without proving row parity, rollback, and existing account/login behavior.

## Wider audit sequence

1. **Identity and permission inventory** — list every member role, permission flag, API permission response, role middleware, frontend visibility condition, mutation endpoint, and backing table. Record whether each value is authoritative in `members`, `sales_reps`, `customers`, a domain table, or a legacy snapshot.
2. **Sales order creation** — verify custom order-to-CRM and direct-factory creation independently. Test each permission on/off, missing row, stale linked row, changed ID/mobile, stale browser cache, admin, customer, and unauthorized staff. A hidden button is not sufficient; API writes must return 403 without creating rows.
3. **Read and update authorization** — for orders, enquiries, PI, billing/accounting, production, stock/QC, dispatch/photos, CRM calls/visits, customer data, settings, and audit logs, map each route to its row scope and role/permission check. Verify list, search, detail, export, upload, edit, delete, and background/event paths separately.
4. **Domain-table ownership** — compare each API's read/write path with its domain table and related foreign keys. Verify that member/rep permission edits write the intended `members` and `sales_reps` records, reads use the authoritative record, and fallback snapshot data cannot regrant revoked access.
5. **Migration and parity** — for each domain table, compare IDs and permission-bearing JSON/columns against the snapshot, test cold startup and backfill, prove stale snapshots cannot overwrite newer relational values, and document a rollback path before any cutover.
6. **Persistence and save latency** — measure member permission save time at request, SQL, snapshot queue, and relational-sync stages. Replace broad snapshot writes only after the single-member transaction preserves audit logging, identity references, session behavior, and parity.
7. **Release gate** — run automated API regressions and TypeScript/build checks, verify each denied write leaves tables unchanged, inspect the PR diff and CI, and keep deployment/merge separate from the reviewed PR.

## Acceptance criteria

- Unchecked order permissions are never shown as enabled while data loads or when the permission endpoint fails.
- Permission changes are honored after a fresh login and cannot be bypassed by directly calling the API.
- A revoked custom-order permission blocks the CRM enquiry write; a revoked direct-order permission blocks the order write.
- Admin/customer access retains its existing intended behavior.
- Every audited route has a named role/permission, identity source, backing table, and a negative regression case where access is denied.
- Any domain cutover has verified parity, rollback, and measured save/read behavior before it is enabled.
