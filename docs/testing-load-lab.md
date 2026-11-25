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
