/** Presentation only. Stage keys, filters and workflow values remain unchanged. */
const MOBILE_STAGE_LABELS: Record<string, string> = {
  'NEW ORDER': 'NEW', 'ORDER CONFIRMED': 'CONF', CONFIRMED: 'CONF',
  'MATERIAL / SKD': 'MAT / SKD', 'MATERIAL SKD': 'MAT / SKD',
  'MATERIAL REQUESTED': 'MAT REQST', 'MATERIAL ISSUED': 'MAT ISS',
  'MATERIAL ISSUED · PARTIAL': 'MAT ISS · PART',
  'IN PRODUCTION': 'PROD', PRODUCTION: 'PROD', 'QC INSPECTION': 'QC',
  PACKING: 'PACK', PACKED: 'PACKED', DISPATCHED: 'DISP', DISPATCH: 'DISP',
  ACCEPTED: 'ACCEPT', 'FACTORY ACCEPTED': 'ACCEPT', 'ACCEPTED BY SALES REP': 'ACCEPT',
  COMPLETED: 'DONE', CANCELLED: 'CANC',
  'BILLING PENDING': 'BILL PEND', 'BILLING CLEARED': 'BILL CLR'
};

export function getMobileOrderStageLabel(label: string): string {
  const key = label.trim().replace(/\s+/g, ' ').toUpperCase();
  if (key.startsWith('DISPATCHED · ')) {
    return key.replace('DISPATCHED', 'DISP').replace('ACCOUNTING CLEAR', 'ACC CLR')
      .replace('STOCK JV', 'JV').replace('BILLING', 'BILL').replace('PENDING', 'PEND');
  }
  return MOBILE_STAGE_LABELS[key] || label;
}
