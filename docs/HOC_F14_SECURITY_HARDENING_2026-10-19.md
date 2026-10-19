# F14 consolidated security review — release blocked

Base: pareshcv/HOC-LIGHT-1 main 4ddca955d0ed42d1492e77f10e3573faa9b32b6d.

PR 55 is merged and contains only partial F14 protection. PRs 56, 57 and 58 are alternative open drafts. This implementation consolidates their useful controls and fixes additional gaps. GitHub returned Not Found for PRs 59 and 60; they were not reviewed.

## Implemented controls

- Real server-registered sessions only; no token-prefix promotion or URL query-token authentication. Sessions expire after 30 days and require existing active accounts with matching roles. Staff timer excludes customers. Logout deletes only the caller session and clears its media cookie.
- Retire legacy persisted sessions by moving runtime state to sessions-v2.json. Ignore all session state in git. Deployment requires signing in again.
- Explicit CRM role/method/route policy. Unknown non-admin routes fail closed. Customer and representative object access is scoped to ownership. Self-profile reads return only the current customer. Inquiry PI queues and searches are representative-scoped.
- Anonymous inquiry submissions cannot select an existing customer identity or workflow state. Signed-in customer identity comes from the session.
- Recursive secret-field redaction, public referral projection, and operational financial projections. Database-export remains an explicit administrator-only backup operation.
- Admin catalogue/settings/database/storage mutations require Main Admin. Password hashes cannot be used directly as login passwords. Legacy non-hash admin passwords are supported pending credential migration.
- Same-origin fetch token attachment, explicit header preservation, and authenticated logout calls.
- Local media is private unless registered as catalogue media. Unknown files deny access, except a 10-minute uploader-session preview. Financial attachments are denied to operational roles; approved customer PI also respects the global financial visibility switch. Private responses use no-store.
- New generic uploads use a separate private R2 bucket when R2 is configured, with an authorized application media gateway. Public catalogue uploads through dedicated admin product/settings routes continue using the public bucket.

## Intentional recovery restriction

Legacy OTP delivery exposes the OTP in a WhatsApp link returned to the requester. Public OTP, account verification, self-registration and password/username recovery routes therefore return 503 without executing their handlers. This is a temporary fail-closed measure, not a finished recovery implementation. Administrator-created accounts and authenticated password changes remain available. A verified server-side email/SMS/WhatsApp delivery integration and recovery tests are required before restoring these routes.

## Required provider work before production

1. Configure R2_PRIVATE_BUCKET_NAME to a different, genuinely private bucket. Disable all public domains and r2.dev access on it; verify anonymously. The application cannot prove the provider policy from a bucket name.
2. Inventory and migrate existing public PI/invoice/internal file URLs, update canonical references, remove old public copies and purge caches. Existing public URLs are NOT secured by this code. Preserve public product assets.
3. Configure safe OTP delivery and restore/test registration and recovery. Do not deploy with an unplanned registration outage.
4. Rotate previously exposed default/plaintext credentials, audit runtime data and remove obsolete tracked data/sessions.json. Runtime v2 session storage intentionally does not load it.
5. Verify each role's actual browser workflow, private upload previews, customer-approved PI viewing and CDN cache behavior on staging. Local tests do not constitute provider-policy or browser E2E verification.

## Environment values

R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY come from the Cloudflare account/R2 token setup. R2_BUCKET_NAME is the existing public catalogue bucket; R2_PUBLIC_URL is its actual configured public base URL, not the S3 API endpoint. R2_PRIVATE_BUCKET_NAME is a separate private bucket. UPLOAD_STORAGE_PATH is a writable durable absolute Hostinger directory outside hbuilds/versions; the existing resolver uses /home/<hosting-user>/domains/hoclight.in/hoc_persistent_uploads when applicable. Do not guess the hosting username or publish secrets.

## Local validation

- npm run lint: passed.
- npm test: 25 passed, 0 failed.
- npm run test:security: passed session lifecycle, eight-role policy, ownership, media permissions, recovery denial and unknown-route checks.
- npm run test:lighting-simulator: passed.
- npm run build: passed; existing large-chunk warning remains.

No production database, Cloudflare settings or Hostinger deployment changed. This remains a draft until the provider/recovery/staging gates above are satisfied. Do not describe the live website as fully secured.
