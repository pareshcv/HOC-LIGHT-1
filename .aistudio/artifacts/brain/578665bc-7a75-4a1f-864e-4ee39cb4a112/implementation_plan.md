# Implementation Plan: Permanent Hostinger MySQL Persistence & Redeployment Protection

## 1. Problem Analysis & Goal Overview

### Current Root Cause Identified
1. **Misleading Connection Status**: In `AdminDashboardPage.tsx`, when `dbStatus?.connected` is false, the UI still displayed a green badge labeled `"Hostinger MySQL: Active & Synced"`. This gave the false impression that data was actively saving to Hostinger MySQL when, in reality, the MySQL connection was disconnected due to Hostinger Remote MySQL IP blocking (`Access denied for user 'u615518074_admin'@'34.96.48.94'`).
2. **Local File-Only Persistence (`data/database.json`)**: Because remote MySQL was unreachable, mutations (new products, photos, category edits, orders) were only saved to the local file `data/database.json`.
3. **Destructive Git Redeployment**: When code changes are committed and pushed via GitHub and auto-deployed to Hostinger, Git pulls down the repository files, replacing `data/database.json` with the repository's default version. All live modifications and uploads get wiped out because they never reached the permanent MySQL database.
4. **Environment Variables Missing in Production**: Git ignores `.env*` files (via `.gitignore`), meaning deployment environments on Hostinger lack the required environment variables (`MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`) unless configured directly.

### User Objectives (Confirmed via Clarification)
1. **Configurable in Admin Panel with Persistent Server Storage**: Store Hostinger database credentials in a persistent server configuration file (`config/db_credentials.json` with secure read/write endpoints) so credentials survive redeployments and can be updated directly from the Admin Dashboard without editing server code.
2. **Always Load and Restore Latest Data from MySQL on Startup**: On server boot (`server.ts`), the application must query Hostinger MySQL first. If MySQL has stored data, it immediately hydrates the local server state (`data/database.json`) from MySQL before serving requests. Even if Git replaces the local JSON file during redeployment, the server instantly pulls all products, photos, inquiries, and orders back from Hostinger MySQL upon launch.
3. **Real Connection Test with Hostinger IP Whitelist Helper**: Provide a genuine connection check in the Admin Dashboard with accurate status (Connected vs. Disconnected), displaying the exact IP address needing whitelisting in Hostinger hPanel > Databases > Remote MySQL (or `%`), a live "Test Connection" button, a "Pull from MySQL" recovery button, and a JSON backup export/import feature.

---

## 2. Architecture & Detailed Technical Blueprint

```
+-----------------------------------------------------------------------------------------+
|                                    Admin Dashboard                                      |
|  [Database Banner: Genuine Status (Green Live / Amber Disconnected + IP Whitelist)]     |
|  [Test Connection Button] [Save MySQL Settings] [Pull from MySQL] [Push to MySQL]      |
|  [Download Full JSON Backup] [Import Backup File]                                      |
+--------------------------------------------+--------------------------------------------+
                                             | HTTP API (/api/admin/...)
                                             v
+-----------------------------------------------------------------------------------------+
|                                    server.ts (Node/Express)                             |
|  1. Startup Boot Sequence:                                                              |
|     - Read credentials from process.env OR persistent config/db_credentials.json         |
|     - Attempt MySQL connection pool initialization                                      |
|     - IF MySQL connected & has records: HYDRATE database.json from MySQL immediately    |
|     - IF MySQL empty but local has data: SEED MySQL from local DB                       |
|  2. Real-Time Mutation Handlers:                                                        |
|     - Writes to both local cache & direct Hostinger MySQL tables (hoc_kv_store, etc.)    |
|  3. Safe Local Snapshots:                                                               |
|     - Auto-rotates automated timestamped backups in data/backups/                       |
+--------------------------------------------+--------------------------------------------+
                                             |
                                             v
+-----------------------------------------------------------------------------------------+
|                        Hostinger MySQL Database (u615518074_HOCLIGHT)                   |
|  - Survives all Git pulls, deployments, branch merges, and server restarts               |
|  - Tables: products, categories, orders, order_items, enquiries, members, customers,   |
|            settings, hoc_kv_store (full JSON snapshot)                                  |
+-----------------------------------------------------------------------------------------+
```

### Key Technical Components

1. **Persistent Server Credentials Store (`server/mysqlConfigStore.ts`)**:
   - Manages a persistent configuration file (`config/db_credentials.json`) that is preserved on the server.
   - Priority resolution: Environment Variables > `config/db_credentials.json` > Hostinger localhost defaults (`host: localhost, user: u615518074_admin, db: u615518074_HOCLIGHT, port: 3306`).
   - Secure API endpoints:
     - `GET /api/admin/mysql-config`: Returns current configuration (masking password) and current connection status.
     - `POST /api/admin/mysql-config`: Validates credentials, tests connection against Hostinger, saves to persistent store, and resets connection pool.
     - `POST /api/admin/mysql-test`: Performs a live query (`SELECT 1`), verifies table integrity, and reports latency and errors.

2. **Guaranteed Startup Hydration from MySQL (`server.ts` & `server/mysqlAdapter.ts`)**:
   - Updates `server.ts` startup logic:
     - Rather than relying on a delayed `setTimeout(500ms)`, the boot sequence awaits MySQL hydration during server startup.
     - If `loadFromMySQL` retrieves the app database, it overwrites the stale repository `database.json` with the live data from Hostinger MySQL.
     - If local `database.json` has newer records than MySQL (e.g. offline edits), it offers an automatic two-way merge or sync.

3. **Accurate Admin Connection Banner & Whitelist Helper (`AdminDashboardPage.tsx`)**:
   - Replaces misleading "Active & Synced" green status with an honest, real-time indicator:
     - **Green (`Live & Synchronized`)**: Active TCP connection to Hostinger MySQL, real ping confirmed.
     - **Amber / Red (`Disconnected - Local Fallback Active`)**: Displays clear, actionable instructions:
       - Displays the exact client/server IP (e.g. `34.96.48.94`) and gives one-click copy with instructions: *"Hostinger hPanel > Databases > Remote MySQL > Add '% (Any Host)' or IP"*.
       - Clarifies that on Hostinger's own server, using host `localhost` connects without any remote whitelisting needed.
   - Add a modal or drawer for **Database Connection Settings**:
     - Host (`193.203.184.73` or `localhost`), Port (`3306`), Database (`u615518074_HOCLIGHT`), Username (`u615518074_admin`), Password (`Lacto@2016`).
     - "Test Connection" button with instant response.
     - "Save & Reconnect" button.
     - "Pull All Data from MySQL (Recover)" button with confirmation dialog.
     - "Backup Database (JSON Download)" and "Restore Backup (File Upload)" buttons.

4. **Git Deployment Protection (`.gitignore` & Safe Backups)**:
   - Ensure `config/db_credentials.json` and `data/backups/` are added to `.gitignore` so local production configurations are never overwritten or checked into public repositories.
   - Auto-create a backup of `data/database.json` in `data/backups/backup-<timestamp>.json` before any sync or startup overwrite.

---

## 3. Step-by-Step Implementation Sequence

1. **Step 1: Create Persistent MySQL Config Store (`server/mysqlConfigStore.ts`)**
   - Implement read, write, and fallback configuration logic.
   - Support environment variables, persistent file configuration, and default Hostinger parameters.
   - Export helper `savePersistentMySQLConfig(config)` and `loadPersistentMySQLConfig()`.

2. **Step 2: Enhance `server/mysqlAdapter.ts` with Connection Tester & Startup Hydration**
   - Add `testMySQLConnection(testConfig)` to test candidate credentials without disrupting active connections.
   - Return detailed diagnostics including `accessDeniedIp`, SQL state, and latency in milliseconds.
   - Ensure `initMySQLPool` uses the resolved configuration from `mysqlConfigStore`.

3. **Step 3: Update `server.ts` with Hydration Priority & Configuration Endpoints**
   - Mount:
     - `GET /api/admin/mysql-config`
     - `POST /api/admin/mysql-config`
     - `POST /api/admin/mysql-test`
     - `POST /api/admin/mysql-pull` (force re-fetch from MySQL and overwrite memory/disk)
     - `GET /api/admin/database-export` (download full database JSON backup)
     - `POST /api/admin/database-import` (restore full database JSON backup)
   - Refactor `initHostingerMySQLSync` so it executes immediately on startup and loads the latest records from Hostinger MySQL.

4. **Step 4: Update Admin Dashboard UI (`AdminDashboardPage.tsx`)**
   - Fix status indicator: Only display green when `connected === true`. If disconnected, display amber/red with specific reason and IP whitelist guidance.
   - Add "Database Settings & Backup" modal with:
     - Host, Port, User, Password, Database inputs.
     - "Test Connection" button with live feedback.
     - "Save Credentials" button.
     - "Pull from MySQL Now" button.
     - "Download Backup" & "Restore Backup" buttons.

5. **Step 5: Verify Compilation & Operational Integrity**
   - Run `compile_applet` and `lint_applet`.
   - Restart server and verify `/api/admin/hostinger-db-status` and `/api/admin/mysql-test` responses.

---

## 4. Verification & Acceptance Criteria

- [ ] **No Fake Connected State**: When MySQL connection is not live, badge clearly shows "Disconnected / Whitelist Required" with the exact IP address and instructions for Hostinger hPanel.
- [ ] **Persistent Settings**: Database settings entered via the Admin Panel persist across restarts in `config/db_credentials.json`.
- [ ] **Startup Hydration**: When the server restarts, it automatically loads products, categories, orders, and inquiries from Hostinger MySQL into the active database.
- [ ] **Disaster Recovery**: Admin can download a complete JSON backup at any time and re-import it with a single click.
- [ ] **Build Verification**: Clean compilation (`compile_applet`) and linting (`lint_applet`) with zero errors.
