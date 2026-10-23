# Order History matrix and audit attribution — 2026-10-23

Base: main `194c1520ecec196bcff5a2b056c0330192b036e3`.

## Result

- Removed duplicate Model No and Product Description columns from Order History. Serial number is followed directly by Configuration / CCT. Existing variant text remains; missing variants use the canonical specification formatter. Item notes and quantity/status columns are retained, and the footer column span matches the new layout.
- All new events written through the central order-audit helper include UTC event timestamp plus explicit Indian date, time including seconds, timezone `Asia/Kolkata`, authenticated actor ID, full name, role and department.
- An AsyncLocalStorage context carries the server-authenticated identity through every existing audit-helper call in a request. Staff names and configured departments are resolved from the server directory, with authenticated session identity as fallback. The request object is cloned before refreshing the display name; persisted sessions are not mutated. Client-submitted names/roles cannot override audit provenance.
- Hold/resume and approval-request attribution also use that identity. Added missing order-status and custom-order-placement audit events. Linking an earlier enquiry is labeled as linking, rather than claiming it was received at the conversion time.
- History renders event instants in IST regardless of the device timezone, shows full staff names without truncation, and displays Department explicitly. Hold, approval and JV timestamps on the same page use the same formatter.
- Missing legacy timestamps/names are marked as not recorded. A known legacy date without time remains a date with an explicit missing-time label. Synthetic legacy billing status cards do not invent a current timestamp or a staff name. Existing persisted history is not backfilled or rewritten.

## Verification

- TypeScript: PASS.
- Regression suite: 37 groups passed, zero failed.
- Lighting simulator: PASS.
- Full frontend/backend build: PASS; existing large frontend-bundle warning remains.
- API assertions: forged JV/hold/resume actor names and roles resolve to the authenticated full accounting name and role; every new event in the multi-stage API fixture includes date, time, timezone, actor ID/name and department.
- Concurrent asynchronous audit contexts remain isolated. IST midnight rollover and explicit legacy missing-data formatting pass.
- Built-app Chromium mobile/desktop regression: PASS. Order History has neither duplicate column, retains the configuration text once, shows full name/department, and renders `2026-10-22T20:30:10Z` as `23/10/2026 02:00:10 am IST` even after switching the browser timezone to America/Los_Angeles. Previous quantity, menu, card and touch-scroll regressions still pass.

All test data is synthetic and local. No production MySQL writes, schema migrations or history rewrites were performed. Live Hostinger persistence and physical-device acceptance were not exercised. The owner explicitly requested a PR and merge into main; no separate Hostinger deployment was requested.
