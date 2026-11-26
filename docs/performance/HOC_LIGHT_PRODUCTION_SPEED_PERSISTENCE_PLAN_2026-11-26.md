# HOC Light — Production Speed & Persistence Improvement Plan

તારીખ: 26 નવેમ્બર 2026  
હેતુ: HOC Light/Lacto Enterpriseમાં orders, enquiries, CRM, notifications, photos અને dashboardsનો measurable performance સુધારો કરવો, data/permissions/business workflows જાળવીને.

> આ implementation અને rollout blueprint છે; executable SQL dump નથી. હાલના schema અને data ચકાસ્યા વિના Liveમાં સીધો SQL ચલાવવો નહીં.

## 1. હાલની સ્થિતિ

### PR #460 અને speed-test

- PR #460 open/Draft છે. તે sanitized telemetry અને remediation plan આપે છે; તે પોતે index અથવા CRM/notification pagination implementation નથી.
- નવી PR evidence commit પર Option B Workflow Regression #1236 પાસ થયું.
- PR previewમાં 1/3/5/10/15 role-load run session setup વખતે SESSION_STORE_UNAVAILABLEથી અટક્યો. કોઈ concurrency latency પરિણામ મળ્યું નથી.
- Speed improvement ટકાવારી આપવા matched before/after workloadના માપ નથી.
- Initial તથા cursor order-page EXPLAINમાં idx_orders_archived, આશરે 4,389 estimated rows અને Using filesort આવ્યું. Summary query idx_orders_status_created વાપરે છે અને filesort બતાવતું નથી.

### Database અને અન્ય findings

- Snapshot: 5,003 orders, 5,017 distinct order lines. SQL: 5,003 orders, 10,016 order_items.
- Findings log મુજબ 4,999 વધારાની SQL lines 4,999 ચિહ્નિત HOCLOAD synthetic ordersની છે; દરેકમાં SQL બે lines સામે snapshotમાં એક line છે.
- Smoke order OD2229241126_001 આ cohortથી અલગ છે. તેને અને બધા non-HOCLOAD recordsને સુરક્ષિત રાખો.
- Snapshotમાંથી SQLમાં ગુમ order/line IDs મળ્યા નહોતા. છતાં backup restore proof અને exact child-row export પહેલાં કોઈ deletion/reseed/reconciliation write નહીં.
- Products/enquiriesનો 36/36 અને 0/0 diagnostic order-line parityનો પુરાવો નથી.
- saveDatabase() દરેક ફેરફારે આખા JSON snapshotને serialize કરે છે, local file synchronous રીતે લખે છે અને આખો snapshot MySQL queueમાં મૂકે છે. આ code-level write-amplification path છે; તેનો runtime ખર્ચ હજી અલગથી માપવો છે.
- CRM calls/visits full memory arrays scan કરે છે; callsમાં per-call customer/contact lookup છે; SQL pagination દેખાતી નથી.
- Notifications full list scan/sort કરે છે; read receipt આખો snapshot save કરે છે.
- Stage-photo route Base64 JSON લે છે; generic JSON limit 150 MiB છે અને fallback disk write synchronous છે. હાલનો encoder userના 300–400 KB target કરતાં મોટો payload મંજૂર કરે છે. Upload spinner લાંબો દેખાયો હતો, પણ ચોક્કસ photo size/root cause માપાયેલો નથી.
- Factory queue/Admin count mismatch, Settings timeout, Approval loading અને auth/session reconnectનું root cause માપવાનું બાકી છે.
- Main JS bundle આશરે 5.33 MB નોંધાયો; cold/warm first-usable-dashboard પર અસર માપવાની છે.

આ code findings અને symptoms છે; root cause અને speed gain ફક્ત matched measurementsથી જ નક્કી થશે.

## 2. અચૂક સલામતી નિયમો

1. Live પર stress/load test, synthetic orders/enquiries/PI/photo uploads, seed કે cleanup નહીં. આ બધું isolated Testing/stagingમાં.
2. Testing site delete કરતાં પહેલાં database export, canonical snapshot, media/object references, needed logs, commit IDs અને PR evidence archive કરો; secrets અલગ સુરક્ષિત રાખો. Archiveને અલગ targetમાં restore કરીને counts/checksums verify કરો. Site, database, uploads જુદા resources હોઈ શકે; deletion scope વાંચ્યા વિના delete ન કરો.
3. Live code/migration પહેલાં recoverable backup અને isolated restore/readback proof ફરજિયાત.
4. HOCLOAD lines, OD2229241126_001 અથવા non-HOCLOAD recordsને exact IDs, backup અને reviewed cleanup scope વિના delete/overwrite નહીં.
5. હાલની tables/columns/indexes inventory કર્યા વિના duplicate table કે speculative index નહીં.
6. Logsમાં passwords, tokens, customer/contact info, SQL values કે photo bytes નહીં.
7. દરેક migration backward-compatible, versioned, feature-flagged અને rollback-able હોવી જોઈએ.
8. Build pass, DB ping અથવા page render speed proof નથી. Same data/workload conditionsમાં before/after માપ જોઈએ.

## 3. લક્ષ્ય architecture

- Domain tables: orders, order_items, enquiries, CRM calls/visits/follow-ups, notifications/recipients/read-state, audit events. એક order દીઠ table બનાવશો નહીં.
- હાલની compatible tablesનો ઉપયોગ કરો; duplicate schema નહીં.
- SQLને domain-by-domain authoritative બનાવો; એક જ ફેરફારમાં આખો snapshot બંધ નહીં.
- Order parent/child updates એક transactionમાં; stable line IDs, idempotent retry, audit trail, role authorization.
- Media bytes object storageમાં; SQLમાં object key, MIME, size, checksum, owner/order reference, uploader, timestamp. Base64 bytes snapshot અથવા data_jsonમાં નહીં.
- JSON ફક્ત bounded flexible fields માટે; migration ledger અને explicit runner, app startupમાં વારંવાર DDL નહીં.
- Dual-write દરમિયાન transactional outbox અથવા retryable idempotent mechanism; જરૂરી persistence confirm થયા પહેલાં API success નહીં.
- Authorization/role filters server/query layerમાં, browserમાં full data load કર્યા પછી નહીં.

## 4. ક્રમબદ્ધ implementation plan

### Phase 0 — Backup અને deployment inventory

- Testing delete કરતાં પહેલાં current host, DB name, commit/PR heads, table counts, snapshot size અને logs નોંધો.
- u615518074_Testing database export, canonical snapshot અને media/object-key inventory archive કરો.
- 4,999 HOCLOAD parent IDs તથા child-row IDs/counts export કરો. Smoke અને non-HOCLOAD recordsને અલગ protection listમાં રાખો.
- Backup isolated targetમાં restore કરીને counts/checksums વાંચો. Restore proof વગર Testing site/DB delete ન કરો.
- Testing delete કરવી જ હોય તો replacement isolated staging/preview અથવા archiveમાંથી reproducible environment તૈયાર કરો.

Gate: verified restore/readback, exact cohort scope અને deployment/DB identity.

### Phase 1 — Live baseline (read-only observation)

- Live business trafficનું sampled telemetry જ લો; synthetic writes/load નહીં.
- Representative business cycleમાં p50/p95/p99/max, status/errors, response bytes, role class, time window અને commit નોંધો.
- MySQL: query time, rows examined/returned, active/idle pool, wait, locks/timeouts. Node: CPU, RSS/heap, event-loop delay, write-queue depth.
- અલગ માપો: order summary/page/search/detail, enquiry, CRM, notifications, settings, Factory/Production/Store/Accounting queues અને સામાન્ય business media upload/reload telemetry.
- Browser cold/warm JS download/parse, first usable dashboard અને table render અલગ માપો.
- SESSION_STORE_UNAVAILABLE/auth reconnectને તે જ સમયના session-store, DB અને app logs સાથે correlate કરો; નામ પરથી DBને દોષ ન આપો.

Gate: baselineમાં same-time request count, percentiles, errors, bytes, DB/pool/queue, server resources અને commit/DB identity.

### Phase 2 — Orders query, pagination અને indexes (Testing/staging)

- Actual role filters, statuses અને sort predicates codeમાંથી inventory કરો.
- Stable cursor (created_at,id), bounded page 50 (API cap 100), LIMIT pageSize+1 અને next cursor વાપરો. OFFSETથી બચો.
- Current filesort માટે (archived_at,created_at,id) ફક્ત Testingમાં candidate index છે; Liveમાં અંધાધૂંધ ન ઉમેરો.
- MariaDB/version પર હાલનું OR cursor predicate અને tuple comparison (created_at,id) < (?,?) બંનેનું EXPLAIN/actual timing સરખાવો.
- Summary countsને page rowsથી અલગ રાખો; દરેક page પર count query જોઈએ કે નહીં તે UX/measurementથી નક્કી કરો.
- order_itemsમાં idx_order(order_id) પહેલેથી છે. Unique (order_id,line_id) ફક્ત stable IDs અને duplicate reconciliation પછી.
- Index પસંદગી સાથે rows examined, actual/estimated rows, filesort/temp table, latency અને write cost નોંધો.

Gate: same data પર initial/cursor/summary query plan અને percentiles; page correctness, role visibility અને parity અચળ.

### Phase 3 — CRM, notifications અને dashboards

- CRM calls/visits/follow-upsની full-array scan અને per-call repeated lookup દૂર કરીને indexed relational reads.
- Role/owner/customer scope server-side; cursor (created_at,id); default page 50 અને bounded maximum.
- Candidate CRM indexes actual predicates પ્રમાણે: (owner_id,created_at,id), (customer_id,created_at,id), follow-up due-date index. EXPLAIN વગર ન ઉમેરો.
- Notifications માટે recipient/read-state rows; recipient/unread/time index candidate actual planથી ચકાસો. Mark-read એક user rowની idempotent update, snapshot save નહીં.
- 72-hour rule, unread count, SSE/poll અને cross-tab behavior જાળવો.
- Settings fetch deduplicate કરો; Approval loading અને Factory/Admin count mismatchને request/response evidenceથી તપાસો.

Gate: role-visible records સમાન, duplicate request/error ઘટે, API/DB bytes અને percentiles સાથે measured improvement.

### Phase 4 — Snapshot write amplification ઘટાડો

- JSON stringify, sync local write, queue wait, MySQL clone/commit અને HTTP duration અલગ માપો.
- એક domainથી શરૂઆત કરો: versioned migration, checkpointed backfill, shadow parity, feature flag અને rollback.
- Conflict આવે તો report કરો; એક sourceને અંધ overwrite નહીં.
- Order અને child lines transactionમાં; idempotency/version check અને audit event.
- એક domain stable થયા પછી જ તેના normal requestsમાંથી full snapshot save દૂર કરો. બાકીના domains snapshot પર હોય તો તેને ચાલુ રાખો.
- Migration explicit deployment runnerમાં; app startupમાં DDL નહીં.

Gate: create/edit/cancel/approve/stage/retry પછી zero unexplained parity; isolated restore/rollback pass; permissions અને 5xx regression નહીં.

### Phase 5 — Photo/media upload

- 300–400 KB target માટે dimensions, quality અને byte-bound encoder; compressed bytes measure કરો.
- શક્ય હોય ત્યાં Base64 toDataURLને Blob/toBlobથી બદલો; duplicate encoding/memory copies ઘટાડો.
- UIમાં progress, cancel, timeout, clear error, retry અને duplicate-submit protection.
- Generic 150 MiB JSON limit એકમાત્ર guard ન રહે; per-route size/type validation અને backpressure.
- Synchronous writeFileSyncના સ્થાને async/streamed storage. R2 કે persistent disk વપરાય છે તે logs/responseથી જાણો.
- SQLમાં metadata/object key; bytes object storageમાં. Authorized reload અને replace/delete lifecycle verify.
- Testingમાં 1 upload/reload, પછી 1/2/5 concurrency; stable હોય ત્યારે જ આગળ. Liveમાં synthetic photo test નહીં.

Gate: target bytes, intended orderમાં reload, no orphan/duplicate, event-loop/heap/error/latency guardrails.

### Phase 6 — Full Testing workflow અને benchmark

Run-tagged synthetic Testing scenarios અલગ ચલાવો:

1. Enquiry create, assignment, list/detail.
2. Order 1/2/5/10 lines, edit/add/remove, submit.
3. Role-scoped cancellation/modification/approval અને audit.
4. PI preview/revision અને Accounting issue/store; Admin denial યથાવત.
5. Factory → Production → Store/Warehouse → Accounting/Dispatch stages, timeline/count/reload.
6. CRM calls, visits, follow-ups create/edit/list.
7. Product/packing/parcel/bilty photo upload/reload; 300–400 KB fixtures.
8. Notification list/unread/read, polling/SSE અને multiple tabs.
9. Admin, Sales, Factory, Production, Store, Accounting, Customer dashboards cold/warm.
10. Stored-data tiers (1k/2k/5k, multi-line distribution) અને concurrency (1/3/5/10/15) અલગ runs.

હાલનો load-lab session setup SESSION_STORE_UNAVAILABLEથી અટક્યો. પહેલાં Testing previewનું persistent session store/auth તથા feature flag/DB gate તપાસો. API-only GET rampને rendered-dashboard/full-workflow benchmark ન કહો.

દરેક runમાં p50/p95/p99/max, throughput, errors/timeouts, bytes, SQL/query count, rows examined, pool wait, queue/commit, CPU/RSS/event-loop, browser readiness અને integrity/role correctness નોંધો.

Acceptance: zero unexplained data/authorization differences; 5xx/timeoutsમાં વધારો નહીં; changed path માટે matched workloadમાં measured p95 improvement. તેના વગર ટકાવારીનો દાવો નહીં.

### Phase 7 — Live staged rollout

1. Exact code SHA, schema diff, backup/restore proof, migration sequence, flags, stop thresholds, rollback owner અને maintenance window દસ્તાવેજિત.
2. Backward-compatible additive schema/index migration; old app સાથે compatible. Backfill throttled/checkpointed અને pause/resume.
3. પહેલાં observation/shadow compare; user write cutover નહીં.
4. એક low-risk read endpoint/internal cohort canary; real customer dataને synthetic test dataમાં ન ફેરવો.
5. દરેક stage પછી parity, permission, errors, pool/queue, p95 તપાસો; threshold તૂટે તો flag બંધ/rollback.
6. એક domain stable થયા પછી જ તેના writes switch કરો; CRM, notifications, media અલગ releases.
7. Snapshot retirement, table/index drop અથવા irreversible migration અલગ reviewed change અને backup પછી જ.
8. Live પર stress test/seed/cleanup/synthetic order/photo નહીં.

Stop conditions: missing/duplicate records, permission leak, 5xx/timeout increase, pool exhaustion, growing queue, photo/PI reload failure, stage/audit mismatch, backup/restore failure.

## 5. Testing deletion checklist

- [ ] Database export અને canonical snapshot archive.
- [ ] Upload/object metadata/key/checksum inventory.
- [ ] PR/commit/preview/log evidence archive.
- [ ] Isolated restore અને counts/checksums verified.
- [ ] HOCLOAD 4,999 IDs અને protected smoke/non-HOCLOAD list.
- [ ] Hostinger deletion screenમાં site/database/uploads/backups પર શું અસર થાય છે તે વાંચ્યું.
- [ ] Replacement isolated staging અથવા reproducible archive ઉપલબ્ધ.

એક પણ મુદ્દો બાકી હોય તો Testing site/DB delete અટકાવો. Testing deletion Live speed fix નથી.

## 6. Copyable implementation prompt

START COPY

HOC Light/Lacto Enterprise માટે જોડાયેલ Production Speed & Persistence Improvement Plan અનુસરો.

પ્રથમ repository/PR, Live deployment target, schema/indexes અને backup સ્થિતિ read-only ચકાસો. PR #460 telemetry/plan છે, speed fix નથી. Latest CI #1236 પાસ છે; પરંતુ Testing preview load run SESSION_STORE_UNAVAILABLEથી session setupમાં અટક્યો અને valid speed metrics મળ્યા નથી.

Hard rules:
- Live પર load/stress, synthetic orders/enquiries/PI/photos, seed, cleanup કે destructive SQL નહીં.
- Testing delete પહેલાં database + snapshot + media/log/commit evidence archive અને isolated restore/readback verify કરો. Site/DB deletion scope અલગથી ચકાસો.
- 4,999 HOCLOAD extra order_items, OD2229241126_001 અને non-HOCLOAD recordsને exact IDs, backup અને reviewed cleanup plan વિના delete/overwrite નહીં.
- Schema inventory પહેલાં duplicate tables/speculative indexes નહીં. (archived_at,created_at,id) candidateને Testing EXPLAIN/write-costથી validate કર્યા વગર Liveમાં ન ઉમેરો.
- Password/token/customer/SQL-value/photo-byte logs અથવા PRમાં નહીં.
- Build/ping/renderને speed proof ન કહો; matched before/after વિના speed percentage ન આપો.

ક્રમ:
1. Backup/export લો અને isolated restore/checksum verify કરો.
2. Snapshot↔SQL exact order/line IDs reconcile કરો; HOCLOAD, smoke અને non-HOCLOAD અલગ રાખો.
3. Sanitized baseline મેળવો: p50/p95/p99, errors, bytes, SQL/rows/pool, queue, snapshot stages, Node/browser metrics.
4. Testingમાં order initial/cursor/summary plans; stable keyset cursor (created_at,id), bounded pagination અને candidate index benchmark કરો.
5. CRM/notifications role-scoped SQL pagination/read-stateમાં domain-by-domain migrate કરો.
6. Versioned/checkpointed migration, shadow parity, transaction/idempotency, feature flag અને rollback લાગુ કરો. Snapshot ધીમે retire કરો.
7. 300–400 KB media encoding/progress/async object storage અને authorized reload Testingમાં verify કરો.
8. Testing session-store failure ઉકેલો; પછી role/API ramp, અલગ dashboard ramp અને full order/PI/stage/CRM/photo workflows ચલાવો.
9. Same-data/workload before/after, zero unexplained parity drift, no error increase અને rollback proof પછી જ staged Live canary.
10. દરેક PRમાં exact diff, measurements, unresolved gates અને rollback steps લખો. Integrity/backup/auth gate બાકી હોય તો merge/deploy રોકો અને blocker જણાવો.

પહેલાં concrete code diff અને migration/rollback plan તૈયાર કરો. Live irreversible action પહેલાં exact host/database તથા backup ફરી verify કરો. કોઈ blocker હોય તો Liveમાં ન વધો; ચોક્કસ કારણ અને જરૂરી action જણાવો.

END COPY

## 7. તાત્કાલિક ભલામણ

પહેલા Testing backup/archive અને restore proof; પછી 4,999 HOCLOAD line reconciliation તથા session-store failure; પછી matched Testing benchmark. ત્યારબાદ જ માપેલા bottleneck માટે code/migration બનાવો અને staged Live rollout કરો. હાલના પુરાવાથી Testing delete કરવી કે કોઈ ફેરફારને સીધો Live speed fix તરીકે apply કરવો સલામત નથી.
