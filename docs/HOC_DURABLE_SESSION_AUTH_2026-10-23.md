# HOC durable sign-in sessions — 23 October 2026

## Change

The server now keeps authenticated sessions in a dedicated `hoc_auth_sessions` MySQL table. Tokens are looked up by SHA-256 hash; raw bearer tokens are not written into the MySQL session JSON. Session creation is confirmed in the durable store before a login response is returned. Sessions survive application restarts and deployments and remain active until logout, password change, account deactivation/deletion, or an administrator revokes them. Activity timestamps are refreshed at most once per five minutes.

A one-time migration imports valid, non-expired sessions from the legacy persistent `sessions.json` file. The migration marker prevents old data from being imported again after logout or revocation. The old `activeSessionsList` business snapshot is deliberately not treated as authentication authority because it may be stale and can contain revoked tokens. If no current legacy session file is present, users without a corresponding MySQL session must sign in again once.

All API routes, admin guards, CRM guards, and private uploads now use the same durable session verifier. A token missing from the store receives `401 INVALID_SESSION`; a temporary storage failure receives retryable `503 SESSION_STORE_UNAVAILABLE` and keeps the browser token. The client blocks saved-login screens during initial verification, sends confirmed-invalid sessions to the login portal, and keeps credentials during outages. PWA navigations request current HTML so deployed authentication fixes are not pinned behind an old cached app shell.

## Hostinger operations

No new environment variables are required. At startup the server creates the two session tables using the existing configured MySQL connection. That database user must be allowed to create tables and perform `SELECT`, `INSERT`, and `UPDATE` operations. If MySQL or those permissions are unavailable, login and protected API requests return a retryable error; the server does not silently fall back to deployment-local session files.

The explicit file repository is available only when an operator deliberately configures `HOC_SESSION_STORAGE=file` and an absolute persistent `HOC_SESSION_DIR`. It is not a multi-worker production substitute for MySQL.

## Verification still required

Automated local checks cover migration-once behavior, restart persistence, indefinite idle survival, logout tombstones, hashed token storage, unavailable MySQL, account ownership, role guards, and existing business regressions. Before release, confirm the live Hostinger MySQL account can create the two tables, deploy during a quiet period, validate a current account on multiple devices, restart/redeploy, revoke one test session, and verify a revoked token is rejected. No live database or customer account was changed as part of local implementation.
