# HOC Lighting — Static Audit Risk Register

**Observed baseline:** `583d553475cc779cf9cc72d0f907429288316e4e` (2026-10-19).
**Method:** Source reading only. **No exploit attempt, role-penetration test, live server probe or production-data access was performed.** Do not interpret these observations as proven live incidents.

## Priority issues for a separately authorized security pass

| ID / priority | Source evidence (baseline lines) | Observation and possible impact | Required independent verification |
|---|---|---|---|
| SEC-01 — High | `server.ts:163-176`, `server/crmServer.ts:1342-1394` | Several token formats may be treated as recognized identities based on a string-prefix fallback even without finding a recorded active session. Authentication trust boundaries need hardening review. | With test accounts, verify arbitrary/unissued tokens never gain admin, member, rep or customer privileges. Preserve legitimate session restart behavior while replacing any insecure fallback. |
| SEC-02 — High | `server/crmServer.ts:7319-7325`, `server/crmServer.ts:7359-7365` | Member-list response includes a `plainPassword` field; member create stores a plaintext password representation in the member object. The endpoint lacks a visible `requireRoles` guard on the declaration line. | Verify server-side roles on all member listing and writes, response masking, password storage, logging/export and linked rep mirroring. Never expose passwords to unrelated users. |
| SEC-03 — High | `server/crmServer.ts:2946-3109` | Session-validity route derives identity from role/ID query parameters and ends with a generic `valid: true` for unmatched members. Client-side heartbeats should not be considered authorization proof. | Require robust server-session-to-user binding; test deactivated/deleted users, wrong role, malformed token and unknown IDs. |
| SEC-04 — High | `server/crmServer.ts` numerous member, customer, order and CRM route declarations | Many route handlers do not include inline `requireRoles`. Global `authenticateToken` attaches identity but can continue with a null user; some handlers may have their own authorization. | Audit every route's actor/role and object ownership before new privileged actions; automate negative authorization tests. |
| SEC-05 — Review | `data/sessions.json` is in Git tree; `server/crmServer.ts:1241-1291` | The server stores session material in a JSON file under `data` unless configured otherwise. This path is tracked in the repository. Its actual contents have intentionally **not** been read during this audit. | Confirm file contains no live secrets/tokens and ensure future session state/production exports cannot be committed. Rotate any exposed credentials as appropriate. |
| SEC-06 — Review | `server/crmServer.ts:2226-2313`; `server/crmServer.ts:7319-7325` | Customer and member serializer paths should remove all credential-like fields, not only the hash. Legacy records may contain alternative plaintext fields. | Check all `sanitizeUser` and login/update response DTOs and JSON exports against a credential-denylist. |
| OPS-01 — Review | `server.ts:2206-2272`; `server/crmServer.ts:1231-1238` | Staff timer expiry ends the sign-in lock check but does not, by itself, demonstrate restoration of staff `status`. Bulk Activate All is a separate operation. | Clarify desired contract and test before changing it. Continue to keep customer accounts independent. |
| OPS-02 — Review | `server.ts:1187-1229`, `server/mysqlAdapter.ts` | Multiple storage layers: JSON snapshot, MySQL relational tables and optional cloud syncing. A careless change can desynchronize state or resurrect deleted entries. | Verify write acknowledgment, restart, relational merge, deleted tombstones, import/recovery in staging. |
| QA-01 — Gap | `scripts/runTests.ts`, `scripts/testLightingSimulator.ts`, `package.json` | Automated tests cover important subset of rules; full UI, multi-role order journey and Hostinger production deploy were not run for this audit. | Expand browser/API tests in a safe environment; store reports with release commits. |

## Security handling principle

A bug in authentication or permission enforcement should be investigated **before** extending nearby features. However, **do not rewrite the live login system as an unrequested part of a documentation audit**. Separate approval, safe test accounts, backup, fallback/rollback and full cross-role checks are required. No production changes were made based on this register.

## Follow-up policy

Every issue remains **unverified in production** until tested; record proof, owner decision, fix commit and passing regression results. Keep this document private because it describes potential security weaknesses. Do not paste real user tokens, credentials or database records into tickets, screenshots, or commits.
