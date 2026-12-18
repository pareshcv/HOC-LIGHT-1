import { revisionBillingBlocked } from './orderQuantityRevision';
export function normalizeOrderStage(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

export function isProductionLineOrder(order: any): boolean {
  return String(order?.factoryDivision || order?.division || '').trim().toUpperCase() === 'PRODUCTION_LINE' ||
    ['PRODUCTION', 'PRODUCTION_LINE'].includes(String(order?.orderSource || '').trim().toUpperCase());
}

export function isDirectSkdOrder(order: any): boolean {
  return String(order?.factoryDivision || '').trim().toUpperCase() === 'RAW_MATERIAL' ||
    String(order?.orderSource || '').trim().toUpperCase() === 'DIRECT_SKD';
}


export function isFactoryNewQueueOrder(order: any): boolean {
  const hasDivision = Boolean(order?.factoryDivision || order?.division);
  return !hasDivision || normalizeOrderStage(order?.factoryStage) === 'new_order';
}

export function isFactoryRunningQueueOrder(order: any): boolean {
  const hasDivision = Boolean(order?.factoryDivision || order?.division);
  const stage = normalizeOrderStage(order?.factoryStage);
  const status = normalizeOrderStage(order?.orderStatus || order?.status);
  if (revisionBillingBlocked(order?.quantityRevision) || order?.quantityRevisionParts?.length) return hasDivision && status !== 'cancelled';
  return hasDivision && !order?.dispatchSubmittedAt && !order?.dispatchCompletedAt && stage !== 'completed' && status !== 'completed' && status !== 'cancelled';
}

export function isFactoryCompletedQueueOrder(order: any): boolean {
  if (revisionBillingBlocked(order?.quantityRevision) || order?.quantityRevisionParts?.length) return false;
  return Boolean(order?.dispatchSubmittedAt || order?.dispatchCompletedAt) ||
    normalizeOrderStage(order?.factoryStage) === 'completed' ||
    normalizeOrderStage(order?.orderStatus || order?.status) === 'completed';
}
