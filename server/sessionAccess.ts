export const SESSION_MAX_AGE = 30 * 24 * 60 * 60 * 1000;
export const normalizeRole = (role: unknown) => String(role || '').toUpperCase();

/** A registered token also needs an existing, active account on every request. */
export function resolveActiveSession(token: string, sessions: Map<string, any>, db: any, now = Date.now()): any | null {
  const session = sessions.get(token);
  const age = now - Number(session?.createdAt);
  if (!session || !Number.isFinite(age) || age < 0 || age >= SESSION_MAX_AGE) return null;
  const role = normalizeRole(session.role);
  const id = String(session.userId || '');
  const members = db?.members || [];
  const member = members.find((m: any) => m.id === id || m.memberId === id || m.id === `member-${id}`);
  const rep = (db?.salesReps || []).find((r: any) => r.id === id || `member-${r.id}` === id);
  if (role === 'CUSTOMER') {
    const customer = (db?.customers || []).find((c: any) => c.id === id);
    return customer && customer.status !== 'inactive' ? session : null;
  }
  if (Number(db?.adminGlobalAccessLock?.until || 0) > now) return null;
  if (['MAIN_ADMIN', 'ADMIN'].includes(role)) {
    if (member && !['MAIN_ADMIN','ADMIN'].includes(normalizeRole(member.role))) return null;
    const admin = members.find((m: any) => m.role === 'MAIN_ADMIN' || m.memberId === 'admin');
    if (admin?.status === 'inactive') return null;
    return (admin || db?.admin) && ['member-admin-1', 'admin', 'admin-1', String(admin?.id || '')].includes(id) ? session : null;
  }
  if (['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(role)) {
    if (!member && !rep) return null;
    const linked = member || members.find((m: any) => m.id === `member-${rep?.id}` || m.id === rep?.id);
    if (linked?.status === 'inactive' || rep?.status === 'inactive') return null;
    if (linked && normalizeRole(linked.role) !== role) return null;
    if (!linked && role !== 'SALES_REPRESENTATIVE') return null;
    return session;
  }
  return member && member.status !== 'inactive' && normalizeRole(member.role) === role ? session : null;
}

export function requestSessionToken(req: any): string {
  const header = String(req.headers.authorization || '');
  return header.startsWith('Bearer ') ? header.slice(7).trim() : String(req.headers['x-auth-token'] || '').trim();
}
