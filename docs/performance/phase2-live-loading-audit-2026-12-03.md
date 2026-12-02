# Phase 2 Live Loading Audit — 2026-12-03

## Scope and safety

This audit covers the supplied Hostinger request CSV, available Hostinger runtime/deployment pages, read-only phpMyAdmin metadata, the current live Admin Approvals page, and repository code relevant to API startup and Settings. No SQL data was changed, no DDL was run, and no business action was submitted. The only production interaction was a normal sign-in and read-only page inspection.

## Findings

### 1. Request-log window

The supplied CSV contains 9,127 request rows from 2026-12-02 12:13:28 through 18:12:15 UTC:

| Result | Requests | Audit interpretation |
| --- | ---: | --- |
| HTTP 200 | 9,015 | Successful responses |
| HTTP 304 | 14 | Not modified |
| HTTP 400 | 61 | All were `POST /api/notifications/mark-read-by-category`; PR #532 addressed unsupported categories |
| HTTP 401 | 1 | Authentication response; one event is not enough to explain broad loading |
| HTTP 409 | 2 | Conflict responses; not enough evidence to link them to the loading symptoms |
| HTTP 422 | 6 | Validation failures; keep separate from latency unless a matching workflow is identified |
| HTTP 503 | 28 | Spread across Orders, Settings, Notifications, CRM, and Accounting endpoints from 12:24:45 to 14:43:49 UTC |

The CSV records request paths and response sizes, but does not include response bodies, server trace IDs, SQL timings, or CPU/event-loop measurements. Therefore it cannot identify which exact server branch produced each 503.

### 2. Slow successful API responses

The following percentiles are calculated from successful requests in the CSV; failed responses are excluded. They are request-level observations, not controlled benchmarks.

| Endpoint | Successful requests | P50 | P95 | P99 | Median logged response bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| `GET /api/orders` | 845 | 11.13 s | 33.84 s | 54.40 s | 271,953 |
| `GET /api/settings` | 417 | 5.72 s | 21.36 s | 29.78 s | 15,567 |
| `GET /api/notifications` | — | 4.99 s | 22.21 s | 45.65 s | — |
| `GET /api/crm/enquiries` | — | 11.06 s | 35.39 s | 52.96 s | — |

The source log does not give counts for the last two rows in this audit extract, so no count is asserted here. Slow Settings is a useful diagnostic signal: the current `/api/settings` handler in `server.ts` reads the in-memory database object and normalizes/redacts settings; it does not issue a direct SQL query in that handler. Slow responses across several API families, including this route, point toward a shared server-side wait or saturation path rather than one slow Settings query. The precise shared cause is not proven by this CSV.

### 3. 503 and startup evidence

The current `server.ts` API middleware waits for `persistenceStartup` while configured MySQL has not finished hydration. If startup still is not ready, it returns HTTP 503 with `DATABASE_NOT_READY`. This is a credible explanation for some short 503 responses during a cold start, but the CSV omits response bodies and the 28 failures span multiple hours. It is not possible to attribute all 28 to this branch without request-correlated server logs.

The available runtime log view from the prior inspection showed successful MySQL connection and hydration, followed by exact snapshot-to-domain backfill parity, then an idle shutdown after 300 seconds without a request. Those entries were from a later deployment/startup window than the 503 cluster and contain no matching per-request failure or stack trace. During this audit, the Hostinger runtime-log route rendered a blank shell even after one reload; resource-usage navigation also remained on a loading state. No historical CPU/RAM graph or request trace could be verified.

Hostinger plan details identify 2 CPU cores, 3,072 MB RAM, and a 120-process limit. These are plan limits, not evidence that any limit was reached at the times in the CSV.

### 4. Read-only database metadata

phpMyAdmin metadata inspected earlier in this audit reported InnoDB tables and approximately:

| Table | Estimated rows | Data size | Index size |
| --- | ---: | ---: | ---: |
| `hoc_kv_store` | 1 | 3.5 MiB | — |
| `orders` | 372 | 9.5 MiB | 224 KiB |
| `order_items` | 839 | 1.5 MiB | 96 KiB |
| `notifications` | 500 | 393 KiB | 64 KiB |
| `approval_requests` | 15 | 16 KiB | 32 KiB |
| `crm_calls` | 149 | 112 KiB | 32 KiB |
| `crm_followups` | 147 | 96 KiB | 32 KiB |
| `crm_visits` | 0 | 16 KiB | 32 KiB |

InnoDB `TABLE_ROWS` values are estimates. Existing indexes were visible on order status/created date, terminal/archive fields, customer/created date, sales rep/created date, order-item order ID, CRM user/customer with created date and ID, and notification recipient/role with created date and ID. No index change is justified by this metadata alone.

The current KV snapshot is materially smaller than the earlier 9.5 MiB snapshot noted in the performance history. That reduces the basis for assuming the old snapshot size is still the active cause. Snapshot serialization/write contention remains a candidate only until timed against actual requests.

### 5. Current Approvals observation

After secure sign-in, the live Admin “Order Approvals & Requests” page rendered and showed one pending Division Approval Gate. No order was approved, declined, edited, or otherwise changed. The prior report's PI Revision count/list mismatch is a separate known queue issue; this current page observation does not establish that PI Revision works. The supplied CSV has no approvals-named request path, so it cannot correlate an earlier Approvals spinner to a particular API call.

## Root-cause assessment

**Confirmed:** the CSV has broad tail latency across Orders, CRM, Notifications, and even the in-memory Settings handler; 28 short HTTP 503s occurred; the CSV lacks server timings and response bodies; a single live Approvals pending item loaded during this inspection.

**Most likely class of cause:** shared Node/API service waiting or saturation (for example, persistence-startup gating, MySQL connection/queue contention, or synchronous serialization/event-loop work). Broad endpoint latency supports this class, but does not distinguish among those mechanisms.

**Not established:** a specific slow SQL statement, a reached Hostinger CPU/RAM/process ceiling, a proven event-loop block, the exact source of all 28 503s, or the cause of a historical Approvals spinner. No claim of a production speed improvement is made.

## Phase 2 work represented by this PR

This PR fixes a concrete Factory dashboard count/list mismatch by sharing normalized queue predicates between New, Running, and Completed list membership, including the legacy `division` fallback. Code review also found that the server Completed aggregate compared the factory stage case-sensitively while the frontend normalized it; the aggregate now normalizes that stage. The frontend helper preserves the server's truthiness semantics for legacy division fields, including whitespace-only values. Regression checks cover 2-, 5-, and 10-item orders plus mixed-case stages and a legacy division edge case. This is a scoped workflow correctness fix; it is not presented as a fix for the broad API latency.

Already merged Phase 2-related work remains in its earlier PRs: CRM activity SQL pagination (#488), notification paging/read receipts and retention (#478), and unsupported notification category handling (#532).

## Evidence needed for a conclusive performance fix

1. Add or collect request-correlated server timing for total handler time, MySQL pool acquisition, SQL execution, KV serialization/snapshot writes, and time waiting on `persistenceStartup`; record route, status, byte count, and a request ID, without logging credentials or business payloads.
2. For 503s, retain the response error code and startup-ready state at the time of failure.
3. Capture Hostinger CPU, RAM, process, and database connection usage over the same UTC window as a fresh request CSV.
4. Reproduce the reported Approvals/PI Revision loading state with its exact route and request/result; compare the list and badge predicates on the same SQL snapshot.

Keep the next production changes evidence-led and separately scoped. Do not add indexes, alter schemas, purge records, or change live database data based only on this audit.
