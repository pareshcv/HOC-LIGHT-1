# Main માટે ડેટા વિભાજન અને લોડ ઘટાડવાનો અમલીકરણ પ્લાન

**હેતુ:** હાલના વ્યવસાયિક વર્કફ્લો અને ડેટા જાળવીને મોટા સંયુક્ત ડેટા સ્નેપશોટને વારંવાર વાંચવા/લખવાની જરૂર ઘટાડવી. ઓર્ડર, ઇન્ક્વાયરી, CRM, સૂચનાઓ, ડેશબોર્ડ પસંદગીઓ અને ફોટા માટે યોગ્ય સંગ્રહ અને નિશાનિત વાંચન-લેખન બનાવવું.

**સ્થિતિ:** આ દસ્તાવેજ open PR #456માં live-site implementation માટેનો આધાર છે. PRમાં live Hostinger MySQL configurationને canonical environment variables સાથે જોડવાની શરૂઆત છે; domain-table migration, backfill અને read/write cutover અલગ તબક્કામાં ઉમેરાશે. કોઈ live database value આ દસ્તાવેજમાં સમાવાતી નથી.

## 1. લક્ષ્યો અને મર્યાદા

### લક્ષ્યો

1. દરેક મુખ્ય પ્રકારના રેકોર્ડને તેની જવાબદારી મુજબ અલગ, સંબંધિત ડેટાબેઝ ટેબલમાં રાખવો.
2. એક ઓર્ડર અથવા ઇન્ક્વાયરી બદલાય ત્યારે આખો ડેટાબેઝ સ્નેપશોટ ફરીથી serialize, write અથવા broadcast ન કરવો.
3. મોટા લિસ્ટને પેજ પ્રમાણે લોડ કરવું; જરૂરી રેકોર્ડ અને તેની વિગતો જ માંગવી.
4. ફોટાની બાઇનરીને રિલેશનલ રેકોર્ડ અથવા JSONમાં embed ન કરવી.
5. ડેટા, વર્તમાન ID, permissions, audit history, મંજૂરી પ્રક્રિયા અને હાલના વ્યવસાયિક નિયમો જાળવવા.
6. હાલની પ્રક્રિયા સામે નવી પ્રક્રિયાનું સમાન workload પર માપન કરવું. માપ વિના કોઈ નિશ્ચિત “સ્પીડમાં X% વધારો” ન લખવો.
7. migration અટકે, અધૂરી રહે અથવા rollback જરૂરી બને તો ડેટા ગુમાવ્યા વગર પુનઃપ્રાપ્તિ શક્ય રાખવી.

### આ કામનો વ્યાપ

- ઓર્ડર અને તેની લાઇનો, સ્ટેજ, મંજૂરી, ફેરફાર અને audit history
- ઇન્ક્વાયરી અને તેની લાઇનો તથા activity history
- CRM calls, visits, follow-ups
- હાલના customer, staff/member અને અન્ય સંબંધિત IDs
- notifications અને વ્યક્તિદીઠ read/unread સ્થિતિ
- photo/file metadata અને photo binary storage
- dashboard preferences અને dashboard માટેનાં scoped summaries
- pagination, indexes, targeted refresh, migration, reconciliation અને rollback

### જાળવવાના નિયમો

- હાલના business rules, roles, permissions, user-visible workflows, IDs અને audit semantics જાળવવાના.
- UI redesign અથવા અસંબંધિત feature ફેરફાર આ PRમાં ઉમેરવાના નહીં.
- કોઈપણ જૂનો ડેટા કાઢી નાખતા પહેલાં તેની ગણતરી, mapping, backup અને reconciliationનો પુરાવો હોવો જોઈએ.
- નવી schema અથવા codeથી જુના client/process માટે અસંગત તૂટણ ન થવી જોઈએ; migration અને release ક્રમ backward-compatible હોવો જોઈએ.

## 2. પ્રસ્તાવિત ડેટા મોડેલ

નીચેના નામ conceptual છે. અમલીકરણ પહેલાં રિપોઝિટરીમાં હાલનાં table/model નામો, key types, database engine/version અને સંબંધો તપાસવા. પહેલેથી સમકક્ષ ટેબલ હોય તો તેને reuse અથવા વિસ્તૃત કરવી; સમાન હેતુની duplicate table બનાવવી નહીં.

| ક્ષેત્ર | મુખ્ય ટેબલ/સંગ્રહ | તેમાં શું રહેશે |
|---|---|---|
| ઓળખ | હાલની users/members/staff અને customers/parties ટેબલ | હાલના સ્થિર IDs, નામ, role/પ્રોફાઇલ અને સક્રિય સ્થિતિ |
| ઓર્ડર | orders | order header, party/customer ID, owner/assigned staff ID, stage/status, dates, version, archive/cancel state |
| ઓર્ડર લાઇનો | order_items | order_id, સ્થિર line ID, product/model reference, quantity, price/tax અને line-specific fields |
| ઓર્ડર ઇતિહાસ | order_events | stage changes, edits, approval/rejection/cancel/modification, actor ID અને સમય |
| મંજૂરી | order_approvals અથવા હાલનું approval model | approver, નિર્ણય, સમય, નોંધ અને સંબંધિત order/version |
| ઇન્ક્વાયરી | enquiries | enquiry header, party/customer ID, owner/assigned staff ID, status અને તારીખો |
| ઇન્ક્વાયરી લાઇનો | enquiry_items | enquiry_id સાથે item/model/quantity અને બીજી line વિગતો |
| ઇન્ક્વાયરી activity | enquiry_events | create/edit/status/convert activity અને actor/time |
| CRM calls | crm_calls | call ID, customer/party ID, staff ID, timestamp, outcome, note અને follow-up due |
| CRM visits | crm_visits | visit ID, customer/party ID, staff ID, timestamp, outcome, location/metadata જરૂર મુજબ |
| CRM follow-ups | crm_followups | due date, owner, link પ્રકાર/ID, status અને પૂર્ણ થવાનો સમય |
| સૂચનાઓ | notifications | event/title/body type, source entity type/ID અને created_at |
| સૂચના પ્રાપ્તકર્તા સ્થિતિ | notification_recipients | notification_id, recipient user ID, read_at/delivered_at; પ્રતિ user read/unread અલગ |
| ફોટા/ફાઇલો | media_assets metadata + હાલનું અથવા મંજૂર file/object storage | metadata SQLમાં; binary અલગ file/objectમાં |
| audit | હાલનું audit log અથવા audit_events | actor, action, entity, entity ID, timestamp અને જરૂરી before/after summary |
| ડેશબોર્ડ પસંદગીઓ | user_dashboard_preferences | user ID, dashboard key, layout/filter preferences, schema/version અને updated_at |
| database migration | schema_migrations | લાગુ થયેલી migrationનું version, સમય અને પરિણામ |
| background work | outbox_events અને જરૂરી idempotency records | commit પછી dispatch થનારા event/job અને duplicate અટકાવવાની key |

### ઓળખ અને સંબંધોની નીતિ

- Customer/party અને staff/member માટે પહેલેથી જે stable ID છે તે જ primary/source identity રહેશે. નવા domain tableમાં તે ID foreign key/reference તરીકે વપરાશે.
- Migration દરમિયાન નવા IDs બનાવી જૂના IDsને બદલી ન નાખવા.
- Applicationમાં role/permission ચકાસ્યા પછી જ row પર read/write કરવું; ID જાણીતું હોવું accessનો પુરાવો નથી.
- જ્યાં database foreign keys હાલની રચના અને migration પદ્ધતિ સાથે સુસંગત હોય ત્યાં constraints ઉમેરવા. પહેલાં orphan recordsનું inventory અને સુધારાની રીત નક્કી કરવી.
- delete કરતાં જ્યાં વ્યવસાયિક ઇતિહાસ જરૂરી હોય ત્યાં soft-delete/archive અને audit જાળવવું. Customer/staff હટાવવાથી સંબંધિત order/CRM history cascade કરીને delete ન થાય.

### Dashboard data વિશે

Dashboardનું દરેક raw business record ફરીથી અલગ “dashboard data” ટેબલમાં નકલ ન કરવું. Dashboard summaries role, user permissions, filter અને સમયગાળાને અનુરૂપ SQL queries/read modelsમાંથી બને.

વારંવાર ગણાતા, માપથી સાબિત થયેલા ભારે summaries માટે જ versioned aggregate/cache/read model ઉમેરવો. Cache keyમાં role/access scope, filter અને period આવશ્યક છે. Source record બદલાય ત્યારે સંબંધિત summary invalidate/update કરવી; એક userનો cache બીજા userને બતાવવો નહીં.

## 3. ફોટા અને ફાઇલ સંગ્રહ

1. Binary image/fileને JSON, order row, notification row અથવા base64 string તરીકે database snapshotમાં ન રાખવી.
2. Binary હાલના માન્ય file/object storageમાં જ રાખવી. નવી storage service પસંદ કરવી જરૂરી બને તો implementation PRમાં provider, access control, cost, retention અને migration રીત સ્પષ્ટ કર્યા વગર provider બદલી ન નાખવો.
3. media_assetsમાં ઓછામાં ઓછું રાખવું: id, storage key/path, media type/MIME, size bytes, checksum, uploader user ID, created_at, linked entity type/ID, purpose/stage, replace/delete/archive સ્થિતિ અને જરૂરી audit reference.
4. DBમાં signed/public URL કાયમી source તરીકે ન રાખવી; URL જરૂરી હોય ત્યારે permissions તપાસીને સમયમર્યાદિત access URL બનાવવી.
5. Uploadમાં file type/size validation, authorization, progress, timeout, retry અને duplicate-submit protection રાખવી. Retryમાં એ જ upload ફરીથી duplicate asset ન બનાવે તે માટે idempotency/checksum strategy રાખવી.
6. Replace operation જૂનો photo અચાનક ગુમ ન કરે: નવી asset સફળતાપૂર્વક ઉપલબ્ધ થયા પછી link બદલવો અને જૂની asset retention/audit policy પ્રમાણે રાખવી.
7. Image resize/compression asynchronous અથવા streaming રીતે કરવી. અગાઉ ચર્ચાયેલ આશરે 300–400 KBનો લક્ષ્ય વિચારવો; photoની ઉપયોગિતા/ગુણવત્તા ચકાસ્યા વગર hard limit ન બનાવવી.
8. Photo list metadata પહેલા લોડ થાય; thumbnail/preview અને full-resolution download જરૂર પડે ત્યારે જ. એક page પર બધા full-size images આપમેળે fetch ન થાય.

## 4. વાંચન અને લોડની રીત

### સામાન્ય નિયમ

- APIને આખો database snapshot મોકલવાને બદલે entity-specific endpoints/queries આપવી: list, detail, history, counts અને media metadata અલગ અથવા સ્પષ્ટ રીતે scoped.
- Authorization scope server-side લાગુ કરવો. UI filterને એકમાત્ર security boundary ન માનવી.
- જરૂરી columns જ select કરવાં. મોટા JSON fields અથવા બધા history/photo records list responseમાં ન ઉમેરવા.
- Responseમાં items, next_cursor/has_more અને જરૂરી summary રાખવા; અનિયંત્રિત રીતે વધતો payload અટકાવવો.

### Pagination

- Completed orders/enquiries જેવા જૂના/ઘણા રેકોર્ડ cursor paginationથી આપવાં. શરૂઆતમાં 50 જેટલા recordsનો page size વિચારવો; UI/workload માપ પ્રમાણે 25–50 વચ્ચે tune કરવો.
- Completed list માટે default recent window 24–48 કલાક હોઈ શકે; જૂનો ડેટા “Load more”, date range અથવા searchથી પહોંચવા યોગ્ય જ રહે.
- Pending/In-production કામ માટે વ્યવસાયિક આવશ્યકતા મુજબ સંબંધિત બધા open records ઉપલબ્ધ રહે. તેમ છતાં તેને એક અનંત payloadમાં નહીં, stage/role/date scope અને pages/batchesમાં લાવવું. “બધું કામ શોધી શકાય” જળવાય અને એક responseનું કદ નિયંત્રિત રહે.
- Cursor stable અને deterministic હોવો: created_at + id અથવા query માટે યોગ્ય updated_at + id જોડી. id tie-breaker અનિવાર્ય.
- ઊંચા OFFSET આધારિત pagination ટાળવી; મોટા datasetમાં cursor/keyset pagination વાપરવી.
- Page size server-side મહત્તમથી નિયંત્રિત કરવો. Empty page, duplicate row, concurrent insert અને cursor-expiry માટે સ્પષ્ટ વર્તન રાખવું.
- Search/date/status/stage filters cursorની એક જ queryમાં લાગુ પડે; filter બદલે ત્યારે cursor reset કરવો.
- Dashboard count/aggregate query list queryથી અલગ રાખવી; count માટે આખા records clientમાં લોડ ન કરવા.

### Detail અને on-demand fetch

- Order/enquiry detail ખોલે ત્યારે પહેલા header + જરૂરી line items લાવવાં.
- History, PI/revision, approval, billing/accounting, production/QC/packing/dispatch અને media metadata માત્ર જે panel/section ખોલાય ત્યારે અથવા ચોક્કસ workflowને જરૂરી હોય ત્યારે લાવવાં.
- Heavy detail માટે એક જ responseમાં બધું ન ભેગું કરવું; subresource endpoints અને batch fetch વાપરવા.
- Browser/app stateમાં પહેલેથી આવેલા recordને targeted refreshથી update કરવો; દરેક action પછી બધા dashboardsનો સંપૂર્ણ reload ન કરવો.

## 5. સેવ/લેખનની રીત અને concurrency

1. Order/enquiry header અને તેના child rowsના સંબંધિત ફેરફારો એક database transactionમાં commit કરવા. Partial save થાય તો transaction rollback થાય અને UIને નિષ્ફળતા સ્પષ્ટ મળે.
2. દરેક line itemનો stable ID રાખવો. Edit દરમિયાન બધાં items delete કરીને ફરી create કરવાથી audit/reference તૂટે તો તે રીત ટાળવી.
3. Concurrent edits માટે optimistic version અથવા row-level locking અપનાવવું. જૂના version પર update આવે તો conflict ઓળખીને latest data બતાવવું; ચૂપચાપ બીજા userનો ફેરફાર overwrite ન કરવો.
4. Create/submit/approval/upload જેવી retry થનારી ક્રિયાઓમાં idempotency key વાપરવી. એક request ફરી મોકલવાથી duplicate order, call, notification, photo અથવા stage event ન બને.
5. Save response સફળ ગણાય તે પહેલાં database commitની ખાતરી હોવી જોઈએ. Background queue અથવા SSE event પહેલાં જ UIમાં “સેવ થયું” ન બતાવવું.
6. Database commit પછી notification/SSE/side-effect dispatch માટે transactional outbox pattern વાપરવો. Commit પહેલાં event મોકલવાથી ખોટી notification અને retryથી duplicate notification થવાની શક્યતા દૂર કરવી.
7. દરેક saveમાં આખી in-memory app stateને serialize કરીને file/DBમાં લખવાનું બંધ કરવું. Domain repository/service ફક્ત બદલાયેલ entity અને child rows જ લખે.
8. Snapshot export backup/recovery માટે રાખવો પડે તો explicit, bounded, background job બનાવવો; દરેક request પર full snapshot write નહીં. આ export મુખ્ય operational read/write path ન બને.
9. Data access layer એક જ source of truth નક્કી કરે. Snapshot અને relational rows બંનેમાં સ્વતંત્ર write ચાલુ રાખવાથી dual-write divergence થાય; migration દરમિયાન dual-write જરૂરી હોય તો outbox/transaction/compare mechanismથી નિયંત્રિત કરવું અને અંતિમ નિવૃત્તિની શરત લખવી.
10. Network timeout પછી client retry કરે ત્યારે saveની સ્થિતિ જાણી શકાય તે માટે request ID/idempotency record અને server result પાછું આપવું.

## 6. સૂચનાઓ અને real-time refresh

- Notification event business transactionથી જોડાયેલ અને source_entity_type/source_entity_id ધરાવતું હોવું જોઈએ.
- Notification content એક વાર સંગ્રહાય; notification_recipientsમાં દરેક recipientનું read_at/delivery state અલગ રહે.
- Bell counter unread recipient records પરથી server-side ગણવો અથવા યોગ્ય રીતે invalidate થતો summary વાપરવો.
- “એક વાર જ push” માટે event ID + recipient idempotency uniqueness લાગુ કરવી.
- SSE/WebSocket payloadમાં આખો database/object મોકલવો નહીં. તેમાં event type, entity ID, version અને જરૂરી નાનો summary જ હોય.
- Client eventથી સંબંધિત row/detailને targeted fetch કરે; સંબંધિત ન હોય તે dashboard ફરીથી લોડ ન કરે.
- Bell ખોલવા/સંબંધિત notification જોવાની હાલની semantics પ્રમાણે read mark થાય; માત્ર background refreshથી unread દૂર ન થાય.
- Reconnect પર Last-Event-ID/cursorથી missed events સમન્વયિત કરવાં; event history ઉપલબ્ધ ન હોય તો scoped refresh કરવો, full snapshot નહીં.
- Event loop અને refresh loop અટકાવવા client-originated updateને એ જ client પર અનાવશ્યક ફરીથી apply ન કરવો.

## 7. Index અને query આયોજન

Index migration અંદાજથી સીધી લાગુ ન કરવી. પહેલાં codeમાં વપરાતી query, filter, sort અને actual schema ઓળખવી; પછી representative data/EXPLAIN query plan અને selectivity જોઈ index નક્કી કરવો.

| Query ઉપયોગ | તપાસવાના candidate columns |
|---|---|
| Order list / recent cursor | status અથવા archive scope + created_at + id |
| Assigned staffના orders | assigned_staff_id + status/stage + created_at + id |
| Customerના orders | customer_id + created_at + id |
| Order items/details | order_id + stable line id |
| Enquiry list | owner/staff/status + created_at + id |
| Enquiry items | enquiry_id + stable line id |
| Call/visit history | staff_id અથવા customer_id + occurred_at + id |
| Follow-ups due | owner_id + status + due_at + id |
| Unread notifications | recipient_id + read_at + created_at + notification_id |
| Media lookup | entity_type + entity_id + purpose + created_at |
| Audit history | entity_type + entity_id + created_at + id |

- EXPLAIN/equivalent planમાં full scan, filesort, rows examined અને index selectivity તપાસવી.
- દરેક indexની write/storage કિંમત ધ્યાનમાં લેવી; redundant અથવા ઓછી selectivityના index ઉમેરવા નહીં.
- Foreign-key columns, unique idempotency keys અને recipient_id + notification_id જેવી uniqueness rules ડેટાની વાસ્તવિકતા તપાસીને લાગુ કરવી.
- Migrationમાં index બનાવવાની અવધિ/lock અસર DB engine/version પ્રમાણે જાણી, જરૂરી હોય તો online/incremental પદ્ધતિ વાપરવી.

## 8. Migration અને cutover ક્રમ

### તબક્કો 0 — inventory અને માપદંડ

- હાલના schema, code paths અને snapshot/persistence mechanismનું read-only inventory કરવું.
- દરેક entity માટે source-of-truth અને સંબંધોની mapping લખવી.
- હાલના API payload bytes, query count, rows examined, serialize/write સમય, queue delay, p50/p95/p99 અને error/timeout દર માપવા.
- એક સ્થિર workload નિર્ધારિત કરવો: order list/detail, create/edit, enquiry, CRM, notification, dashboard, photo upload/read જેવા પ્રતિનિધિ flows.
- કોઈપણ data બદલતા પહેલાં backup અને restore પ્રક્રિયા દસ્તાવેજિત તથા પુનઃસ્થાપિત કરી શકાય એવી ચકાસવી.

### તબક્કો 1 — backward-compatible schema

- Versioned migrationsથી નવી tables/columns/indexes ઉમેરવી.
- હાલની tables/columns/IDs ન કાઢવા કે rename ન કરવા.
- Migration idempotent, restart-safe અને progress log ધરાવતી હોવી.
- દરેક migrationની પૂર્વશરત, અંદાજિત અસર, timeout/stop condition અને rollback પગલું લખવું.

### તબક્કો 2 — bounded backfill

- હાલના sourceમાંથી નાના, checkpointed batchesમાં domain tables ભરી.
- દરેક record માટે stable ID mapping જાળવવી; rerun safe રાખવો.
- Per batch checkpoint, processed count અને failure list રાખવી. એક errorથી આખું backfill ફરી શરૂ ન કરવું.
- JSON fieldsનું mapping versioned અને deterministic હોવું; અજાણ fields ગુમ ન થાય તે માટે legacy payload/archive fallback તાત્કાલિક જાળવી શકાય.
- Duplicate, orphan, invalid reference, missing photo અને parse error અલગ ગણવા; silent drop ન કરવો.

### તબક્કો 3 — reconciliation અને shadow reads

- Entity પ્રમાણે source/target count, IDs, key fields, line counts, status totals અને checksum/sample comparison કરવું.
- Sensitive dataના checksum/logમાં raw personal data ન લખવું.
- Read-only shadow queriesથી બંને પરિણામ સરખાવવા; mismatchનો પ્રકાર અને પ્રમાણ નોંધવું.
- Acceptance threshold પૂર્ણ ન થાય ત્યાં સુધી user-facing read path બદલી ન નાખવો.

### તબક્કો 4 — domain-wise cutover

- Feature flag/config દ્વારા એક domain એક સમયે નવી table પરથી વાંચે/લખે.
- શરૂઆતમાં list/detail read, પછી create/update અને પછી સંબંધિત history/notification/media flows cutover કરવાં.
- Migration દરમ્યાન dual-write જરૂરી હોય તો transaction/outboxથી અને divergence monitoring સાથે; અનિયંત્રિત બે અલગ save paths ન રાખવા.
- Cutover સમયે write pause જરૂરી હોય તો ઓછામાં ઓછા સમય માટે, સ્પષ્ટ operational window અને recovery પગલાં સાથે.
- દરેક domain માટે go/no-go માપદંડ, rollback trigger અને જવાબદાર log/metric નક્કી કરવો.

### તબક્કો 5 — legacy path નિવૃત્તિ

- બધા domain parity અને rollback અવધિ પૂર્ણ થયા પછી જ જૂના full-snapshot operational writes બંધ કરવાં.
- Recovery/export માટે જરૂરી snapshot mechanism અલગ, સ્પષ્ટ અને નિયંત્રિત રાખી શકાય; તે સામાન્ય request pathમાં ફરી ન જોડાય.
- જૂના columns/data તરત drop ન કરવા. Retention window, backup verification અને અલગ destructive migration approval પછી જ cleanup કરવું.

### Rollback શરતો

- Data parityમાં અસંગતતા, authorization leak, duplicate/lost writes, error/timeoutમાં નોંધપાત્ર વધારો, અથવા migration lock/latency budget પાર થાય તો cutover રોકવો.
- Rollbackમાં API/read path જૂના compatible path પર ફેરવવો; નવી tablesમાંથી થયેલા committed writes ગુમ ન થાય તે માટે reconciliation/forward-sync આવશ્યક.
- જૂના snapshotથી નવી table ઉપર અંધ overwrite ક્યારેય ન કરવો; એથી નવી writes ખોવાઈ શકે.
- Database backup restore, application rollback અને partial migration recoveryની અલગ સૂચનાઓ હોવી.

## 9. વર્તમાન workflows અને data integrityની ચકાસણી

અમલીકરણ દરમિયાન નીચેના વર્તનો અત્યારે જે રીતે મંજૂર છે તે જ રીતે રહે છે તેની ચકાસણી કરવી:

- Order create/edit, multi-line edit, cancel, modification request, approve/reject અને stage transition
- Inquiry create/edit, item changes અને orderમાં convert થતી સંબંધિત માહિતી
- PI creation/revision, bank/cash split, tax suggestion અને સંબંધિત approval
- Billing/accounting, outstanding અને સંબંધિત transaction references
- Production, stock, QC, packing, dispatch, bilty/LR અને delivery updates
- CRM call, visit, follow-up, staff/customer ownership અને visit photos
- Photo upload/replace/reload અને entity permission
- Notification once-only delivery, unread counter, read state અને reconnect પછી refresh
- અલગ roles દ્વારા એક જ record પર concurrent update
- Mobile/desktop list pagination, filter, search, refresh અને detail navigation
- Audit historyમાં actor/time અને જૂની semantics

દરેક workflowમાં API response, persisted row, audit event અને UI state વચ્ચે一致તા હોવી જોઈએ. માત્ર page load સફળ થવો પૂરતો પુરાવો નથી.

## 10. માપન અને સ્વીકાર માપદંડ

Before/after સરખામણી એક જ workload, data volume, account scope, device/network અને cache સ્થિતિમાં કરવી. Raw numbers, query plans અને workload નોંધ વિના ટકા સુધારો જાહેર ન કરવો.

રેકોર્ડ કરવા:

- p50/p95/p99 પ્રતિ ક્રિયા અને dashboard/list/detail latency
- API response payload bytes અને browserમાં લોડ થયેલી rows
- DB query count, rows examined, full scans, slow queries અને lock wait
- snapshot serialize/writeનો સમય તથા bytes (જો legacy path હજી હોય)
- queue depth/age, retry/duplicate count અને background job સમય
- photo upload/download latency, size અને failure/retry
- SSE event bytes, event-to-row refresh latency અને duplicate notification count
- error/timeout દર, data parity mismatch અને memory/CPU (જ્યાં ઉપલબ્ધ)

### PR માટેના acceptance gates

1. કોઈ record, line, photo reference, ID, permission, approval અથવા audit history ગુમ/duplicate ન થાય.
2. Pagination cursorમાં gap/duplicate વિના આગળના પરિણામ આપે; filters અને sorting સ્થિર રહે.
3. Pending/in-production કામ શોધી/ખોલી શકાય; completed history pages અને searchથી ઉપલબ્ધ રહે.
4. એક recordનું save અન્ય અસંબંધિત domainનો સંપૂર્ણ snapshot write/load કરતું નથી.
5. Notification એક userને એક event માટે એક જ વાર મળે અને read/unread state યોગ્ય રહે.
6. Photo binary operational JSON/snapshotમાં ન હોય; metadata અને authorized file retrieval યોગ્ય હોય.
7. Concurrency conflict ઓળખાય; બીજા userનો ફેરફાર ચૂપચાપ overwrite ન થાય.
8. Migration rerun/restart-safe હોય; backfill અને reconciliation report પુનઃઉત્પાદિત કરી શકાય.
9. EXPLAIN અને measured query evidenceથી મુખ્ય list/detail queries યોગ્ય indexes વાપરે.
10. Matched workloadના before/after measurements ઉપલબ્ધ હોય; ટકા સુધારો ફક્ત આ માપથી ગણાય.
11. rollback/recovery માર્ગ દસ્તાવેજિત હોય અને restore/reconciliation પ્રક્રિયા સફળ થાય.
12. CI અને code reviewમાં schema, permissions, migration safety, API compatibility અને સંબંધિત workflows મંજૂર થાય.

## 11. અમલીકરણ PRની રચના

નવી implementation branch હંમેશાં તે સમયેના તાજા main પરથી શરૂ કરવી. આ દસ્તાવેજ planning branch પર છે; તેને implementation PRની base branch ન બનાવવી.

સૂચિત commit/PR તબક્કાઓ:

1. **Inventory અને schema:** હાલના models/IDs/queriesનું નકશો, versioned additive migrations અને migration docs.
2. **Repository/data layer:** order, enquiry, CRM, notification અને media માટે scoped repositories; full-snapshot writeને નવા writesમાંથી દૂર કરવું.
3. **API અને permissions:** list/detail/history/count endpoints, cursor validation, scoped authorization અને optimistic concurrency.
4. **Pagination અને targeted refresh:** UIમાં cursor consumption, load-more, scoped detail fetch અને entity-specific refresh.
5. **Media અને notification:** asset metadata/storage adapter, safe upload/retry, outbox અને recipient read state.
6. **Backfill/reconciliation:** resumable command/job, dry-run output, checksums/counts અને mismatch handling.
7. **Cutover/rollback:** domain flags, monitoring, rollback triggers અને release/runbook.
8. **Evidence:** CI પરિણામ, query plans, parity summary અને matched workload performance report.

એક જ વિશાળ, અસ્પષ્ટ commitમાં schema, backfill, UI, media અને cutover ભેળવી ન દેવા. દરેક તબક્કો review કરી શકાય અને rollback કરી શકાય એવો હોવો જોઈએ.

### PR descriptionમાં ફરજિયાત માહિતી

- બદલાયેલા domain/table/APIનો ટૂંકો નકશો
- migration ક્રમ, precondition, runtime/lock જોખમ અને rollback
- કયા read/write paths જૂના હતા અને કયા બદલાયા
- ID અને permissions જાળવવાની રીત
- before/after માપન પદ્ધતિ અને raw result
- unresolved mismatch અથવા જાણીતી મર્યાદા
- release operator માટે ચોક્કસ પગલાં અને stop conditions

## 12. અમલ શરૂ કરતાં પહેલાંના ચોક્કસ પગલાં

1. mainમાં હાલની persistence અને દરેક domainનો સાચો source-of-truth code પ્રમાણે ચકાસવો.
2. હાલનાં MySQL table/column/types અને foreign keys મેળવવા; આ દસ્તાવેજના conceptual નામને વાસ્તવિક schema સાથે map કરવાં.
3. Snapshotમાં કયો domain data છે અને કયો પહેલેથી relational છે તેની inventory તૈયાર કરવી.
4. Photo binary ક્યાં છે તે ઓળખવું; હાલના storage path/key અને retention policy જાળવવી.
5. Query logs અથવા representative queries પરથી index candidates અને baseline workload નક્કી કરવો.
6. Migration design, ID mapping અને rollback runbook review કર્યા પછી જ implementation code શરૂ કરવો.
7. PRનું અંતિમ merge ત્યારે જ આગળ વધારવું જ્યારે parity, permissions, recovery અને measured acceptance gates પૂરા થાય.

**અપેક્ષિત પરિણામ:** દરેક domainની પોતાની જવાબદાર table અને targeted repository હશે; મોટા list માટે stable pagination હશે; details/history/photos જરૂર પડે ત્યારે લોડ થશે; એક entityનો ફેરફાર આખી એપ્લિકેશનનો dataset ફરીથી લખશે નહીં; અને performance સુધારો માપેલા પુરાવા પરથી જ જાહેર થશે.


## 13. Live Hostinger configuration અને live data boundary

- Live Node.js runtimeમાં હાલ વપરાતી canonical environment variable names જ વાપરવી: MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD અને MYSQL_DATABASE. Repositoryનું .env.example આ namesનો contract છે.
- Environment variableના actual values—host, database name, username અને password—Hostinger runtime settingsમાં જ રહે. Git, plan, issue, log અથવા pull requestમાં values, dumps, customer details કે live row data ન ઉમેરવા.
- પાંચમાંથી કોઈ canonical MYSQL_* variable હાજર હોય તો (value ખાલી હોય તો પણ) environment configuration authoritative ગણવી. તેમાં કોઈ જરૂરી value ખૂટે કે invalid હોય તો database config incomplete ગણવી; અગાઉ સાચવેલી configને fallback બનાવીને અજાણ database સાથે connect ન થવું.
- Environment values હાજર ન હોય ત્યારે જ locally saved complete config fallback તરીકે વાપરી શકાય. Deployment environment set થયેલી હોય ત્યારે Admin formથી અલગ database target save કરવાની મંજૂરી ન આપવી.
- Live inventory પહેલાં read-only checks, query plan અને backup/restore readiness જાળવવી. Synthetic records, cleanup, reseed અથવા destructive migration નહીં.
- Existing live customer, staff, order અને media IDs જ mapping/key તરીકે રહેશે; sample/diagnostic identifiersને migration input તરીકે વાપરવા નહીં.
- PR reviewમાં environment variable names અને behavior જ દેખાડવા; actual values ક્યારેય નહીં.

**આ PRની હાલની હદ:** snapshot serialization/refresh સુધારાઓ હાલના Mainમાં પહેલેથી હાજર છે. આ PRમાં live MySQL environment precedence અને આ document ઉમેરાય છે. Normalized domain tables, resumable backfill, cursor APIs અને domain cutover હજુ આ જ PRમાં આગામી implementation commitsમાં ઉમેરવાના છે; આ પગલાં થયા પહેલાં migration complete હોવાનો દાવો કરવો નહીં.


## 14. PR #456 code audit અને વર્તમાન અમલીકરણ સ્થિતિ

### આ PRમાં કરી શકાયેલી સલામત code cleanup

- Bundled product chunks, bundled categories અને bundled review records દૂર કર્યા. Catalogue business data માટે code-defined records હવે fallback તરીકે બનાવાતા નથી.
- Hardcoded default sales representatives, staff/member accounts, customers અને default passwords દૂર કર્યા. હાલના persisted account IDs અને credentials જ ઉપયોગમાં લેવાય છે; ખાલી data હોય ત્યારે કોઈ demo account ફરી બનાવાતો નથી.
- Demo product ID આધારિત status overrides અને વિશેષ diagnostics દૂર કર્યા. Product status persisted rowમાંથી જ આવે છે.
- Suggestion catalogueની hardcoded seed import, startup delete/reset અને MySQL બંધ હોય ત્યારે in-memory write fallback દૂર કર્યા. Startup હવે persisted suggestionsને નષ્ટ કરતું નથી.
- Temporary synthetic account sessions/order generator, તેના UI controls, scripts અને documentation દૂર કર્યા.
- PR #456ની MySQL configuration હવે hardcoded database-name gate વિના canonical MYSQL_* runtime configuration લે છે. Secret values repositoryમાં ઉમેર્યા નથી.

### હજી બાકીનું મુખ્ય migration કામ

- હાલના KV snapshot અને દરેક હાલની relational tableનું સંપૂર્ણ schema/field/ID inventory.
- Migration version table, restart-safe checkpoint/backfill, duplicate handling અને idempotent retry.
- Orders/order itemsથી શરૂઆત કરીને દરેક domainનું transactional repository, scoped APIs અને legacy snapshot parity reconciliation.
- Enquiries/lines, CRM calls, visits, follow-ups, notifications/read state, audit, media metadata, dashboard preferences અને item suggestions માટે domain પ્રમાણે read/write cutover.
- Query-planથી પુરવાર થયેલા indexes, deterministic cursor pagination, access-scope checks અને targeted refresh events.
- Live data માટે operator-confirmed backup/restore, rollback drill અને parity report. આ code changes દરમિયાન live database schema/rows વાંચ્યા કે બદલ્યા નથી.
- સમાન workloadના baseline અને after measurements (p50/p95/p99, payload size, query plans/rows examined, write queue wait, errors અને integrity). આ વિના speed percentage નક્કી કરી શકાય નહીં.

### Merge readiness

આ code cleanup પોતે full data migration પૂરું કરતું નથી. #456ને સંપૂર્ણ performance-migration તરીકે merge કરવા પહેલાં ઉપરના pending schema/backfill/read-write cutover કામ તથા જરૂરી code/build checks અને review pass થવા જોઈએ. હાલની સ્થિતિ “cleanup complete, domain migration pending” છે; production data migration અથવા speed improvementનું કોઈ દાવો કરવામાં આવતો નથી.
