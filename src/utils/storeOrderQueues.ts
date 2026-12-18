import { classifyFactoryOrderTab } from './crmOrderStatusUtils';

/** Store work can finish before the customer's production order is complete. */
export function isStoreOrderCompleted(order: any): boolean {
  if (classifyFactoryOrderTab(order) !== 'running') return true;
  const direct = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL';
  if (direct) return order.factoryStage === 'completed' || order.orderStatus === 'completed' || order.orderStatus === 'dispatched';
  return Boolean(order.materialAcceptedByFactory || order.storeCompleted ||
    ['STARTED', 'COMPLETED'].includes(order.productionStatus) ||
    ['in_production', 'qc_inspection', 'qc', 'packing', 'dispatch', 'completed'].includes(order.factoryStage) ||
    order.orderStatus === 'completed');
}
