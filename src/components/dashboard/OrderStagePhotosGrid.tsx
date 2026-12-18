import React from 'react';
import { Camera, Package, Truck, FileText, CheckCircle2, Eye, Boxes, Sparkles } from 'lucide-react';
import { useDocumentViewer } from '../../context/DocumentViewerContext';
import { getOperationalThumbnailUrl, getThumbnailMediaUrl } from '../../utils/privateMedia';
import { AuthenticatedMediaImage } from '../common/AuthenticatedMediaImage';
import { extractAllOrderPhotos, extractTimelineOrderPhotos, type CollectedPhotoItem } from '../../utils/orderStagePhotos';
export { extractAllOrderPhotos, extractTimelineOrderPhotos, type CollectedPhotoItem } from '../../utils/orderStagePhotos';

export interface OrderStagePhotosGridProps {
  order: any;
  variant?: 'compact' | 'full' | 'cards';
  showTitle?: boolean;
  className?: string;
  emptyMessage?: string;
  thumbnailPreviewsOnly?: boolean;
  includeMixedParts?: boolean;
  compactGallery?: boolean;
}


export const OrderStagePhotosGrid: React.FC<OrderStagePhotosGridProps> = ({
  order,
  variant = 'full',
  showTitle = true,
  className = '',
  emptyMessage,
  thumbnailPreviewsOnly = false,
  includeMixedParts = false,
  compactGallery = false
}) => {
  const { openDocumentViewer } = useDocumentViewer();
  const photos = includeMixedParts ? extractTimelineOrderPhotos(order) : extractAllOrderPhotos(order);

  if (photos.length === 0) {
    if (!emptyMessage) return null;
    return (
      <div className={`p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 italic text-center ${className}`}>
        {emptyMessage}
      </div>
    );
  }

  const allPhotoUrls = photos.map(photo => {
    if (!photo.thumbnailUrl || typeof window === 'undefined') return photo.url;
    try {
      const url = new URL(photo.url, window.location.origin);
      url.searchParams.set('thumbnail', photo.thumbnailUrl);
      return url.toString();
    } catch {
      return photo.url;
    }
  });
  const clientName = order.customerShopName || order.customerName || 'Customer';
  const orderNum = order.masterOrderId || order.id || '';

  const handlePhotoClick = async (index: number) => {
    const selected = photos[index];
    try {
      openDocumentViewer({
      url: allPhotoUrls[index],
      images: allPhotoUrls,
      initialIndex: index,
      title: `${selected.stageLabel} (${index + 1}/${photos.length}) - #${orderNum}`,
      orderNumber: orderNum,
      customerName: clientName,
      customerPhone: order.customerPhone || order.phone,
      documentType: selected.stageKey === 'BILTY' ? 'BILTY' : (selected.stageKey === 'PARCEL' ? 'PARCEL' : 'PHOTO')
      });
    } catch (error) {
      console.error('Could not load order media for viewing:', error);
      window.alert('This order photo could not be loaded. Please refresh and try again.');
    }
  };

  const previewUrl = (item: CollectedPhotoItem) => thumbnailPreviewsOnly
    ? getOperationalThumbnailUrl(item.url) || item.thumbnailUrl || getThumbnailMediaUrl(item.url)
    : item.thumbnailUrl || item.url;

  // 1. Compact View (Used in dense table rows or cards)
  if (variant === 'compact') {
    return (
      <div className={`flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto overscroll-x-contain py-1 ${className}`} aria-label={`Order photos: ${photos.length} total`}>
        {photos.map((item, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handlePhotoClick(idx)}
            className="group relative w-9 aspect-[3/4] rounded-lg overflow-hidden border border-slate-300 hover:border-amber-500 shadow-2xs cursor-pointer bg-slate-900 flex-shrink-0 transition-transform active:scale-95"
            title={`${item.stageLabel}: Click to view full swipeable gallery (${idx + 1}/${photos.length})`}
          >
            {!previewUrl(item) ? (
              <Camera aria-hidden="true" className="mx-auto h-4 w-4 text-white" />
            ) : (
              <AuthenticatedMediaImage
                url={previewUrl(item) || ''}
                alt={item.stageLabel}
                deferUntilVisible={thumbnailPreviewsOnly}
                thumbnailOnly={thumbnailPreviewsOnly}
                thumbnailFallbackUrl={thumbnailPreviewsOnly ? item.thumbnailUrl || getThumbnailMediaUrl(item.url) || undefined : undefined}
                className="w-full h-full object-contain"
              />
            )}
            <span className={`absolute bottom-0 inset-x-0 text-[8px] font-black uppercase text-center py-0.5 leading-none ${item.badgeBg} ${item.badgeText}`}>
              #{idx + 1}
            </span>
          </button>
        ))}
      </div>
    );
  }

  // 2. Full / Cards View (Used in Timeline, Inspect Modals, and Dashboard Details)
  return (
    <div className={`space-y-2.5 ${className}`}>
      {showTitle && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-bold text-slate-800">
              Operations & Delivery Photos{includeMixedParts ? ` · #${order.masterOrderId || order.id || ''}` : ''}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
              {photos.length} Total Photo{photos.length > 1 ? 's' : ''}
            </span>
          </div>
        </div>
      )}

      {/* Responsive Grid with Badges */}
      <div className={`flex gap-1.5 overflow-x-auto overscroll-x-contain snap-x snap-mandatory md:grid md:grid-cols-[repeat(auto-fill,minmax(64px,1fr))] md:overflow-visible md:pb-0 md:snap-none ${compactGallery ? 'pb-0' : 'pb-2'}`}>
        {photos.map((item, idx) => (
          <button type="button" aria-label={`View ${item.stageLabel} photo ${idx + 1}`}
            key={idx}
            onClick={() => handlePhotoClick(idx)}
            className="group relative w-[76px] aspect-[3/4] shrink-0 snap-start rounded-lg md:w-auto overflow-hidden border border-slate-200 hover:border-amber-400 bg-slate-950 shadow-2xs cursor-pointer flex flex-col justify-between text-left"
          >
            {/* Background Image */}
            {previewUrl(item) && <AuthenticatedMediaImage
              url={previewUrl(item) || ''}
              alt={item.stageLabel}
              deferUntilVisible={thumbnailPreviewsOnly}
              thumbnailOnly={thumbnailPreviewsOnly}
                thumbnailFallbackUrl={thumbnailPreviewsOnly ? item.thumbnailUrl || getThumbnailMediaUrl(item.url) || undefined : undefined}
              className="absolute inset-0 w-full h-full object-contain"
            />}

            {/* Gradient Overlays for readable text */}
            <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-transparent to-slate-950/85 pointer-events-none" />

            {/* Top Stage & Index Badge */}
            <div className="relative z-10 p-0.5 flex items-start justify-between gap-0.5">
              <span className={`px-0.5 py-px rounded text-[7px] font-bold uppercase truncate border ${item.badgeBg} ${item.badgeText} ${item.badgeBorder}`}>
                {item.stageKey === 'PACKING' && <Package className="w-2.5 h-2.5" />}
                {item.stageKey === 'PARCEL' && <Truck className="w-2.5 h-2.5" />}
                {item.stageKey === 'BILTY' && <FileText className="w-2.5 h-2.5" />}
                {item.stageKey === 'MATERIAL' && <Boxes className="w-2.5 h-2.5" />}
                <span>{item.stageLabel}{item.partCode ? ` · ${item.partCode}` : ''}</span>
              </span>

              <span className="bg-slate-950/80 text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border border-slate-700/60 shadow-2xs">
                {idx + 1}/{photos.length}
              </span>
            </div>

            {/* Hover Center Action Overlay */}
            <div className="relative z-10 inset-0 m-auto opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
              <span className="px-2.5 py-1 bg-amber-500 text-slate-950 text-[10px] font-black rounded-lg shadow-lg flex items-center gap-1 transform scale-90 group-hover:scale-100 transition-transform">
                <Eye className="w-3 h-3" />
                <span>View Full</span>
              </span>
            </div>

            {/* Bottom Caption / Notes */}
            <div className="relative z-10 p-1 text-[8px] text-white/90">
              <p className="font-semibold truncate drop-shadow-xs">
                {item.notes || `${item.stageLabel} Verified`}
              </p>
              {item.uploadedBy && (
                <span className="text-[9px] text-slate-300 block truncate drop-shadow-xs">
                  By {item.uploadedBy}
                </span>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
