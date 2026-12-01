import type { Request, RequestHandler } from 'express';

export interface OrdersSqlMutationPreflightDependencies {
  getDatabase: () => any;
  isCutoverRequested: () => boolean;
  isCutoverEnabled: () => boolean;
  loadOrder: (id: string) => Promise<{ available: boolean; order: any | null }>;
  loadSideEffectRows?: (domain: 'stockGeneral' | 'stockJvRecords' | 'materialRequests') => Promise<any[] | null>;
}
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const NON_ORDER_SEGMENTS = new Set(['requests', 'universal-search', 'summary', 'counts', 'queue', 'history']);
function requestedOrderId(req: Request, db?: any): string | null {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) return null;
  const decision = req.path.match(/^\/orders\/requests\/([^/]+)\/decision\/?$/i);
  if (decision) {
    let decisionId: string;
    try { decisionId = decodeURIComponent(decision[1]); } catch { return null; }
    const request = (db?.orderRequests || []).find((row: any) => String(row?.id || '') === decisionId);
    const orderId = String(request?.masterOrderId || request?.orderId || '').trim();
    return orderId || null;
  }
  const match = req.path.match(/^\/(?:admin\/)?orders\/([^/]+)(?:\/|$)/i);
  if (!match) return null;
  let id = match[1];
  try { id = decodeURIComponent(id); } catch { return null; }
  return !id || NON_ORDER_SEGMENTS.has(id.toLowerCase()) ? null : id;
}
function belongsToOrder(row: any, order: any, requestedId: string): boolean {
  const ids = new Set([requestedId, String(order?.id || ''), String(order?.masterOrderId || '')].filter(Boolean));
  return ids.has(String(row?.orderId || '')) || ids.has(String(row?.masterOrderId || '')) || ids.has(String(row?.id || ''));
}
async function refreshSideEffects(db: any, order: any, id: string, loadRows: NonNullable<OrdersSqlMutationPreflightDependencies['loadSideEffectRows']>): Promise<boolean> {
  const domains = ['stockGeneral', 'stockJvRecords', 'materialRequests'] as const;
  const loaded = await Promise.all(domains.map(domain => loadRows(domain)));
  if (loaded.some(rows => !Array.isArray(rows))) return false;
  for (let index = 0; index < domains.length; index++) {
    const domain = domains[index];
    const existing = Array.isArray(db[domain]) ? db[domain] : [];
    const related = (loaded[index] as any[]).filter(row => belongsToOrder(row, order, id));
    db[domain] = [...existing.filter((row: any) => !belongsToOrder(row, order, id)), ...related];
  }
  return true;
}
export function createOrdersSqlMutationPreflight(dependencies: OrdersSqlMutationPreflightDependencies): RequestHandler {
  return (req, res, next) => {
    if (!MUTATING_METHODS.has(req.method.toUpperCase()) || !(req as any).user || !dependencies.isCutoverRequested()) return next();
    const db = dependencies.getDatabase();
    const id = requestedOrderId(req, db);
    if (!id) return next();
    void (async () => {
      if (!dependencies.isCutoverEnabled()) {
        res.status(503).json({ success: false, error: 'ORDER_SQL_READ_UNAVAILABLE', retryable: true, refreshPath: `/api/orders/${encodeURIComponent(id)}`, message: 'Orders SQL is not ready. Refresh the order and retry.' });
        return;
      }
      const result = await dependencies.loadOrder(id);
      if (!result?.available) {
        res.status(503).json({ success: false, error: 'ORDER_SQL_READ_UNAVAILABLE', retryable: true, refreshPath: `/api/orders/${encodeURIComponent(id)}`, message: 'Could not load the latest order from SQL. No change was applied.' });
        return;
      }
      if (!Array.isArray(db.orders)) db.orders = [];
      const authoritativeOrderIds = new Set([String(result.order?.id || ''), String(result.order?.masterOrderId || '')].filter(Boolean));
      const relatedOrder = (order: any) => String(order?.id || '') === id || String(order?.masterOrderId || '') === id ||
        authoritativeOrderIds.has(String(order?.id || '')) || authoritativeOrderIds.has(String(order?.masterOrderId || ''));
      if (!result.order) {
        db.orders = db.orders.filter((order: any) => !relatedOrder(order));
        return next();
      }
      db.orders = [...db.orders.filter((order: any) => !relatedOrder(order)), result.order];
      const needsSideEffectRefresh = /\/(?:production-stock-check|store-issue-material|production-accept-material|store-issue|material-request)(?:\/|$)/i.test(req.path);
      if (needsSideEffectRefresh && dependencies.loadSideEffectRows && !await refreshSideEffects(db, result.order, id, dependencies.loadSideEffectRows)) {
        res.status(503).json({ success: false, error: 'ORDER_SQL_READ_UNAVAILABLE', retryable: true, refreshPath: `/api/orders/${encodeURIComponent(String(result.order.id || id))}`, message: 'Could not load the latest order side effects from SQL. No change was applied.' });
        return;
      }
      return next();
    })().catch(error => {
      console.error('[Orders SQL Preflight] Could not refresh order before mutation:', error?.message || error);
      if (!res.headersSent) res.status(503).json({ success: false, error: 'ORDER_SQL_READ_UNAVAILABLE', retryable: true, refreshPath: `/api/orders/${encodeURIComponent(id)}`, message: 'Could not load the latest order from SQL. No change was applied.' });
    });
  };
}
