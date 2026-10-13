# Implementation Plan: Fix Hostinger MySQL Data Reset Issue Across Redeployments

## 1. Problem Analysis & Goal Overview

### Root Causes of Data Reset on GitHub Redeployment
1. **Local Database Tracked in Git Repository**:
   - `data/hoc_database.json` was tracked in Git.
   - When code was pushed from AI Studio to GitHub, AI Studio's workspace database file was pushed to GitHub.
   - When Hostinger auto-deployed via Git Webhooks, `git pull` overwrote Hostinger's live `data/hoc_database.json` with the default file from GitHub.

2. **Stale In-Memory Database Cache in `crmServer.ts`**:
   - On server boot, `crmServer.ts` initialized its `inMemoryDb` variable synchronously at module import time (reading `data/hoc_database.json` before MySQL connected).
   - When Hostinger MySQL connected asynchronously a few milliseconds later, `crmServer.ts`'s stale `inMemoryDb` was not updated in RAM.
   - On subsequent Admin API requests, `crmServer.ts` saved its stale `inMemoryDb` back to MySQL, overwriting live MySQL data with repository defaults.

3. **Inverted Priority During Server Boot**:
   - The Express server started accepting requests before verifying and loading live data from Hostinger MySQL.

---

## 2. Architecture & Detailed Technical Blueprint

```
+-----------------------------------------------------------------------------------------+
|                                Hostinger Node.js Server Boot                            |
+--------------------------------------------+--------------------------------------------+
                                             |
                                             v
+-----------------------------------------------------------------------------------------+
|  Step 1: Connect to Hostinger MySQL Database (193.203.184.73:3306)                      |
|          - Check for existing data in hoc_kv_store & relational tables                  |
|          - If data exists in MySQL -> Hydrate in-memory state FIRST                      |
|          - If MySQL is empty -> Seed initial default data into MySQL                    |
+--------------------------------------------+--------------------------------------------+
                                             |
                                             v
+-----------------------------------------------------------------------------------------+
|  Step 2: Sync In-Memory CRM Database (crmServer.ts)                                     |
|          - Update crmServer's active inMemoryDb reference with hydrated MySQL state       |
|          - Ensure API routes use live MySQL state                                       |
+--------------------------------------------+--------------------------------------------+
                                             |
                                             v
+-----------------------------------------------------------------------------------------+
|  Step 3: Start Express HTTP Server                                                      |
|          - All admin edits write instantly to Hostinger MySQL + local backup file        |
|          - data/ directory excluded in .gitignore (Git pulls never touch DB)            |
+-----------------------------------------------------------------------------------------+
```

### Key Refactor Steps

1. **Git Exclusions (`.gitignore`)**:
   Add `data/` and `data/hoc_database.json` to `.gitignore` so local database files on live servers are never overwritten by Git pushes/pulls.

2. **Sequential Server Boot Sequence (`server.ts`)**:
   - Refactor `start()` so `initHostingerMySQLSync()` executes and finishes BEFORE `crmServer` routes are mounted and Express begins listening.
   - If MySQL has data, overwrite local disk cache and update `inMemoryDb` in `crmServer.ts`.

3. **Dynamic Memory Sync Hook (`crmServer.ts`)**:
   - Export `setInMemoryDb(newDb)` or `reloadDatabaseFromMySQL()` function in `crmServer.ts` so `server.ts` can update `crmServer`'s active memory reference whenever MySQL state is loaded or updated.

4. **Guarded MySQL Seeding**:
   - Ensure default initial data is seeded into Hostinger MySQL ONLY if Hostinger MySQL is completely empty.

---

## 3. Step-by-Step Implementation Sequence

1. **Step 1: Update `.gitignore`**
   - Add `data/` and `data/hoc_database.json` to `.gitignore`.

2. **Step 2: Add Dynamic Database Sync Hook in `server/crmServer.ts`**
   - Export `updateCrmInMemoryDb(newDb)` to allow `server.ts` to update `crmServer`'s active memory reference on boot.

3. **Step 3: Refactor Server Startup Order in `server.ts`**
   - Await `initHostingerMySQLSync()` during `start()` before binding Express HTTP listener.
   - Call `updateCrmInMemoryDb(hydratedDb)` immediately after MySQL hydration succeeds.

4. **Step 4: Test & Verify Compilation**
   - Execute `compile_applet` and `lint_applet` to ensure zero build/type errors.
   - Restart dev server and verify database endpoints.

---

## 4. Verification & Acceptance Criteria

- [ ] `.gitignore` contains `data/` and `data/hoc_database.json`.
- [ ] Server connects to Hostinger MySQL and hydrates memory state before accepting HTTP traffic.
- [ ] `crmServer.ts`'s in-memory state stays in sync with Hostinger MySQL.
- [ ] Pushing new code from AI Studio to GitHub does not reset live Hostinger MySQL database data.
- [ ] `compile_applet` and `lint_applet` pass with 0 errors.
