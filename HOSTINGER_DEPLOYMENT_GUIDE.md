# Complete Hostinger Deployment & Database Connection Guide
**Plan:** Hostinger Business Unlimited (Rs 250/mo)  
**Database:** Hostinger MySQL Database (hPanel)  
**Deployment:** GitHub Webhook / Node.js App Manager  

---

## Step 1: Create MySQL Database in Hostinger hPanel
1. Log in to **Hostinger hPanel** (`hpanel.hostinger.com`).
2. Go to **Databases** -> **Management**.
3. Fill in the new database creation form:
   - **MySQL Database Name**: e.g., `u123456789_lacto_db`
   - **MySQL Username**: e.g., `u123456789_lacto_user`
   - **Password**: Enter a secure password and save it safely.
4. Click **Create**. Note down the **Database Name**, **Username**, and **Host** (usually `localhost` or `127.0.0.1`).

---

## Step 2: Push Code to GitHub Repository
1. Initialize Git in your project folder if not already done:
   ```bash
   git init
   git add .
   git commit -m "Prepare for Hostinger deployment with MySQL support"
   ```
2. Create a repository on GitHub (e.g., `lacto-enterprise-app`).
3. Link and push your repository:
   ```bash
   git remote add origin https://github.com/YOUR_GITHUB_USERNAME/YOUR_REPO_NAME.git
   git branch -M main
   git push -u origin main
   ```

---

## Step 3: Setup Node.js App in Hostinger hPanel
1. In hPanel, go to **Websites** -> Select your website.
2. In the left navigation bar, click on **Advanced** or **Web Applications** -> **Node.js**.
3. Click **Create Application**:
   - **Node.js Version**: Select `18.x` or `20.x`.
   - **Application Mode**: Select `Production`.
   - **Application Root**: `public_html` (or your domain folder).
   - **Application URL**: `https://your-domain.com`.
   - **Application Startup File**: `dist/server.cjs`
4. In **Environment Variables**, add the following key-value pairs:
   - `MYSQL_HOST` = `localhost`
   - `MYSQL_USER` = `u123456789_lacto_user`
   - `MYSQL_PASSWORD` = `YourDatabasePassword123!`
   - `MYSQL_DATABASE` = `u123456789_lacto_db`
   - `MYSQL_PORT` = `3306`
   - `NODE_ENV` = `production`
   - `PORT` = `3000`
5. Click **Save Environment Variables**.

---

## Step 4: Configure Automatic Deployment via Hostinger Git Webhook
1. In hPanel, go to **Advanced** -> **Git**.
2. Click **Create Repository**:
   - **Repository URL**: `https://github.com/YOUR_GITHUB_USERNAME/YOUR_REPO_NAME.git`
   - **Branch**: `main`
3. Click **Create**.
4. Once created, click **Auto Deployment** (or **Webhook**) next to your repository details.
5. Copy the generated **Webhook URL** from Hostinger.
6. Open your repository on **GitHub** -> **Settings** -> **Webhooks** -> **Add Webhook**.
   - **Payload URL**: Paste the Hostinger Webhook URL.
   - **Content type**: `application/json`.
   - **Which events would you like to trigger this webhook?**: Just the `push` event.
7. Click **Add webhook**.

---

## Step 5: Build Command & First Run on Hostinger
1. In Hostinger Node.js App Manager or SSH terminal:
   ```bash
   npm install
   npm run build
   ```
2. Click **Restart Application** in Hostinger Node.js App Manager.
3. Access `https://your-domain.com/api/admin/hostinger-db-status` in your browser to verify that the Hostinger MySQL database connection is active!

---

## Summary of Backend Auto-Configuration
- The backend automatically creates the required MySQL table (`hoc_kv_store`) upon first startup.
- All product catalog data, categories, settings, sales representative orders, and factory pipeline statuses will automatically persist in Hostinger MySQL!
