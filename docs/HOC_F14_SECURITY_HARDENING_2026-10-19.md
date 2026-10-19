# HOC F14 Security Hardening — implementation and release gates

Date: 19 October 2026. Branch: `security/f14-private-api-hardening-2026-10-19`; PR: [#58](https://github.com/pareshcv/HOC-LIGHT-1/pull/58).

## Completed in the branch

1. **Session authenticity:** no forged administrator alias, prefix-derived customer/member login, or old timestamp-only session can authenticate. New logins issue random 128-bit bearer tokens. Only active server session records work. Logout revokes the session and clears the media cookie. Old sessions require a fresh login after deployment.
2. **Client token leakage:** fetch interceptor attaches bearer credentials only to same-origin `/api/` requests, never external API, image/CDN or WhatsApp URLs.
3. **CRM API access:** signed-in sessions required by default, with explicit public account/lead/reference entry. Customer endpoints block staff and Accounting actions, enforce own order ownership and derive new customer orders from the session ID rather than a supplied `customerId`. Sensitive staff workflows have department-specific authorization.
4. **Customer/staff data:** customer order/inquiry responses are privacy-projected; own customer/rep IDs scoped; member/customer/rep list password and initial-password values are not returned. Main Admin is required for private MySQL, Firestore, R2, backup and import/export management endpoints.
5. **Same-origin uploaded media:** public catalogue artwork remains accessible, but locally served private invoices, PI and order photos require a registered session and contextual role/ownership. Customer-approved PI sharing is preserved. Unlinked temporary file previews are scoped to the uploader's session, not the entire staff. Protected local responses use no-store caching.
6. **Automated verification:** F14 negative permission tests cover anonymous and forged-token rejection, own-order isolation, secret field redaction, draft PI/invoice denial and approved PI access. CI performs TypeScript checks, regression tests, lighting simulator checks and bundle build.

## Mandatory external release blocker — Cloudflare R2 legacy public objects

`server/r2Storage.ts` currently returns permanent `R2_PUBLIC_URL` links. Existing invoice, PI, Stock JV or Factory attachments uploaded into an externally public R2 bucket **remain reachable at their original public URLs**, regardless of any changes to HOC's Express API or customer dashboard. **The F14 security work is NOT complete at the infrastructure level; do not claim it is complete, do not merge/deploy as an assured private-media solution until this step is completed.**

A safe production rollout requires access to Cloudflare R2 and Hostinger, then:
- inventory all R2 public object links stored in MySQL, categorize catalogue-public vs operational-private and preserve backups;
- provide a separate **private** R2 bucket/prefix with public access blocked, and a customer/staff-authorized media gateway using authenticated server-origin R2 GET requests or short-lived signed access;
- migrate/copy private objects, update saved links and check Customer's visible Approved PI against role permissions; preserve public product images in a public location;
- revoke original public links/remove old public objects only **after** data validation and rollback preparation;
- test direct unauthenticated R2 requests are denied (not merely hidden in the UI);
- do a staging verification of every role and production backup before final merge and Hostinger deploy.

Without R2 access and knowledge of current bucket public access policy, this final step cannot be verified from GitHub code alone.

## Post-deployment precautions

- Existing users must reauthenticate because weak timestamp-based sessions are deliberately invalidated.
- Rotate previously disclosed or default employee/administrator credentials and check access logs for suspicious requests.
- Retain backups before any bucket permission change or MySQL object URL migration.
- Validate public catalogue images/brochures, customer-approved PI, Sales/Accounting/Factory/Store/Production workflows, Archive/Restore, notifications, staff-only Inactivate All, and dispatch.
- If a staff workflow unexpectedly receives 401/403, fix the exact role/policy instead of disabling authentication globally.

**Release status:** PR remains draft for storage migration and staging. No merge into main and no Hostinger/Cloudflare deployment was performed by this branch.
