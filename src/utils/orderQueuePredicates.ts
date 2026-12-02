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
  const division = String(order?.factoryDivision || order?.division || '').trim();
  return !division || normalizeOrderStage(order?.factoryStage) === 'new_order';
}

export function isFactoryRunningQueueOrder(order: any): boolean {
  const division = String(order?.factoryDivision || order?.division || '').trim();
  const stage = normalizeOrderStage(order?.factoryStage);
  const status = normalizeOrderStage(order?.orderStatus || order?.status);
  return Boolean(division) && stage !== 'completed' && status !== 'completed' && status !== 'cancelled';
}

export function isFactoryCompletedQueueOrder(order: any): boolean {
  return normalizeOrderStage(order?.factoryStage) === 'completed' ||
    normalizeOrderStage(order?.orderStatus || order?.status) === 'completed';
}
