import React, { useState } from 'react';
import { shareWhatsAppUrl } from '../utils/universalShare';
import { Product } from '../types';
import { useCatalogue } from '../context/CatalogueContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { MessageSquare, ArrowRight, Eye, Images, Share2, Lock, Zap, Box } from 'lucide-react';
import { ShareProductModal } from './ShareProductModal';
import { formatUniversalItemLine } from '../utils/universalOrderItemUtils';

interface ProductCardProps {
  product: Product;
  onOpenProduct: (slugOrId: string) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onOpenProduct }) => {
  const { settings, recordEnquiry, isAdminAuthenticated, adminUser } = useCatalogue();
  const { currentUser, salesRepUser, assignedRep, isAuthenticated, openAuthModal, role, isOrderingBlockedDueToRep } = useCustomerAuth();
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const isRepOrAdmin = Boolean(
    salesRepUser || 
    role === 'sales_rep' || 
    role === 'admin' || 
    isAdminAuthenticated || 
    adminUser || 
    (typeof window !== 'undefined' && localStorage.getItem('hoc_admin_token'))
  );

  const handleWhatsAppClick = (e: React.MouseEvent) => {
    e.stopPropagation();

    // Block unregistered users from product card WhatsApp inquiry (force login)
    if (!isAuthenticated && !currentUser && !salesRepUser) {
      openAuthModal('login');
      return;
    }

    if (isOrderingBlockedDueToRep) {
      alert(`Ordering is temporarily paused because your assigned sales representative (${assignedRep?.name || 'Representative'}) is currently inactive. Please contact administration.`);
      return;
    }

    // Log enquiry lead into system
    recordEnquiry({
      productName: product.name,
      modelNumber: product.modelNumber,
      productId: product.id,
      customerName: currentUser ? currentUser.shopName : (salesRepUser ? salesRepUser.name : 'Registered Client'),
      message: `Card WhatsApp Inquiry for Model ${product.modelNumber} (${product.name})`,
      source: currentUser ? 'Customer Card Inquiry' : 'Sales Rep Card Inquiry'
    });

    let targetPhone = settings.whatsappNumber ? settings.whatsappNumber.replace(/[^0-9]/g, '') : '917990101414';
    let greetingHeader = 'Hello Lacto Enterprise & HOC Lighting,';

    if (currentUser) {
      const repNumber = 
        assignedRep?.whatsappNumber || 
        assignedRep?.mobile || 
        currentUser.assignedSalesRepWhatsApp || 
        currentUser.assignedSalesRepMobile;
      if (repNumber) {
        const cleanDigits = repNumber.replace(/[^0-9]/g, '').slice(-10);
        targetPhone = `91${cleanDigits}`;
      }
      greetingHeader = `Hello ${assignedRep?.name || currentUser.assignedSalesRepName || 'Sales Desk'},`;
    }

    const cleanCity = currentUser?.city || 'Surat';
    const productUrl = `${window.location.origin}/#product/${product.slug}`;
    const productLine = formatUniversalItemLine(
      {
        modelNumber: product.modelNumber,
        wattage: product.wattage,
        supplyType: 'Finish',
        quantity: '',
        unit: 'PCS'
      },
      {
        index: 1,
        includeIndex: true,
        includeQuantity: false
      }
    );

    const msg = [
      currentUser?.shopName ? `🏢 *Shop:* ${currentUser.shopName}` : `🏢 *Shop:* B2B Client`,
      `📍 *City:* ${cleanCity}`,
      productLine,
      `🔗 *Link:* ${productUrl}`
    ].join('\n');

    const url = `https://wa.me/${targetPhone}?text=${encodeURIComponent(msg)}`;
    void shareWhatsAppUrl(url, 'Share product');
  };

  const photoCount = Math.max(1, (product.images?.length || 0) + (product.mainImage && !product.images?.includes(product.mainImage) ? 1 : 0));

  return (
    <>
      <div
        onClick={() => onOpenProduct(product.slug)}
        data-theme-surface-level="2" className="featured-product-card group bg-white rounded-2xl border border-slate-200 hover:border-amber-400/80 shadow-2xs hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer relative"
        id={`product-card-${product.id}`}
      >
        <div>
          {/* PRIMARY FOCUS: High-Quality Product Image Stage (Dominant Area) */}
          <div 
            className="relative bg-slate-50/80 p-1 border-b border-slate-100 flex items-center justify-center h-60 sm:h-64 overflow-hidden group/media"
            title={`View ${product.name} specifications & details`}
          >
            {/* Top Minimal Action Row: Category Tag + Wishlist */}
            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between z-10 pointer-events-none">
              <span className="px-2 py-0.5 bg-white/95 backdrop-blur-xs border border-slate-200 text-slate-700 font-semibold text-[10px] rounded-md shadow-2xs">
                {product.categoryName}
              </span>

              <div className="flex items-center gap-1.5 pointer-events-auto">
                {/* Role-based Share Button (Logged in Reps, Admins & Customers) */}
                {(salesRepUser || currentUser || isRepOrAdmin) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsShareModalOpen(true);
                    }}
                    className="p-1.5 rounded-lg bg-white/95 hover:bg-amber-500 hover:text-white text-slate-700 shadow-2xs border border-slate-200 transition-colors cursor-pointer"
                    aria-label="Share product"
                    id={`btn-share-${product.id}`}
                    title="Share product with customer via WhatsApp"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Subtle Mobile Model Pill (Visible on mobile screens where hover is not present) */}
            <div className="absolute bottom-2 left-2.5 z-10 lg:hidden pointer-events-none">
              <span className="px-2 py-0.5 bg-slate-900/85 backdrop-blur-xs text-amber-400 font-bold text-[10px] rounded-md shadow-2xs">
                {product.modelNumber} {product.wattage ? `• ${product.wattage}` : ''}
              </span>
            </div>

            {/* Main Product Image (dominant visual focus, crisp, centered, smooth scale) */}
            {product.mainImage && product.mainImage.trim() ? (
              <img
                src={product.mainImage.trim()}
                alt={`${product.modelNumber} - ${product.name}`}
                className="w-full h-full object-contain rounded-xl p-0.5 transition-transform duration-300 group-hover/media:scale-104"
                loading="lazy"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-300">
                <Box className="w-12 h-12 stroke-[1.2]" />
              </div>
            )}

            {/* Photo Count Badge (if multiple photos exist) */}
            {photoCount > 1 && (
              <div className="absolute bottom-2 right-2.5 z-10 bg-slate-950/75 backdrop-blur-xs text-white px-1.5 py-0.5 rounded-md text-[9px] font-bold flex items-center gap-1 shadow-2xs pointer-events-none">
                <Images className="w-3 h-3 text-amber-400" />
                <span>{photoCount}</span>
              </div>
            )}

            {/* HOVER-ACTIVATED DETAILED SPECS OVERLAY (Model, Wattage, Lumens, Specs) */}
            <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-2xs opacity-0 group-hover/media:opacity-100 transition-all duration-200 flex flex-col justify-between p-4 text-white z-20 pointer-events-none">
              {/* Specs Header */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-amber-400 font-mono font-bold text-xs">
                  Model: {product.modelNumber}
                </span>
                {product.wattage && (
                  <span className="text-[11px] font-semibold text-white px-2 py-0.5 bg-slate-800 rounded">
                    {product.wattage}
                  </span>
                )}
              </div>

              {/* Specs Middle Points */}
              <div className="space-y-1.5 text-left text-[11px] text-slate-300 py-2">
                {product.shape && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Shape:</span>
                    <span className="font-medium text-white">{product.shape}</span>
                  </div>
                )}
                {product.brightness && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Efficacy:</span>
                    <span className="font-medium text-emerald-400">{product.brightness.replace('Lumens Per Watt', 'lm/W')}</span>
                  </div>
                )}
                {product.beamAngle && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Beam:</span>
                    <span className="font-medium text-white">{product.beamAngle}</span>
                  </div>
                )}
              </div>

              {/* View Details CTA */}
              <div className="pt-2 border-t border-slate-800 flex items-center justify-center gap-1 text-xs font-bold text-amber-400">
                <Eye className="w-3.5 h-3.5" />
                <span>Click to View Full Specs</span>
              </div>
            </div>
          </div>

          {/* Minimal Clean Card Body */}
          <div className="p-3.5 sm:p-4">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base group-hover:text-amber-700 transition-colors leading-snug line-clamp-1">
              {product.name}
            </h3>
            <p className="text-[11px] text-slate-500 truncate mt-0.5">
              {product.shortDescription || product.categoryName}
            </p>
          </div>
        </div>

        {/* Card Action Footer */}
        <div className="p-3.5 pt-0 sm:p-4 sm:pt-0">
          {isRepOrAdmin ? (
            /* For Sales Reps & Admins: ONLY ONE BUTTON (View Full Specification) as requested */
            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onOpenProduct(product.slug)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-amber-600 text-white text-xs font-bold transition-all shadow-xs active:scale-98 cursor-pointer group/spec"
                id={`btn-details-${product.id}`}
                title="View Full Technical Specifications"
              >
                <Eye className="w-3.5 h-3.5 text-amber-400 group-hover/spec:scale-110 transition-transform shrink-0" />
                <span>View Full Specification</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover/spec:translate-x-0.5 transition-transform shrink-0" />
              </button>
            </div>
          ) : (
            /* For Customers and General Browsers */
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              {currentUser ? (
                <button
                  onClick={handleWhatsAppClick}
                  className="w-full inline-flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-all shadow-2xs active:scale-98 cursor-pointer"
                  id={`btn-whatsapp-${product.id}`}
                  title="Direct WhatsApp Inquiry"
                >
                  <MessageSquare className="w-3 h-3 fill-white shrink-0" />
                  <span className="truncate">Inquiry</span>
                </button>
              ) : (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openAuthModal('login');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-slate-900 hover:bg-amber-600 text-white text-[11px] font-bold transition-all shadow-2xs active:scale-98 cursor-pointer"
                  id={`btn-login-inquiry-${product.id}`}
                  title="Login to view wholesale rates & submit inquiry"
                >
                  <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="truncate">Inquiry</span>
                </button>
              )}

              <button
                onClick={() => onOpenProduct(product.slug)}
                className="w-full inline-flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-slate-100 hover:bg-amber-100 hover:text-amber-900 text-slate-700 text-[11px] font-semibold transition-all border border-slate-200 cursor-pointer"
                id={`btn-details-${product.id}`}
              >
                <span className="truncate">Full Specs</span>
                <ArrowRight className="w-3 h-3 shrink-0" />
              </button>
            </div>
          )}
        </div>
      </div>

      <ShareProductModal
        product={product}
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
      />
    </>
  );
};
