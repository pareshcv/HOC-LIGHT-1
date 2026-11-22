import React, { useLayoutEffect, useRef, useState } from 'react';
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

  const compactTitleRef = useRef<HTMLHeadingElement | null>(null);
  const [compactTitleFontSize, setCompactTitleFontSize] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (doubleSize) return;
    const title = compactTitleRef.current;
    if (!title) return;

    const fitTitle = () => {
      const previousSize = title.style.fontSize;
      title.style.fontSize = '';
      const baseSize = Number.parseFloat(window.getComputedStyle(title).fontSize) || 16;
      let nextSize = baseSize;
      title.style.fontSize = `${nextSize}px`;

      while ((title.scrollHeight > title.clientHeight + 1 || title.scrollWidth > title.clientWidth + 1) && nextSize > 9) {
        nextSize = Math.max(9, nextSize - 0.5);
        title.style.fontSize = `${nextSize}px`;
      }

      title.style.fontSize = previousSize;
      setCompactTitleFontSize(nextSize < baseSize ? nextSize : null);
    };

    fitTitle();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fitTitle) : null;
    observer?.observe(title);
    return () => observer?.disconnect();
  }, [displayName, doubleSize]);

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

      {/* Mobile keeps the city badge directly after the full party name; desktop retains its existing right-aligned city layout. */}
      {doubleSize ? (
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2 flex-wrap">
            <h3 className="min-w-0 font-black text-slate-950 tracking-tight leading-tight break-words">
              {displayName}
            </h3>
            {city && (
              <span className="inline-flex items-center gap-1 font-bold text-slate-700 bg-slate-100 border border-slate-200 shrink-0 text-xs sm:text-sm px-2.5 py-1 rounded-full">
                <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>{city}</span>
              </span>
            )}
          </div>
          {showContact && (
            <span className="text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md shrink-0">
              Contact: {contactPerson}
            </span>
          )}
          {createdByName && (
            <div className="text-[10px] text-slate-500 font-medium mt-0.5 flex items-center gap-1">
              <span>Created by:</span> <strong className="text-slate-700 font-semibold">{createdByName}</strong>
            </div>
          )}
        </div>
      ) : (
        <div className="min-w-0 flex-1 flex flex-col justify-center">
          <div className="flex h-8 sm:h-9 md:hidden min-w-0 items-center justify-center">
            <h3
              ref={compactTitleRef}
              className="h-full w-full min-w-0 overflow-hidden flex items-center justify-center text-sm sm:text-base font-black text-slate-900 tracking-tight leading-[1.05] text-center break-words"
              style={compactTitleFontSize ? { fontSize: `${compactTitleFontSize}px` } : undefined}
            >
              <span className="max-w-full [overflow-wrap:anywhere]">
                {displayName}
                {city && (
                  <span className="inline-flex align-middle items-center gap-1 ml-1 font-bold text-slate-700 bg-slate-100 border border-slate-200 whitespace-nowrap text-[10px] sm:text-xs px-2 py-0.5 rounded-full">
                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>{city}</span>
                  </span>
                )}
              </span>
            </h3>
          </div>
          <div className="hidden md:flex md:h-9 min-w-0 items-center gap-2">
            <h3 className="h-full min-w-0 flex-1 overflow-hidden flex items-center justify-center text-sm sm:text-base font-black text-slate-900 tracking-tight leading-[1.05] text-center break-words [overflow-wrap:anywhere]">
              {displayName}
            </h3>
            {city && (
              <span className="inline-flex items-center gap-1 font-bold text-slate-700 bg-slate-100 border border-slate-200 shrink-0 text-[10px] sm:text-xs px-2 py-0.5 rounded-full">
                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                <span>{city}</span>
              </span>
            )}
          </div>
          {showContact && (
            <span className="text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md shrink-0">
              Contact: {contactPerson}
            </span>
          )}
          {createdByName && (
            <div className="text-[10px] text-slate-500 font-medium mt-0.5 flex items-center gap-1">
              <span>Created by:</span> <strong className="text-slate-700 font-semibold">{createdByName}</strong>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
};
