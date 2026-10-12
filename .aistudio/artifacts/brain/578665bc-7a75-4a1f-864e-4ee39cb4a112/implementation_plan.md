# Hostinger Business Unlimited Publishing & MySQL Database Architecture Plan

## 1. Environment & Database Configuration
- **Hosting Tier**: Hostinger Business Web Hosting (Rs 250/mo) with Node.js App Manager.
- **Database Engine**: Hostinger MySQL database created directly via Hostinger hPanel (**Databases -> Management**).
- **Environment Variables** (Configured in Hostinger Node.js App Manager):
  - `MYSQL_HOST`: Database host (typically `localhost` or `127.0.0.1` on Hostinger).
  - `MYSQL_USER`: Database username (e.g. `u123456789_dbname`).
  - `MYSQL_PASSWORD`: Hostinger MySQL database user password.
  - `MYSQL_DATABASE`: Hostinger MySQL database name (e.g. `u123456789_dbname`).
  - `MYSQL_PORT`: `3306`.
  - `NODE_ENV`: `production`.

---

## 2. Server & Backend Database Support (`server/mysqlAdapter.ts`)
- Added `mysql2` connection pool supporting Hostinger MySQL connection.
- Integrated `initMySQLPool()`, `saveToMySQL()`, and `loadFromMySQL()`.
- Implemented automatic database table initialization (`hoc_kv_store`) on application launch.
- Added `/api/admin/hostinger-db-status` diagnostic route to verify database connectivity from the web interface.

---

## 3. GitHub & Automatic Webhook Deployment Flow
1. **GitHub Repository**: Push application code to a GitHub repository (`main` branch).
2. **Hostinger Git Webhook Setup**:
   - Navigate to **Advanced -> Git** in Hostinger hPanel.
   - Connect the GitHub repository URL and branch.
   - Generate Hostinger Webhook URL and paste it into GitHub (**Settings -> Webhooks**).
3. **Automated Build Sequence**:
   - Hostinger pulls code on push to `main`.
   - Runs `npm install` and `npm run build`.
   - Output bundle `dist/server.cjs` is started by Node.js App Manager.

---

## 4. Verification Checklist
- Run `compile_applet` to verify zero TypeScript errors.
- Test `/api/admin/hostinger-db-status` endpoint.
- Verify fallback to local storage when `MYSQL_HOST` is omitted in dev mode.
