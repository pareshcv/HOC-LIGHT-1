# Hostinger MySQL Database Persistence Safeguard Plan

Fix the issue where live database changes (products, categories, user IDs, settings, orders) made in the live Admin Panel get overwritten by default seed data whenever a new update is pushed from AI Studio -> GitHub -> Hostinger.

## User Review & Confirmed Choices

> [!IMPORTANT]
> The user confirmed the following choices during interactive clarification:

- **Confirmed Choice 1**: Hostinger MySQL as Canonical Storage (Auto-restores live data on every redeploy).
- **Confirmed Choice 2**: Always Preserve Live Admin Changes (Code updates never overwrite products/users).

---

## 1. Root Cause & Architectural Strategy

### Identified Root Causes
1. **Git Repository Overwrite**: `data/hoc_database.json` was tracked in Git. Every `git push` from AI Studio pushed default seed data to GitHub, and every Hostinger `git pull` auto-deploy replaced the live database file on disk.
2. **Startup Race Condition**: `initHostingerMySQLSync()` was scheduled via `setTimeout(..., 200)` AFTER `getDatabase()` executed. Early server operations read default seed data and accidentally triggered `saveToMySQL()`, overwriting Hostinger MySQL with default seed data before hydration completed.
3. **Unprotected Uploads**: Uploaded product images in `data/uploads/` were vulnerable to Git resets.

### Architecture & System Data Flow

```
┌─────────────────────────────────────────────────────────┐
│              Hostinger MySQL Database                   │
│        (Canonical Store for Live Business Data)         │
└───────────────────────────┬─────────────────────────────┘
                            │
              1. Startup Hydration (Blocking)
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│                    Express Backend                      │
│   - Awaits MySQL Sync BEFORE serving API requests       │
│   - Ignores data/*.json & uploads in .gitignore         │
└───────────────────────────┬─────────────────────────────┘
                            │
               2. Real-Time Write-Through
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│             Admin Panel & Customer UI                   │
│   - Live changes persist across code updates            │
│   - Persistence Status & Emergency Backup in Admin      │
└───────────────────────────┴─────────────────────────────┘
```

---

## 2. Key Modifications & Implementation Plan

### Step 1: Git & File Protection (`.gitignore` & Directory Guard)
- Add `data/*.json`, `data/hoc_database.json`, `data/uploads/`, and `data/backups/` to `.gitignore`.
- Ensure Git pushes from AI Studio ONLY push code changes, NEVER overwriting live database or media assets on Hostinger.

### Step 2: Blocking Startup Hydration in `server.ts`
- Modify server initialization sequence in `server.ts`:
  - Make `initHostingerMySQLSync()` run synchronously/blocking before Express starts listening or setting up routers.
  - On boot, query Hostinger MySQL first:
    - If `hoc_app_db` exists in Hostinger MySQL with valid products/data, hydrate `data/hoc_database.json` directly from Hostinger MySQL BEFORE `getDatabase()` or `saveDatabase()` can be called.
    - If Hostinger MySQL is empty (first setup), seed Hostinger MySQL with default data once.
  - Add a hydration guard flag (`isHydrationComplete = true`) so `saveDatabase()` will refuse to overwrite Hostinger MySQL if startup hydration hasn't completed yet.

### Step 3: Admin Panel Database Status & Safeguards
- Update Admin Database Settings UI (`src/components/admin/DatabaseSettingsModal.tsx` or settings panel):
  - Display live Hostinger MySQL sync status, revision counter, and last hydrated timestamp.
  - Provide an "Emergency Restore from Hostinger MySQL" button.
  - Provide an "Export Full JSON Backup" button.

---

## 3. Verification & Testing Strategy

1. **Compilation & Syntax**: Run `compile_applet` and `lint_applet` (`tsc --noEmit`).
2. **Database Hydration Test**: Verify `initHostingerMySQLSync()` blocks startup until MySQL state is verified and hydrated.
3. **Git Protection Check**: Confirm `.gitignore` excludes `data/hoc_database.json` and `data/uploads/`.
4. **Live Endpoint Test**: Curl `/api/admin/hostinger-db-status` on port 3000 to verify 200 OK and live connection status.
