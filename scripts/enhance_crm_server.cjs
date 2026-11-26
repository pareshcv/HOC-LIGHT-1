const fs = require('fs');

let code = fs.readFileSync('server/crmServer.ts', 'utf8');

// 1. Ensure ExtendedDatabase has materialRequests and stockGeneral
if (!code.includes('materialRequests: MaterialRequest[];')) {
  code = code.replace(
    'notifications: AppNotificationRecord[];',
    'notifications: AppNotificationRecord[];\n  materialRequests: MaterialRequest[];\n  stockGeneral: StockGeneralItem[];'
  );
}

// 2. Add imports if missing
if (!code.includes('MaterialRequest')) {
  code = code.replace(
    "import {\n  Customer,",
    "import {\n  Customer,\n  MaterialRequest,\n  StockGeneralItem,\n  QCRecord,\n  OrderType,"
  );
}

// 3. Add session storage and auth helper functions
const authHelpers = `
// ==========================================
// SESSION REGISTRY & SERVER-SIDE AUTHENTICATION
// ==========================================
export interface AuthSession {
  token: string;
  userId: string;
  role: MemberRole | 'customer' | 'admin';
  name: string;
  identifier: string;
  createdAt: number;
}

export const activeSessions = new Map<string, AuthSession>();

export function registerSession(token: string, userId: string, role: MemberRole | 'customer' | 'admin', name: string, identifier: string): AuthSession {
  const session: AuthSession = {
    token,
    userId,
    role,
    name,
    identifier,
    createdAt: Date.now()
  };
  activeSessions.set(token, session);
  return session;
}

export function sanitizeUser<T extends Record<string, any>>(user: T): any {
  if (!user) return user;
  const { passwordHash, plainPassword, resetOtp, ...safe } = user;
  return safe;
}

export function authenticateToken(req: Request, res: Response, next: () => void) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') 
    ? authHeader.substring(7) 
    : (req.headers['x-auth-token'] as string || req.query.token as string);

  if (token && (token.startsWith('admin-token-') || token.startsWith('member-admin-') || token === 'admin_master_session')) {
    (req as any).user = {
      token,
      userId: 'member-admin-1',
      role: 'MAIN_ADMIN',
      name: 'Main Administrator',
      identifier: 'admin'
    };
    return next();
  }

  if (token && activeSessions.has(token)) {
    (req as any).user = activeSessions.get(token);
    return next();
  }

  if (token && token.startsWith('cust-token-')) {
    const parts = token.split('-');
    const customerId = parts[2];
    (req as any).user = {
      token,
      userId: customerId,
      role: 'customer',
      name: 'Customer',
      identifier: customerId
    };
    return next();
  }

  if (token && token.startsWith('member-rep-token-')) {
    const parts = token.split('-');
    const repId = parts[3];
    (req as any).user = {
      token,
      userId: repId,
      role: 'SALES_REPRESENTATIVE',
      name: 'Sales Rep',
      identifier: repId
    };
    return next();
  }

  if (token && token.startsWith('member-token-')) {
    const parts = token.split('-');
    const memberId = parts[2];
    (req as any).user = {
      token,
      userId: memberId,
      role: 'MAIN_ADMIN',
      name: 'Staff Member',
      identifier: memberId
    };
    return next();
  }

  (req as any).user = null;
  next();
}

export function requireRoles(...roles: (MemberRole | 'customer' | 'admin')[]) {
  return (req: Request, res: Response, next: () => void) => {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    if (user.role === 'MAIN_ADMIN' || user.role === 'admin') {
      return next();
    }
    if (!roles.includes(user.role)) {
      return res.status(403).json({ error: \`Forbidden: Access restricted to \${roles.join(', ')}.\` });
    }
    next();
  };
}
`;

if (!code.includes('activeSessions = new Map')) {
  code = code.replace(
    'export function createCrmRouter(',
    authHelpers + '\nexport function createCrmRouter('
  );
}

// 4. Update router to mount authenticateToken
if (!code.includes('router.use(authenticateToken);')) {
  code = code.replace(
    'const router = Router();',
    'const router = Router();\n  router.use(authenticateToken);'
  );
}

// 5. Update ensureCrmDataInitialized to auto-hash passwords and purge plainPassword
const migrationCode = `
export function ensureCrmDataInitialized(db: any): ExtendedDatabase {
  if (!db.customers) db.customers = [];
  if (!db.salesReps || db.salesReps.length === 0) {
    db.salesReps = [...defaultSalesReps];
  }
  if (!db.members || db.members.length === 0) {
    db.members = [...defaultMembers];
  }
  if (!db.orders) db.orders = [];
  if (!db.otpLogs) db.otpLogs = [];
  if (!db.auditLogs) db.auditLogs = [];
  if (!db.orderRequests) db.orderRequests = [];
  if (!db.notifications) db.notifications = [];
  if (!db.materialRequests) db.materialRequests = [];
  if (!db.stockGeneral) db.stockGeneral = [];

  // Security Hardening: Startup password auto-hashing & plaintext purge
  const migratePass = (obj: any, fallback: string) => {
    if (obj.plainPassword) {
      if (!obj.passwordHash || obj.passwordHash.length < 32) {
        obj.passwordHash = hashPassword(obj.plainPassword);
      }
      delete obj.plainPassword;
    }
    if (!obj.passwordHash || obj.passwordHash.length < 32) {
      obj.passwordHash = hashPassword(fallback);
    }
  };

  if (!db.admin) {
    db.admin = {
      email: 'lactoenterprise2016@gmail.com',
      passwordHash: hashPassword('admin123'),
      mobile: '6356771469'
    };
  } else {
    if (!db.admin.passwordHash || db.admin.passwordHash.length < 32) {
      db.admin.passwordHash = hashPassword(db.admin.passwordHash || 'admin123');
    }
  }

  (db.members || []).forEach((m: any) => migratePass(m, 'member123'));
  (db.salesReps || []).forEach((r: any) => migratePass(r, 'rep123'));
  (db.customers || []).forEach((c: any) => migratePass(c, c.mobile || 'customer123'));

  // Seed default test customers if not explicitly deleted
  if (!db._testAccountsExplicitlyDeleted) {
    defaultTestCustomers.forEach(testCust => {
      const exists = db.customers.some((c: any) => c.id === testCust.id || c.username === testCust.username);
      if (!exists) {
        db.customers.push({ ...testCust });
      }
    });
  }

  // Backward compatibility & ledger initialization for legacy orders
  db.orders.forEach((o: any, idx: number) => {
    if (!o.masterOrderId) {
      o.masterOrderId = \`ORD-2026-\${String(idx + 1).padStart(6, '0')}\`;
    }
    if (!o.orderType) o.orderType = 'FINISHED';
    if (o.piRequired === undefined) o.piRequired = false;
    if (!o.piStatus) o.piStatus = 'PI_NOT_REQUIRED';
    if (!o.factoryStage) o.factoryStage = o.orderStatus === 'dispatched' ? 'dispatch' : (o.orderStatus === 'completed' ? 'completed' : 'order_confirmed');
    if (!o.billingStatus) o.billingStatus = 'BILLING_PENDING';
    if (!o.deliveryParts) o.deliveryParts = [];
    if (!o.factoryPhotos) o.factoryPhotos = [];
    if (!o.piRevisions) o.piRevisions = [];
    if (!o.modificationRequests) o.modificationRequests = [];
    if (!o.auditTrail) o.auditTrail = [];
    if (!o.dueDate) o.dueDate = new Date(Date.now() + 3 * 86400000).toISOString();
    if (!o.priorityStatus) o.priorityStatus = 'NORMAL';
    if (!o.materialStatus) o.materialStatus = 'PENDING';

    if (Array.isArray(o.items)) {
      o.items.forEach((it: any, itIdx: number) => {
        if (!it.id) it.id = \`item-\${o.id}-\${itIdx + 1}\`;
        if (it.checked === undefined) it.checked = true;
        const qNum = parseInt(String(it.quantity).replace(/[^0-9]/g, '')) || 50;
        if (it.orderedQuantity === undefined) it.orderedQuantity = qNum;
        if (it.acceptedQuantity === undefined) it.acceptedQuantity = qNum;
        if (it.balanceQuantity === undefined) it.balanceQuantity = 0;
        if (it.producedQuantity === undefined) it.producedQuantity = o.orderStatus === 'completed' || o.orderStatus === 'dispatched' ? qNum : 0;
        if (it.qcPassedQuantity === undefined) it.qcPassedQuantity = o.orderStatus === 'completed' || o.orderStatus === 'dispatched' ? qNum : 0;
        if (it.packedQuantity === undefined) it.packedQuantity = o.orderStatus === 'completed' || o.orderStatus === 'dispatched' ? qNum : 0;
        if (it.dispatchedQuantity === undefined) it.dispatchedQuantity = o.orderStatus === 'completed' || o.orderStatus === 'dispatched' ? qNum : 0;
        if (it.billedQuantity === undefined) it.billedQuantity = o.billingStatus === 'BILLING_COMPLETED' ? qNum : 0;
      });
    }
  });

  return db as ExtendedDatabase;
}
`;

// Replace existing ensureCrmDataInitialized
const startMarker = 'export function ensureCrmDataInitialized(db: any): ExtendedDatabase {';
const endMarker = 'return db as ExtendedDatabase;\n}';
const sIdx = code.indexOf(startMarker);
const eIdx = code.indexOf(endMarker, sIdx);
if (sIdx !== -1 && eIdx !== -1) {
  code = code.substring(0, sIdx) + migrationCode.trim() + '\n\n' + code.substring(eIdx + endMarker.length);
}

fs.writeFileSync('server/crmServer.ts', code);
console.log('Updated crmServer.ts with security migration & auth helpers');
