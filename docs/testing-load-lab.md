# Testing load lab

This PR adds the first safe load-measurement step for the isolated Hostinger Testing deployment.

## What the runner measures

`scripts/testingConcurrentLoad.mjs` sends authenticated, read-only requests to both the main Testing deployment and the current Hostinger PR preview. It supports 1–15 concurrent workers, a 5–300 second run, and reports request counts, p50/p95/max latency, last response size, and errors for:

- Initial order page
- Order summary
- Search for synthetic Test customers

Before sending the workload, it checks that both hosts report the exact database `u615518074_Testing` and that both return the same active-order count. It refuses live HOC/Lacto domains, refuses a non-Testing database, and never writes or deletes app data.

## Variables

Use existing Testing deployment values locally:

- `HOC_TESTING_BASE_URL`: must be `https://linear-greenyellow-jay-14.hostingersite.com`
- `HOC_TESTING_AUTH_TOKEN`: authenticated Main Admin token used for the safety checks and, when worker tokens are not supplied, all workers
- `HOC_TESTING_PREVIEW_URL`: current Hostinger PR preview URL

Optional:

- `HOC_TESTING_WORKERS`: 1–15, default 15
- `HOC_TESTING_DURATION_SECONDS`: 5–300, default 30
- `HOC_TESTING_WORKER_TOKENS_JSON`: local JSON object mapping identity labels to existing Testing-site bearer tokens. Tokens are never logged or committed. The first token must have Main Admin access for the database check.

Example invocation:

```sh
node scripts/testingConcurrentLoad.mjs
```

Do not put deployment secrets in source control, a PR description, or chat.

## Scope boundary and follow-up

This phase measures concurrent API reads. It does not open 15 rendered dashboard views, mint role sessions, create or process orders, upload photos, exercise accounting transitions, or clean test records. A token fallback repeats one identity; distinct role coverage requires locally supplied Testing role tokens.

The next Testing-only phases should add:

1. A desktop-only load-lab page with 15 separately isolated browser contexts; role sessions must be short-lived, revocable, gated to the exact Testing host and exact Testing database, and never enabled on live domains.
2. Read-only dashboard startup, list, timeline, and photo-view scenarios under those role contexts.
3. Separate synthetic write scenarios for order placement through delivery/accounting, and image uploads constrained to representative 300–400 KB files. Every write must carry a run identifier and be limited to the Testing database.
4. Latency/error reports split by role, endpoint, read/write operation, and upload size, followed by verification that synthetic records are clearly tagged before any cleanup is designed.

The current PR must not be treated as a completed end-to-end load test or as evidence of a live-site speed improvement.


## Admin role load lab (new phase)

The admin UI adds a browser-driven baseline ramp for 12 staff roles and 3 synthetic customer sessions. It runs 1, 3, 5, 10, and 15 concurrent identities for five seconds per stage, records per-endpoint status, p50/p95/max latency and response bytes, and caps network/429/5xx retry attempts at two.

The server mints sessions only when the request host ends in `.hostingersite.com`, the connected MySQL database is exactly `u615518074_Testing`, `HOC_TESTING_LOAD_LAB_ENABLED=true` is set in the Testing app, and the caller has MAIN_ADMIN or ADMIN role. Sessions are tagged to the run, expire within 20 minutes, and are revoked when the UI run finishes. Tokens remain in browser memory and are excluded from the report.

For this baseline phase, the UI calls the CRM enquiry GET endpoint, plus sales targets and visits for sales roles. It excludes order-list, call-log, customer-directory, notification, upload, and accounting endpoints because code inspection found some GET handlers can repair or save records. This phase performs no order conversion, stage change, image upload, or accounting write.

This is not a complete workflow benchmark and does not establish order/photo-upload throughput, DB write contention, timeline fan-out, or dispatch/delivery completion times. Those require a separate run-tagged fixture workflow with idempotency checks after timeouts and cleanup limited to records created by that run.

### Run procedure

1. Deploy the PR to the Testing app only.
2. Set `HOC_TESTING_LOAD_LAB_ENABLED=true` in that app only, then restart/redeploy the Testing app. Never copy the flag to Production.
3. Sign in as Testing Main Admin and open Admin → Testing Load Lab.
4. Start one ramp and preserve the run ID, start time, per-stage table, and matching Hostinger runtime log window.
5. Confirm the UI revokes the temporary sessions. If interrupted, they expire within 20 minutes.
6. Remove the Testing-only feature flag when the lab is paused or retired.

Do not stage-change the existing 5,000-order seed until order-item parity is resolved. A prior integrity check recorded a mismatch between the app snapshot and MySQL.


### Synthetic identity requirement

The server selects staff only when `isTestAccount === true` or the name/member ID/department has a standalone `test` marker. It refuses the run unless 12 active, test-marked staff and 3 test-marked customers exist. Existing normal staff records are never used as impersonated workers. The current Testing member list has 12 total accounts but fewer than 12 explicitly test-marked staff, so it is expected to fail closed until dedicated synthetic role identities are provisioned. Do not relax this gate to make the ramp start.
