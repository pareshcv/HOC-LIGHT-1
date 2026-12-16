import React, { useState } from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useWishlist } from '../context/WishlistContext';
import { PWAInstallButton } from './PWAInstallButton';
import { DynamicBrandLogo } from './logos/DynamicBrandLogo';
import { ShareBrochureModal } from './ShareBrochureModal';
import { 
  X, 
  User, 
  Store, 
  ShoppingCart, 
  Download, 
  Phone, 
  Mail, 
  MapPin, 
  ChevronRight, 
  LogOut, 
  LogIn, 
  Briefcase, 
  ShieldCheck, 
  ExternalLink,
  Layers,
  Sparkles,
  Zap,
  Info,
  Smartphone,
  Share2
} from 'lucide-react';
import './executive-public-menu.css';

interface SidebarMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentView: string;
  setCurrentView: (view: string) => void;
}

export const SidebarMenuDrawer: React.FC<SidebarMenuDrawerProps> = ({
  isOpen,
  onClose,
  currentView,
  setCurrentView
}) => {
  const { settings, isAdminAuthenticated, adminUser, logoutAdmin } = useCatalogue();
  const { 
    currentUser, 
    salesRepUser, 
    memberUser,
    memberRole,
    role, 
    isAuthenticated, 
    logout, 
    openAuthModal 
  } = useCustomerAuth();
  const { wishlistCount, openWishlist } = useWishlist();

  const [isBrochureModalOpen, setIsBrochureModalOpen] = useState(false);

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

  if (!isOpen) return null;

  const handleDownloadBrochure = async (e: React.MouseEvent) => {
    e.preventDefault();
    try {
      const response = await fetch('/api/brochure/download');
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = settings.catalogPdfName || 'HOC_Lighting_Brochure.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => window.URL.revokeObjectURL(downloadUrl), 6000);
    } catch (err) {
      window.location.href = '/api/brochure/download';
    }
  };

  const navItems = isRepOrAdmin
    ? [
        { id: 'home', label: 'Home', icon: Zap },
        { id: 'products', label: 'All Products', icon: Layers },
        { id: 'categories', label: 'Categories', icon: Sparkles },
      ]
    : [
        { id: 'home', label: 'Home', icon: Zap },
        { id: 'products', label: 'All Products', icon: Layers },
        { id: 'categories', label: 'Categories', icon: Sparkles },
        { id: 'about', label: 'About Us', icon: Info },
        { id: 'contact', label: 'Contact & Factory', icon: Phone },
      ];

  return (
    <div data-theme-scope={isAuthedAdmin ? 'admin' : 'public'} data-theme-overlay="true" className="fixed inset-0 z-50 flex justify-end backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        data-theme-navigation
        className="w-full max-w-sm h-full shadow-2xl flex flex-col border-l animate-in slide-in-from-right duration-300"
        onClick={(e) => e.stopPropagation()}
        id="sidebar-navigation-drawer"
      >
        {/* Drawer Header */}
        <div data-theme-navigation className="px-3 py-2.5 sm:px-4 flex items-center justify-between border-b shrink-0">
          <div className="flex items-center gap-3">
            <DynamicBrandLogo type="hoc" variant="compact" className="h-8 w-auto" />
            <div>
              <h3 data-theme-foreground="navigation" className="font-extrabold text-base sm:text-lg text-[var(--theme-navigation-text,var(--theme-heading))] tracking-wide">
                HOC LIGHT • LACTO
              </h3>
              <p className="text-xs text-[var(--theme-navigation-muted,var(--theme-muted))] font-semibold">
                Official Trade Catalogue Menu
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            data-theme-button="close"
            className="p-2 rounded-xl transition-colors cursor-pointer"
            title="Close Menu"
            aria-label="Close Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* 1. Account & Login Section */}
          <div data-theme-surface-level="2" data-executive-public-menu-surface="account" className="rounded-2xl p-4 border">
            {isAuthedAdmin ? (
              // Admin Logged In
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-900 font-bold flex items-center justify-center text-sm border border-amber-500/40">
                    <ShieldCheck className="w-5 h-5 text-amber-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-bold text-xs text-slate-900 truncate">
                        {adminUser?.name || 'Administrator'}
                      </h4>
                      <span className="px-1.5 py-0.2 bg-amber-100 text-amber-900 text-[10px] font-black rounded border border-amber-200">
                        Admin Portal
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {adminUser?.email || ''}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 pt-1 border-t border-slate-200/80">
                  <button
                    onClick={() => {
                      onClose();
                      setCurrentView('admin-panel');
                    }}
                    data-theme-button="primary"
                    className="flex-1 py-2 px-3 bg-amber-500 hover:bg-amber-400 rounded-xl text-xs font-black transition-colors text-center shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                    id="menu-return-admin-btn"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Return to Admin Portal</span>
                  </button>
                  <button
                    onClick={() => {
                      logoutAdmin();
                      logout();
                      onClose();
                    }}
                    data-theme-button="logout"
                    className="p-2 rounded-xl transition-colors cursor-pointer"
                    title="Sign Out Admin"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (salesRepUser || memberRole === 'SALES_REPRESENTATIVE') ? (
              // Sales Rep Logged In
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-800 font-bold flex items-center justify-center text-sm border border-blue-500/40">
                    <Briefcase className="w-5 h-5 text-blue-700" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-bold text-xs text-slate-900 truncate">
                        {salesRepUser?.name || memberUser?.name || 'Representative'}
                      </h4>
                      <span className="px-1.5 py-0.2 bg-blue-100 text-blue-800 text-[10px] font-bold rounded">
                        Sales Rep
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {salesRepUser?.employeeId || memberUser?.memberId || ''} • {salesRepUser?.mobile || memberUser?.mobile || ''}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 pt-1 border-t border-slate-200/80">
                  <button
                    onClick={() => {
                      onClose();
                      window.location.hash = 'rep-dashboard';
                      setCurrentView('rep-dashboard');
                    }}
                    data-theme-button="primary"
                    className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors text-center cursor-pointer"
                  >
                    Rep CRM Portal
                  </button>
                  <button
                    onClick={() => {
                      logout();
                      onClose();
                    }}
                    data-theme-button="logout"
                    className="p-2 rounded-xl transition-colors cursor-pointer"
                    title="Logout"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (currentUser || (memberRole as any) === 'CUSTOMER' || (memberRole as any) === 'customer') ? (
              // Customer Logged In
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-800 font-bold flex items-center justify-center text-sm border border-amber-500/40">
                    <Store className="w-5 h-5 text-amber-700" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-bold text-xs text-slate-900 truncate">
                        {currentUser?.shopName || memberUser?.name || 'Client'}
                      </h4>
                      <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded">
                        Client
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {currentUser?.fullName || memberUser?.name || ''} • {currentUser?.city || 'Surat'}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 pt-1 border-t border-slate-200/80">
                  <button
                    onClick={() => {
                      onClose();
                      window.location.hash = 'customer-dashboard';
                      setCurrentView('customer-dashboard');
                    }}
                    data-theme-button="primary"
                    className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors text-center cursor-pointer"
                  >
                    My Dashboard
                  </button>
                  <button
                    onClick={() => {
                      logout();
                      onClose();
                    }}
                    data-theme-button="logout"
                    className="p-2 rounded-xl transition-colors cursor-pointer"
                    title="Logout"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : memberUser ? (
              // Operational Staff Member Logged In
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-800 font-bold flex items-center justify-center text-sm border border-amber-500/40">
                    <ShieldCheck className="w-5 h-5 text-amber-700" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-bold text-xs text-slate-900 truncate">
                        {memberUser.name}
                      </h4>
                      <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 text-[10px] font-bold rounded">
                        {memberRole === 'STORE_KEEPER_WAREHOUSE' ? 'Store Keeper' : memberRole === 'PRODUCTION_TEAM' ? 'Production' : memberRole === 'ACCOUNTING' ? 'Accounting' : 'Factory Head'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {memberUser.memberId} • {memberUser.mobile}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 pt-1 border-t border-slate-200/80">
                  <button
                    onClick={() => {
                      onClose();
                      if (memberRole === 'STORE_KEEPER_WAREHOUSE') {
                        window.location.hash = 'store-keeper';
                        setCurrentView('store-keeper');
                      } else if (memberRole === 'PRODUCTION_TEAM') {
                        window.location.hash = 'production-manager';
                        setCurrentView('production-manager');
                      } else if (memberRole === 'ACCOUNTING') {
                        window.location.hash = 'accounting';
                        setCurrentView('accounting-dashboard');
                      } else {
                        window.location.hash = 'factory-manager';
                        setCurrentView('factory-manager');
                      }
                    }}
                    data-theme-button="primary"
                    className="flex-1 py-2 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors text-center cursor-pointer"
                  >
                    Open Dashboard
                  </button>
                  <button
                    onClick={() => {
                      logout();
                      onClose();
                    }}
                    data-theme-button="logout"
                    className="p-2 rounded-xl transition-colors cursor-pointer"
                    title="Logout"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              // Not Logged In
              <div className="space-y-2.5 text-center">
                <div className="flex items-center justify-center gap-1.5 text-slate-800 font-bold text-xs">
                  <User className="w-4 h-4 text-amber-600" />
                  <span>B2B Client & Dealer Portal</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Login for trade prices, catalogue and formal quotations
                </p>
                <button
                  onClick={() => {
                    onClose();
                    openAuthModal('login');
                  }}
                  data-theme-button="primary"
                  className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-400 font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                  id="menu-login-btn"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In to Portal</span>
                </button>
              </div>
            )}
          </div>

          {/* 2. Single Install App Button (Exclusive location inside menu as requested) */}
          <div data-theme-surface-level="2" data-executive-public-menu-surface="mobile-app" className="rounded-2xl p-4 space-y-2.5 shadow-md">
            <div className="flex items-center gap-2 text-[var(--theme-heading)] font-bold text-sm">
              <Smartphone className="w-4 h-4" />
              <span>Mobile Application</span>
            </div>
            <p className="text-xs text-[var(--theme-muted)]">
              Install the HOC Light app on your phone for offline catalog access and fast quotations.
            </p>
            <div className="pt-1">
              <PWAInstallButton variant="banner" />
            </div>
          </div>

          {/* 3. Cart Quick Action - Customers or Rep/Admin with items */}
          {(!isRepOrAdmin || wishlistCount > 0) && (
            <button
              onClick={() => {
                onClose();
                openWishlist();
              }}
              data-theme-surface-level="2" className="w-full p-3.5 rounded-2xl flex items-center justify-between transition-colors text-left group cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div data-theme-surface-level="3" className="w-9 h-9 rounded-xl flex items-center justify-center">
                  <ShoppingCart className="w-5 h-5 text-[var(--theme-accent)]" />
                </div>
                <div>
                  <span className="font-bold text-sm text-[var(--theme-heading)] block">
                    Procurement Cart / RFQ
                  </span>
                  <span className="text-xs text-[var(--theme-muted)]">
                    {wishlistCount > 0 ? `${wishlistCount} Items in Cart` : 'Cart is currently empty'}
                  </span>
                </div>
              </div>

              <span style={{ backgroundColor: "var(--theme-button)", color: "var(--theme-button-text)" }} className="px-2 py-1 text-xs font-extrabold rounded-lg">
                {wishlistCount}
              </span>
            </button>
          )}

          {/* 4. Navigation Links - Larger readable font text-sm/text-base with spacious touch targets */}
          <div className="space-y-1.5">
            <span data-executive-public-menu-section-label="true" className="text-xs font-extrabold text-slate-400 uppercase tracking-wider px-2 block mb-1">
              Main Menu
            </span>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  data-theme-menu-item="true"
                  aria-current={isActive ? 'page' : undefined}
                  data-theme-menu-active={isActive ? 'true' : 'false'}
                  onClick={() => {
                    setCurrentView(item.id);
                    onClose();
                  }}
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm sm:text-base font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'font-extrabold'
                      : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-5 h-5" />
                    <span>{item.label}</span>
                  </div>
                  <ChevronRight className="w-5 h-5" />
                </button>
              );
            })}
          </div>

          {/* 5. PDF Catalogue Option */}
          {isRepOrAdmin ? (
            <button
              onClick={() => setIsBrochureModalOpen(true)}
              data-theme-button="primary" className="w-full p-3 rounded-xl flex items-center justify-between text-xs font-black transition-all shadow-sm cursor-pointer"
              id="menu-share-brochure-btn"
            >
              <div className="flex items-center gap-2.5">
                <Share2 className="w-4 h-4" />
                <span>Share PDF Brochure on WhatsApp</span>
              </div>
              <span data-theme-button="secondary" data-theme-whatsapp-pill="true" className="text-[10px] font-bold px-2 py-0.5 rounded">
                WhatsApp
              </span>
            </button>
          ) : (
            <button
              onClick={handleDownloadBrochure}
              data-theme-surface-level="3"
              className="w-full p-3 border rounded-xl flex items-center justify-between text-xs font-bold transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Download className="w-4 h-4 text-[var(--theme-accent)]" />
                <span>PDF Catalogue Download</span>
              </div>
              <span data-theme-surface-level="4" className="text-[10px] font-semibold px-2 py-0.5 rounded border">
                {settings.catalogPdfSize || 'Official'}
              </span>
            </button>
          )}

          {/* 6. Company Contact Info */}
          <div className="pt-2 border-t space-y-2 text-xs text-[var(--theme-muted)]">
            <div className="flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span className="text-[11px] leading-relaxed">
                {settings.address}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 shrink-0" />
              <a href={settings.phone ? `tel:${settings.phone.replace(/[^0-9+]/g, '')}` : undefined} className="text-[11px] font-mono">
                {settings.phone}
              </a>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[11px] truncate">
                {settings.email || 'sales@hoclighting.com'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Share Brochure WhatsApp Modal */}
      <ShareBrochureModal
        isOpen={isBrochureModalOpen}
        onClose={() => setIsBrochureModalOpen(false)}
      />
    </div>
  );
};
