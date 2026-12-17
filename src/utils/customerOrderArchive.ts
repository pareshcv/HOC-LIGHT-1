import { revisionBillingBlocked } from './orderQuantityRevision';
import { isOrderCancelled, isOrderRejected } from './universalOrderItemUtils';

/** Store work can be complete while the customer order is still in production. */
export function isCustomerOrderArchive(order: any): boolean {
  const status = String(order?.orderStatus || order?.status || '').trim().toLowerCase();
  const stage = String(order?.factoryStage || '').trim().toLowerCase();
  if (isOrderCancelled(order) || isOrderRejected(order) || ['cancelled', 'canceled', 'rejected'].includes(status)) return true;
  if (revisionBillingBlocked(order?.quantityRevision) || order?.quantityRevisionParts?.length) return false;
  if (['new_order', 'order_confirmed', 'material_skd', 'material_requested', 'material_issued',
    'in_production', 'qc', 'qc_inspection', 'packing', 'packed', 'parcel_packed'].includes(stage)) return false;
  return stage === 'completed' || status === 'completed' ||
    Boolean(order?.dispatchSubmittedAt || order?.dispatchCompletedAt) ||
    (stage === 'dispatched' && status === 'dispatched');
}
