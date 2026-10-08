import React, { useState } from 'react';
import { useWishlist } from '../context/WishlistContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useCatalogue } from '../context/CatalogueContext';
import { Product } from '../types';
import { 
  X, 
  Trash2, 
  MessageSquare, 
  ExternalLink, 
  Check, 
  Zap,
  ShoppingCart,
  Plus,
  Minus,
  Store,
  User,
  MapPin,
  Phone,
  Edit2,
  FileText,
  Layers,
  AlertTriangle,
  Lock,
  ShieldAlert,
  Package
} from 'lucide-react';
import { SelectCustomerForCartModal } from './SelectCustomerForCartModal';

interface WishlistDrawerProps {
  onOpenProduct?: (slugOrId: string) => void;
}

export const WishlistDrawer: React.FC<WishlistDrawerProps> = ({ onOpenProduct }) => {
  const { 
    wishlist, 
    removeFromWishlist, 
    updateWishlistItemQuantity, 
    clearWishlist, 
    isWishlistOpen, 
    closeWishlist,
    targetCustomer,
    setTargetCustomer,
    addToWishlist
  } = useWishlist();
  const { 
    currentUser, 
    salesRepUser, 
    assignedRep, 
    role, 
    isAuthenticated, 
    openAuthModal, 
    isOrderingBlockedDueToRep,
    isRepInactive
  } = useCustomerAuth();
  const { settings } = useCatalogue();

  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [shareInstructions, setShareInstructions] = useState('');
  const [inquiryPiRequired, setInquiryPiRequired] = useState(false);
  const [inquiryPiInstructions, setInquiryPiInstructions] = useState('');

  if (!isWishlistOpen) return null;

  const isRepOrAdmin = Boolean(salesRepUser || role === 'sales_rep' || role === 'admin');

  // Customer or Rep WhatsApp Destination Resolution
  const rawTargetPhone = isRepOrAdmin
    ? (targetCustomer?.mobile || '')
    : (assignedRep?.whatsappNumber || currentUser?.assignedSalesRepWhatsApp || settings.whatsappNumber || '917990101414');
  
  const cleanDigits = rawTargetPhone.replace(/[^0-9]/g, '').slice(-10);
  const cleanTargetPhone = cleanDigits ? `91${cleanDigits}` : '';

  // 100% Identical format for both Customer and Sales Rep/Admin WhatsApp dispatch
  const buildWishlistMessage = () => {
    const shop = targetCustomer?.shopName || currentUser?.shopName || 'B2B Client';
    const city = targetCustomer?.city || currentUser?.city || 'Surat';

    const itemsList = wishlist.map((item, index) => {
      const rowNum = index + 1;
      const isCustom = Boolean(
        item.id?.startsWith('custom-') || 
        item.categoryId === 'custom-factory-order' || 
        item.modelNumber?.toUpperCase().startsWith('CUSTOM-') ||
        item.slug?.startsWith('custom-')
      );

      const qty = typeof item.orderQuantity === 'number' && !isNaN(item.orderQuantity) && item.orderQuantity > 0
        ? item.orderQuantity
        : (parseInt(String(item.orderQuantity || '10').replace(/[^0-9]/g, ''), 10) || 10);
      const unit = item.customUnit || (item.configSummary?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i)?.[2]) || 'Pcs';

      if (isCustom) {
        // Resolve custom item type (SKD or Finish)
        let typePrefix = '';
        if (item.supplyPrefix === 'SKD' || item.supplyMode === 'skd') {
          typePrefix = 'SKD';
        } else if (item.supplyPrefix === 'Finish' || item.supplyMode === 'finished') {
          typePrefix = 'Finish';
        }

        // Clean description
        let cleanDesc = (item.name || item.description || item.configSummary || '').trim();
        cleanDesc = cleanDesc.replace(/\s*\(\s*\d+\s*[a-zA-Z]+\s*\)\s*$/gi, '').trim();
        cleanDesc = cleanDesc.replace(/\s*·\s*\d+\s*[a-zA-Z]+\s*$/gi, '').trim();
        cleanDesc = cleanDesc.replace(/^(?:Custom Order|Finish|SKD)\s*-\s*(?:Model\s*[a-zA-Z0-9_-]+|CUSTOM-\d+)\s*-\s*/i, '').trim();

        let prefixString = '';
        if (typePrefix) {
          if (!cleanDesc.toLowerCase().startsWith(typePrefix.toLowerCase())) {
            prefixString = `${typePrefix} `;
          }
        }

        return `${rowNum}. ${prefixString}${cleanDesc} · ${qty} ${unit}`;
      }

      // Standard catalog items: e.g. Finish 102 · 24W · Round · White Body · White Reflector · 6K · Philips Driver · 10 Pcs
      let prefix = item.supplyPrefix || (item.supplyMode === 'skd' ? 'SKD' : item.supplyMode === 'housing' ? 'Housing' : 'Finish');

      const rawModel = (item.modelNumber || '').trim();
      const cleanModel = rawModel.replace(/^Model\s+/i, '').trim();

      let specs = (item.configSummary || '').replace(/•?\s*\d+\s*(?:pcs|pieces)/gi, '').trim();
      if (!specs) {
        const cleanWatt = item.selectedWattage || (item.wattage ? item.wattage.split(/[\/,]/)[0].trim() : '');
        const cleanShape = item.selectedShape || (item.shape ? item.shape.split(/[\/,]/)[0].trim() : '');
        const cleanBody = item.selectedBodyColor || (item.bodyColor ? item.bodyColor.split(/[\/,]/)[0].trim() : '');
        const cleanReflector = item.selectedReflector || (item.reflectorColor ? item.reflectorColor.split(/[\/,]/)[0].trim() : '');
        const cleanCct = item.selectedCct || (item.cct ? item.cct.split(/[\/,]/)[0].trim() : '');
        const cleanDriver = item.selectedDriver || (item.driverOption ? item.driverOption.split(/[\/,]/)[0].trim() : '');
        specs = [cleanWatt, cleanShape, cleanBody, cleanReflector, cleanCct, cleanDriver].filter(Boolean).join(' · ');
      } else {
        specs = specs.replace(/^(?:Finish|Complete SKD|Housing)\s*-\s*/i, '').trim();
        specs = specs.replace(/\s*[-•]\s*/g, ' · ');
      }

      // Remove housing only and without LED/driver notices for a cleaner, shorter WhatsApp list
      specs = specs.replace(/Housing Only\s*\(Without LED\/Driver\)/gi, '');
      specs = specs.replace(/Housing Only/gi, '');
      specs = specs.replace(/\(Without LED\/Driver\)/gi, '');
      specs = specs.replace(/Without LED\/Driver/gi, '');
      specs = specs.split('·').map(s => s.trim()).filter(Boolean).join(' · ');

      const specPart = specs ? ` · ${specs}` : '';
      return `${rowNum}. ${prefix} ${cleanModel}${specPart} · ${qty} ${unit}`;
    }).join('\n');

    const lines: string[] = [
      `🏢 *Shop:* ${shop}`,
      `📍 *City:* ${city}`,
      itemsList
    ];

    if (shareInstructions && shareInstructions.trim()) {
      lines.push(`📝 *Order Instructions:* ${shareInstructions.trim()}`);
    }

    if (inquiryPiRequired) {
      lines.push(`📊 *Estimate PI Requested:* Yes`);
      if (inquiryPiInstructions && inquiryPiInstructions.trim()) {
        lines.push(`📋 *PI Instructions / Terms:* ${inquiryPiInstructions.trim()}`);
      }
    }

    return lines.join('\n').trim();
  };

  const handleShareEntireWishlistWhatsApp = async () => {
    if (wishlist.length === 0) return;

    // Security Gate: Require valid login ID and password before placing orders
    if (!isAuthenticated && !currentUser && !salesRepUser) {
      closeWishlist();
      openAuthModal('login');
      return;
    }

    // Customer Inactive Rep Security Lockdown
    if (isOrderingBlockedDueToRep) {
      alert(`Ordering is temporarily paused because your assigned sales representative (${assignedRep?.name || 'Representative'}) is currently inactive. Please contact administration.`);
      return;
    }

    // If Rep or Admin and target customer is not selected yet, prompt modal
    if (isRepOrAdmin && !targetCustomer) {
      setIsCustomerModalOpen(true);
      return;
    }

    const msg = buildWishlistMessage();

    // Log enquiry into CRM database
    try {
      await fetch('/api/crm/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: targetCustomer?.id || currentUser?.id,
          salesRepId: salesRepUser?.id,
          name: targetCustomer?.contactName || targetCustomer?.shopName || currentUser?.fullName || 'B2B Client',
          shopName: targetCustomer?.shopName || currentUser?.shopName || 'Commercial Client',
          phone: targetCustomer?.mobile || currentUser?.mobile || '',
          email: currentUser?.email || '',
          city: targetCustomer?.city || currentUser?.city || '',
          productModel: wishlist.map(i => {
            const isCustom = Boolean(
              i.id?.startsWith('custom-') || 
              i.categoryId === 'custom-factory-order' || 
              i.modelNumber?.toUpperCase().startsWith('CUSTOM-') ||
              i.slug?.startsWith('custom-')
            );
            return isCustom ? (i.supplyPrefix || (i.supplyMode === 'skd' ? 'SKD' : 'Finish')) : (i.modelNumber || '101');
          }).join(', '),
          productName: `Cart RFQ (${wishlist.length} ${wishlist.length === 1 ? 'item' : 'items'})`,
          selectedVariant: wishlist.map(i => {
            const isCustom = Boolean(
              i.id?.startsWith('custom-') || 
              i.categoryId === 'custom-factory-order' || 
              i.modelNumber?.toUpperCase().startsWith('CUSTOM-') ||
              i.slug?.startsWith('custom-')
            );
            const u = i.customUnit || (i.configSummary?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i)?.[2]) || 'pcs';
            if (isCustom) {
              const type = (i.supplyPrefix === 'SKD' || i.supplyMode === 'skd' || i.modelNumber === 'SKD') ? 'SKD' : 'Finish';
              const desc = (i.name || i.description || i.configSummary || '').trim();
              return `${type} ${desc} (${i.orderQuantity || 1} ${u})`;
            }
            return `${i.modelNumber} (${i.orderQuantity || 10} ${u})`;
          }).join(' • '),
          quantity: wishlist.reduce((acc, i) => acc + (Number(i.orderQuantity) || 10), 0),
          message: msg,
          orderInstructions: shareInstructions.trim() || undefined,
          shareInstructions: shareInstructions.trim() || undefined,
          inquiryItems: wishlist.map((it, idx) => {
            const isCustom = Boolean(
              it.id?.startsWith('custom-') || 
              it.categoryId === 'custom-factory-order' || 
              it.modelNumber?.toUpperCase().startsWith('CUSTOM-') ||
              it.slug?.startsWith('custom-')
            );
            const prefix = it.supplyPrefix || (it.supplyMode === 'skd' ? 'Complete SKD' : it.supplyMode === 'housing' ? 'Housing' : 'Finish');
            const qty = typeof it.orderQuantity === 'number' && !isNaN(it.orderQuantity) && it.orderQuantity > 0
              ? it.orderQuantity
              : (parseInt(String(it.orderQuantity || '10').replace(/[^0-9]/g, ''), 10) || 10);
            const itemUnit = it.customUnit || (it.configSummary?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i)?.[2]) || 'Pcs';

            if (isCustom) {
              let cleanDesc = (it.name || it.description || it.configSummary || '').trim();
              cleanDesc = cleanDesc.replace(/\s*\(\s*\d+\s*[a-zA-Z]+\s*\)\s*$/gi, '').trim();
              cleanDesc = cleanDesc.replace(/\s*·\s*\d+\s*[a-zA-Z]+\s*$/gi, '').trim();
              cleanDesc = cleanDesc.replace(/^(?:Custom Order|Finish|SKD)\s*-\s*(?:Model\s*[a-zA-Z0-9_-]+|CUSTOM-\d+)\s*-\s*/i, '').trim();
              const type = (it.supplyPrefix === 'SKD' || it.supplyMode === 'skd' || it.modelNumber === 'SKD') ? 'SKD' : 'Finish';
              return {
                id: `item-${Date.now()}-${idx}`,
                isCustom: true,
                itemType: type,
                modelNumber: type,
                productName: cleanDesc || 'Custom Item',
                variant: cleanDesc || 'Custom Item',
                description: cleanDesc || 'Custom Item',
                quantity: qty,
                unit: itemUnit,
                status: 'active'
              };
            }

            let cleanConfig = (it.configSummary || '').replace(/•?\s*\d+\s*(?:pcs|pieces)/gi, '').trim();
            if (!cleanConfig) {
              const cleanWatt = it.selectedWattage || (it.wattage ? it.wattage.split(/[\/,]/)[0].trim() : '');
              const cleanShape = it.selectedShape || (it.shape ? it.shape.split(/[\/,]/)[0].trim() : '');
              const cleanBody = it.selectedBodyColor || (it.bodyColor ? it.bodyColor.split(/[\/,]/)[0].trim() : '');
              const cleanReflector = it.selectedReflector || (it.reflectorColor ? it.reflectorColor.split(/[\/,]/)[0].trim() : '');
              const cleanCct = it.selectedCct || (it.cct ? it.cct.split(/[\/,]/)[0].trim() : '');
              const cleanDriver = it.selectedDriver || (it.driverOption ? it.driverOption.split(/[\/,]/)[0].trim() : '');
              cleanConfig = [cleanWatt, cleanShape, cleanBody, cleanReflector, cleanCct, cleanDriver].filter(Boolean).join(' · ');
            }
            const rawModel = (it.modelNumber || '').trim();
            const cleanModel = rawModel.replace(/^Model\s+/i, '').trim();

            return {
              id: `item-${Date.now()}-${idx}`,
              modelNumber: cleanModel,
              productName: it.name || `Model ${cleanModel}`,
              variant: `${prefix}${cleanConfig ? ` · ${cleanConfig}` : ''}`,
              quantity: qty,
              unit: itemUnit,
              status: 'active'
            };
          }),
          items: wishlist.map((it, idx) => {
            const isCustom = Boolean(
              it.id?.startsWith('custom-') || 
              it.categoryId === 'custom-factory-order' || 
              it.modelNumber?.toUpperCase().startsWith('CUSTOM-') ||
              it.slug?.startsWith('custom-')
            );
            const prefix = it.supplyPrefix || (it.supplyMode === 'skd' ? 'Complete SKD' : it.supplyMode === 'housing' ? 'Housing' : 'Finish');
            const qty = typeof it.orderQuantity === 'number' && !isNaN(it.orderQuantity) && it.orderQuantity > 0
              ? it.orderQuantity
              : (parseInt(String(it.orderQuantity || '10').replace(/[^0-9]/g, ''), 10) || 10);
            const itemUnit = it.customUnit || (it.configSummary?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i)?.[2]) || 'Pcs';

            if (isCustom) {
              let cleanDesc = (it.name || it.description || it.configSummary || '').trim();
              cleanDesc = cleanDesc.replace(/\s*\(\s*\d+\s*[a-zA-Z]+\s*\)\s*$/gi, '').trim();
              cleanDesc = cleanDesc.replace(/\s*·\s*\d+\s*[a-zA-Z]+\s*$/gi, '').trim();
              cleanDesc = cleanDesc.replace(/^(?:Custom Order|Finish|SKD)\s*-\s*(?:Model\s*[a-zA-Z0-9_-]+|CUSTOM-\d+)\s*-\s*/i, '').trim();
              const type = (it.supplyPrefix === 'SKD' || it.supplyMode === 'skd' || it.modelNumber === 'SKD') ? 'SKD' : 'Finish';
              return {
                id: `item-${Date.now()}-${idx}`,
                isCustom: true,
                itemType: type,
                modelNumber: type,
                productName: cleanDesc || 'Custom Item',
                variant: cleanDesc || 'Custom Item',
                description: cleanDesc || 'Custom Item',
                quantity: qty,
                unit: itemUnit,
                status: 'active'
              };
            }

            let cleanConfig = (it.configSummary || '').replace(/•?\s*\d+\s*(?:pcs|pieces)/gi, '').trim();
            if (!cleanConfig) {
              const cleanWatt = it.selectedWattage || (it.wattage ? it.wattage.split(/[\/,]/)[0].trim() : '');
              const cleanShape = it.selectedShape || (it.shape ? it.shape.split(/[\/,]/)[0].trim() : '');
              const cleanBody = it.selectedBodyColor || (it.bodyColor ? it.bodyColor.split(/[\/,]/)[0].trim() : '');
              const cleanReflector = it.selectedReflector || (it.reflectorColor ? it.reflectorColor.split(/[\/,]/)[0].trim() : '');
              const cleanCct = it.selectedCct || (it.cct ? it.cct.split(/[\/,]/)[0].trim() : '');
              const cleanDriver = it.selectedDriver || (it.driverOption ? it.driverOption.split(/[\/,]/)[0].trim() : '');
              cleanConfig = [cleanWatt, cleanShape, cleanBody, cleanReflector, cleanCct, cleanDriver].filter(Boolean).join(' · ');
            }
            const rawModel = (it.modelNumber || '').trim();
            const cleanModel = rawModel.replace(/^Model\s+/i, '').trim();

            return {
              id: `item-${Date.now()}-${idx}`,
              modelNumber: cleanModel,
              productName: it.name || `Model ${cleanModel}`,
              variant: `${prefix}${cleanConfig ? ` · ${cleanConfig}` : ''}`,
              quantity: qty,
              unit: itemUnit,
              status: 'active'
            };
          }),
          inquiryPiRequired,
          inquiryPiInstructions: inquiryPiRequired ? inquiryPiInstructions.trim() : undefined,
          source: isRepOrAdmin ? 'sales_rep_multi_model_cart' : 'customer_cart_rfq_whatsapp'
        })
      });
    } catch (e) {
      console.warn('Could not log RFQ to CRM:', e);
    }

    if (cleanTargetPhone) {
      const url = `https://wa.me/${cleanTargetPhone}?text=${encodeURIComponent(msg)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    }

    // Automatically clear cart completely, reset instructions, and close drawer
    setShareInstructions('');
    clearWishlist();
    closeWishlist();
  };

  const getSupplyBadge = (prefix?: string, mode?: string) => {
    const resolved = prefix || (mode === 'skd' ? 'Complete SKD' : mode === 'housing' ? 'Housing' : 'Finish');
    if (resolved === 'Complete SKD' || mode === 'skd') {
      return (
        <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px] rounded-md">
          Complete SKD
        </span>
      );
    }
    if (resolved === 'Housing' || mode === 'housing') {
      return (
        <span className="px-2 py-0.5 bg-slate-100 text-slate-800 border border-slate-300 font-bold text-[10px] rounded-md">
          Housing
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 font-bold text-[10px] rounded-md">
        Finish
      </span>
    );
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
        <div 
          className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-300"
          onClick={(e) => e.stopPropagation()}
          id="wishlist-drawer"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center">
                <ShoppingCart className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-base text-white">
                    Procurement Cart / RFQ
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500 text-slate-950">
                    {wishlist.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {isRepOrAdmin 
                    ? (targetCustomer ? `Multi-Model Order for ${targetCustomer.shopName}` : 'Select Customer for Multi-Model Order')
                    : (currentUser 
                        ? `${currentUser.shopName} • Assigned to ${assignedRep?.name || 'Sales Desk'}`
                        : 'Wholesale lighting procurement specifications list')}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <button
                onClick={closeWishlist}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                title="Close Cart"
              >
                <X className="w-5 h-5" />
              </button>
              {wishlist.length > 0 && (
                <button
                  type="button"
                  onClick={clearWishlist}
                  className="px-2 py-0.5 rounded-md text-[11px] font-bold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border border-rose-500/30 transition-all cursor-pointer shadow-2xs"
                  title="Clear all items from cart"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          {/* Sales Rep Active Client Context Bar */}
          {isRepOrAdmin && (
            <div className="p-3 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Store className="w-4 h-4 text-amber-600 shrink-0" />
                {targetCustomer ? (
                  <div className="text-xs truncate">
                    <span className="text-slate-600">Client: </span>
                    <strong className="text-slate-900">{targetCustomer.shopName}</strong>
                    <span className="text-slate-500 text-[11px] ml-1">({targetCustomer.city} • +91 {targetCustomer.mobile})</span>
                  </div>
                ) : (
                  <span className="text-xs text-amber-800 font-semibold">
                    No customer selected yet
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsCustomerModalOpen(true)}
                className="px-2.5 py-1 bg-white hover:bg-amber-50 text-amber-800 text-xs font-bold rounded-lg border border-amber-300 shadow-2xs transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
              >
                <Edit2 className="w-3 h-3 text-amber-700" />
                <span>{targetCustomer ? 'Change' : 'Select'}</span>
              </button>
            </div>
          )}

          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {wishlist.length === 0 ? (
              <div className="text-center py-16 px-4 space-y-3">
                <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                  <ShoppingCart className="w-8 h-8 stroke-1" />
                </div>
                <h4 className="font-bold text-slate-800 text-sm">
                  Your cart is empty
                </h4>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  Go to any product page to configure and add finished, SKD, or housing fixtures to your cart.
                </p>
                <div className="flex items-center justify-center gap-2 mt-2">
                  <button
                    onClick={closeWishlist}
                    className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Browse Catalogue
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeWishlist();
                      window.dispatchEvent(new CustomEvent('open-custom-order-modal', { detail: { origin: 'cart' } }));
                    }}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Place Custom Order</span>
                  </button>
                </div>
              </div>
            ) : (
              wishlist.map((item) => (
                <div 
                  key={item.wishlistId || item.id}
                  className="p-3 bg-white border border-slate-200 hover:border-amber-300 rounded-2xl flex items-center gap-3 transition-colors shadow-2xs group"
                >
                  {item.mainImage && item.mainImage.trim() ? (
                    <img 
                      src={item.mainImage.trim()} 
                      alt={item.name}
                      className="w-16 h-16 object-contain bg-slate-50 rounded-xl p-1 shrink-0 border border-slate-100" 
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-100 shrink-0 flex items-center justify-center text-slate-400">
                      <Package className="w-6 h-6 stroke-[1.2]" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {getSupplyBadge(item.supplyPrefix, item.supplyMode)}
                      {!Boolean(
                        item.id?.startsWith('custom-') || 
                        item.categoryId === 'custom-factory-order' || 
                        item.modelNumber === 'Finish' || 
                        item.modelNumber === 'SKD' ||
                        item.modelNumber?.toUpperCase().startsWith('CUSTOM-')
                      ) && (
                        <span className="px-1.5 py-0.5 bg-slate-900 text-amber-400 font-mono font-bold text-[10px] rounded">
                          {item.modelNumber}
                        </span>
                      )}
                    </div>

                    <h5 className="font-bold text-xs text-slate-900 truncate mt-1">
                      {item.name}
                    </h5>

                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 truncate">
                      {item.configSummary ? (
                        <span className="truncate">{item.configSummary}</span>
                      ) : item.wattage ? (
                        <span className="flex items-center gap-0.5 text-amber-700 font-semibold">
                          <Zap className="w-3 h-3 text-amber-500" />
                          <span>{item.wattage}</span>
                        </span>
                      ) : null}
                    </div>

                    {/* Quantity Selector Control */}
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-[11px] font-bold text-slate-500">Qty:</span>
                      <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            const currentQty = item.orderQuantity || 10;
                            updateWishlistItemQuantity(item.wishlistId || item.id, Math.max(1, currentQty - 5));
                          }}
                          className="p-1 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          title="Decrease Qty"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 font-mono text-xs font-bold text-slate-900">
                          {item.orderQuantity || 10}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const currentQty = item.orderQuantity || 10;
                            updateWishlistItemQuantity(item.wishlistId || item.id, currentQty + 5);
                          }}
                          className="p-1 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          title="Increase Qty"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-[10px] text-slate-600 font-bold">
                        {item.customUnit || (item.configSummary?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i)?.[2]) || 'Pcs'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 shrink-0">
                    {(!item.slug || !item.slug.startsWith('custom-')) && (
                      <button
                        onClick={() => {
                          closeWishlist();
                          onOpenProduct?.(item.slug);
                        }}
                        className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                        title="View Product Details"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      onClick={() => removeFromWishlist(item.wishlistId || item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="Remove from Cart"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer Actions (Only when items exist) */}
          {wishlist.length > 0 && (
            <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 shrink-0 space-y-3">
              {/* Share Instructions Textarea */}
              <div className="space-y-1">
                <label className="block text-xs font-extrabold text-slate-800 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-amber-600" />
                    <span>Order Instructions</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">Optional</span>
                </label>
                <textarea
                  value={shareInstructions}
                  onChange={(e) => setShareInstructions(e.target.value)}
                  placeholder="Add specific factory production notes, packaging preferences, transport (e.g. Maruti Courier LR), or urgent dispatch instructions..."
                  rows={2}
                  className="w-full px-3 py-2 bg-white text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 outline-none resize-none transition-all placeholder:text-slate-400 text-slate-900 shadow-2xs"
                />
              </div>

              {/* Estimate PI Option */}
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inquiryPiRequired}
                    onChange={(e) => setInquiryPiRequired(e.target.checked)}
                    className="w-4 h-4 text-amber-600 rounded border-gray-300 focus:ring-amber-500"
                  />
                  <div>
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-amber-600" />
                      Request Estimate PI
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      Official commercial quote will be prepared by accounts before production.
                    </span>
                  </div>
                </label>

                {inquiryPiRequired && (
                  <textarea
                    value={inquiryPiInstructions}
                    onChange={(e) => setInquiryPiInstructions(e.target.value)}
                    placeholder="Specify special PI instructions (rates, GST, advance payment terms)..."
                    rows={1}
                    className="w-full px-2.5 py-1.5 bg-white text-xs border border-amber-300 rounded-lg outline-none focus:ring-1 focus:ring-amber-500"
                  />
                )}
              </div>

              {/* Inactive Representative Security Notice */}
              {isOrderingBlockedDueToRep && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/40 rounded-xl space-y-1.5 text-xs text-amber-950">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Ordering Temporarily Paused</span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Your account is linked to Sales Representative <strong>{assignedRep?.name || 'Assigned Representative'}</strong>, whose account is currently inactive. You can continue browsing products, but order placement is temporarily held. Please contact our factory administration to reassign your ordering account.
                  </p>
                  <a
                    href={`https://wa.me/917990101414?text=${encodeURIComponent(`Hello Admin, my assigned sales representative (${assignedRep?.name || 'Representative'}) is currently inactive. Please reassign my trade account (${currentUser?.shopName || 'Shop'}) so I can place orders.`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] rounded-lg mt-1"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Contact Factory Admin on WhatsApp</span>
                  </a>
                </div>
              )}

              {/* Unauthenticated Login Wall Banner */}
              {!isAuthenticated && !currentUser && !salesRepUser && (
                <div className="p-3 bg-slate-900 text-white rounded-xl space-y-1.5 text-xs shadow-sm">
                  <div className="flex items-center gap-1.5 font-bold text-amber-400">
                    <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Trade Account Required for Ordering</span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Commercial order submission, custom fabrication, and verified pricing require an active Trade Account ID & password.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      closeWishlist();
                      openAuthModal('login');
                    }}
                    className="w-full mt-1 py-2 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer"
                  >
                    Sign In / Register to Place Order →
                  </button>
                </div>
              )}

              {/* Custom Order Trigger (Exact same action as floating button) */}
              <button
                type="button"
                disabled={isOrderingBlockedDueToRep}
                onClick={() => {
                  if (!isAuthenticated && !currentUser && !salesRepUser) {
                    closeWishlist();
                    openAuthModal('login');
                    return;
                  }
                  closeWishlist();
                  window.dispatchEvent(new CustomEvent('open-custom-order-modal', { detail: { origin: 'cart' } }));
                }}
                className={`w-full py-2.5 px-3 font-bold text-xs rounded-xl border flex items-center justify-center gap-2 transition-all shadow-2xs ${
                  isOrderingBlockedDueToRep
                    ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                    : 'bg-amber-50 hover:bg-amber-100/90 text-amber-950 border-amber-300 hover:border-amber-400 cursor-pointer'
                }`}
                id="btn-cart-add-custom-item"
              >
                <Plus className="w-4 h-4 text-amber-600" />
                <span>Place Custom Factory Order (Unlisted Models)</span>
              </button>

              {/* Direct WhatsApp Share Entire List */}
              <button
                type="button"
                disabled={isOrderingBlockedDueToRep}
                onClick={handleShareEntireWishlistWhatsApp}
                className={`w-full py-3.5 px-4 font-black text-sm rounded-2xl flex items-center justify-center gap-2.5 shadow-lg transition-all ${
                  isOrderingBlockedDueToRep
                    ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed shadow-none'
                    : !isAuthenticated && !currentUser && !salesRepUser
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer shadow-amber-950/20'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/20 hover:scale-[1.01] active:scale-98 cursor-pointer'
                }`}
                id="wishlist-share-whatsapp-btn"
                title={isOrderingBlockedDueToRep ? "Ordering paused due to inactive representative" : "Send full structured order inquiry"}
              >
                {isOrderingBlockedDueToRep ? (
                  <>
                    <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Ordering Paused (Rep Inactive)</span>
                  </>
                ) : !isAuthenticated && !currentUser && !salesRepUser ? (
                  <>
                    <Lock className="w-4 h-4 text-slate-950 shrink-0" />
                    <span>Sign In to Send Order ({wishlist.length})</span>
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-4 h-4 fill-white shrink-0" />
                    <span>
                      {isRepOrAdmin && targetCustomer
                        ? `Send Order to ${targetCustomer.shopName} (${wishlist.length})`
                        : `Send Order Inquiry on WhatsApp (${wishlist.length})`}
                    </span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-center text-slate-500">
                {isOrderingBlockedDueToRep
                  ? 'Orders are held until account is reassigned to an active sales representative.'
                  : !isAuthenticated && !currentUser && !salesRepUser
                  ? 'Secure trade ordering requires account login'
                  : isRepOrAdmin 
                  ? (targetCustomer 
                      ? `Quote will open on WhatsApp to customer (+91 ${cleanDigits})` 
                      : 'Please select a customer before sending')
                  : (currentUser 
                      ? `Order will be sent to your assigned sales desk (+91 ${cleanDigits})` 
                      : 'Direct WhatsApp inquiry with complete specifications')}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Modal for selecting or changing customer from Cart Drawer */}
      <SelectCustomerForCartModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        onSelectCustomer={(cust) => {
          setTargetCustomer(cust);
          setIsCustomerModalOpen(false);
        }}
        currentSelected={targetCustomer}
      />
    </>
  );
};
