export function normalizeOrderStage(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

export function isProductionLineOrder(order: any): boolean {
  return String(order?.factoryDivision || '').trim().toUpperCase() === 'PRODUCTION_LINE' ||
    String(order?.orderSource || '').trim().toUpperCase() === 'PRODUCTION';
}

export function isDirectSkdOrder(order: any): boolean {
  return String(order?.factoryDivision || '').trim().toUpperCase() === 'RAW_MATERIAL' ||
    String(order?.orderSource || '').trim().toUpperCase() === 'DIRECT_SKD';
}
