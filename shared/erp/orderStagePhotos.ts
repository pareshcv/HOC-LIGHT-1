type FactoryPhoto = {
  stage?: string;
  photoUrl?: string;
  notes?: string;
  uploadedBy?: string;
  uploadedAt?: string;
  thumbnailUrl?: string;
  thumbUrl?: string;
};

export interface CollectedPhotoItem {
  url: string;
  thumbnailUrl?: string;
  stageKey: 'MATERIAL' | 'QC' | 'PACKING' | 'PARCEL' | 'BILTY' | 'OTHER';
  stageLabel: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  title: string;
  notes?: string;
  uploadedBy?: string;
  uploadedAt?: string;
  partCode?: 'A' | 'B';
}

/**
 * Robust utility to collect and deduplicate all stage photos (Packing, Parcel, Bilty, Material, QC)
 * across legacy fields, modern arrays, factoryPhotos array, and audit trail records.
 */
export function extractAllOrderPhotos(order: any): CollectedPhotoItem[] {
  if (!order) return [];

  const photoMap = new Map<string, CollectedPhotoItem>();

  // Helper to add photo with normalized stage
  const addPhoto = (
    rawUrl: any, 
    stageHint: 'MATERIAL' | 'QC' | 'PACKING' | 'PARCEL' | 'BILTY' | 'OTHER',
    notes?: string,
    uploadedBy?: string,
    uploadedAt?: string,
    thumbnailUrl?: string
  ) => {
    if (!rawUrl || typeof rawUrl !== 'string') return;
    const url = rawUrl.trim();
    if (!url || url === 'undefined' || url === 'null') return;

    // Determine visual styling for stage
    let stageLabel = 'Photo';
    let badgeBg = 'bg-slate-800';
    let badgeText = 'text-white';
    let badgeBorder = 'border-slate-700';

    switch (stageHint) {
      case 'PACKING':
        stageLabel = 'Packaging';
        badgeBg = 'bg-amber-950/85';
        badgeText = 'text-amber-300';
        badgeBorder = 'border-amber-700/50';
        break;
      case 'PARCEL':
        stageLabel = 'Parcel Box';
        badgeBg = 'bg-emerald-950/85';
        badgeText = 'text-emerald-300';
        badgeBorder = 'border-emerald-700/50';
        break;
      case 'BILTY':
        stageLabel = 'Transport LR / Bilty';
        badgeBg = 'bg-blue-950/85';
        badgeText = 'text-blue-300';
        badgeBorder = 'border-blue-700/50';
        break;
      case 'MATERIAL':
        stageLabel = 'Material Issue';
        badgeBg = 'bg-purple-950/85';
        badgeText = 'text-purple-300';
        badgeBorder = 'border-purple-700/50';
        break;
      case 'QC':
        stageLabel = 'QC Inspection';
        badgeBg = 'bg-cyan-950/85';
        badgeText = 'text-cyan-300';
        badgeBorder = 'border-cyan-700/50';
        break;
      default:
        stageLabel = 'Operations';
        badgeBg = 'bg-slate-900/85';
        badgeText = 'text-slate-300';
        badgeBorder = 'border-slate-700/50';
        break;
    }

    if (!photoMap.has(url)) {
      photoMap.set(url, {
        url,
        thumbnailUrl: thumbnailUrl || undefined,
        stageKey: stageHint,
        stageLabel,
        badgeBg,
        badgeText,
        badgeBorder,
        title: `${stageLabel} - Order #${order.masterOrderId || order.id || ''}`,
        notes: notes || undefined,
        uploadedBy: uploadedBy || undefined,
        uploadedAt: uploadedAt || undefined
      });
    } else {
      // If already present, enhance metadata if available
      const existing = photoMap.get(url)!;
      if (existing.stageKey === 'OTHER' && stageHint !== 'OTHER') {
        Object.assign(existing, { stageKey: stageHint, stageLabel, badgeBg, badgeText, badgeBorder, title: `${stageLabel} - Order #${order.masterOrderId || order.id || ''}` });
      }
      if (notes && !existing.notes) existing.notes = notes;
      if (uploadedBy && !existing.uploadedBy) existing.uploadedBy = uploadedBy;
      if (uploadedAt && !existing.uploadedAt) existing.uploadedAt = uploadedAt;
      if (thumbnailUrl && !existing.thumbnailUrl) existing.thumbnailUrl = thumbnailUrl;
    }
  };

  // 1. Material Issue Photos (Array + Single)
  if (Array.isArray(order.materialIssuedPhotos)) {
    order.materialIssuedPhotos.forEach((u: string, idx: number) => {
      addPhoto(u, 'MATERIAL', `Material Issue Photo #${idx + 1}`, 'Store Keeper', undefined, order.materialIssuedPhotoThumbnailUrls?.[idx] || order.materialPhotoThumbnailUrls?.[idx]);
    });
  }
  if (Array.isArray(order.materialPhotoUrls)) {
    order.materialPhotoUrls.forEach((u: string, idx: number) => {
      addPhoto(u, 'MATERIAL', `Material Issue Photo #${idx + 1}`, 'Store Keeper', undefined, order.materialPhotoThumbnailUrls?.[idx]);
    });
  }
  if (order.materialIssuedPhoto) {
    addPhoto(order.materialIssuedPhoto, 'MATERIAL', order.materialNotes || 'Material Issue Photo', 'Store Keeper', undefined, order.materialIssuedPhotoThumbnailUrl);
  }

  // 2. Packing Photos (Array + Single)
  if (Array.isArray(order.packingPhotoUrls)) {
    order.packingPhotoUrls.forEach((u: string, idx: number) => {
      addPhoto(u, 'PACKING', `Packaging Box Photo #${idx + 1}`, undefined, undefined, order.packingPhotoThumbnailUrls?.[idx]);
    });
  }
  if (order.packingPhotoUrl) {
    addPhoto(order.packingPhotoUrl, 'PACKING', 'Packaging Box Photo', undefined, undefined, order.packingPhotoThumbnailUrl);
  }

  // 3. Parcel Photos (Array + Single)
  if (Array.isArray(order.parcelPhotoUrls)) {
    order.parcelPhotoUrls.forEach((u: string, idx: number) => {
      addPhoto(u, 'PARCEL', `Parcel Label Photo #${idx + 1} (${order.transporterName || 'Logistics'})`, undefined, undefined, order.parcelPhotoThumbnailUrls?.[idx]);
    });
  }
  if (order.parcelPhotoUrl) {
    const parcelDesc = order.transporterName ? `Parcel Box Photo (${order.transporterName})` : (order.isLocalDelivery ? 'Parcel Box Photo (Local Delivery)' : 'Parcel Box Photo');
    addPhoto(order.parcelPhotoUrl, 'PARCEL', parcelDesc, undefined, undefined, order.parcelPhotoThumbnailUrl);
  }
  if (order.parcelLabelPhoto && order.parcelLabelPhoto !== order.parcelPhotoUrl) {
    const parcelDesc = order.transporterName ? `Parcel Label Photo (${order.transporterName})` : (order.isLocalDelivery ? 'Parcel Label Photo (Local Delivery)' : 'Parcel Label Photo');
    addPhoto(order.parcelLabelPhoto, 'PARCEL', parcelDesc);
  }

  // 4. Bilty / LR Transport Photos
  const lrLabel = order.lrNumber || order.biltyNumber ? `Bilty LR #${order.lrNumber || order.biltyNumber}` : 'Bilty / Transport Receipt';
  const carrierLabel = order.transporterName ? ` - ${order.transporterName}` : '';
  const biltyDesc = `${lrLabel}${carrierLabel}`;

  if (order.biltyPhotoUrl) {
    addPhoto(order.biltyPhotoUrl, 'BILTY', biltyDesc);
  }
  if (order.biltyPhoto && order.biltyPhoto !== order.biltyPhotoUrl) {
    addPhoto(order.biltyPhoto, 'BILTY', biltyDesc);
  }

  // 5. Factory Photos array (covers all stages uploaded by staff)
  if (Array.isArray(order.factoryPhotos)) {
    order.factoryPhotos.forEach((fp: FactoryPhoto) => {
      let stage: 'MATERIAL' | 'QC' | 'PACKING' | 'PARCEL' | 'BILTY' | 'OTHER' = 'OTHER';
      const stUpper = (fp.stage || '').toUpperCase();
      if (stUpper.includes('SUPERSEDED')) return;
      if (stUpper.includes('PACK') || stUpper.includes('SKD_HOUSING')) stage = 'PACKING';
      else if (stUpper.includes('PARCEL') || stUpper.includes('FINAL_PARCEL')) stage = 'PARCEL';
      else if (stUpper.includes('BILTY') || stUpper.includes('LR')) stage = 'BILTY';
      else if (stUpper.includes('MAT') || stUpper.includes('RAW')) stage = 'MATERIAL';
      else if (stUpper.includes('QC')) stage = 'QC';

      addPhoto(fp.photoUrl, stage, fp.notes, fp.uploadedBy, fp.uploadedAt, fp.thumbnailUrl || fp.thumbUrl);
    });
  }

  // 6. Order Audit Trail items
  const auditList = order.orderAuditTrail || order.auditTrail;
  if (Array.isArray(auditList)) {
    auditList.forEach((aud: any) => {
      const details = aud.metadata || aud.details || {};
      const stageName = String(aud.stage || '').toUpperCase();
      const stage: CollectedPhotoItem['stageKey'] = stageName.includes('PACK') ? 'PACKING'
        : stageName.includes('PARCEL') ? 'PARCEL'
        : /BILTY|\bLR\b/.test(stageName) ? 'BILTY'
        : /MATERIAL|RAW/.test(stageName) ? 'MATERIAL'
        : stageName.includes('QC') ? 'QC' : 'OTHER';
      const author = aud.actorName || aud.performedBy;
      const timestamp = aud.timestamp;
      const note = aud.title || aud.action;
      if (Array.isArray(details.photoUrls)) {
        details.photoUrls.forEach((u: string) => addPhoto(u, stage, note, author, timestamp));
      }
      if (Array.isArray(details.parcelPhotoUrls)) {
        details.parcelPhotoUrls.forEach((u: string) => addPhoto(u, 'PARCEL', note, author, timestamp));
      }
      if (details.photoUrl) addPhoto(details.photoUrl, stage, note, author, timestamp);
      if (details.parcelPhotoUrl) addPhoto(details.parcelPhotoUrl, 'PARCEL', note, author, timestamp);
      if (details.biltyPhotoUrl) addPhoto(details.biltyPhotoUrl, 'BILTY', note, author, timestamp);
    });
  }

  // Dashboard list APIs attach URL-only previews so every uploaded stage photo can be reached
  // without putting media bytes or the full audit trail into each paginated order payload.
  if (Array.isArray(order.stagePhotoPreview)) {
    order.stagePhotoPreview.forEach((photo: any) => {
      const stage = ['MATERIAL', 'PACKING', 'PARCEL', 'BILTY', 'QC', 'OTHER'].includes(String(photo?.stageKey || '').toUpperCase())
        ? String(photo.stageKey).toUpperCase() as CollectedPhotoItem['stageKey']
        : 'OTHER';
      addPhoto(photo?.url, stage, undefined, undefined, undefined, photo?.thumbnailUrl);
    });
  }

  return Array.from(photoMap.values());
}

/** Combine the master and its parts into one gallery. Older mixed orders often
 * copy shared photos onto every record, including thumbnail URL variants.
 */
export function extractTimelineOrderPhotos(order: any): CollectedPhotoItem[] {
  if (!order) return [];
  const identity = (url: string) => {
    if (/^(data:|blob:)/i.test(url)) return url;
    try {
      const base = typeof window === 'undefined' ? 'https://local.invalid' : window.location.origin;
      const parsed = new URL(url, base);
      parsed.searchParams.delete('thumbnail');
      parsed.hash = '';
      parsed.searchParams.sort();
      return parsed.href;
    } catch { return url.trim(); }
  };
  const collected = new Map<string, CollectedPhotoItem>();
  const parts = (Array.isArray(order.mixedChildren) ? order.mixedChildren : [])
    .filter((part: any) => part.mixedPartCode === 'A' || part.mixedPartCode === 'B')
    .sort((a: any, b: any) => String(a.mixedPartCode).localeCompare(String(b.mixedPartCode)));
  // Part records carry the most specific stage attribution. Shared copies
  // remain a single photo even when present on both child records.
  for (const source of [...parts, order]) {
    for (const photo of extractAllOrderPhotos(source)) {
      const key = identity(photo.url);
      const previous = collected.get(key);
      if (previous) {
        if (!previous.thumbnailUrl && photo.thumbnailUrl) previous.thumbnailUrl = photo.thumbnailUrl;
        if (!previous.uploadedBy && photo.uploadedBy) previous.uploadedBy = photo.uploadedBy;
        if (!previous.uploadedAt && photo.uploadedAt) previous.uploadedAt = photo.uploadedAt;
        if (previous.partCode && source.mixedPartCode && previous.partCode !== source.mixedPartCode) delete previous.partCode;
        continue;
      }
      const partCode = source !== order && !['PARCEL', 'BILTY'].includes(photo.stageKey) ? source.mixedPartCode : undefined;
      collected.set(key, { ...photo, partCode,
        title: `${photo.stageLabel} - Order #${order.masterOrderId || order.id || ''}` });
    }
  }
  return Array.from(collected.values());
}

