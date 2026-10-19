import type { Request, Response, NextFunction } from 'express';

const SALES = ['SALES_HEAD', 'SALES_REPRESENTATIVE'];
const OPS = ['FACTORY_MANAGER', 'PRODUCTION_TEAM', 'STORE_KEEPER_WAREHOUSE'];
const STAFF = [...SALES, ...OPS, 'ACCOUNTING'];
const rules: Array<[string, RegExp, string[]]> = [
  ['GET', /^\/auth\/validate-session$/, [...STAFF, 'CUSTOMER']],
  ['POST', /^\/auth\/logout$/, [...STAFF, 'CUSTOMER']],
  ['POST', /^\/auth\/customer\/(rep-contact|change-password)$/, ['CUSTOMER']],
  ['POST', /^\/auth\/sales-rep\/change-password$/, SALES],
  ['GET', /^\/notifications$/, [...STAFF, 'CUSTOMER']],
  ['POST', /^\/notifications\/[^/]+\/(read|acknowledge)$/, [...STAFF, 'CUSTOMER']],
  ['GET', /^\/sales-head\/dashboard$/, ['SALES_HEAD']],
  ['GET', /^\/rep\/[^/]+\/dashboard$/, SALES],
  ['GET', /^\/customers$/, [...SALES, 'ACCOUNTING', 'CUSTOMER']],
  ['POST', /^\/customers$/, SALES],
  ['PUT', /^\/customers\/[^/]+$/, [...SALES, 'CUSTOMER']],
  ['PUT', /^\/customers\/[^/]+\/(reassign|reassign-rep)$/, ['SALES_HEAD']],
  ['GET', /^\/crm\/enquiries$/, [...SALES, 'ACCOUNTING', 'CUSTOMER']],
  ['GET', /^\/crm\/inquiry-pis$/, [...SALES, 'ACCOUNTING']],
  ['GET', /^\/crm\/stats$/, ['SALES_HEAD']],
  ['GET', /^\/crm\/order-item-suggestions$/, STAFF],
  ['POST', /^\/crm\/order-item-suggestions$/, STAFF],
  ['POST', /^\/crm\/(enquiries|custom-order)$/, [...SALES, 'CUSTOMER']],
  ['POST', /^\/crm\/direct-factory-order$/, SALES],
  ['PUT', /^\/crm\/enquiries\/[^/]+(?:\/(reminder|status|items))?$/, SALES],
  ['POST', /^\/crm\/enquiries\/[^/]+\/(complete-reminder|pi-decision|convert-to-order)$/, SALES],
  ['POST', /^\/crm\/(inquiries|enquiries)\/[^/]+\/pi$/, ['ACCOUNTING']],
  ['PUT', /^\/crm\/(inquiries|enquiries)\/[^/]+\/(pi|inquiry-pi)$/, ['ACCOUNTING']],
  ['GET', /^\/orders(?:\/[^/]+)?$/, [...STAFF, 'CUSTOMER']],
  ['POST', /^\/orders$/, SALES],
  ['PUT', /^\/orders\/[^/]+(?:\/(status|edit-pre-factory))?$/, SALES],
  ['POST', /^\/orders\/[^/]+\/(won-decision|pi-decision|pi\/verify|edit-pre-factory)$/, SALES],
  ['GET', /^\/orders\/[^/]+\/pi\/share-data$/, SALES],
  ['POST', /^\/orders\/[^/]+\/(pi|billing)$/, ['ACCOUNTING']],
  ['PUT', /^\/orders\/[^/]+\/billing$/, ['ACCOUNTING']],
  ['POST', /^\/orders\/[^/]+\/(assign-responsible|route-division|factory-accept)$/, ['FACTORY_MANAGER']],
  ['POST', /^\/orders\/[^/]+\/confirm-delivery$/, [...SALES, 'FACTORY_MANAGER']],
  ['POST', /^\/orders\/[^/]+\/(factory-stage|hold|resume|request-approval)$/, STAFF],
  ['POST', /^\/orders\/[^/]+\/(production-stock-check|production-accept-material|production-complete|production-action|qc-verify|material-request)$/, ['PRODUCTION_TEAM', 'FACTORY_MANAGER']],
  ['POST', /^\/orders\/[^/]+\/(store-issue-material|store-issue|packing-done|dispatch-done)$/, ['STORE_KEEPER_WAREHOUSE', 'FACTORY_MANAGER']],
  ['POST', /^\/orders\/[^/]+\/requests$/, [...SALES, 'CUSTOMER']],
  ['GET', /^\/accounting\/stock-jv-history$/, ['ACCOUNTING']],
  ['POST', /^\/accounting\/stock-jv\/[^/]+\/post$/, ['ACCOUNTING']],
  ['GET', /^\/(material-requests|stock-general)$/, [...OPS, 'ACCOUNTING']],
  ['POST', /^\/material-requests\/[^/]+\/issue$/, ['STORE_KEEPER_WAREHOUSE', 'FACTORY_MANAGER']],
  ['POST', /^\/upload\/(factory-photo|document)$/, STAFF],
  ['POST', /^\/upload\/(pi-document|invoice-pdf)$/, ['ACCOUNTING']],
  ['PUT', /^\/admin\/orders\/[^/]+\/modify-items$/, SALES],
  ['GET', /^\/admin\/alerts$/, STAFF],
  ['POST', /^\/admin\/alerts\/[^/]+\/acknowledge$/, STAFF]
];

export function createCrmAccessPolicy(getDatabase: () => any) {
  return (req: Request, res: Response, next: NextFunction) => {
    const route = req.path.replace(/\/+$/, '') || '/';
    const method = req.method === 'HEAD' ? 'GET' : req.method;
    // Legacy recovery exposes the OTP in a client-visible WhatsApp link. It must
    // not be enabled until a server-side, verified-channel delivery exists.
    if (/^\/(?:otp\/|auth\/(?:admin\/(?:request-otp|verify-otp-reset)|customer\/(?:forgot-|verify-account|register)))/.test(route)) {
      return res.status(503).json({ error: 'Account recovery is temporarily unavailable. Contact your administrator.' });
    }
    if (method === 'POST' && /^\/auth\/(member-login|customer\/login|rep\/login|customer\/register)$/.test(route)) return next();
    if (method === 'GET' && (/^\/sales-reps(?:\/validate-ref\/[^/]+)?$/.test(route) || /^\/products\/compatibility-(rules|logic)$/.test(route))) return next();
    const user = (req as any).user;
    if (!user && method === 'POST' && route === '/crm/enquiries') {
      const allowed = ['productId','productModel','productName','selectedVariant','quantity','message','shareInstructions','orderInstructions','customerName','customerShopName','customerMobile','customerPhone','customerEmail','city'];
      req.body = Object.fromEntries(allowed.filter(k => ['string','number'].includes(typeof req.body?.[k])).map(k => [k, req.body[k]]));
      return next();
    }
    if (!user && route === '/auth/validate-session' && method === 'GET') return res.json({ valid: false, reason: 'login_required' });
    if (!user) return res.status(401).json({ error: 'Invalid Login Credentials' });
    const role = String(user.role).toUpperCase();
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.body && method !== 'GET') {
      req.body.editorName = user.name;
      req.body.editorRole = role === 'MAIN_ADMIN' || role === 'ADMIN' ? 'super_admin' : role === 'SALES_REPRESENTATIVE' ? 'sales_rep' : role.toLowerCase();
      if (route === '/auth/sales-rep/change-password') req.body.repId = user.userId;
    }
    if (['MAIN_ADMIN', 'ADMIN'].includes(role)) return next();
    if (!rules.some(([verb, pattern, roles]) => verb === method && pattern.test(route) && roles.includes(role))) return res.status(403).json({ error: 'Access denied' });
    if (role === 'CUSTOMER' && /^\/orders\/(master-tracking|archived|assignable-members|requests|universal-search)$/.test(route)) return res.status(403).json({ error: 'Access denied' });
    const db = getDatabase();
    const id = String(user.userId);
    const owns = (entity: any) => entity && (role === 'CUSTOMER' ? String(entity.customerId) === id : String(entity.salesRepId || entity.assignedSalesRepId) === id);
    if (role === 'CUSTOMER' || role === 'SALES_REPRESENTATIVE') {
      const orderMatch = route.match(/^\/(?:admin\/)?orders\/([^/]+)/);
      const inquiryMatch = route.match(/^\/crm\/(?:enquiries|inquiries)\/([^/]+)/);
      const customerMatch = route.match(/^\/customers\/([^/]+)/);
      if (orderMatch && !['requests', 'universal-search'].includes(orderMatch[1]) && !owns((db.orders || []).find((o: any) => o.id === orderMatch[1]))) return res.status(404).json({ error: 'Not found' });
      if (role === 'CUSTOMER' && orderMatch && ['requests', 'universal-search'].includes(orderMatch[1])) return res.status(403).json({ error: 'Access denied' });
      if (inquiryMatch && !owns((db.enquiries || []).find((o: any) => o.id === inquiryMatch[1]))) return res.status(403).json({ error: 'Access denied' });
      if (customerMatch) {
        const c = (db.customers || []).find((c: any) => c.id === customerMatch[1]);
        if (!c || (role === 'CUSTOMER' ? c.id !== id : String(c.assignedSalesRepId) !== id)) return res.status(403).json({ error: 'Access denied' });
      }
      const repMatch = route.match(/^\/rep\/([^/]+)\/dashboard$/);
      if (repMatch && role === 'SALES_REPRESENTATIVE' && repMatch[1] !== id) return res.status(403).json({ error: 'Access denied' });
      if (role === 'CUSTOMER' && req.body) req.body.customerId = id;
      if (role === 'SALES_REPRESENTATIVE' && method !== 'GET' && req.body) {
        const customer = req.body.customerId && (db.customers || []).find((c: any) => c.id === req.body.customerId);
        if (req.body.customerId && (!customer || String(customer.assignedSalesRepId) !== id)) return res.status(403).json({ error: 'Access denied' });
        req.body.salesRepId = id;
        req.body.assignedSalesRepId = id;
      }
    }
    return next();
  };
}
