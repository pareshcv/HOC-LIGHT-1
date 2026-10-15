// Safe static regression checks; no external dependencies, credentials or network access.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.resolve(__dirname, '..');
const server = fs.readFileSync(path.join(root,'server.ts'),'utf8');
const crm = fs.readFileSync(path.join(root,'server','crmServer.ts'),'utf8');
const store = fs.readFileSync(path.join(root,'server','mysqlConfigStore.ts'),'utf8');
assert(server.includes('await initHostingerMySQLSync();'));
assert(!server.includes('setTimeout(() => {\n  initHostingerMySQLSync'));
assert(!crm.includes('saveDatabase(initialDb)'));
assert(!server.includes("saveToMySQL('hoc_app_db', currentDb)"));
assert(server.includes('snapshotWriteQueue.then'));
assert(server.includes("app.post('/api/admin/mysql-sync', requireAdminAuth"));
assert(server.includes('HOC_EXPECTED_MYSQL_DATABASE'));
assert(store.includes("user: '', password: '', database: ''"));
console.log('PASS: HOC persistence safety regression assertions');
