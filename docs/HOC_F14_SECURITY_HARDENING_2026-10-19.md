# HOC F14 — API & Document Security Hardening Implementation

Date: 19 October 2026  
Base `main`: `4ddca955d0ed42d1492e77f10e3573faa9b32b6d`  
Proposed branch: `security/f14-complete-access-control-2026-10-19`  
Review PR: https://github.com/pareshcv/HOC-LIGHT-1/pull/56

## What was implemented

1. Authentication no longer trusts `admin_master_session`, `hoc-admin-auth-token-valid` or any token prefix. Every private CRM call must present a valid **server-registered session**, within 30-day session age and matching an active account.
2. CRM login now uses cryptographically random session tokens. Predictable legacy tokens are excluded from disk rehydration, so an existing browser session may need to log in again after deployment.
3. CRM authorization firewall keeps deliberate public login/OTP, public reference lookup, compatibility read and incoming visitor inquiry routes available; all other routes demand a valid session.
4. Customer can read only own Orders and Inquiries and cannot raise cancellation requests on another customer's Order. Unauthorized Order IDs return 404.
5. Sales Representative Order and Customer access is restricted to assigned records; staff financial/operational actions are role-gated. Main Admin still has administrative override.
6. Credential-bearing fields are excluded from GET staff/customer directories, public Sales Rep directory and existing login session responses. Admin password reset workflows remain available.
7. `server.ts` protected administrator database, storage, Firestore, brochure reset, legacy enquiry and profile mutation routes with Main Admin authorization, and no longer promotes fabricated admin tokens.
8. Public website settings omit credential/secret properties and department dashboard alerts; public catalogue products remain public.
9. The existing browser fetch interceptor now sends tokens **only to same-origin /api endpoints**, respects explicit Authorization headers, and selects the current user's token. This preserves most existing dashboard API calls without individually editing every fetch.
10. Local `/uploads` and `/data/uploads` paths now inspect canonical order-linked references before static serving. Recognized private Order/Invoice/PI/production files require an authorized, unexpired session; same-origin document/image viewers use an HttpOnly media cookie issued following authenticated CRM requests.
11. Security regression tests verify forged-token denial, customer ownership, password redaction and local private-media permissions.

## Existing-functionality compatibility

- Public Product Catalogue, public brochure downloads, anonymous product enquiry submission and login screens are kept available.
- Factory stages, PI approval choice, Accounting workflow, invoices, Stock JV, Production quantities, customer-visible **approved** PI permissions and cancellation logic are not changed.
- Unrelated customer Order IDs and staff-only financial pages now correctly fail closed, so formerly over-broad behavior **will** stop.
- Legacy sessions with predictable token strings are invalidated during deployment; users must sign in again once.
- Main Admin password reset remains available; Staff directory no longer displays plaintext/default passwords.

## Outstanding production blocker — Cloudflare R2 and legacy public files

The existing `server/r2Storage.ts` uses **permanent public R2 URLs** and sets `CacheControl: public, max-age=31536000, immutable`. This application's Express middleware cannot revoke a public Cloudflare R2 URL or an already cached document. Local uploaded files are guarded, but **externally hosted R2 private Order attachments are not yet fully protected**.

Before declaring F14 production-complete:
1. Inventory public R2 objects and order PI/invoice/internal attachments; distinguish public product assets.
2. Move sensitive objects to a genuinely private bucket/domain with no anonymous reads, or disable public access to sensitive prefixes at storage/CDN level (verify no product image outage).
3. Implement and test authorized media proxy or short-lived signed private URLs against that private bucket; migrate historic references without breaking legitimate customer-approved PI sharing.
4. Invalidate previously public private URLs/caches and verify with logged-out browsers; do not count UI hiding as security.
5. Audit stored legacy plaintext password fields and rotate any secrets previously exposed (after safely validating older login hash compatibility).

Because this needs current Hostinger/Cloudflare settings and live storage inventory, and those are not connected here, **this PR is a draft and MUST NOT be merged/deployed or described as a complete F14 release without that provider-side work.**

## Acceptance test gates

- Typescript `bun run lint`, `bun run test`, simulator tests, and `bun run build` in GitHub Actions.
- Anonymous/fabricated-token: private API returns 401/403; public product pages continue to work.
- Customer A cannot fetch Customer B's Order, Invoice or private images.
- Sales Rep A cannot list/modify Sales Rep B's assigned records.
- Factory, Production, Store, Accounting and Admin complete their authorized workflows (including photo previews).
- Signed-in Customer can open their authorized current Approved PI and permitted Bilty; cannot open internal Invoice/JV.
- Old sessions re-login; Main Admin Inactivate All still locks staff without deactivating customer accounts.
- Back up MySQL and photos before introducing private R2 storage or clearing previously exposed credentials.

**No Hostinger deployment or R2 bucket changes have been performed by this PR.**

## Additional verified safeguards

- Factory/Production/Store order list, order detail and universal search use `sanitizeOperationalOrderFinancials`, preserving operational status and material quantities but redacting commercial totals, invoice files, PI revisions and JV details. Accounting/Main Admin remain authorized to access necessary records.
- Sales Rep order and universal search views are ownership-scoped, preventing another Rep's Order ID enumeration.
- Customer cancellation requests enforce ownership *before* any request object is created.
- Existing customer inquiry responses are scrubbed of nested pricing and accounting metadata.
- Previously persisted legacy timestamp/fixed sessions are not rehydrated; users may need to log in after deployment.
- Public Sales Rep referral data remains minimal; historical initial/plain passwords are removed from response projections (not yet deleted from the underlying database).

## Operational conditions before production approval

- A successful GitHub Actions build is **not** a live penetration test, Hostinger deployment, Cloudflare R2 policy audit or browser E2E.
- Review Cloudflare R2 **public base URL** and public-cache configuration; old permanent public object URLs cannot be made private by Express middleware.
- Confirm legacy customers can still see *current approved* PI without accessing invoices or internal price history.
- Coordinate cookie/CDN behavior on Hostinger `NODE_ENV=production` (Secure HttpOnly media cookie); force one-time sign-in for pre-hardening sessions.
- Review existing object exposure and rotate leaked staff passwords through normal credential reset procedures.
- Do not merge or deploy while external private files remain anonymously readable.
