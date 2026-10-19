# HOC Lighting — Codebase Audit Documentation Index

**Baseline source commit:** `583d553475cc779cf9cc72d0f907429288316e4e`
**Audit record date:** 2026-10-19
**Repository:** `pareshcv/HOC-LIGHT-1` (private)

## Purpose

Static analysis of the website's source, roles, data flows, HTTP interfaces and preservation requirements. This baseline is a reference for small, explicitly approved future changes; it is not a claim that all features have been runtime-tested.

## Start with these documents

- [**18-point workflow findings: verified, fixed and deferred**](HOC_WORKFLOW_F01_F18_AUDIT_2026-10-19.md) — 2026-10-19 source review of the uploaded Gujarati workflow audit; current remediation and regression status.
- [System functional baseline](HOC_CODEBASE_FUNCTIONAL_BASELINE.md) — app architecture, roles, feature behavior and interconnected workflows.
- [Regression and change-safety checklist](HOC_CHANGE_SAFETY_CHECKLIST.md) — mandatory cross-role positive and negative scenarios.
- [Complete Express/CRM route registration catalog](HOC_API_ROUTE_BASELINE.md) — verb/path/line/guard map.
- [Security and data risk register](HOC_STATIC_AUDIT_RISKS.md) — source observations for a separate authorized review.
- [Browser events and local storage contracts](HOC_EVENT_STORAGE_CONTRACTS.md) — cross-component triggers and state keys.

## Per-file named function indexes

- [Public user interface and navigation](HOC_INDEX_PUBLIC_UI.md)
- [Customer, sales and orders](HOC_INDEX_CUSTOMER_SALES_ORDERS.md)
- [Factory, production, warehouse and accounting](HOC_INDEX_OPERATIONS_ACCOUNTING.md)
- [Administration and management](HOC_INDEX_ADMIN_MANAGEMENT.md)
- [Backend and database](HOC_INDEX_BACKEND_PERSISTENCE.md)
- [Core app, contexts and utilities](HOC_INDEX_CORE_CONTEXTS.md)
- [Shared, PWA and brand utilities](HOC_INDEX_SHARED_PWA_UTILS.md)
- [Seed data, tests and scripts](HOC_INDEX_DATA_SCRIPTS_TESTS.md)
- [Config, PWA and deployment files](HOC_INDEX_CONFIG_DEPLOY.md)

## Coverage and limits

- Baseline source tree: **205 entries, 175 tracked files**.
- Source/config/documentation indexes account for **158 eligible text files**.
- The other **17 tracked files** consist of binary assets, lockfile, planning artifacts and the session-state file. Their existence is recorded; session contents were deliberately not read.
- Routes mapped: **199 declarations** across server.ts and server/crmServer.ts (includes middleware and multi-path registration; not 199 guaranteed distinct business operations).
- Named function extraction is heuristic; inline anonymous callbacks, dynamic routes and runtime side effects require reading the full source.
- Static source/code read only: no production database records, credentials, browser session or live Hostinger deployment were tested.
- Documentation commits added Markdown files only; the baseline hash is intentionally the prior feature-code SHA.

## Standing rule

Before each new task: trace screen → state provider → API → database → related dashboards/notifications/documents, check the current diff, preserve unaffected behavior, implement minimally, run existing and role-specific regression tests, verify MySQL persistence and deploy separately, and update these files when contracts intentionally change.

Do not describe unexecuted tests or an unverified Hostinger deployment as successful.
