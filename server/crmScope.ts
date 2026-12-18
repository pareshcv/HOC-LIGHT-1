/** Stable, server-owned identities only. Missing team assignments never grant access. */
export function salesScopeIds(db: any, actor: any): Set<string> {
  const id = String(actor?.userId || actor?.id || '');
  const ids = new Set<string>();
  if (!id) return ids;
  ids.add(id);
  // This prefix is the legacy member mirror of a sales representative ID.
  ids.add(id.replace(/^member-/, ''));
  ids.add(`member-${id.replace(/^member-/, '')}`);
  const member = (db.members || []).find((m: any) => m.id === id);
  for (const rep of db.salesReps || []) {
    if (ids.has(String(rep.id)) || (member?.memberId && rep.employeeId === member.memberId)) {
      ids.add(String(rep.id));
      ids.add(`member-${rep.id}`);
    }
  }
  if (String(actor?.role || '').toUpperCase() === 'SALES_HEAD') {
    const ownIds = new Set(ids);
    for (const rep of db.salesReps || []) {
      if (rep.salesHeadId && ownIds.has(String(rep.salesHeadId))) {
        ids.add(String(rep.id)); ids.add(`member-${rep.id}`);
      }
    }
  }
  return ids;
}

export function canAccessSalesRecord(db: any, actor: any, record: any, keys = ['userId', 'assignedSalesRepId']): boolean {
  const role = String(actor?.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (['MAIN_ADMIN', 'ADMIN'].includes(role)) return true;
  const ids = salesScopeIds(db, actor);
  return keys.some(key => record?.[key] && ids.has(String(record[key])));
}

/** Customer credential reveal is limited to administrators and the assigned sales team. */
export function canRevealCustomerCredential(db: any, actor: any, customer: any): boolean {
  const role = String(actor?.role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (['MAIN_ADMIN', 'ADMIN'].includes(role)) return true;
  if (!['SALES_REPRESENTATIVE', 'SALES_HEAD'].includes(role)) return false;

  const ids = salesScopeIds(db, actor);
  if (customer?.assignedSalesRepId && ids.has(String(customer.assignedSalesRepId))) return true;
  if (customer?.assignedSalesHeadId && ids.has(String(customer.assignedSalesHeadId))) return true;

  // Keep access working for older customer rows linked only by the Sales Rep mobile reference.
  const referenceDigits = String(customer?.referenceId || '').replace(/\D/g, '').slice(-10);
  if (referenceDigits.length !== 10) return false;
  return (db.salesReps || []).some((rep: any) => {
    const repDigits = String(rep?.mobile || '').replace(/\D/g, '').slice(-10);
    return ids.has(String(rep?.id || '')) && repDigits.length === 10 && repDigits === referenceDigits;
  });
}

export function publicCustomer(customer: any) {
  const { passwordHash, plainPassword, initialPassword, password, encryptedPassword, resetOtp, otp, resetToken, deliveryAddresses, ...safe } = customer;
  return safe;
}

export function sessionDisplayName(db: any, session: any): string {
  if (String(session.role).toUpperCase() === 'CUSTOMER') {
    const c = (db.customers || []).find((c: any) => c.id === session.userId || c.username === session.userId);
    return c?.shopName || c?.fullName || session.name || 'Customer';
  }
  const ids = salesScopeIds(db, { ...session, role: '' });
  const staff = (db.members || []).find((m: any) => ids.has(String(m.id))) || (db.salesReps || []).find((r: any) => ids.has(String(r.id)));
  return staff?.name || session.name || 'Staff';
}
