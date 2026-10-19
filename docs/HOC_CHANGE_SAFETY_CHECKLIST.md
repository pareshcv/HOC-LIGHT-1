# HOC Lighting — Mandatory Regression & Change-Safety Checklist

**Baseline code commit:** `583d553475cc779cf9cc72d0f907429288316e4e` (2026-10-19).
**Document status:** Planning / acceptance checklist. **No tests below are claimed to have been executed in this audit.**

Every new feature or bug fix should identify the relevant cases below, run them against a safe test environment/data set, and record PASS/FAIL/NOT RUN with evidence. Explicitly verify neighboring features even when the requested change is very small.

## A. Pre-change gates

- [ ] Identify requested feature, exact screen and roles. Record behavior before changing code.
- [ ] Read `docs/HOC_CODEBASE_FUNCTIONAL_BASELINE.md`, relevant `docs/HOC_INDEX_*.md`, route catalog, and actual source functions.
- [ ] Identify all affected UI components, contexts, back-end routes, SQL schema, notifications, uploads, exports, reporting and tests.
- [ ] Check git branch/HEAD vs baseline, whether there are newer changes, and whether live Hostinger matches the repository.
- [ ] Take **verified restorable** database backup before any schema/data/permission/destructive change.
- [ ] Agree which legacy behaviors must change vs remain identical. Do not silently expand requested scope.
- [ ] Plan rollback commit and DB migration rollback if needed; do not overwrite live data during deployment.

## B. Auth / customer versus staff regression matrix

| ID | Action / fixture | Expected result |
|---|---|---|
| AUTH-01 | Active verified customer signs in with username/email/mobile | Login works; customer dashboard and public catalogue remain available |
| AUTH-02 | Inactive customer attempts login | Generic denial; no active session |
| AUTH-03 | Unverified customer attempts login | Proper verification flow, no unauthorized access |
| AUTH-04 | Customer registration, OTP verification | Account created/verified; assigned rep lookup remains valid |
| AUTH-05 | Customer forgot password and username workflows | Correct verification, no account takeover or data loss |
| AUTH-06 | Active rep/member/admin signs in | Correct role dashboard and permissions; no unintended public staff access |
| AUTH-07 | Inactive staff login | Refused; previous sessions revoked |
| AUTH-08 | Main admin presses **Inactivate All** | **Only staff and sales reps** become inactive; customer statuses unchanged |
| AUTH-09 | Active customer signs in DURING staff-only timer | Login and customer dashboard continue; customer session survives |
| AUTH-10 | Active customer with inactive assigned rep | Customer login works; order placement may be paused per existing assigned-rep rule |
| AUTH-11 | Main admin presses **Activate All** after lock window | Staff activation works; manual customer inactive statuses remain untouched |
| AUTH-12 | Timer expires with staff inactive | Behavior must match explicitly approved policy; no accidental account reactivation |
| AUTH-13 | Admin manually deactivates/reactivates one customer | Only selected customer status and sessions change |
| AUTH-14 | Admin manually deactivates one staff member | Only targeted member and linked rep are affected |
| AUTH-15 | Cross-role access to other dashboards via direct hash | Disallowed screen blocked or redirected |
| AUTH-16 | Member permission flags change | Custom/direct order access, history and edit buttons reflect approved flags |
| AUTH-17 | Session expires, account deleted or revoked | Old token cannot authorize new actions |
| AUTH-18 | An unauthorized token or wrong role calls restricted API | Server denies; client-side display restrictions alone are insufficient |
| AUTH-19 | Sales-head/rep linked identity updates | Role, targets, reassignment and legacy linked account still consistent |
| AUTH-20 | Refresh a deep hash route while logged in | Correct dashboard before UI becomes interactive |

## C. Public catalogue and RFQ

| ID | Test | Expected result |
|---|---|---|
| PUB-01 | Home, product/category list, footer/header | Renders with correct logo/site settings and working navigation |
| PUB-02 | Search, category filters, sort and product details | Correct inventory and URL hash/navigation |
| PUB-03 | Product gallery carousel, zoom/pan, touch gestures | Images do not distort; navigation and download work |
| PUB-04 | Product compatibility combinations | CCT, driver, wattage, housing/body selection obey saved admin rules |
| PUB-05 | Product add/remove in cart / quantity update | Correct variants, quantities, unique custom items, persistence |
| PUB-06 | Cart open/clear/share and selected customer | Correct visibility, no leakage between accounts |
| PUB-07 | Customer enquiry, product share, WhatsApp | CRM payload, recipient and messages are correct |
| PUB-08 | Brochure download/share | Existing PDF and link still valid |
| PUB-09 | PWA install, service worker, icons and offline UI | Install assets and route recovery work after cache update |
| PUB-10 | Responsive layout on Android and desktop | No action buttons inaccessible/cropped; text input focus works |

## D. Custom Order and Factory Order form (recent change)

| ID | Test | Expected result |
|---|---|---|
| FORM-01 | Open fresh Custom Order form | Three initial blank rows; Supply Type placeholder; description disabled |
| FORM-02 | Open Supply Type dropdown | **Only Finish and Housing** offered (no SKD) |
| FORM-03 | Focus/type in description before type choice | Input is disabled/locked; suggestions not shown |
| FORM-04 | Select Finish | Description unlocked; Finish-specific suggestions can be searched |
| FORM-05 | Select Housing | Description unlocked; Housing-specific suggestions can be searched |
| FORM-06 | Switch Finish → Housing or reverse | Old description cleared; stale suggestions no longer offered as current type |
| FORM-07 | Manually type/search/select custom description | Correct text persisted; add-to-suggestions optional action works |
| FORM-08 | Qty and unit for each row | Quantity and unit retained across add/remove and submission |
| FORM-09 | Enable Price checkbox (authorized rep/admin) | Per-row Price input appears and captures reference amount |
| FORM-10 | Disable Price checkbox | Price inputs hidden and not included in submission |
| FORM-11 | Add/remove lines and open via cart | No cross-row state mismatch; cart role mode remains correct |
| FORM-12 | Submit to CRM vs direct factory vs cart | Selected type, description, qty, unit and price (when enabled) saved correctly |
| FORM-13 | Validate missing lines/invalid chosen type | Submission blocked with useful error, no phantom order |
| FORM-14 | Existing SKD order and catalog item | Historical display/parsing remains supported elsewhere |
| FORM-15 | Convert inquiry from old SKD data | Legacy conversion remains compatible, unless separately authorized to change |
| FORM-16 | Customer assigned rep inactive | Customer login remains usable; approved order restriction is correctly enforced |

## E. Sales CRM, enquiry and PI

| ID | Test | Expected result |
|---|---|---|
| CRM-01 | New enquiry from catalogue or custom form | Correct customer, sales rep, items, metadata and notifications |
| CRM-02 | Enquiry pipeline stages, won/rejected | Correct status and audit; rejection reason preserved |
| CRM-03 | Sales rep reminder set, complete and clear | Due reminder and history updated |
| CRM-04 | Edit inquiry item/spec/quantity/rejection | Item statuses and totals correct; no unintended ordered item |
| CRM-05 | Convert enquiry to master order | No duplicate IDs; source details and ownership retained |
| CRM-06 | Sales rep won decision, PI approval/rejection | All workflows continue; correct approved/rejected states |
| CRM-07 | Sales head overview and customer reassignment | Data moves to correct rep; old audit preserved |
| CRM-08 | Member/sales rep targets and dashboard metrics | Daily/monthly counters and ratios remain consistent |
| CRM-09 | Admin CRM filters, search, edit and CSV export | Data correct and permissions respected |
| CRM-10 | Customer directory editing/status change | Save, assignments and manual activation operate independently |

## F. Factory, stock, QC, packing, dispatch

| ID | Test | Expected result |
|---|---|---|
| OPS-01 | New direct/customer order appears in factory queue | Correct ID, shop, contact, stage, item specs and due date |
| OPS-02 | Factory routes to production versus raw-material/SKD line | Correct department queue and audit |
| OPS-03 | Ready-stock vs manufacture split | Per-line quantities consistent and nonnegative |
| OPS-04 | Store issues materials, including partial issue | No overissue; issue quantity and notes tracked |
| OPS-05 | Production accepts issued material | Correct accepted totals and responsible actor |
| OPS-06 | Production completes assembly | Correct manufactured/ready-stock/accepted quantities |
| OPS-07 | QC approves or places hold | Required points, mismatch reason and status correct |
| OPS-08 | Packing action | Packed items, counts and stage correct |
| OPS-09 | Dispatch with transporter/LR | Dispatch record, quantities, proof photo and audit correct |
| OPS-10 | Item rejection mid-workflow | Rejected quantity excluded from active totals; no phantom billing |
| OPS-11 | Order hold/resume/cancellation approval | State guard, role authority and notifications consistent |
| OPS-12 | Approved cancelled order receives stale API mutation | Mutation refused; no stage or stock change |
| OPS-13 | Admin deletes cancelled order | Only approved admin flow can remove; durable tombstone written |
| OPS-14 | View order timeline from any permitted dashboard | Photos, instructions, notes, approvals, actor and dates consistent |
| OPS-15 | QR search or universal order search | Correct order resolution and role display |
| OPS-16 | Notification mark/read/acknowledge | Correct user targeting and counts after refresh |

## G. Accounting, financial controls and documents

| ID | Test | Expected result |
|---|---|---|
| ACC-01 | Enquiry estimate PI and master order PI | Correct items, units, amounts and version linkage |
| ACC-02 | PI revision and customer/rep verification | Correct approval decision, stored document and timestamps |
| ACC-03 | Stock JV execution/posting | No double-post; ledger and status preserved |
| ACC-04 | Generate invoice number, amount, upload PDF | Billing record and downloadable document correct |
| ACC-05 | Existing invoice edit/history | Version fields, totals and audit correct |
| ACC-06 | Master customer-finance visibility checkbox | Existing approved customer financial visibility behavior |
| ACC-07 | Quote Price checkbox in custom order | Does not silently become billing, price, or stock cost |
| ACC-08 | Thermal packing slip and multi-order print/PDF | No content overflow, correct quantities, units, shop and ID |
| ACC-09 | Document viewer image/PDF download/share/copy/print | All media types and browser fallback paths work |
| ACC-10 | WhatsApp with PDF/image | Correct recipient, no wrong customer's document |

## H. Catalogue, admin settings and marketing

| ID | Test | Expected result |
|---|---|---|
| ADM-01 | Product create/edit/duplicate/status/delete | Category, slug, model, SEO and media preserved |
| ADM-02 | Reorder categories/products | Catalogue and homepage follow expected ordering |
| ADM-03 | Compatibility matrix edit | New rules apply to ProductDetail without hiding valid legacy products |
| ADM-04 | Brand/logo/section/CTA/phone update | Home, headers, mobile, footer and contact buttons update |
| ADM-05 | PWA icon/name update | Manifest/icons still valid and reinstall/refresh possible |
| ADM-06 | Lighting simulator add/edit/duplicate/order/archive | Public visibility and MySQL scene mapping correct |
| ADM-07 | Brochure large chunk upload/delete/download | No partial file and correct permissions |
| ADM-08 | Admin member creation, role edit and reset | Only authorized staff changes; customer accounts unaffected |
| ADM-09 | Admin quick controls staff timer / customer PI visibility | Independent effects and MySQL save confirmation |
| ADM-10 | History cleaner preview vs execute | No unintended deletion; admin role + backup required |

## I. MySQL and deployment integrity

| ID | Test | Expected result |
|---|---|---|
| DB-01 | New process starts with existing MySQL | Hydration loads real customers, orders, catalogue and settings before API |
| DB-02 | MySQL temporarily unavailable during startup | API returns unready; does not seed/overwrite live records with local defaults |
| DB-03 | MySQL mutation fails | API does not claim success; subsequent retry safe |
| DB-04 | Concurrent writes across dashboards | No lost record due to serialization/revision issues |
| DB-05 | Delete record then restart/hydrate | Tombstone prevents stale record resurrection |
| DB-06 | Reconciliation diagnostic and recovery | Only intended missing data restored; unaffected entities unchanged |
| DB-07 | DB export/import | Requires explicit approval, schema backup and test restore |
| DB-08 | Hostinger deploy/restart | No customer/order/history loss; durable uploads survive versioned directories |
| DB-09 | R2 upload/migration vs local upload fallback | Existing file URLs and content remain readable |
| DB-10 | New schema field introduced | Older records deserialize, defaults are safe, exports unchanged |
| DB-11 | Source build and server start | Vite build, esbuild backend and start command succeed |
| DB-12 | PWA cached old app opens after deploy | Updates without data corruption or broken authenticated routing |

## J. Commands and release evidence

Run in a trustworthy environment with matching dependencies and safe data:

```bash
npm ci               # or project-approved lockfile-aware installation
npm run lint         # TypeScript
npm test             # scripts/runTests.ts
npm run test:lighting-simulator
npm run build
```

For each change record:
- Request / approval:
- Baseline SHA and proposed SHA:
- Modified files (and why):
- Impacted UI / API / database records:
- Tests: PASS / FAIL / NOT RUN with evidence:
- MySQL backup ID and restoration test (if relevant):
- Deployment method and verified Hostinger version:
- Rollback SHA and recovery plan:
- Updated architecture/API/source documents:

**No passing test, deployment, or live data integrity assertion can be made solely from committing this checklist.**
