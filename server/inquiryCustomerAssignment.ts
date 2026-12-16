/** Resolve an explicit reassignment before mutating the inquiry. */
export function resolveInquiryCustomerAssignment(inquiry: any, requestedId: unknown, customers: any[], actor: any, reps: any[] = []) {
  if (requestedId === undefined || String(requestedId) === String(inquiry.customerId || '')) return { patch: {} };
  if (inquiry.wonOrderId || inquiry.convertedOrderId || inquiry.status === 'converted') {
    return { error: 'Converted inquiries cannot be reassigned.', status: 409 };
  }
  const customer = (customers || []).find(row => String(row.id) === String(requestedId || ''));
  if (!customer) return { error: 'Select an existing customer.', status: 400 };
  const role = String(actor?.role || '').toUpperCase().replace(/[\s-]+/g, '_');
  if (!['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'SALES_HEAD', 'SALES_REPRESENTATIVE'].includes(role)) {
    return { error: 'You cannot change the inquiry party.', status: 403 };
  }
  const digits = (value: unknown) => String(value || '').replace(/\D/g, '').slice(-10);
  const actorIds = [actor?.userId, actor?.id, actor?.memberId, actor?.identifier].filter(Boolean).map(String);
  const actorMobile = digits(actor?.mobile || actor?.identifier);
  const actorRep = reps.find(rep => [rep.id, rep.employeeId, rep.memberId].some(id => id && actorIds.includes(String(id))) ||
    (actorMobile.length === 10 && digits(rep.mobile) === actorMobile));
  const allowedIds = [...actorIds, ...(actorRep ? [String(actorRep.id)] : [])];
  if (role === 'SALES_REPRESENTATIVE' && !allowedIds.includes(String(customer.assignedSalesRepId || '')) &&
    !(actorMobile.length === 10 && [customer.assignedSalesRepMobile, customer.referenceId].some(value => digits(value) === actorMobile))) {
    return { error: 'This customer is outside your assigned directory.', status: 403 };
  }
  const patch: Record<string, unknown> = {
    customerId: customer.id, customerName: customer.fullName || customer.shopName || '',
    customerShopName: customer.shopName || customer.fullName || '',
    customerMobile: customer.mobile || '', customerPhone: customer.mobile || '',
    customerEmail: customer.email || '', city: customer.city || ''
  };
  const assignedRep = reps.find(rep => String(rep.id) === String(customer.assignedSalesRepId || ''));
  if (assignedRep) Object.assign(patch, {
    salesRepId: assignedRep.id, salesRepName: assignedRep.name || '',
    salesRepMobile: assignedRep.mobile || '', salesRepWhatsApp: assignedRep.whatsappNumber || '',
    referenceId: assignedRep.mobile || ''
  });
  // Clear legacy display aliases so the previous party cannot reappear in another view.
  for (const key of ['shopName', 'companyName']) if (key in inquiry) patch[key] = patch.customerShopName;
  if ('phone' in inquiry) patch.phone = patch.customerMobile;
  return { patch };
}
