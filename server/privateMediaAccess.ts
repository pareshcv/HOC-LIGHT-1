import path from 'path';

/** Reference-level access for existing /uploads and /data/uploads files. */
type OrderLike = Record<string, any>;
const fileName = (url: unknown): string | null => {
  if (typeof url !== 'string' || !url || url.startsWith('data:')) return null;
  try {
    const parsed = new URL(url, 'https://hoclight.in');
    if (!/^\/(?:data\/)?uploads\//i.test(parsed.pathname)) return null;
    const name = path.posix.basename(decodeURIComponent(parsed.pathname));
    return name && name !== '.' && name !== '..' ? name : null;
  } catch { return null; }
};

const urls = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(urls);
  return [];
};

function refs(order: OrderLike): { name: string; customerAllowed: boolean }[] {
  const output: { name: string; customerAllowed: boolean }[] = [];
  const add = (value: unknown, customerAllowed = false) => {
    for (const url of urls(value)) {
      const name = fileName(url);
      if (name) output.push({ name, customerAllowed });
    }
  };
  // Staff-only financial files.
  add(order.invoicePdfUrl);
  add(order.piFileUrl);
  add(order.inquiryPiFileUrl);
  add(order.deliveryParts?.map((p: any) => p.invoicePdfUrl));
  for (const rev of (order.piRevisions || [])) add(rev.piFileUrl,
    Boolean(rev.isCurrentApproved && rev.visibleToCustomer === true));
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
export function privateMediaOwners(filename: string, db: any): Array<{ order: OrderLike; customerAllowed: boolean }> | null {
  const results: Array<{ order: OrderLike; customerAllowed: boolean }> = [];
  for (const order of db?.orders || []) {
    for (const ref of refs(order)) {
      if (ref.name === filename) results.push({ order, customerAllowed: ref.customerAllowed });
    }
  }
  // Inquiry-stage estimate PI files precede conversion into a Factory Order.
  // They must not silently become public merely because no order exists yet.
  for (const inquiry of db?.enquiries || []) {
    for (const value of [inquiry.inquiryPiFileUrl, inquiry.estimatePiUrl, inquiry.piFileUrl]) {
      if (fileName(value) === filename) {
        results.push({ order: inquiry, customerAllowed: false });
      }
    }
  }
  return results.length ? results : null;
}

export function canViewPrivateMedia(filename: string, db: any, session: any): boolean {
  const owners = privateMediaOwners(filename, db);
  if (!owners) return false;
  const role = String(session?.role || '').toUpperCase();
  if (['MAIN_ADMIN','ADMIN','ACCOUNTING','FACTORY_MANAGER','PRODUCTION_TEAM','STORE_KEEPER_WAREHOUSE','SALES_HEAD'].includes(role)) return true;
  if (role === 'SALES_REPRESENTATIVE') return owners.some(o => String(o.order.salesRepId || '') === String(session.userId));
  if (role === 'CUSTOMER') return owners.some(o =>
    o.customerAllowed && String(o.order.customerId || '') === String(session.userId));
  return false;
}

export function privateMediaFilename(urlPath: string): string | null {
  const name = path.posix.basename(urlPath);
  return name && name !== '.' && name !== '..' ? name : null;
}
