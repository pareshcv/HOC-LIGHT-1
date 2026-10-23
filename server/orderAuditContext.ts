import { AsyncLocalStorage } from 'node:async_hooks';
import { auditDepartment } from '../src/utils/orderAuditUtils';

export interface OrderAuditIdentity {
  actorId: string;
  actorName: string;
  actorRole: string;
  actorDepartment: string;
}

export const orderAuditContext = new AsyncLocalStorage<OrderAuditIdentity>();

/** Resolve only from the authenticated session and server-owned directory. */
export function resolveOrderAuditIdentity(db: any, session: any): OrderAuditIdentity | undefined {
  const id = String(session?.userId || session?.id || '');
  if (!id) return undefined;
  const role = String(session.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  const actorRole = role === 'SALES_REP' ? 'SALES_REPRESENTATIVE' : role;
  let name: string | undefined;
  let department: string | undefined;
  if (actorRole === 'CUSTOMER') {
    const customer = (db.customers || []).find((c: any) => c.id === id);
    name = customer?.fullName || customer?.shopName;
  } else {
    const member = (db.members || []).find((m: any) => m.id === id || m.id === `member-${id}`);
    const rep = (db.salesReps || []).find((r: any) => String(r.id) === id.replace(/^member-/, '') || (member?.memberId && r.employeeId === member.memberId));
    name = member?.name || rep?.name;
    department = member?.department;
  }
  return { actorId: id, actorRole, actorName: String(name || session.name || `Staff ${id}`), actorDepartment: String(department || auditDepartment(actorRole)) };
}
