import type { OrderRecord, FactoryPhoto } from '../types';

export interface UnifiedOrderPhotos {
  biltyPhotoUrls: string[];
  parcelPhotoUrls: string[];
  factoryStagePhotos: FactoryPhoto[];
}

/**
 * Shared resolver to extract all Bilty/LR and Parcel photos from any OrderRecord
 * regardless of legacy or new property key mappings.
 */
export function resolveOrderPhotos(order: OrderRecord | any): UnifiedOrderPhotos {
  if (!order) {
    return { biltyPhotoUrls: [], parcelPhotoUrls: [], factoryStagePhotos: [] };
  }

  const biltySet = new Set<string>();
  const parcelSet = new Set<string>();

  // 1. Check direct properties for Bilty / LR
  if (typeof order.biltyPhotoUrl === 'string' && order.biltyPhotoUrl.trim()) {
    biltySet.add(order.biltyPhotoUrl.trim());
  }
  if (typeof order.biltyPhoto === 'string' && order.biltyPhoto.trim()) {
    biltySet.add(order.biltyPhoto.trim());
  }
  if (Array.isArray(order.biltyPhotoUrls)) {
    order.biltyPhotoUrls.forEach((u: any) => typeof u === 'string' && u.trim() && biltySet.add(u.trim()));
  }

  // 2. Check direct properties for Parcel / Packaging
  if (typeof order.parcelPhotoUrl === 'string' && order.parcelPhotoUrl.trim()) {
    parcelSet.add(order.parcelPhotoUrl.trim());
  }
  if (typeof order.parcelLabelPhoto === 'string' && order.parcelLabelPhoto.trim()) {
    parcelSet.add(order.parcelLabelPhoto.trim());
  }
  if (Array.isArray(order.parcelPhotoUrls)) {
    order.parcelPhotoUrls.forEach((u: any) => typeof u === 'string' && u.trim() && parcelSet.add(u.trim()));
  }

  // 3. Check factoryPhotos array
  const factoryStagePhotos: FactoryPhoto[] = Array.isArray(order.factoryPhotos) ? order.factoryPhotos : [];
  factoryStagePhotos.forEach(p => {
    if (!p || !p.photoUrl || typeof p.photoUrl !== 'string') return;
    const url = p.photoUrl.trim();
    if (!url) return;

    const stage = String(p.stage || '').toUpperCase();
    if (stage === 'BILTY' || stage === 'DISPATCH_BILTY' || stage === 'LR') {
      biltySet.add(url);
    } else if (stage === 'PARCEL' || stage === 'FINAL_PARCEL' || stage === 'PACKING_LABEL') {
      parcelSet.add(url);
    }
  });

  return {
    biltyPhotoUrls: Array.from(biltySet),
    parcelPhotoUrls: Array.from(parcelSet),
    factoryStagePhotos
  };
}
