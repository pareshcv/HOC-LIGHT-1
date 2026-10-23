export function auditDepartment(role: unknown): string {
  const key = String(role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  const departments: Record<string, string> = {
    MAIN_ADMIN: 'Administration', ADMIN: 'Administration', SUPER_ADMIN: 'Administration',
    SALES_REPRESENTATIVE: 'Sales', SALES_REP: 'Sales', SALES_HEAD: 'Sales',
    ACCOUNTING: 'Accounting', ACCOUNTING_TEAM: 'Accounting',
    FACTORY_MANAGER: 'Factory', PRODUCTION_TEAM: 'Production Line',
    STORE_KEEPER_WAREHOUSE: 'Store / Warehouse', CUSTOMER: 'Customer', SYSTEM: 'System'
  };
  return departments[key] || (key ? key.replace(/_/g, ' ') : 'Not recorded');
}

export function auditDateTime(now = new Date()) {
  const date = now.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' });
  const time = now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  return { date, time, timeZone: 'Asia/Kolkata', formattedDate: `${date} ${time} IST` };
}

/** Render the event instant in IST regardless of the viewer's device timezone. */
export function formatAuditTimestamp(timestamp?: string, legacyFormattedDate?: string): string {
  if (timestamp && /T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(timestamp) && Number.isFinite(Date.parse(timestamp))) {
    return auditDateTime(new Date(timestamp)).formattedDate;
  }
  // Old formatted values from the server were already stored in Indian time.
  if (legacyFormattedDate && /^\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}/.test(legacyFormattedDate)) {
    return `${legacyFormattedDate.replace(/\s+IST$/i, '')} IST`;
  }
  if (timestamp && /^\d{4}-\d{2}-\d{2}$/.test(timestamp)) {
    const [year, month, day] = timestamp.split('-');
    return `${day}/${month}/${year} · time not recorded (legacy)`;
  }
  return 'Date / time not recorded (legacy)';
}
