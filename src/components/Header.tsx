import React, { useState, useRef, useEffect } from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useWishlist } from '../context/WishlistContext';
import { DynamicBrandLogo } from './logos/DynamicBrandLogo';
import { SidebarMenuDrawer } from './SidebarMenuDrawer';
import { 
  Search, 
  Menu, 
  X, 
  ShoppingCart, 
  Store, 
  Briefcase, 
  LogIn, 
  ChevronRight,
  ShieldCheck,
  Package
} from 'lucide-react';
import { UserAvatar } from './common/UserAvatar';

interface HeaderProps {
  currentView: string;
  setCurrentView: (view: string) => void;
  onOpenProduct: (slugOrId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({ currentView, setCurrentView, onOpenProduct }) => {
  const { settings, products, searchQuery, setSearchQuery, isAdminAuthenticated, adminUser } = useCatalogue();
  const { currentUser, salesRepUser, memberUser, memberRole, role, openAuthModal } = useCustomerAuth();
  const { wishlistCount, openWishlist } = useWishlist();

  const isAuthedAdmin = Boolean(
    isAdminAuthenticated || 
    adminUser || 
    (typeof window !== 'undefined' && localStorage.getItem('hoc_admin_token'))
  );

  const isRepOrAdmin = Boolean(
    salesRepUser || 
    role === 'sales_rep' || 
    role === 'admin' || 
    isAuthedAdmin
  );

  const [isMenuDrawerOpen, setIsMenuDrawerOpen] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);

  // Filter search suggestions
  const searchResults = searchQuery.trim().length > 1 
    ? products
        .filter(p => p.status === 'active')
        .filter(p => 
          p.modelNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.categoryName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.wattage?.toLowerCase().includes(searchQuery.toLowerCase())
        )
        .slice(0, 6)
    : [];

  // Close search dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto focus mobile search input when opened
  useEffect(() => {
    if (isMobileSearchOpen && mobileSearchRef.current) {
      mobileSearchRef.current.focus();
    }
  }, [isMobileSearchOpen]);

  const handleSelectProduct = (slug: string) => {
    setIsSearchFocused(false);
    setIsMobileSearchOpen(false);
    setSearchQuery('');
    onOpenProduct(slug);
  };

  return (
    <>
      <header data-theme-navigation="true" className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-2xs" id="main-header">
        
        {/* Main Header Bar - Compact & Responsive (h-12 on mobile, h-16 on tablet/desktop) */}
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-12 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-4 min-w-0 w-full overflow-hidden">
          
          {/* Left: Dual Brand Logo */}
          <div 
            onClick={() => { 
              setCurrentView('home'); 
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }} 
            className="flex items-center gap-1 sm:gap-2.5 cursor-pointer group shrink-0 max-w-[45%] xs:max-w-none"
            id="brand-logo-button"
            title={`${settings.companyName} - ${settings.tagline}`}
          >
            {/* 1. HOC Light Logo */}
            {settings.headerShowHocLogo !== false && (
              <div className="flex items-center shrink-0">
                <DynamicBrandLogo 
                  type="hoc"
                  variant="compact"
                  className="h-8 xs:h-9 sm:h-9 w-auto object-contain transition-transform group-hover:scale-102"
                />
              </div>
            )}

            {/* Separator */}
            {settings.headerShowHocLogo !== false && settings.headerShowLactoLogo !== false && (
              <div className="h-4 sm:h-6 w-[1.5px] bg-slate-200 rounded-full mx-0.5 shrink-0" />
            )}

            {/* 2. Lacto Enterprise SKD Logo */}
            {settings.headerShowLactoLogo !== false && (
              <div className="flex items-center shrink-0">
                <DynamicBrandLogo 
                  type="lacto"
                  variant="compact"
                  className="h-8 xs:h-9 sm:h-9 w-auto object-contain transition-transform group-hover:scale-102" 
                />
              </div>
            )}
          </div>

          {/* Center: Search Bar on Tablet & Desktop */}
          <div ref={searchContainerRef} className="relative flex-1 max-w-xs sm:max-w-sm lg:max-w-md hidden md:block">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                placeholder={settings.headerSearchPlaceholder || "Search model, category, wattage..."}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchFocused(true);
                }}
                onFocus={() => setIsSearchFocused(true)}
                className="w-full pl-8 pr-7 py-1.5 bg-slate-50 hover:bg-slate-100/80 focus:bg-white text-xs border border-slate-200 focus:border-amber-500 rounded-xl outline-hidden transition-all shadow-2xs font-medium"
                id="header-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Desktop Search Suggestions Dropdown */}
            {isSearchFocused && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50 animate-in fade-in duration-150">
                <div className="p-2 border-b border-slate-100 flex items-center justify-between text-[11px] font-bold text-slate-500 bg-slate-50">
                  <span>Found {searchResults.length} Products</span>
                  <button 
                    type="button"
                    onClick={() => {
                      setCurrentView('products');
                      setIsSearchFocused(false);
                    }}
                    className="text-amber-700 hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {searchResults.map((prod) => (
                    <div
                      key={prod.id}
                      onClick={() => handleSelectProduct(prod.slug)}
                      className="p-2.5 hover:bg-amber-50/60 cursor-pointer flex items-center gap-3 transition-colors group"
                    >
                      {prod.mainImage && prod.mainImage.trim() ? (
                        <img
                          src={prod.mainImage.trim()}
                          alt={prod.name}
                          className="w-9 h-9 object-contain rounded-lg bg-slate-50 p-1 border border-slate-100 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-100 shrink-0 flex items-center justify-center text-slate-400">
                          <Package className="w-4 h-4" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900 text-xs group-hover:text-amber-700">
                            {prod.modelNumber}
                          </span>
                          {prod.wattage && (
                            <span className="text-[10px] px-1 py-0.2 bg-slate-100 text-slate-700 font-semibold rounded">
                              {prod.wattage}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">{prod.name}</p>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-amber-600 transition-colors shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Action Controls: Account Badge + Wishlist/Cart + Menu (Compact on Mobile) */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0 min-w-0">
            
            {/* Login / Account Badge (Desktop/Tablet & Mobile - Truncated for zero overflow) */}
            {isAuthedAdmin ? (
              <button
                type="button"
                onClick={() => setCurrentView('admin-panel')}
                className="flex items-center gap-1 py-1 px-2 sm:px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black transition-all shadow-xs cursor-pointer border border-amber-600/30 max-w-[95px] xs:max-w-[120px] sm:max-w-[180px] shrink min-w-0"
                id="header-admin-portal-btn"
                title="Return to Admin Portal"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                <span className="truncate text-[11px] sm:text-xs">Admin</span>
              </button>
            ) : (salesRepUser || memberRole === 'SALES_REPRESENTATIVE') ? (
              <button
                type="button"
                onClick={() => {
                  window.location.hash = 'rep-dashboard';
                  setCurrentView('rep-dashboard');
                }}
                className="flex items-center gap-1 py-1 px-2 sm:px-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer max-w-[95px] xs:max-w-[125px] sm:max-w-[160px] shrink min-w-0"
                title={`Logged in as Sales Rep ${salesRepUser?.name || memberUser?.name || 'Representative'}`}
              >
                <UserAvatar
                  src={salesRepUser?.photoUrl || salesRepUser?.avatarUrl || memberUser?.photoUrl || memberUser?.avatarUrl}
                  name={salesRepUser?.name || memberUser?.name || 'Sales Rep'}
                  size="xs"
                  shape="circle"
                  fallbackIcon={<Briefcase className="w-2.5 h-2.5 text-blue-900" />}
                />
                <span className="truncate text-[11px] sm:text-xs">{salesRepUser?.name || memberUser?.name || 'Rep Portal'}</span>
              </button>
            ) : (currentUser || (memberRole as any) === 'CUSTOMER' || (memberRole as any) === 'customer') ? (
              <button
                type="button"
                onClick={() => {
                  window.location.hash = 'customer-dashboard';
                  setCurrentView('customer-dashboard');
                }}
                className="flex items-center gap-1 py-1 px-2 sm:px-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer max-w-[100px] xs:max-w-[130px] sm:max-w-[170px] shrink min-w-0"
                title={`Logged in as ${currentUser?.shopName || memberUser?.name || 'Customer'}`}
              >
                <UserAvatar
                  src={currentUser?.photoUrl || currentUser?.shopLogoUrl}
                  name={currentUser?.shopName || 'Shop'}
                  size="xs"
                  shape="circle"
                  fallbackIcon={<Store className="w-2.5 h-2.5 text-slate-900" />}
                />
                <span className="truncate text-[11px] sm:text-xs">{currentUser?.shopName || memberUser?.name || 'Dashboard'}</span>
              </button>
            ) : memberUser ? (
              <button
                type="button"
                onClick={() => {
                  if (memberRole === 'STORE_KEEPER_WAREHOUSE') {
                    setCurrentView('store-keeper');
                  } else if (memberRole === 'PRODUCTION_TEAM') {
                    setCurrentView('production-manager');
                  } else if (memberRole === 'ACCOUNTING') {
                    setCurrentView('accounting-dashboard');
                  } else {
                    setCurrentView('factory-manager');
                  }
                }}
                className="flex items-center gap-1 py-1 px-2 sm:px-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer max-w-[95px] xs:max-w-[125px] sm:max-w-[160px] shrink min-w-0"
                title={`Logged in as ${memberUser.name}`}
              >
                <UserAvatar
                  src={memberUser.photoUrl || memberUser.avatarUrl}
                  name={memberUser.name}
                  size="xs"
                  shape="circle"
                  fallbackIcon={<ShieldCheck className="w-2.5 h-2.5 text-amber-900" />}
                />
                <span className="truncate text-[11px] sm:text-xs">{memberUser.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="hidden sm:flex items-center gap-1.5 py-1.5 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-extrabold transition-all shadow-2xs cursor-pointer"
                id="header-login-quick-btn"
                title="Authorized Portal Sign In"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </button>
            )}

            {/* Cart Button Shortcut (with live count badge) - Customers or Rep/Admin with items */}
            {(!isRepOrAdmin || wishlistCount > 0) && (
              <button
                type="button"
                onClick={openWishlist}
                className="relative p-1.5 sm:px-3 sm:py-1.5 rounded-xl bg-slate-100/80 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition-all flex items-center gap-1 cursor-pointer group shrink-0"
                id="header-cart-btn"
                aria-label="Cart"
                title="View Procurement Cart / RFQ"
              >
                <ShoppingCart className={`w-4 h-4 transition-transform group-hover:scale-110 ${wishlistCount > 0 ? 'text-blue-600' : 'text-slate-600'}`} />
                <span className="text-xs font-bold hidden sm:inline">Cart</span>
                {wishlistCount > 0 && (
                  <span className="px-1.5 py-0.2 bg-blue-600 text-white text-[10px] font-black rounded-full min-w-4 text-center">
                    {wishlistCount}
                  </span>
                )}
              </button>
            )}

            {/* Primary Menu Button */}
            <button
              type="button"
              onClick={() => setIsMenuDrawerOpen(true)}
              className="p-1.5 sm:px-3 sm:py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer shrink-0"
              id="header-main-menu-btn"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>
        </div>

        {/* ROW 2: Dedicated Sticky Mobile Search Bar Panel (Always Visible on Mobile View) */}
        <div className="block md:hidden border-t border-slate-200/80 bg-slate-100/90 dark:bg-slate-900/90 px-2.5 py-1.5 w-full relative">
          <div className="relative max-w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder={settings.headerSearchPlaceholder || "Search model, category, wattage..."}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchFocused(true);
              }}
              onFocus={() => setIsSearchFocused(true)}
              className="w-full pl-8 pr-7 py-1.5 bg-white text-xs border border-slate-200/90 focus:border-amber-500 rounded-xl outline-hidden font-medium shadow-2xs text-slate-900 placeholder:text-slate-400"
              id="header-mobile-sticky-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                aria-label="Clear Search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Mobile Search Suggestions Dropdown */}
          {isSearchFocused && searchResults.length > 0 && (
            <div className="absolute left-2.5 right-2.5 top-full mt-1 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50 animate-in fade-in duration-150">
              <div className="p-2 border-b border-slate-100 flex items-center justify-between text-[11px] font-bold text-slate-500 bg-slate-50">
                <span>Found {searchResults.length} Products</span>
                <button 
                  type="button"
                  onClick={() => {
                    setCurrentView('products');
                    setIsSearchFocused(false);
                  }}
                  className="text-amber-700 hover:underline cursor-pointer"
                >
                  View All
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {searchResults.map((prod) => (
                  <div
                    key={prod.id}
                    onClick={() => handleSelectProduct(prod.slug)}
                    className="p-2 hover:bg-amber-50/60 cursor-pointer flex items-center gap-2.5 transition-colors"
                  >
                    {prod.mainImage && prod.mainImage.trim() ? (
                      <img
                        src={prod.mainImage.trim()}
                        alt={prod.name}
                        className="w-8 h-8 object-contain rounded bg-slate-50 p-0.5 border border-slate-100 shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded bg-slate-50 border border-slate-100 shrink-0 flex items-center justify-center text-slate-400">
                        <Package className="w-4 h-4" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-900 text-xs">{prod.modelNumber}</span>
                        {prod.wattage && <span className="text-[10px] text-slate-500 font-medium">{prod.wattage}</span>}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{prod.name}</p>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>


      {/* Slide-out Navigation Drawer Menu */}
      <SidebarMenuDrawer
        isOpen={isMenuDrawerOpen}
        onClose={() => setIsMenuDrawerOpen(false)}
        currentView={currentView}
        setCurrentView={setCurrentView}
      />
    </>
  );
};
