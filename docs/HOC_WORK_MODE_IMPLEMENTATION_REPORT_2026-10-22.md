# HOC LIGHT — Work Mode Implementation & Merge Readiness

તારીખ: 2026-10-22 · Repository: `pareshcv/HOC-LIGHT-1`

**નિર્ણય: NOT MERGE READY. Development work અને isolated regression સફળ છે, પરંતુ બધા 40 acceptance pointsનું સંપૂર્ણ runtime verification થયું નથી. આ reportને release approval ગણવો નહીં.**

Development branch: `hoc-improvements-2026-10-22` · Draft PR: https://github.com/pareshcv/HOC-LIGHT-1/pull/59

## 1. Scope, starting point and boundaries

- બંને requested documents સંપૂર્ણ વાંચ્યા: `HOC_WORK_MODE_HANDOVER_2026-10-22.md` અને `HOC_2026-10-22_IMPLEMENTATION_PLAN.md`.
- Starting development commit: `30b14cdb71500329abe0667fd78edc7772103b23`.
- Main at start: `4058047b573dcfbfc3ca081ae282ef7156c25215`.
- Implementation commit: `0dd6c7074fa9f1fb69a3cfa633bfb5e331dd62d9`.
- Follow-ups: `975308eb` enquiry deduplication/report; `c2363778` call/visit date fields; `18ba4de4` explicit PI pricing, Admin team UI and price/role regression coverage.
- Final identity regression ensures a Sales Head session displays that Head’s real name rather than the first member in their team.
- આ report સાથે enquiry detail deduplication, Calls/Visits date inputs, explicit PI pricing and Admin team UI follow-ups પણ સામેલ છે. તેનો SHA આ fileની GitHub history અને PR commitsમાં મળશે; self-referential SHA reportમાં બનાવટી લખ્યો નથી.
- Mainમાં merge, Hostinger deployment, production credentialsનો ઉપયોગ, production database writes અથવા destructive schema migration કર્યા નથી.
- Private repositoryનું સીધું clone authenticated ન હતું. Connected GitHub toolsથી pinned source મેળવ્યો અને Git objects/expected-head leaseથી development branch update કર્યો. Original tree આધારિત update હોવાથી untouched photos, assets અને files remote પર જળવાયાં છે.

## 2. Implemented changes

### Security and sales scopes

- Static `/orders/universal-search` route હવે `/orders/:id` પહેલાં છે; પહેલાં generic route search requestને પકડી લેતો હતો.
- Actual factory roles `FACTORY_MANAGER`, `PRODUCTION_TEAM`, `STORE_KEEPER_WAREHOUSE`ને searchમાં મંજૂરી મળે છે. Anonymous/customer access અટકે છે.
- Sales registers, search, analytics, targets, reports અને Customer 360 માટે server-side owner/team scope. Rep/member mirrored IDs ઓળખાય છે; display-name similarityથી ownership આપાતી નથી.
- Prospect conversion અને opportunity mutation પર ownership checks; duplicate prospect conversion અટકે છે.
- Admin CRMના Sales Representatives tabમાં team-assignment screen ઉમેરેલી છે.
- `salesHeadId` optional assignment ઉમેર્યું. માત્ર Admin `/crm/team-assignment`થી verified active Sales Headને rep assign કરી શકે છે. Existing assignments મનસ્વી રીતે બનાવ્યાં નથી; unassigned headને અન્ય repsનાં records મળતા નથી.
- Existing Sales Head overview અને per-rep dashboard accessમાં પણ આ scope લાગુ કર્યું.
- Operational search responsesમાંથી financial fields redact થાય છે. Accounting JV/billing endpoints અને JV history accounting roles સુધી મર્યાદિત છે.
- Customer recovery/360/target responsesમાં password, encrypted password અને reset credentials કાઢ્યાં છે.
- Expired active sessionsને 401 મળે છે. Notification context reads authenticated identity વાપરે છે અને recipient ID **અને** role બંને ચકાસે છે.
- PDF token query string transport બંધ; frontend bearer headerથી PDF blob download કરે છે.

### Canonical items and Accounting

- Mobile/model regex escaping સુધાર્યું; formatted Indian mobiles model તરીકે દેખાતા નથી. Valid catalogue code `HOC-213` યથાવત્ છે. દરેક numeric-only modelને evidence વગર કાઢી નાખ્યો નથી.
- Stable item IDથી matching; supplied new ID માટે જૂના સમાન modelના stock facts આપમેળે copy થતા નથી.
- Specification edit દરમિયાન existing issued/ready/produced/QC fields જળવાય છે; finalized PI snapshots બદલાતા નથી.
- Explicit zero issued quantity હવે required quantityથી replace થતી નથી; rejected quantity zero રહે છે. Zero quoted rate અને zero quantity display થાય છે.
- Billing અને Stock JV modals shared `OrderItemMatrixTable` વાપરે છે. JV checkbox state, select all, quantities, voucher/remarks અને existing submit handlers જાળવ્યાં છે.
- Shared matrixમાં supply type અલગ columnમાં હોવાથી item descriptionમાં તેની પુનરાવર્તિત prefix દૂર કરી છે.
- Approved PI માટે `verified === true` અને `isCurrentApproved === true` જોઈએ. Latest draftને approval ગણવામાં આવતું નથી.
- New JV અને invoice historyમાં actual approved revision reference snapshot થાય છે. Historical missing PI references `not recorded` રહે છે.
- Posted JV ફરી post કરતાં 409 મળે છે; અગાઉની posted rows delete કરતી logic દૂર કરી. Checked item totals સાથે client JV totalનું validation થાય છે.
- Billing correctionsમાં old invoice snapshot અને new history જળવાય છે. Invalid/infinite amounts reject થાય છે.
- Accounting PI uploadમાં optional explicit line quantity/rate capture, stable item-ID/specification snapshot અને server-calculated line amount છે. Rep approval screen recorded values બતાવે છે; verification પછી જ shared Accounting matrix approved rate/amount બતાવે છે. Draft/unknown/mismatched-spec prices approved તરીકે દેખાતા નથી. Old document-only PI rates automatically backfill કર્યા નથી.
- Legacy PI verification endpoint પર પણ role/ownership guard ઉમેર્યો; Accounting પોતે sales verification કરી શકતું નથી. Operational list/detail APIs new structured financial fields redact કરે છે.

### Enquiries, identity and CRM

- Admin Enquiries અને Admin CRM enquiry matrix માટે shared `EnquiryItemTable`: one row/item, sticky header, bounded horizontal/vertical inner scroll, rate/quantity/recorded amount/status.
- Repeated variant/specification text suppress થાય છે; missing monetary values `—` રહે છે.
- Active session displays Customer Masterનું shop name પહેલાં અને staffનું real name વાપરે છે; user IDs/authentication બદલાતાં નથી.
- Follow-up date validation calendar-valid છે; IST Today/Overdue/Upcomingમાં invalid dates તથા Completed/Done/Cancelled entriesનો ખોટો સમાવેશ થતો નથી. Counts અને list એક helper વાપરે છે.
- Reschedule UI અને append-only change history, actor અને previous/new date/status સાથે.
- Due-today/overdue alert banner; dated calls/visitsમાંથી linked follow-up બને છે.
- Customer 360 અને optional Customer ID selectors; historical activityને માત્ર સમાન shop name પરથી link કર્યું નથી.
- IST month analytics, target editing, target history અને explicit team authorization. Historical month માટે અજાણ્યો target બનાવવામાં આવતો નથી.
- Notification push URL હવે SPAનું `/#order-detail/<id>` છે; App encoded IDs decode કરે છે.

### PDF, reproducibility and regression

- Gujarati Noto font અને OFL license repositoryમાં છે. `@pdf-lib/fontkit` dependency ઉમેરેલી છે.
- Summary/full PDF Unicode-capable અને paginated છે. Full exportમાં calls, visits, prospects, opportunities, follow-ups, enquiries અને ordersના scoped records સામેલ છે; જૂની 10-record/page-bottom truncation દૂર કરી છે.
- CI development branch અને PR બંને પર Node 22માં `npm ci --ignore-scripts`, TypeScript, regression, simulator અને full build ચલાવે છે.
- npm lockfile ઉમેર્યું અને Bun lockfile synchronize કર્યું.

## 3. Actual verification and limitations

Local runtime: Node `v24.19.0`; production target/CI: Node 22. Final command outputs are committed in `docs/testing/HOC_2026-10-22_LOCAL_TEST_RESULTS.txt`.

| Check | Result | Evidence/limit |
|---|---|---|
| Dependency installation | PASS | npm install with scripts disabled; no deployment postinstall run |
| TypeScript | PASS | `npm run lint` (`tsc --noEmit`) |
| Regression | PASS | `TEST RESULTS: 33 PASSED, 0 FAILED` |
| Lighting simulator | PASS | Mapping/upload validation suite |
| Full frontend/backend build | PASS | Vite production build + bundled `dist/server.cjs` |
| GitHub Node 22 CI | PASS | Implementation commit push run 39833062503 and PR run 39833072335 both succeeded |
| Source whitespace | PASS | `git diff --check` |
| Gujarati PDF generation | PASS | 120 synthetic records; 4 pages; all 120 record IDs extracted, final record 119 present, first page rendered and visually inspected |
| Monetary/shared table rendering | PASS | React static markup assertions: zero price, zero quantity, rejected lines, selected checkbox and enquiry rows |
| Browser desktop/mobile visual flow | NOT TESTED | Chromium and headless-shell downloads returned invalid/truncated archives; neither browser launched |
| Actual Android push | NOT TESTED | No device subscription/delivery test performed |
| Hostinger MySQL restart/redeploy | NOT TESTED | No production/staging database connection or deployment performed |
| Full multi-role end-to-end workflow | PARTIAL | Isolated APIs cover several workflow stages; complete browser order→production→JV→billing→dispatch sequence not run |

Baseline before changes: TypeScript passed; existing suite was 26 PASS/1 FAIL. That failed test expected cancelled orders in the pie. The agreed audit requires a running-only pie, so its expected outcome was corrected to match that requirement; cancellation classification remains tested.

Six new regression groups cover date/IST boundaries; explicit zero issuance and monetary rendering; canonical model/stock/PI invariants; missing team mapping and identity; Unicode multipage PDF; and live isolated Express API authorization/reschedule/financial/notification/customer360/team/target checks.

Vite reports a large-chunk warning. Build exits successfully, but performance optimization is not represented as complete.

## 4. Six screenshot-fix acceptance matrix

| Fix | Status | Implemented / remaining |
|---|---|---|
| FIX-01 Stock JV duplicated labels | PARTIAL | Shared matrix, checkbox preservation, totals and ledger history tested in isolation; actual screenshot/device comparison pending |
| FIX-02 Billing duplicated labels | PARTIAL | Shared matrix and billing fields retained; full interactive invoice/PDF-upload flow pending |
| FIX-03 Accounting prices and PI provenance | PARTIAL | Explicit PI rate capture/verification, quoted/approved/invoiced values and posting snapshots implemented; actual legacy reconciliation and end-to-end browser acceptance pending |
| FIX-04 Model/edit propagation/history/deep link | PARTIAL | Mobile regex, stable facts and SPA push route fixed; legacy `213` record and all-role live synchronization/photo/history regression not independently verified |
| FIX-05 Admin Enquiry table | PARTIAL | Shared rows, prices, sticky dual scroll and duplicate suppression implemented; browser layout/actions verification pending |
| FIX-06 Shop Name First | PARTIAL | Active sessions use Customer Master; enquiry/360 displays shop first; all dashboards/reports historical identities not exhaustively verified |

## 5. All 40 audit points — evidence, not a blanket completion claim

PASS below means the stated isolated behavior passed. PARTIAL means implemented/source-reviewed with incomplete acceptance coverage. NOT TESTED means this session did not establish runtime evidence. None of these statuses substitutes for production verification.

| # | Audit point | Status | Evidence / next acceptance step |
|---|---|---|---|
| 1 | CRM Running/Completed/Cancelled tabs | PARTIAL | Existing classifier/cancellation regressions pass; click all tabs in staging |
| 2 | Running-only pie | PASS | Unit expectation and runningOrders source agree; cancelled orders excluded |
| 3 | Finished stock → QC | PARTIAL | Existing workflow preserved; test 100% ready-stock route through QC on staging |
| 4 | LR/Bilty photo resolver | NOT TESTED | Test legacy and new uploaded URLs and authorized document access |
| 5 | Staff permissions | PARTIAL | Role-negative API suite passes; exhaustive permission matrix still required |
| 6 | Walk-in validation | NOT TESTED | Exercise invalid mobile/shop and valid walk-in order |
| 7 | Sticky order history header | NOT TESTED | Scroll actual desktop/mobile history |
| 8 | Accounting universal matrix | PARTIAL | Shared component/SSR/JV API checks pass; interactive flow pending |
| 9 | Supply type/duplicate fields | PARTIAL | Normalizer and shared display corrected; compare actual historical samples |
| 10 | Desktop font sizing | NOT TESTED | Check 1366px and wider viewports |
| 11 | Exact return navigation | PARTIAL | Existing return-view code preserved; browser back/refresh flows pending |
| 12 | IST notification grouping | PARTIAL | Existing NotificationCenter uses Asia/Kolkata; new date helper boundary tested |
| 13 | Rep active-only orders | PARTIAL | Rep scope tests pass; active list and history separation needs UI check |
| 14 | Head active-only orders | PARTIAL | Explicit team assignment/read tests pass; real assignments and active view pending |
| 15 | Accounting read-only running orders | PARTIAL | Existing running-order API regressions pass; screen/actions acceptance pending |
| 16 | Enquiry creator name | NOT TESTED | Verify persisted creator across admin/rep-created enquiries |
| 17 | Shop name | PARTIAL | Master-resolved active-session name tested; exhaustive display audit pending |
| 18 | Duplicate enquiry variant | PASS | Shared table suppresses details already present in canonical specification; static render assertion |
| 19 | Android push | NOT TESTED | Install PWA, subscribe, background delivery, tap exact order on Android |
| 20 | Notification deep links | PARTIAL | Push hash URL corrected and encoded IDs decoded; device tap pending |
| 21 | Auto-read | PARTIAL | Recipient/role isolation API test passes; UI context-read behavior pending |
| 22 | Completed dispatch photo replacement | PARTIAL | Existing dispatch-security regression passes; authorized replacement + reload pending |
| 23 | Photo audit/recovery | NOT TESTED | Compare sample old uploads and durable paths after staging restart |
| 24 | Persistent login | PARTIAL | Existing session hydration retained; actual browser/server restart pending |
| 25 | Invalid-session logout | PARTIAL | Forged/inactive/expired API negatives pass; frontend redirect/device behavior pending |
| 26 | Calls | PARTIAL | Register scope and linked create/follow-up API checks pass; browser workflow pending |
| 27 | Visits | PARTIAL | Scope checks and date validation implemented; photo/GPS browser capture not tested |
| 28 | Prospects | PARTIAL | Unauthorized conversion rejected; complete valid conversion/duplicate/customer-login acceptance pending |
| 29 | Customer 360 | PARTIAL | Linked calls/follow-ups/customer scope tested; complete UI reconciliation pending |
| 30 | Opportunities | PARTIAL | Cross-owner update rejected; full pipeline transitions and financial input cases pending |
| 31 | Follow-up register | PARTIAL | Scoped list/create/update tests pass; browser acceptance pending |
| 32 | Today/Overdue/Upcoming | PASS | Shared helper tested for IST, empty/invalid dates, cancelled/done/completed |
| 33 | Smart alerts | PARTIAL | Due-count banner and call/visit follow-up creation implemented; browser notification timing pending |
| 34 | Reschedule history | PASS | Valid reschedule records old/new date, status and actor; invalid date has no save |
| 35 | Inactive recovery | PARTIAL | Owner scope and credential redaction tested; actual inactivity/history reconciliation pending |
| 36 | Universal search | PASS | Static-route reachability, roles, rep filter bypass, head scope and financial redaction API assertions |
| 37 | Role security | PARTIAL | Negative checks expanded; complete legacy API/document/upload access audit remains necessary |
| 38 | Admin monitoring | PARTIAL | Session identity API checked; real concurrent sessions and admin UI pending |
| 39 | Monthly targets/analytics | PARTIAL | Month validation, zero target, authorized update/history and scoped totals tested; actual historical totals pending |
| 40 | Summary/full PDF | PARTIAL | Unicode 120-row/4-page sample, bearer download and role scope tested; large actual customer datasets and all glyph samples pending |

## 6. Remaining blockers and concrete validation steps

1. **Browser acceptance:** run real desktop (1366×768) and Android/mobile (~390×844) checks for the six screenshot fixes, form actions, sticky/dual scroll, return navigation, refresh, invalid-session logout and deep links. Browser installation failed in this environment; static rendering is not an equivalent substitute.
2. **Non-production workflow/persistence:** use a staging/sanitized database; record stock/JV/PI/invoice/history counts before and after edits, restart and redeploy. Run one finished, one SKD, one partial/rejected and one already-posted/invoiced order from entry to dispatch. Assert no ledger/history reset and verify uploaded files persist. No production data should be used for destructive experiments.
3. **Financial acceptance and historical reconciliation:** explicit Accounting entry and representative verification of PI line prices are implemented, with API/SSR assertions. Verify actual uploaded documents against entered rates in staging, including taxes/freight/rounding and changed specifications. Old PI records without item IDs or structured prices remain document-only. Historical JV/invoice references must be reconciled from evidence rather than guessed. Existing guard prevents replacing a posted JV; any future correction workflow must preserve original entries.
4. **Real team setup:** establish Sales Head assignments from the actual business team. Admin-only API: `PUT /api/crm/team-assignment` with `{ "repId": "<existing rep>", "salesHeadId": "<active head member id>" }`. Empty head clears assignment. An Admin assignment UI is available under CRM → Sales Representatives → Sales Head team assignments; its browser acceptance is pending. Missing assignment deliberately grants no cross-rep access.
5. **Complete security sign-off:** review every legacy API, document URL and upload/photo permission against actual roles. This change fixes the identified paths; it does not claim a comprehensive penetration/security certification.
6. **Android/photo verification:** use a real device and representative historical upload samples. No actual push delivery or recovery test was performed here.
7. **CI:** Implementation commit `0dd6c707` passed Node 22 push and PR runs: https://github.com/pareshcv/HOC-LIGHT-1/actions/runs/39833062503 and https://github.com/pareshcv/HOC-LIGHT-1/actions/runs/39833072335 . The enquiry deduplication/report follow-up also passed Node 22 PR CI run 39833610775. The Calls/Visits date-input follow-up is followed by explicit PI pricing/team UI completion; PI/team completion passed Node 22 validation in run 39835107671; inspect latest-head checks for the final session-name regression follow-up.

## 7. Release decision

Development code is committed and reviewable in a **draft PR**. Main remains the protected target. **All 40 points are not complete; merge/deployment approval should wait for the blockers above.** No automatic merge or deployment is enabled by this work.
