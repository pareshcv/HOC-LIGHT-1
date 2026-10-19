# Source/File Index — Configuration, Deployment, PWA and Documentation

Baseline: `583d553475cc779cf9cc72d0f907429288316e4e`. No environment values or secrets are recopied here.

## `.env.example` (29 lines)

**Named operations:** No named functions identified.

**Document headings:** ================================================================= • HOC LIGHTING SOLUTION - HOSTINGER PRODUCTION ENVIRONMENT CONFIG • Place this in your .env file or enter these key-value pairs in: • Hostinger hPanel -> Advanced / Environment Variables • ================================================================= • 1. Server & Node Execution Settings • 2. Hostinger MySQL Database Configuration • Primary MySQL Variable Names • Alternative DB Alias Variable Names (Supported for compatibility) • 3. Development / Build Flags

## `.gitignore` (21 lines)

**Named operations:** No named functions identified.

**Document headings:** Dependencies and build output • Environment and credentials • Production CMS data • Other runtime-generated files

## `HOSTINGER_DEPLOYMENT_GUIDE.md` (87 lines)

**Named operations:** No named functions identified.

**Document headings:** Complete Hostinger Deployment & Database Connection Guide • Step 1: Create MySQL Database in Hostinger hPanel • Step 2: Push Code to GitHub Repository • Step 3: Setup Node.js App in Hostinger hPanel • Step 4: Configure Automatic Deployment via Hostinger Git Webhook • Step 5: Build Command & First Run on Hostinger • Summary of Backend Auto-Configuration

## `docs/MYSQL_DATABASE_ARCHITECTURE.md` (352 lines)

**Named operations:** No named functions identified.

**Document headings:** Technical Architecture Document: MySQL Database Integration & Synchronous State Persistence • 1. System Overview & Connection Architecture • 1.1 Hostinger MySQL Connection Specification • 1.2 Environment Variables Configuration • Hostinger MySQL Database Credentials • 2. Entity-Relationship (ER) Diagram • 3. DDL Table Schemas (SQL) • 4. API Endpoint Architecture & Synchronous Flow • 4.1 Product Catalog Endpoints • 4.2 Member & Credential Management Endpoints • 4.3 Order & Procurement RFQ Flow • 5. Schema Migration & Zero-Downtime Startup Strategy • 6. Admin Action Audit Logging • 7. Hostinger Deployment Verification Checklist

## `app.js` (25 lines)

**Named operations:** No named functions identified.

**Document headings:** N/A

## `index.js` (25 lines)

**Named operations:** No named functions identified.

**Document headings:** N/A

## `index.html` (54 lines)

**Named operations:** No named functions identified.

**Document headings:** N/A

## `metadata.json` (7 lines)

**Named operations:** No named functions identified.

**Document headings:** N/A

## `package.json` (53 lines)

**Named operations:** No named functions identified.

**Document headings:** N/A

## `public/manifest.json` (37 lines)

**Named operations:** No named functions identified.

**Document headings:** N/A

## `public/sw.js` (91 lines)

**Named operations:** No named functions identified.

**Document headings:** N/A

## `src/pages/admin/AdminQuickControls.css` (28 lines)

**Named operations:** No named functions identified.

**Document headings:** N/A

## `tsconfig.json` (30 lines)

**Named operations:** No named functions identified.

**Document headings:** N/A

## `vite.config.ts` (38 lines)

**Named operations:** No named functions identified.

**Document headings:** N/A

## Security/deployment hygiene

Do not include real secrets, customer data, persisted sessions, or live MySQL export data in Git. Verify Postinstall/Hostinger Node runtime, app startup path and current build before deployment. `data/sessions.json` is intentionally not inspected or reproduced here because it may carry session material.

## `public/assets/aistudio/.gitignore` (asset build metadata)

**Named operations:** None (ignore pattern configuration).

**Document headings:** N/A
