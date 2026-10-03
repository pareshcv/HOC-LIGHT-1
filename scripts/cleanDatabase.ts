import fs from 'fs';
import path from 'path';

export function performDatabaseCleanup() {
  const rootDir = process.cwd();
  const dbPath = path.join(rootDir, 'data', 'hoc_database.json');
  const backupFilePath = path.join(rootDir, 'data', 'backups', 'hoc_database_backup_20260929_182827.json');

  if (!fs.existsSync(dbPath)) {
    throw new Error(`Database file not found at ${dbPath}`);
  }

  const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));

  console.log('--- Starting System Data Purge & Verification ---');
  console.log(`Pre-cleanup counts:`);
  console.log(`  - Customers: ${db.customers?.length || 0}`);
  console.log(`  - Orders: ${db.orders?.length || 0}`);
  console.log(`  - Enquiries: ${db.enquiries?.length || 0}`);
  console.log(`  - Notifications: ${db.notifications?.length || 0}`);
  console.log(`  - Audit Logs: ${db.auditLogs?.length || 0}`);

  // 1. Clean customers: Keep ONLY test_paresh1
  const preservedCustomer = db.customers?.find((c: any) => c.id === 'test_paresh1') || {
    id: 'test_paresh1',
    username: 'test_paresh1',
    fullName: 'Ramesh Patel',
    shopName: 'HOC Luminaire Gallery (Surat)',
    mobile: '9800010001',
    email: 'test_paresh1@hocclient.in',
    address: 'Shop 101, Millennium Textile Market, Ring Road',
    city: 'Surat',
    state: 'Gujarat',
    pincode: '395002',
    referenceId: '9978771770',
    assignedSalesRepId: 'rep-1',
    assignedSalesRepName: 'Paresh V (Head of Sales)',
    assignedSalesRepMobile: '9978771770',
    assignedSalesRepWhatsApp: '919978771770',
    status: 'active',
    isVerified: true,
    isTestAccount: true,
    createdAt: new Date().toISOString()
  };

  // Ensure test_paresh1 has all standard attributes
  preservedCustomer.fullName = preservedCustomer.fullName || 'Ramesh Patel';
  preservedCustomer.shopName = preservedCustomer.shopName || 'HOC Luminaire Gallery (Surat)';
  preservedCustomer.mobile = preservedCustomer.mobile || '9800010001';
  preservedCustomer.assignedSalesRepId = preservedCustomer.assignedSalesRepId || 'rep-1';
  preservedCustomer.assignedSalesRepName = preservedCustomer.assignedSalesRepName || 'Paresh V (Head of Sales)';
  preservedCustomer.assignedSalesRepMobile = preservedCustomer.assignedSalesRepMobile || '9978771770';
  preservedCustomer.assignedSalesRepWhatsApp = preservedCustomer.assignedSalesRepWhatsApp || '919978771770';
  preservedCustomer.referenceId = '9978771770';
  preservedCustomer.isTestAccount = true;
  preservedCustomer.status = 'active';
  preservedCustomer.isVerified = true;

  db.customers = [preservedCustomer];

  // 2. Clear all orders & requests completely
  db.orders = [];
  db.orderRequests = [];
  db.materialRequests = [];
  db.approvalRequests = [];
  db.orderCounters = { HOC: 0, ORD: 0 };

  // 3. Clear all inquiries/queries completely
  db.enquiries = [];

  // 4. Reset notifications, audit logs, and OTP logs
  db.notifications = [];
  db.auditLogs = [];
  db.otpLogs = [];

  // 5. Ensure products have proper division attributes
  if (Array.isArray(db.products)) {
    db.products.forEach((p: any) => {
      if (!p.division) p.division = 'both';
      if (p.hasFinishedLight === undefined) p.hasFinishedLight = true;
      if (p.hasSkdKit === undefined) p.hasSkdKit = true;
      if (p.hasHousingOnly === undefined) p.hasHousingOnly = true;
    });
  }

  // 6. Ensure settings stay minimal and point to disk files
  if (db.settings) {
    if (db.settings.hocLogoUrl && db.settings.hocLogoUrl.startsWith('data:image')) {
      db.settings.hocLogoUrl = '/uploads/hoc_logo_1790783266775.png';
    }
    if (db.settings.lactoLogoUrl && db.settings.lactoLogoUrl.startsWith('data:image')) {
      db.settings.lactoLogoUrl = '/uploads/lacto_logo_1790783266823.png';
    }
  }

  // Save atomically
  const tempPath = `${dbPath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, dbPath);
  console.log('✓ Successfully wrote pristine data/hoc_database.json');

  // 7. Sanitize backup archive if present
  if (fs.existsSync(backupFilePath)) {
    try {
      const backupDb = JSON.parse(fs.readFileSync(backupFilePath, 'utf8'));
      if (backupDb.settings) {
        if (backupDb.settings.hocLogoUrl && backupDb.settings.hocLogoUrl.startsWith('data:image')) {
          backupDb.settings.hocLogoUrl = '/uploads/hoc_logo_1790783266775.png';
        }
        if (backupDb.settings.lactoLogoUrl && backupDb.settings.lactoLogoUrl.startsWith('data:image')) {
          backupDb.settings.lactoLogoUrl = '/uploads/lacto_logo_1790783266823.png';
        }
      }
      backupDb.customers = [preservedCustomer];
      backupDb.orders = [];
      backupDb.enquiries = [];
      backupDb.notifications = [];
      backupDb.auditLogs = [];
      backupDb.otpLogs = [];

      fs.writeFileSync(backupFilePath, JSON.stringify(backupDb, null, 2), 'utf8');
      const backupStat = fs.statSync(backupFilePath);
      console.log(`✓ Sanitized backup archive ${backupFilePath} to ${backupStat.size} bytes`);
    } catch (e: any) {
      console.warn('Could not sanitize backup archive:', e.message);
    }
  }

  console.log(`\nPost-cleanup counts:`);
  console.log(`  - Customers: ${db.customers.length} (Only test_paresh1 remaining)`);
  console.log(`  - Orders: ${db.orders.length}`);
  console.log(`  - Enquiries: ${db.enquiries.length}`);
  console.log(`  - Notifications: ${db.notifications.length}`);
  console.log(`  - Audit Logs: ${db.auditLogs.length}`);
  console.log(`  - Settings Size: ${Buffer.byteLength(JSON.stringify(db.settings), 'utf8')} bytes`);
  console.log('--- System Cleanup Complete ---');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  performDatabaseCleanup();
}
