import React from 'react';
import { Store, Building2, MapPin } from 'lucide-react';

export interface ShopCardTitleProps {
  shopName?: string;
  contactPerson?: string;
  createdByName?: string;
  shopLogoUrl?: string;
  city?: string;
  className?: string;
  doubleSize?: boolean;
}

export const ShopCardTitle: React.FC<ShopCardTitleProps> = ({
  shopName,
  contactPerson,
  createdByName,
  shopLogoUrl,
  city,
  className = '',
  doubleSize = false
}) => {
  const rawShop = shopName?.trim() || '';
  const isGenericShop = !rawShop || ['trade buyer shop', 'direct b2b buyer', 'b2b client', 'walk-in client', 'end user'].includes(rawShop.toLowerCase());
  const displayName = (!isGenericShop ? rawShop : (contactPerson?.trim() || rawShop)) || 'Trade Buyer Shop';
  const showContact = Boolean(contactPerson?.trim() && contactPerson.trim().toLowerCase() !== displayName.toLowerCase());

  const logoClasses = doubleSize 
    ? 'w-13 h-13 sm:w-16 sm:h-16 rounded-2xl'
    : 'w-8 h-8 sm:w-9 sm:h-9 rounded-xl';

  const titleClasses = doubleSize
    ? 'text-2xl sm:text-3xl md:text-4xl font-black text-slate-950 tracking-tight leading-tight'
    : 'h-8 max-h-8 min-w-0 max-w-full flex-1 overflow-hidden text-sm sm:h-9 sm:max-h-9 sm:text-base font-black text-slate-900 tracking-tight leading-tight line-clamp-2 break-words';
  const titleFontSize = !doubleSize
    ? (displayName.length > 42 ? '12px' : displayName.length > 29 ? '13px' : undefined)
    : undefined;

  return (
    <div className={`flex items-center gap-2 sm:gap-3 min-w-0 ${className}`}>
      {/* Shop Logo Image or Storefront Avatar Icon */}
      {shopLogoUrl ? (
        <div className={`${logoClasses} bg-slate-100 border border-slate-200 overflow-hidden shrink-0 shadow-2xs flex items-center justify-center`}>
          <img
            src={shopLogoUrl}
            alt={displayName}
            className="w-full h-full object-cover"
            onError={(e) => {
              // Fallback on image load error
              e.currentTarget.style.display = 'none';
              if (e.currentTarget.parentElement) {
                e.currentTarget.parentElement.classList.add('bg-amber-500', 'text-slate-950');
              }
            }}
          />
        </div>
      ) : (
        <div className={`${logoClasses} bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center font-black text-xs sm:text-sm shrink-0 shadow-2xs border border-amber-300`}>
          <Store className={doubleSize ? 'w-7 h-7 sm:w-8 sm:h-8 text-slate-950 shrink-0' : 'w-4 h-4 sm:w-4.5 sm:h-4.5 text-slate-950 shrink-0'} />
        </div>
      )}

      {/* Shop Name Title, Contact Person & City */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className={titleClasses} style={titleFontSize ? { fontSize: titleFontSize } : undefined}>
            {displayName}
          </h3>
          {showContact && (
            <span className="text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md shrink-0">
              Contact: {contactPerson}
            </span>
          )}
          {city && (
            <span className={`inline-flex items-center gap-1 font-bold text-slate-700 bg-slate-100 border border-slate-200 shrink-0 ${
              doubleSize ? 'text-xs sm:text-sm px-2.5 py-1 rounded-full' : 'text-[10px] sm:text-xs px-2 py-0.5 rounded-full'
            }`}>
              <MapPin className={doubleSize ? 'w-3.5 h-3.5 text-slate-500 shrink-0' : 'w-3 h-3 text-slate-400 shrink-0'} />
              <span>{city}</span>
            </span>
          )}
        </div>
        {createdByName && (
          <div className="text-[10px] text-slate-500 font-medium mt-0.5 flex items-center gap-1">
            <span>Created by:</span> <strong className="text-slate-700 font-semibold">{createdByName}</strong>
          </div>
        )}
      </div>
    </div>
  );
};
