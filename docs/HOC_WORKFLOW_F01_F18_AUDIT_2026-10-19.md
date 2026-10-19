# HOC Website — F01–F18 Workflow Defect Verification & Safe-Fix Register

**Review date:** 19 October 2026  
**Uploaded source report:** `HOC-Website-Workflow-Audit-Gujarati.md` (18 October 2026; source commit `882dc0144e47d1276eb766db7d88ef6e3d296fd1`)  
**Current-code baseline before fixes:** `9d9a0a00c7e31b60e07ae41ca664f8020a918883`  
**Repository:** `pareshcv/HOC-LIGHT-1` / branch `main`.

## મર્યાદા અને માર્ગદર્શક નિયમ

આ તપાસ uploaded auditના F01–F18 પ્રશ્નો પર આધારિત છે. 18 ઑક્ટોબરના source findingને 19 ઑક્ટોબરના current GitHub code સામે પુનઃચકાસ્યા છે. **Source verified**નો અર્થ source codeમાં તે behavior/guard/notifier હાજર છે; એ live deployment, real MySQL અથવા successful end-to-end testનું પ્રમાણ નથી.

વપરાશકર્તાની અગત્યની શરત: **Existing workflow, dashboard behavior, PI approval gate, billing/dispatch rules, historical SKD order handling અને MySQL recordsને બિનમંજૂર રીતે બદલવાના નથી.** તેથી data corruption, missing notices, privacy અને inconsistent guards જેવા defects પર targeted fixes કરવામાં આવ્યા; product/business policy ફરીથી રચવાની નથી.

## મુદ્દાવાર ચકાસણી

| ID | રિપોર્ટની ખામીનું વર્તમાન પુનઃચકાસેલું તારણ | Status | કરવામાં આવેલ સુધારો / મર્યાદા |
|---|---|---|---|
| **F01** | Normal CRMમાં assigned-rep notice હતું; floating custom inquiryમાં notice ન હતું; legacy `/api/enquiries` CRM assignment જેવી નથી | **PARTIAL** | `POST /crm/custom-order`માં *pending* new custom inquiry માટે assigned Sales Rep notification ઉમેર્યું. Legacy endpointને CRMમાં convert કરવાથી જૂનો API behavior બદલાત, તેથી બાકી રહ્યું |
| **F02** | Inquiry conversion, Direct Factory, અને existing Order Wonમાં PI/status/stage/notification pathways જુદા છે | **BUSINESS RULE PRESERVED** | કોઈ stage, PI status કે routing બદલ્યું નથી. Routesને એકસરખા કરવા માટે અલગ business specification જરૂરી છે; અત્યારે આ જુદાં order entry modes માનવામાં આવ્યા |
| **F03** | Final PI approval factory-startનો ફરજિયાત server gate નથી | **BUSINESS RULE PRESERVED** | PI-approved gate ઉમેર્યો નથી. આ ઉમેરવાથી આજના production-order queue અને dispatch access બદલાઈ જાય. Approved policy વિના નહીં બદલવું |
| **F04** | Production Stock Checkથી manufacturing material request બને છે, પરંતુ Store notification નહોતી | **SOURCE FIX** | `production-stock-check`માં manufacturing qty > 0 હોય ત્યારે active Store Keepersને notification ઉમેર્યું; existing material request/stage યથાવત્ |
| **F05** | Production Accept Materialએ partial requestને ખોટી રીતે full issued બનાવીને balance 0 કરતું હતું | **SOURCE FIX** | Issued quantity overwrite કરવાનું બંધ. Requested − actual issuedથી balance અને PARTIAL/FULL status જાળવ્યું; production accept stage યથાવત્ |
| **F06** | Production Complete `producedQuantity` request inputને actual produced count તરીકે લેતું નથી | **PARTIAL** | Supervisorએ મોકલેલી valid qty અલગ `productionReportedQty` અને audit metadataમાં save થાય છે. Existing issued-based `producedQty`, deliverable/billing formula બદલ્યાં **નથી**. Actual countને મુખ્ય calculationમાં વાપરવા policy નિર્ણય જરૂરી |
| **F07** | Direct SKD material issue પછી Billing Pending છે, પણ Accountantને notice ન મળે | **SOURCE FIX** | Main `store-issue-material` SKD branchમાં active Accounting માટે `Direct SKD billing pending` notification; Stock JV bypass unchanged |
| **F08** | Dispatch photo checks છે પરંતુ `BILLING_COMPLETED` ફરજિયાત નથી | **BUSINESS RULE PRESERVED** | કોઈ billing-before-dispatch gate ઉમેર્યો નથી; તે current dispatch eligibility બદલશે |
| **F09** | Customer → Admin cancellation approvalમાં Department cancellation popup નહોતો | **SOURCE FIX** | Customer request approval સમયે જૂનો stage/division capture કરીને અગાઉના operational cancellation જેવા active department + assigned rep scoped red dashboard alert અને matching notification બનાવ્યાં. Existing cancellation status/approval logic unchanged |
| **F10** | Adminની pending cancellation request notification `type=cancellation` હોવાથી filtered થતી | **SOURCE FIX** | `requestId`વાળી pending requestને Admin માટે દેખાડવાની છૂટ; actual order cancellation notice માટે existing recipient filter unchanged |
| **F11** | Order-subroute terminal guard હોવા છતાં `/accounting/stock-jv/:id/post` અને `/material-requests/:reqId/issue` alternate URLs ખુલ્લાં હતાં | **SOURCE FIX** | Shared terminal-order predicate, બંને alternative APIમાં 409 on cancelled order; active orderના API behaviorમાં ફેરફાર નહીં |
| **F12** | Running-order item edit popup માત્ર production/store સુધી; Accounting simultaneous queue અને general notification history ચૂકી શકે | **SOURCE FIX** | Existing blocking popup અને recipients unchanged. Relevant Production/Store + active PI/JV/Billingવાળા Accounting users માટે persisted general notice ઉમેર્યું. Historyમાં audit event પહેલેથી હતું |
| **F13** | Direct modify-items પછી approved/generated PIને revision-required mark નથી કરતું, પણ approved modification requestમાં કરે છે | **BUSINESS RULE PRESERVED** | Direct editનું PI status/approval customer-sharing auto change નથી કર્યું. આવા ફેરફારથી PI workflow અને અગાઉ approved document visibility બદલાય; explicit rule પછી |
| **F14** | Customer GET order responsesમાં top-level finance hidden, nested audit/JVમાં finance/amount બચી શકે | **PARTIAL** | `server/customerOrderSanitizer.ts`માં immutable recursive response sanitizer; GET `/orders` અને GET `/orders/:id`ના customer-only branchમાં apply. Admin/Accounting અને persisted order untouched; approved customerVisiblePi share remains. **Uploaded images/PI PDFમાં દેખાતા amountને આ code redaction નથી કરતું**, અન્ય APIs માટે અલગ permissions review જરૂરી |
| **F15** | Pending Estimate PI દરમિયાન frontend reject allow કરે છે પણ backend reject રોકે છે; ACCEPTED / VERIFIED mismatch | **SOURCE FIX** | Backendમાં pending/contacted/rejected allowed; pricing/follow-ups/Won approval guard intact. Frontend `VERIFIED` અને `ACCEPTED` બંને માન્ય ગણે |
| **F16** | Staff cancellation alert બધા active role members સુધી; ચોક્કસ opened-order employee identifier નથી | **EXISTING DESIGN PRESERVED** | Role-wide active recipients જ રાખ્યા; assigned employee concept / new tracking user instruction વિના નહોતું ઉમેર્યું |
| **F17** | Delete પછી કેટલાક linked historical notifications/PI/JV/approval records રહે છે | **EXISTING DATA PRESERVED** | Cascade purge ઉમેર્યો નથી—historical audit/financial recordsનું અનધિકૃત deletion અટકાવ્યું. Existing deleted-order tombstones/rehydration unaffected |
| **F18** | `completed` dispatch completion પર સેટ થાય; physical proof of delivery નથી | **EXISTING SEMANTICS PRESERVED** | `completed`નો હાલનો અર્થ બદલી નથી નાખ્યો. Separate Delivered/Received/POD workflow ઉમેરવો હોય તો તે નવી સુવિધા છે |

**Summary:** 8 targeted source fixes (F04, F05, F07, F09, F10, F11, F12, F15); 3 partial/additive mitigations (F01, F06, F14); 7 original business/data rules preserved pending explicit specification (F02, F03, F08, F13, F16, F17, F18).

## Code changes: location & invariant

1. `server/crmServer.ts`: Sales Rep and Store/Accounting notices, short-issue material record, two cancellation approval paths, request-notice filter, terminal API guards, production-reported quantity, order-edit histories and PI rejection validation. **Preserved:** order entry types, factory division/stage, approve/reject permissions, PI status transitions, accounting/dispatch requirements, canonical MySQL save path.
2. `src/pages/SalesRepDashboardPage.tsx`: accept both documented estimate PI verification values; rejected remains available without PI verify.
3. `server/customerOrderSanitizer.ts`: immutable nested customer response filter. Not a database migration, not a full PDF/image content scrubber.
4. `scripts/runTests.ts`: new isolated scenario regression checks for missing notifications, partial material balance, cancellation request visibility/alerts, cancelled order alternate APIs, PI-stage reject, preserved quantity, order edit notice and nested financial data.

## Regression matrix (required on staging)

| Code | Positive test | Negative / other-role test |
|---|---|---|
| REG-01 | Custom inquiry assigned rep receives one notice | Converted/rejected entry does not pretend to be new pending inquiry |
| REG-02 | Stock check to manufacture routes material request and Store notice | 100% ready-stock does not create material request/notice |
| REG-03 | Partial issue 3/8, accept material keeps balance 5 | Full issue 8/8 keeps zero balance |
| REG-04 | Production reported 2 is stored separately | Existing issued 3 remains current produced/billing basis |
| REG-05 | Direct SKD → Accounting billing notice | No accidental Stock JV for direct SKD |
| REG-06 | Customer approval cancellation creates Store/Production/Accounting alert only for active queues and owner Sales Rep | Main Admin/Customer excluded from blocking staff alert; unaffected departments excluded |
| REG-07 | Admin sees *pending cancellation request* notification | Department-only cancellation notices do not appear in admin shade |
| REG-08 | Cancelled order alternate JV/issue APIs return 409 | Non-cancelled order normal stock processing still works |
| REG-09 | Edit active order creates production/store notice + Accounting notice if relevant | Existing blocking alert and order stage unchanged |
| REG-10 | Customer own order retains photos/stage/audit but nested costs masked | Staff views retain full financials; approved PI sharing remains subject to master + revision checkbox |
| REG-11 | Pending PI inquiry can reject; VERIFIED/ACCEPTED enables later stages | Unverified PI still cannot advance to Pricing Shared/Won |
| REG-12 | Cross-role login, admin staff-only timer, customer login, MySQL snapshot and uploaded media | No existing non-targeted behavior breaks after deploy |

Automated test declarations were committed to `scripts/runTests.ts`; **NOT RUN here**. No end-to-end browser, Hostinger live deployment, real MySQL, restored-backup test or CI success is claimed. In particular, direct branch push does not establish that Hostinger is running the new version.

## Required explicit business decisions before remaining fixes

The following questions cannot be answered reliably from source code; applying a guessed rule would violate the instruction to preserve existing functionality:

- **F02/F03:** Should pending or rejected Final PI stop factory visibility, or only prevent work after an accepted order? Which direct/won paths should be identical?
- **F08:** Must billing be complete before dispatch in every division, or only when commercial invoice is required? How should split deliveries behave?
- **F06/F13:** Should actual physical produced qty change deliverable/JV/billing, and should any item edit automatically revoke customer-visible approved PI until accounting revision?
- **F16:** Should exactly one assigned staff account receive alerts? Where is per-order assignee captured?
- **F17/F18:** Should historic linked financial records be retained after delete, and is a new Delivered/Received/POD stage required?
- **F01/F14:** Should legacy `/api/enquiries` be upgraded to CRM, and should customer photo/PDF contents be separately redacted?

When those business policies are specified, changes can be **additive and backward-compatible** wherever possible. Do not silently rewrite statuses or delete audit history.

## Release gate

Before marking any issue *production fixed*, run `npm run lint`, `npm test`, `npm run test:lighting-simulator`, `npm run build`; exercise the above workflows with controlled test accounts and nonproduction orders; verify database and files; deploy using approved Hostinger method; check the deployed SHA. No live customer/order record should be used as a destructive fixture.
