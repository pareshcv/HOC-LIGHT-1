import { fetchReadWithRetry } from './mobileReadRetry';

export interface AdminOrderApprovalCenterRequest {
  status?: unknown;
  createdAt?: string | number | Date;
}

export interface AdminOrderApprovalCenterGate {
  status?: unknown;
  requestedAt?: string | number | Date;
}

export interface AdminOrderApprovalCenterData<
  TOrder = unknown,
  TRequest extends AdminOrderApprovalCenterRequest = AdminOrderApprovalCenterRequest,
  TApproval extends AdminOrderApprovalCenterGate = AdminOrderApprovalCenterGate
> {
  orders: TOrder[];
  requests: TRequest[];
  approvals: TApproval[];
}

/**
 * The Admin approval screen is one workflow in Old, New and Gemini.
 * Keep its API read, response validation and queue ordering in one place so
 * a data-loading correction cannot silently land in only one view.
 */
export async function fetchAdminOrderApprovalCenter<
  TOrder = unknown,
  TRequest extends AdminOrderApprovalCenterRequest = AdminOrderApprovalCenterRequest,
  TApproval extends AdminOrderApprovalCenterGate = AdminOrderApprovalCenterGate
>(signal?: AbortSignal): Promise<AdminOrderApprovalCenterData<TOrder, TRequest, TApproval>> {
  const response = await fetchReadWithRetry('/api/admin/order-approval-center', signal ? { signal } : {});
  if (!response.ok) throw new Error('Order approval history could not be loaded.');

  const data = await response.json();
  if (!data || !Array.isArray(data.orders) || !Array.isArray(data.requests) || !Array.isArray(data.approvals)) {
    throw new Error('Invalid order approval history response.');
  }

  const pendingFirst = (left: { status?: unknown }, right: { status?: unknown }) =>
    Number(String(right.status || '').toUpperCase() === 'PENDING') -
    Number(String(left.status || '').toUpperCase() === 'PENDING');

  return {
    orders: data.orders as TOrder[],
    requests: [...data.requests].sort((left: TRequest, right: TRequest) =>
      pendingFirst(left, right) ||
      (Date.parse(String(left.createdAt || '')) || 0) - (Date.parse(String(right.createdAt || '')) || 0)),
    approvals: [...data.approvals].sort((left: TApproval, right: TApproval) =>
      pendingFirst(left, right) ||
      (Date.parse(String(left.requestedAt || '')) || 0) - (Date.parse(String(right.requestedAt || '')) || 0))
  };
}
