# HOC Lighting — HTTP Route Baseline

**Static commit:** `583d553475cc779cf9cc72d0f907429288316e4e`. Routes are extracted from `server.ts` and `server/crmServer.ts`; CRM router is mounted under `/api` (check mount in `server.ts`).

> This lists registrations, not a security certification. “handler/global middleware” means check `authenticateToken`, `requireRoles` and endpoint body for actual authorization and customer/rep ownership. Parameter placeholders and aliases may be simplified. No live APIs were called.

**Declared route registrations:** 199 (server.ts: 73, server/crmServer.ts: 126).

## `server.ts`

| Method | Declared path | Source line | Visible guard |
|---|---|---:|---|
| USE | `/api` | 120 | `handler/global middleware` |
| GET | `/api/lighting-simulators` | 278 | `handler/global middleware` |
| GET | `/api/admin/lighting-simulators` | 303 | `requireMainAdminAuth` |
| PUT | `/api/admin/lighting-simulators/visibility` | 315 | `requireMainAdminAuth` |
| POST | `/api/admin/lighting-simulators` | 331 | `requireMainAdminAuth` |
| PUT | `/api/admin/lighting-simulators/reorder` | 365 | `requireMainAdminAuth` |
| POST | `/api/admin/lighting-simulators/:id/duplicate` | 384 | `requireMainAdminAuth` |
| PUT | `/api/admin/lighting-simulators/:id` | 418 | `requireMainAdminAuth` |
| POST | `/api/admin/lighting-simulators/:id/scenes/:sceneNumber/image` | 460 | `requireMainAdminAuth` |
| POST | `/api/admin/lighting-simulators/:id/archive` | 488 | `requireMainAdminAuth` |
| USE | `/api/auth` | 508 | `handler/global middleware` |
| POST | `/api/brochure/upload-raw` | 818 | `requireAdminAuth` |
| USE | `/uploads` | 906 | `handler/global middleware` |
| USE | `/data/uploads` | 907 | `handler/global middleware` |
| GET | `/api/admin/hostinger-db-status` | 1322 | `handler/global middleware` |
| GET | `/api/admin/mysql-config` | 1362 | `requireAdminAuth` |
| POST | `/api/admin/mysql-config` | 1382 | `requireAdminAuth` |
| POST | `/api/admin/mysql-test` | 1415 | `requireAdminAuth` |
| POST | `/api/admin/mysql-pull` | 1426 | `requireAdminAuth` |
| GET | `/api/admin/mysql-reconciliation` | 1468 | `requireAdminAuth` |
| POST | `/api/admin/mysql-reconciliation-recover` | 1480 | `requireAdminAuth` |
| GET | `/api/admin/database-export` | 1524 | `requireAdminAuth` |
| POST | `/api/admin/database-import` | 1537 | `requireAdminAuth` |
| POST | `/api/admin/mysql-sync` | 1557 | `requireAdminAuth` |
| GET | `/api/admin/firestore-status` | 1586 | `handler/global middleware` |
| POST | `/api/admin/firestore-sync` | 1595 | `requireAdminAuth` |
| GET | `/api/health` | 1624 | `handler/global middleware` |
| GET | `/api/db-version` | 1629 | `handler/global middleware` |
| GET | `/api/products` | 1658 | `handler/global middleware` |
| GET | `/api/products/:slugOrId` | 1701 | `handler/global middleware` |
| GET | `/api/products/:slugOrId/pdf-spec` | 1727 | `handler/global middleware` |
| POST | `[multiple paths: inspect source]` | 1756 | `handler/global middleware` |
| GET | `/api/admin/upload-storage-diagnostics` | 1789 | `requireAdminAuth` |
| GET | `/api/admin/r2-status` | 1808 | `requireAdminAuth` |
| POST | `/api/admin/r2-migrate` | 1822 | `requireAdminAuth` |
| POST | `/api/products` | 1906 | `requireAdminAuth` |
| PUT | `/api/products/:id` | 1930 | `requireAdminAuth` |
| DELETE | `/api/products/:id` | 1984 | `requireAdminAuth` |
| POST | `/api/products/clear-configurations` | 2016 | `requireAdminAuth` |
| POST | `/api/products/:id/duplicate` | 2043 | `requireAdminAuth` |
| PUT | `/api/products/reorder` | 2069 | `requireAdminAuth` |
| GET | `/api/categories` | 2089 | `handler/global middleware` |
| POST | `/api/categories` | 2095 | `requireAdminAuth` |
| PUT | `/api/categories/:id` | 2107 | `requireAdminAuth` |
| DELETE | `/api/categories/:id` | 2117 | `requireAdminAuth` |
| GET | `/api/settings` | 2168 | `handler/global middleware` |
| GET | `/api/auth/login-window` | 2175 | `handler/global middleware` |
| GET | `/api/admin/quick-controls` | 2196 | `requireMainAdminAuth` |
| POST | `/api/admin/quick-controls/inactivate-all` | 2206 | `requireMainAdminAuth` |
| POST | `/api/admin/quick-controls/activate-all` | 2250 | `requireMainAdminAuth` |
| PUT | `/api/settings` | 2275 | `requireAdminAuth` |
| POST | `/api/settings/pwa-icon` | 2297 | `requireAdminAuth` |
| GET | `/api/brochure/status` | 2346 | `handler/global middleware` |
| GET | `/api/brochure/download` | 2375 | `handler/global middleware` |
| POST | `/api/brochure/upload-chunk` | 2406 | `requireAdminAuth` |
| POST | `/api/brochure/upload` | 2490 | `requireAdminAuth` |
| DELETE | `/api/brochure` | 2542 | `handler/global middleware` |
| GET | `/api/enquiries` | 2577 | `requireAdminAuth` |
| POST | `/api/enquiries` | 2582 | `handler/global middleware` |
| DELETE | `/api/enquiries/:id` | 2614 | `requireAdminAuth` |
| POST | `/api/auth/login` | 2627 | `handler/global middleware` |
| PUT | `/api/auth/profile` | 2692 | `handler/global middleware` |
| POST | `/api/auth/request-otp` | 2708 | `handler/global middleware` |
| POST | `/api/auth/verify-otp-reset` | 2770 | `handler/global middleware` |
| GET | `/sitemap.xml` | 2802 | `handler/global middleware` |
| GET | `/robots.txt` | 2827 | `handler/global middleware` |
| USE | `/api` | 2835 | `handler/global middleware` |
| GET | `/manifest.json` | 2843 | `handler/global middleware` |
| GET | `/sw.js` | 2851 | `handler/global middleware` |
| GET | `/apple-touch-icon.png` | 2876 | `handler/global middleware` |
| GET | `*` | 2909 | `handler/global middleware` |
| USE | `*` | 2934 | `handler/global middleware` |
| GET | `*` | 2952 | `handler/global middleware` |

## `server/crmServer.ts`

| Method | Declared path | Source line | Visible guard |
|---|---|---:|---|
| USE | `/api/orders/:id` | 1501 | `handler/global middleware` |
| GET | `/api/crm/order-item-suggestions` | 1538 | `requireRoles(...suggestionRoles)` |
| POST | `/api/crm/order-item-suggestions` | 1552 | `requireRoles(...suggestionRoles)` |
| GET | `/api/sales-reps/validate-ref/:refId` | 1579 | `handler/global middleware` |
| GET | `/api/sales-reps` | 1616 | `handler/global middleware` |
| POST | `/api/sales-reps` | 1649 | `handler/global middleware` |
| PUT | `/api/sales-reps/:id` | 1752 | `handler/global middleware` |
| PUT | `/api/sales-reps/:id/password` | 1871 | `handler/global middleware` |
| DELETE | `/api/sales-reps/:id` | 1903 | `handler/global middleware` |
| POST | `/api/otp/send` | 1953 | `handler/global middleware` |
| POST | `/api/otp/verify` | 2006 | `handler/global middleware` |
| POST | `/api/auth/customer/register` | 2040 | `handler/global middleware` |
| POST | `/api/auth/customer/verify-account` | 2172 | `handler/global middleware` |
| POST | `/api/auth/customer/login` | 2226 | `handler/global middleware` |
| POST | `/api/auth/customer/rep-contact` | 2316 | `handler/global middleware` |
| POST | `/api/auth/customer/change-password` | 2369 | `handler/global middleware` |
| POST | `/api/auth/sales-rep/change-password` | 2404 | `handler/global middleware` |
| POST | `/api/auth/customer/forgot-password-request` | 2459 | `handler/global middleware` |
| POST | `/api/auth/customer/forgot-password-reset` | 2513 | `handler/global middleware` |
| POST | `/api/auth/customer/forgot-username-request` | 2559 | `handler/global middleware` |
| POST | `/api/auth/customer/forgot-username-verify` | 2611 | `handler/global middleware` |
| POST | `/api/auth/rep/login` | 2659 | `handler/global middleware` |
| POST | `/api/auth/member-login` | 2713 | `handler/global middleware` |
| GET | `/api/auth/validate-session` | 2946 | `handler/global middleware` |
| GET | `/api/sales-head/dashboard` | 3112 | `handler/global middleware` |
| GET | `/api/rep/:id/dashboard` | 3195 | `handler/global middleware` |
| POST | `/api/crm/enquiries` | 3442 | `handler/global middleware` |
| GET | `/api/crm/enquiries` | 3622 | `handler/global middleware` |
| PUT | `/api/crm/enquiries/:id/reminder` | 3672 | `handler/global middleware` |
| POST | `/api/crm/enquiries/:id/complete-reminder` | 3688 | `handler/global middleware` |
| POST | `/api/crm/clear-all-orders-enquiries` | 3701 | `handler/global middleware` |
| PUT | `/api/crm/enquiries/:id/status` | 3716 | `handler/global middleware` |
| POST | `/api/crm/enquiries/:id/pi-decision` | 3784 | `handler/global middleware` |
| POST | `/api/crm/enquiries/:id/convert-to-order` | 3847 | `handler/global middleware` |
| POST | `/api/crm/direct-factory-order` | 4110 | `handler/global middleware` |
| PUT | `/api/crm/enquiries/:id/items` | 4277 | `handler/global middleware` |
| GET | `/api/crm/inquiry-pis` | 4330 | `handler/global middleware` |
| POST | `/api/crm/inquiries/:id/pi` | 4397 | `handler/global middleware` |
| PUT | `/api/crm/inquiries/:id/pi` | 4398 | `handler/global middleware` |
| POST | `/api/crm/enquiries/:id/pi` | 4399 | `handler/global middleware` |
| PUT | `/api/crm/enquiries/:id/inquiry-pi` | 4400 | `handler/global middleware` |
| PUT | `/api/crm/enquiries/:id` | 4403 | `handler/global middleware` |
| DELETE | `/api/crm/enquiries/:id` | 4439 | `handler/global middleware` |
| GET | `/api/products/compatibility-rules` | 4458 | `handler/global middleware` |
| POST | `/api/products/compatibility-rules` | 4463 | `handler/global middleware` |
| DELETE | `/api/products/compatibility-rules/:id` | 4496 | `handler/global middleware` |
| GET | `/api/products/compatibility-logic` | 4506 | `handler/global middleware` |
| POST | `/api/products/compatibility-logic` | 4558 | `handler/global middleware` |
| DELETE | `/api/products/compatibility-logic/:ruleType/:id` | 4650 | `handler/global middleware` |
| POST | `/api/products/compatibility-logic/delete` | 4686 | `handler/global middleware` |
| POST | `/api/crm/custom-order` | 4722 | `handler/global middleware` |
| POST | `/api/orders` | 5009 | `handler/global middleware` |
| GET | `/api/orders` | 5147 | `handler/global middleware` |
| GET | `/api/orders/:id` | 5232 | `handler/global middleware` |
| PUT | `/api/orders/:id/status` | 5267 | `handler/global middleware` |
| PUT | `/api/orders/:id` | 5285 | `handler/global middleware` |
| DELETE | `/api/orders/:id` | 5329 | `requireRoles('MAIN_ADMIN')` |
| POST | `/api/orders/:id/won-decision` | 5350 | `handler/global middleware` |
| POST | `/api/orders/:id/pi` | 5425 | `handler/global middleware` |
| POST | `/api/orders/:id/pi-decision` | 5494 | `handler/global middleware` |
| POST | `/api/orders/:id/pi/verify` | 5597 | `handler/global middleware` |
| GET | `/api/orders/:id/pi/share-data` | 5647 | `handler/global middleware` |
| POST | `/api/orders/:id/factory-stage` | 5674 | `handler/global middleware` |
| PUT | `/api/orders/:id/edit-pre-factory` | 5823 | `handler/global middleware` |
| POST | `/api/orders/:id/edit-pre-factory` | 5824 | `handler/global middleware` |
| POST | `/api/orders/:id/route-division` | 5827 | `handler/global middleware` |
| POST | `/api/orders/:id/production-stock-check` | 5932 | `handler/global middleware` |
| POST | `/api/orders/:id/store-issue-material` | 6088 | `handler/global middleware` |
| POST | `/api/orders/:id/production-accept-material` | 6288 | `handler/global middleware` |
| POST | `/api/orders/:id/production-complete` | 6348 | `handler/global middleware` |
| POST | `/api/orders/:id/packing-done` | 6411 | `handler/global middleware` |
| POST | `/api/orders/:id/dispatch-done` | 6471 | `handler/global middleware` |
| POST | `/api/orders/:id/factory-accept` | 6557 | `handler/global middleware` |
| POST | `/api/orders/:id/store-issue` | 6675 | `handler/global middleware` |
| POST | `/api/orders/:id/production-action` | 6784 | `handler/global middleware` |
| POST | `/api/orders/:id/qc-verify` | 6841 | `handler/global middleware` |
| POST | `/api/accounting/stock-jv/:id/post` | 6892 | `handler/global middleware` |
| GET | `/api/accounting/stock-jv-history` | 7002 | `handler/global middleware` |
| POST | `/api/orders/:id/billing` | 7012 | `handler/global middleware` |
| PUT | `/api/orders/:id/billing` | 7081 | `handler/global middleware` |
| POST | `/api/orders/:id/requests` | 7142 | `handler/global middleware` |
| POST | `/api/orders/requests/:reqId/decision` | 7212 | `handler/global middleware` |
| GET | `/api/orders/requests` | 7301 | `handler/global middleware` |
| GET | `/api/members` | 7319 | `handler/global middleware` |
| POST | `/api/members` | 7328 | `handler/global middleware` |
| PUT | `/api/members/:id/status` | 7419 | `handler/global middleware` |
| PUT | `/api/members/bulk-status` | 7468 | `handler/global middleware` |
| GET | `/api/notifications` | 7510 | `handler/global middleware` |
| POST | `/api/notifications/:id/read` | 7542 | `handler/global middleware` |
| POST | `/api/notifications/:id/acknowledge` | 7561 | `handler/global middleware` |
| POST | `/api/upload/factory-photo` | 7579 | `handler/global middleware` |
| POST | `/api/upload/document` | 7592 | `handler/global middleware` |
| POST | `/api/customers` | 7609 | `handler/global middleware` |
| GET | `/api/customers` | 7757 | `handler/global middleware` |
| PUT | `/api/customers/:id` | 7790 | `handler/global middleware` |
| PUT | `[multiple paths: inspect source]` | 7868 | `handler/global middleware` |
| PUT | `/api/customers/:id/status` | 7925 | `handler/global middleware` |
| DELETE | `/api/customers/test-accounts` | 7955 | `handler/global middleware` |
| DELETE | `/api/customers/:id` | 7991 | `handler/global middleware` |
| GET | `/api/customers/export` | 8012 | `handler/global middleware` |
| GET | `/api/crm/enquiries/export` | 8049 | `handler/global middleware` |
| GET | `/api/crm/stats` | 8084 | `handler/global middleware` |
| GET | `[multiple paths: inspect source]` | 8153 | `handler/global middleware` |
| POST | `/api/auth/admin/request-otp` | 8163 | `handler/global middleware` |
| POST | `/api/auth/admin/verify-otp-reset` | 8224 | `handler/global middleware` |
| PUT | `/api/members/:id` | 8262 | `requireRoles('MAIN_ADMIN')` |
| POST | `/api/members/:id/reset-password` | 8411 | `requireRoles('MAIN_ADMIN')` |
| DELETE | `/api/members/:id` | 8457 | `requireRoles('MAIN_ADMIN')` |
| POST | `/api/orders/:id/hold` | 8494 | `handler/global middleware` |
| POST | `/api/orders/:id/resume` | 8545 | `handler/global middleware` |
| POST | `/api/orders/:id/request-approval` | 8589 | `handler/global middleware` |
| POST | `/api/orders/:id/admin-approval-decision` | 8674 | `handler/global middleware` |
| GET | `/api/admin/approval-requests` | 8892 | `handler/global middleware` |
| GET | `/api/material-requests` | 8901 | `handler/global middleware` |
| POST | `/api/orders/:id/material-request` | 8915 | `handler/global middleware` |
| POST | `/api/material-requests/:reqId/issue` | 8970 | `handler/global middleware` |
| GET | `/api/stock-general` | 9045 | `handler/global middleware` |
| GET | `/api/orders/master-tracking` | 9060 | `handler/global middleware` |
| POST | `/api/upload/pi-document` | 9122 | `handler/global middleware` |
| POST | `/api/upload/invoice-pdf` | 9134 | `handler/global middleware` |
| PUT | `/api/admin/orders/:id/modify-items` | 9147 | `requireRoles('SALES_HEAD', 'SALES_REPRESENTATIVE')` |
| GET | `/api/admin/alerts` | 9246 | `handler/global middleware` |
| POST | `/api/admin/alerts/:id/acknowledge` | 9281 | `handler/global middleware` |
| GET | `/api/admin/history-cleaner/preview` | 9329 | `handler/global middleware` |
| POST | `/api/admin/history-cleaner/execute` | 9401 | `handler/global middleware` |
| GET | `/api/orders/universal-search` | 9512 | `handler/global middleware` |

## API preservation guidance

- New API routes must not shadow earlier parameterized routes (for example, specific `/orders/requests` vs generic `/orders/:id`). Verify registration order and HTTP verbs.
- Preserve existing request and response formats, status codes, data IDs, session checks, customer ownership and role authorization.
- For factory mutations, preserve cancelled-order guard, holds, quantity reconciliation, audit trail, notifications, stock and billing updates.
- For customer endpoints, explicitly test behavior both under normal operation and while staff-only global lock is active.
- For writes, check MySQL save confirmation; for reads after deployment, ensure MySQL hydration completed.
- This route list does not enumerate web client `fetch` calls or dynamic event integrations; see the source/function index.
