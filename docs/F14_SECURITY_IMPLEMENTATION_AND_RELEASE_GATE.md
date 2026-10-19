# F14 Complete Security Fix — Implementation / Release Gate

Date: 2026-10-19. Branch: `security/f14-complete-hardening-2026-10-19`, Draft PR #57.

## Implemented and under CI
- Removed auto-authentication based on token prefixes and hard-coded admin token values.
- New customer/representative/staff/Admin login tokens are cryptographically random.
- Only registered, unexpired, high-entropy sessions are accepted; predictable old sessions will require re-login.
- Browser fetch interceptor attaches credentials only to same-origin `/api/` calls, never third-party services.
- Server private-route boundary requires sessions for order/member/customer/staff reporting, Accounting/Stock, operational file-upload, CRM enquiry reads and edits.
- Customer sees only customer-owned order/inquiry data and may not create/request changes to someone else's orders.
- Sales Rep reads scoped to owned orders, enquiries, customers, and dashboard data.
- Admin-only staff account management; member/customer/representative listings no longer return plaintext passwords.
- Main Admin-only database exports/imports, MySQL and remote storage configuration controls; operational photo uploads remain available for their prior roles.
- Regression tests cover anonymous access, fabricated token forms, customer ownership, Sales Rep scope, and credential redaction.

## Not yet finished: MEDIA/FILE ACCESS (release blocker)
**The existing storage implementation serves local `/uploads` and `/data/uploads` through unguarded `express.static`, and Cloudflare R2 uploads return permanent public URLs.** Frontend viewers use `img` and `iframe` URLs without a bearer token. Restricting URLs blindly would break Product photos, Customer approved PI, Bilty, Parcel, QC and Accounting invoice displays.

A correct fix requires:
1. Classify/reconcile existing uploads by order/document owner and visibility and distinguish public catalogue/media from private records.
2. Migrate private R2 objects to a **nonpublic bucket or private keyspace with no public-domain access**, then serve authorized time-limited signed reads. Existing direct public URLs must be revoked/invalidated at provider/CDN level.
3. For local private files, stop `express.static` serving those paths and route requests through an authenticated access-checking media endpoint. Provide compatible short-lived access URL/cookie semantics for `img` and `iframe`.
4. Keep Sales-approved customer-visible PI available only to its owning Customer; do not expose internal invoices, draft PI or confidential stock/production documents.
5. Verify legacy Hostinger persistent storage, R2, data URLs, external CDN links, old orders and public product media with real role-based browser tests.
6. Rotate any sensitive credentials exposed by legacy password-list APIs, invalidate old sessions, and monitor access logs after controlled rollout.

**Do not claim F14 fully resolved or deploy/merge PR #57 until the media storage controls and integration checks are completed.** No live server or cloud bucket configuration has been inspected/changed by this code review.

## Verification
TypeScript, regressions, and build run through `.github/workflows/f14-security.yml`. A passing run validates changed source syntax and tested API scenarios, not live Hostinger/R2 file access.
