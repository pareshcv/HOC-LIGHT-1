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

## Expanded database, runtime configuration, and image audit (2026-12-03)

### 6. Database schema and application mapping

A read-only information_schema inventory returned 54 base tables in the live application database. A targeted column-metadata query covered the core persistence and workflow tables (hoc_kv_store, orders, order_items, products, categories, customers, members, sales_reps, notifications, and approval_requests) and returned 77 column rows in 0.0012 seconds. It read schema metadata only; no business-row values were selected. This timing is a metadata lookup, not a performance benchmark.

The inspected schema uses stable string IDs and relational columns for key lookups, with JSON payload columns on several domain tables. For example, hoc_kv_store is keyed by k and stores a LONGTEXT value; orders and order_items have their own relational tables; catalog, customer, member, notification, and approval data have domain tables. The server still persists the canonical application snapshot under hoc_app_db through the KV adapter, while SQL cutover paths and relational projections handle selected domains. No schema-to-code mismatch was proven by the metadata inspected. The inventory does not establish full parity for every one of the 54 tables; that requires a complete mapping audit against the adapter and migrations.

For settings specifically, the frontend reads GET /api/settings; the Admin save calls PUT /api/settings. The backend exposes those same methods. The GET handler uses the hydrated in-memory settings object, and the PUT handler merges the submitted settings, normalizes them, calls saveDatabase, and returns the settings object. Therefore, the inspected frontend/backend method contract matches. The CSV's slow Settings responses do not point to a missing settings-table query: this GET handler does not issue SQL directly. It can still wait on shared startup/persistence middleware or runtime contention.

### 7. Logo and startup image investigation

The live site was freshly opened and the startup overlay was observed. In this browser session, both the displayed HOC logo and the selected startup product image had a visible black rectangular background. The startup scene image loaded from a .jpg URL at 1600×893, so the live asset cannot contain transparency. This confirms the delivered file is opaque; because the original selected file is unavailable, it does not prove whether this particular JPG was originally opaque or had been flattened during upload.

The code supplies a direct explanation for transparent source files being flattened: the shared compressImageForUpload encoder always calls canvas.toBlob(..., 'image/jpeg'). Admin logo uploads use the document preset; startup PNG/JPEG/BMP uploads also use that preset before /api/upload. JPEG cannot store an alpha channel, so transparent PNG/WebP/SVG artwork sent through this route can become a solid-background raster. The logo uploader's UI accepts SVG, but compression rasterizes it instead of preserving vector sharpness. Startup CSS uses object-fit: contain; this preserves the image bounds but cannot restore transparency once the stored asset is JPEG. The visible startup background itself is intentional and controlled by the selected theme.

Two more behavior points are confirmed in code:

- Logo upload stores the returned URL in the Admin form and explicitly asks the user to click “Save All Settings” to publish it. Startup scene upload likewise asks the user to click “Save Startup Preview.” Skipping either second save leaves the site-wide value unchanged even though an upload succeeded.
- Persistent-disk and R2 uploads generate timestamp/random-suffixed object names. Static uploads are served as immutable cached assets, so a normal replacement gets a new URL; a stale browser cache is less likely to explain the unchanged image than a missed/failed settings save or the image being recompressed with the wrong format. The current live logo URL is a PNG, so the background of that particular logo may already be baked into its source; the original upload was not available for pixel-level comparison.

The inline fallback HOC and Lacto SVG components also reuse fixed IDs for gradients and filters (for example, hoc_h_grad, hoc_text_shadow, and lacto_l_grad). Multiple instances appear on the same page. Repeated SVG fragment IDs are a strong cross-browser rendering candidate because a fill/filter reference can bind to the wrong instance. This is a code-level risk, not proof that it caused the live uploaded PNG's black rectangle.

### 8. Environment-variable audit

The source declares runtime names for MySQL connection settings; Hostinger upload storage; optional Cloudflare R2 storage; startup/admin configuration; VAPID notifications; app URL/port/build metadata; and independent SQL/retention feature gates. The repository's .env.example lists MYSQL_DATABASE, MYSQL_HOST, MYSQL_PASSWORD, MYSQL_PORT, and MYSQL_USER. The R2 module supports either the R2_* or CLOUDFLARE_R2_* names. No secret values are included in this report.

Hostinger's environment-variable page did not render in the available browser session, so the configured names and whether their values are blank cannot be verified here. No variable was changed, and this audit does not claim an environment-variable speed issue. Missing MySQL or persistent-storage configuration could alter fallback behavior, but that hypothesis must be checked against the live variable names/presence and safe runtime status; values must remain masked.

### 9. Image, frontend/backend, and configuration root-cause status

| Symptom | Evidence | Assessment |
| --- | --- | --- |
| Transparent startup product image appears with a black rectangle | Live asset is JPEG; shared compression always emits JPEG for processed images | **Confirmed format loss; likely explanation** if the selected original was transparent |
| Uploaded logo looks soft, distorted, or has a background | Logo accepts SVG/transparent images but routes them through JPEG canvas compression | **Confirmed lossy upload path; likely contributor** |
| Fallback logo varies across browsers | Fixed gradient/filter SVG IDs are duplicated across component instances | **Strong code-level candidate; not reproduced across browser engines here** |
| Uploaded image appears unchanged on site | Upload and publish are separate steps; current URLs are unique and immutable | **Two-step save is confirmed; cache collision is less likely** |
| Website settings save contract mismatch | Frontend uses GET/PUT; backend exposes GET/PUT | **No method/path mismatch found** |
| Database schema incompatible with application | 54-table inventory and selected domain metadata; canonical KV snapshot plus relational tables in source | **No mismatch established; full table-by-table parity remains unverified** |
| Environment settings cause latency | Source variable names reviewed, Hostinger env list unavailable | **Unverified; no values changed** |
| Broad API loading | Request CSV shows cross-route tails and 503s; settings GET is in-memory | **Shared service wait/saturation remains the leading class; exact mechanism unproven** |

### 10. Proposed next PR scope

Use a dedicated follow-up PR, based on fresh read-only findings, to cover the following without changing live settings or database schema during this audit:

1. Enforce the upload boundary the owner specified: compression/crop/size photo rules apply only to photo uploads inside staff/admin operational dashboards. They must not be called anywhere in Admin Panel > Website Settings. Website Settings uploads (logos, startup scenes, icons, banners, and any other selected image/media) must preserve the selected original file's bytes and format as-is: keep PNG/WebP alpha/background, SVG vector data, GIF/WebP animation, dimensions, and visual content; do not recompress, crop, convert, flatten, or apply dashboard image presets. Store the exact original file under a unique durable URL and return its actual MIME type and extension. Keep authentication, size/security validation, durable storage, and explicit settings-save confirmation; these controls must not transform the media. Verify upload -> save -> full reload on the PR preview and ensure dashboard photo compression remains unchanged.
2. Make logo and startup publishing unmistakable and verifiable: show upload success separately from save success, confirm the persisted URL/settings response, and reload settings before reporting “published.” Keep the current two-step behavior safe if the user leaves before pressing Save.
3. Give every inline SVG gradient/filter a per-instance ID (for example, React useId) and keep responsive logo sizing within the available mobile header bounds.
4. Test the same transparent PNG, SVG logo, and startup scene on the Hostinger PR preview in desktop and mobile viewport/browser combinations; verify upload → save → full reload still displays the exact chosen asset. Do not test by changing live production settings.
5. Complete a table-by-table schema/application mapping for all 54 base tables against the active MySQL adapter, SQL repositories, API DTOs, and migration definitions. Compare list and badge filters on the same SQL result set; use read-only EXPLAIN/metadata before proposing any index. Do not run DDL without explicit approval.
6. On a working Hostinger environment page, compare required variable names/presence only, with all secret values masked. Add request-correlated, low-overhead timing for handler, MySQL pool wait/query, snapshot serialization/write, and startup gate; correlate with a fresh Hostinger log and resource window before proposing a performance fix.

This PR does not implement the image or telemetry changes above. It keeps the concrete Factory queue count/list correction and records the verified next-step scope so the owner can review it before that follow-up PR is coded.
