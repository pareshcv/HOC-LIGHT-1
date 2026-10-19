/**
 * F14 same-origin upload access policy. No client-provided order/customer ID
 * can grant access; all associations come from persisted records.
 *
 * IMPORTANT: This protects files served by HOC's local Express static routes.
 * Files already publicly accessible at external R2/CDN origins also require
 * a bucket-level private-object migration and cannot be revoked here.
 */
type MediaActor = { userId: string; role: string } | null;

function matchesReference(ref: unknown, filename: string): boolean {
  if (typeof ref !== 'string' || !filename || ref.startsWith('data:')) return false;
  try {
    const pathname = new URL(ref, 'https://hoc.invalid').pathname;
    const decoded = decodeURIComponent(pathname);
    return decoded.split('/').pop() === filename;
  } catch { return false; }
}

export function isPublicCatalogueUpload(filename: string, db: any): boolean {
  if (!filename || filename.includes('/') || filename.includes('\\')) return false;
  const productRefs = (db?.products || []).some((p: any) =>
    [p.mainImage, p.image, p.thumbnail, p.thumbnailUrl, ...(Array.isArray(p.images) ? p.images : [])]
      .some(ref => matchesReference(ref, filename)));
  if (productRefs) return true;
  const categoryRefs = (db?.categories || []).some((c: any) =>
    [c.image, c.imageUrl, c.bannerImage, c.iconUrl].some(ref => matchesReference(ref, filename)));
  if (categoryRefs) return true;
  const settings = db?.settings || {};
  return Object.entries(settings).some(([name, value]) =>
    /^(logo|logoUrl|favicon|faviconUrl|brochure|brochureUrl|heroImage|heroImageUrl|websiteLogo|headerLogo|footerLogo|brandLogo)$/i.test(name) &&
    matchesReference(value, filename));
}

function orderMediaRefs(order: any): { ref: unknown; type: 'PI' | 'INVOICE' | 'PHOTO'; visiblePi?: boolean }[] {
  const refs: { ref: unknown; type: 'PI' | 'INVOICE' | 'PHOTO'; visiblePi?: boolean }[] = [
    { ref: order.piFileUrl, type: 'PI' },
    { ref: order.invoicePdfUrl, type: 'INVOICE' },
    { ref: order.inquiryPiFileUrl, type: 'PI' }
  ];
  for (const rev of order.piRevisions || []) {
    refs.push({ ref: rev.piFileUrl, type: 'PI',
      visiblePi: Boolean(rev.isCurrentApproved && rev.visibleToCustomer === true) });
  }
  for (const dp of order.deliveryParts || []) refs.push({ ref: dp.invoicePdfUrl, type: 'INVOICE' });
  for (const photo of order.factoryPhotos || []) refs.push({ ref: photo.photoUrl || photo.url, type: 'PHOTO' });
  for (const field of ['materialIssuedPhoto','packingPhotoUrl','parcelPhotoUrl','biltyPhotoUrl',
    'materialPhotoUrl','qcPhotoUrl','deliveryProofUrl']) refs.push({ ref: order[field], type: 'PHOTO' });
  for (const field of ['materialIssuedPhotos','packingPhotoUrls','parcelPhotoUrls','materialPhotoUrls']) {
    for (const ref of Array.isArray(order[field]) ? order[field] : []) refs.push({ ref, type: 'PHOTO' });
  }
  return refs;
}

export function mayReadLocalUpload(filename: string, db: any, actor: MediaActor): boolean {
  if (!filename || /[\\/]/.test(filename) || filename === '.' || filename === '..') return false;
  if (isPublicCatalogueUpload(filename, db)) return true;
  if (!actor?.userId) return false;
  const role = String(actor.role || '').toUpperCase();
  const admin = role === 'MAIN_ADMIN' || role === 'ADMIN';
  const entries = (db?.orders || []).flatMap((order: any) =>
    orderMediaRefs(order).filter(entry => matchesReference(entry.ref, filename))
      .map(entry => ({ ...entry, order })));
  if (entries.length === 0) {
    // A file uploaded but not yet attached to an order can be previewed by staff,
    // never by unauthenticated visitors/customers.
    return role !== 'CUSTOMER' && role !== 'SALES_REPRESENTATIVE';
  }
  if (admin) return true;
  return entries.some(({ order, type, visiblePi }) => {
    if (role === 'CUSTOMER') {
      if (String(order.customerId || '') !== String(actor.userId)) return false;
      if (type === 'INVOICE') return false;
      if (type === 'PI') return Boolean(visiblePi && db?.settings?.customerFinancialDataEnabled !== false);
      return type === 'PHOTO';
    }
    if (role === 'SALES_REPRESENTATIVE') {
      if (String(order.salesRepId || '') !== String(actor.userId)) return false;
      return type !== 'INVOICE';
    }
    if (type === 'INVOICE') return role === 'ACCOUNTING' || role === 'SALES_HEAD';
    return ['SALES_HEAD','ACCOUNTING','FACTORY_MANAGER','STORE_KEEPER_WAREHOUSE','PRODUCTION_TEAM'].includes(role);
  });
}
