import path from 'path';

/** Reference-level access for existing /uploads and /data/uploads files. */
type OrderLike = Record<string, any>;
const fileName = (url: unknown): string | null => {
  if (typeof url !== 'string' || !url || url.startsWith('data:')) return null;
  try {
    const parsed = new URL(url, 'https://hoclight.in');
    if (!/^\/(?:data\/|api\/private-media\/)?uploads\//i.test(parsed.pathname)) return null;
    const name = path.posix.basename(decodeURIComponent(parsed.pathname));
    return name && name !== '.' && name !== '..' ? name : null;
  } catch { return null; }
};

const urls = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(urls);
  return [];
};

function refs(order: OrderLike): { name: string; customerAllowed: boolean; financial?: boolean }[] {
  const output: { name: string; customerAllowed: boolean; financial?: boolean }[] = [];
  const add = (value: unknown, customerAllowed = false, financial = false) => {
    for (const url of urls(value)) {
      const name = fileName(url);
      if (name) output.push({ name, customerAllowed, financial });
    }
  };
  // Staff-only financial files.
  add(order.invoicePdfUrl, false, true);
  add(order.piFileUrl, false, true);
  add(order.inquiryPiFileUrl, false, true);
  add(order.deliveryParts?.map((p: any) => p.invoicePdfUrl), false, true);
  for (const rev of (order.piRevisions || [])) add(rev.piFileUrl,
    Boolean(rev.isCurrentApproved && rev.visibleToCustomer === true), true);
  // Dispatch paperwork can be shown to the customer; internal floor photos cannot.
  add(order.biltyPhoto, true);
  add(order.biltyPhotoUrl, true);
  add(order.parcelPhotoUrl, true);
  add(order.parcelPhotoUrls, true);
  add(order.parcelLabelPhoto, true);
  add(order.packingPhotoUrl);
  add(order.packingPhotoUrls);
  add(order.materialIssuedPhoto);
  add(order.materialIssuedPhotos);
  add(order.materialPhotoUrls);
  add(order.qcPhotoUrl);
  add(order.qcPhotoUrls);
  add(order.productionPhotoUrl);
  add(order.factoryPhotos?.map((p: any) => p.photoUrl));
  add(order.deliveryProofUrl, true);
  return output;
}

/** Return null when this filename isn't registered as a private business file. */
export function privateMediaOwners(filename: string, db: any): Array<{ order: OrderLike; customerAllowed: boolean; financial?: boolean }> | null {
  const results: Array<{ order: OrderLike; customerAllowed: boolean; financial?: boolean }> = [];
  for (const order of db?.orders || []) {
    for (const ref of refs(order)) {
      if (ref.name === filename) results.push({ order, customerAllowed: ref.customerAllowed, financial: ref.financial });
    }
  }
  // Inquiry-stage estimate PI files precede conversion into a Factory Order.
  // They must not silently become public merely because no order exists yet.
  for (const inquiry of db?.enquiries || []) {
    for (const value of [inquiry.inquiryPiFileUrl, inquiry.estimatePiUrl, inquiry.piFileUrl]) {
      if (fileName(value) === filename) {
        results.push({ order: inquiry, customerAllowed: false, financial: true });
      }
    }
  }
  return results.length ? results : null;
}

export function canViewPrivateMedia(filename: string, db: any, session: any): boolean {
  const owners = privateMediaOwners(filename, db);
  if (!owners) return false;
  const role = String(session?.role || '').toUpperCase();
  if (['MAIN_ADMIN','ADMIN','ACCOUNTING','SALES_HEAD'].includes(role)) return true;
  if (['FACTORY_MANAGER','PRODUCTION_TEAM','STORE_KEEPER_WAREHOUSE'].includes(role)) return owners.every(o => !o.financial);
  if (role === 'SALES_REPRESENTATIVE') return owners.some(o => String(o.order.salesRepId || '') === String(session.userId));
  if (role === 'CUSTOMER') return owners.every(o =>
    o.customerAllowed && (!o.financial || db?.settings?.customerFinancialDataEnabled !== false) && String(o.order.customerId || '') === String(session.userId));
  return false;
}

export function privateMediaFilename(urlPath: string): string | null {
  let decoded: string;
  try { decoded = decodeURIComponent(urlPath); } catch { return null; }
  if (!/^\/[A-Za-z0-9_.-]+$/.test(decoded) || decoded.includes('..')) return null;
  const name = path.posix.basename(decoded);
  return name && name !== '.' && name !== '..' ? name : null;
}

/** Only persisted catalogue references are public; unknown uploads fail closed. */
export function isPublicMedia(filename: string, db: any): boolean {
  if (privateMediaOwners(filename, db)) return false;
  const contains = (value: any): boolean => typeof value === 'string'
    ? fileName(value) === filename
    : Array.isArray(value) ? value.some(contains)
    : value && typeof value === 'object' ? Object.values(value).some(contains) : false;
  const settings = db?.settings || {};
  return contains(db?.products || []) || contains(db?.categories || []) ||
    ['hocLogoUrl','lactoLogoUrl','brochureUrl','catalogPdfUrl','pwaAppIcon192Url','pwaAppIconUrl','pwaAppMaskableIconUrl','pwaAppleTouchIconUrl'].some(key => contains(settings[key]));
}
