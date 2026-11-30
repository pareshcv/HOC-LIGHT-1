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
