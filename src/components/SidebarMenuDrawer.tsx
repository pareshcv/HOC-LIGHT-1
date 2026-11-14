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
  Share2,
  Search,
  LayoutDashboard,
  Users,
  FileText,
  Factory,
  Wrench,
  Boxes,
  Trash2,
  Package,
  MessageSquare,
  Lightbulb,
  Settings,
  Bell,
  Globe
} from 'lucide-react';
import { UserAvatar } from './common/UserAvatar';
import { useThemeController } from '../theme/ThemeProvider';

interface SidebarMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentView: string;
  setCurrentView: (view: string) => void;
  activeAdminTab?: string;
  onOpenAdminTab?: (tab: string) => void;
}

export const SidebarMenuDrawer: React.FC<SidebarMenuDrawerProps> = ({
  isOpen,
  onClose,
  currentView,
  setCurrentView,
  activeAdminTab = 'dashboard',
  onOpenAdminTab
}) => {
  const { settings, isAdminAuthenticated, adminUser, logoutAdmin, products, enquiries } = useCatalogue();
  const { activeTheme } = useThemeController();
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
  const basePresetId = activeTheme.basePresetId || activeTheme.presetId;
  const isExecutiveTheme = ['white-grey-master', 'white-blue-master', 'black-gold-master'].includes(basePresetId);
  const pendingEnquiries = enquiries.filter(enquiry => enquiry.status === 'pending').length;
  const adminNavItems = [
    { id: 'order_search', label: 'Universal Order Search', icon: Search },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'members', label: 'Member Management', icon: Users },
    { id: 'order_requests', label: 'Order Approvals & Requests', icon: ShieldCheck },
    { id: 'crm', label: 'CRM & Sales Reps', icon: Briefcase },
    { id: 'accounting_hub', label: 'Accounting & PI Hub', icon: FileText },
    { id: 'factory_production_pipeline', label: 'Factory Operations Pipeline', icon: Factory },
    { id: 'production_manager_pipeline', label: 'Production Line Pipeline', icon: Wrench },
    { id: 'store_keeper_pipeline', label: 'Store Keeper Pipeline', icon: Boxes },
    { id: 'history_cleaner', label: 'History Cleaner', icon: Trash2 },
    { id: 'products', label: 'All Products', icon: Package, badge: products.length },
    { id: 'categories', label: 'Categories', icon: Layers },
    { id: 'enquiries', label: 'WhatsApp Enquiries', icon: MessageSquare, badge: pendingEnquiries > 0 ? pendingEnquiries : undefined },
    { id: 'lighting_simulator', label: 'HOC Lighting Simulator', icon: Lightbulb },
    { id: 'settings', label: 'Website Settings', icon: Settings }
  ];
  const openAdminTab = (tab: string) => {
    onClose();
    if (onOpenAdminTab) onOpenAdminTab(tab);
    else setCurrentView('admin-panel');
  };

  const isAuthedAdmin = Boolean(
    isAdminAuthenticated || 
    adminUser || 
    (typeof window !== 'undefined' && localStorage.getItem('hoc_admin_token'))
  );
  const isExecutiveAdminMenu = isExecutiveTheme && isAuthedAdmin;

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
    <div data-theme-scope="admin" data-theme-overlay="true" className="fixed inset-0 z-50 flex justify-end backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        data-theme-surface-level="1"
        onClick={(e) => e.stopPropagation()}
        id="sidebar-navigation-drawer"
        data-executive-admin-mode={isExecutiveAdminMenu ? 'true' : undefined}
        className={`w-full ${isExecutiveAdminMenu ? 'max-w-none' : 'max-w-sm'} h-full shadow-2xl flex flex-col border-l animate-in slide-in-from-right duration-300`}
      >
        {/* Drawer Header */}
        <div data-theme-surface-level="3" className="px-3 py-2.5 sm:px-4 flex items-center justify-between border-b shrink-0">
          <div className="flex items-center gap-3">
            <DynamicBrandLogo type="hoc" variant="compact" className="h-8 w-auto" />
            <div>
              <h3 className="font-extrabold text-base sm:text-lg text-[var(--theme-heading)] tracking-wide">
                HOC LIGHT • LACTO
              </h3>
              <p className="text-xs text-[var(--theme-muted)] font-semibold">
                Official Trade Catalogue Menu
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            data-theme-button="ghost" className="p-2 rounded-xl transition-colors"
            title="Close Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isExecutiveAdminMenu ? (
        <div className="flex-1 overflow-y-auto flex flex-col" data-executive-admin-menu="true">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            <button
              type="button"
              onClick={() => openAdminTab('profile_settings')}
              aria-label="Open admin profile and password settings"
              data-vista-profile-card="true"
              className="m-3 w-[calc(100%-1.5rem)] rounded-xl border p-3 text-left transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <UserAvatar
                  src={memberUser?.photoUrl || memberUser?.avatarUrl}
                  name={memberUser?.name || 'Admin'}
                  size="md"
                  shape="square"
                  className="admin-profile-avatar"
                  enableEnlarge={false}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold">{memberUser?.name || adminUser?.name || 'Administrator'}</span>
                  <span className="block truncate font-mono text-[10px]">{memberUser?.memberId || 'Admin account'}</span>
                  <span className="block truncate text-[10px]">{memberUser?.mobile ? `Ref: +91 ${memberUser.mobile}` : (adminUser?.email || 'Profile & password settings')}</span>
                </span>
              </span>
            </button>

            <nav className="operational-nav-menu p-3">
              {adminNavItems.map(item => {
                const Icon = item.icon;
                const isActive = activeAdminTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => openAdminTab(item.id)}
                    className={`operational-nav-item ${isActive ? 'operational-nav-item-active' : 'operational-nav-item-inactive'}`}
                    id={`public-admin-nav-${item.id}`}
                    data-public-admin-nav-item="true"
                    data-theme-menu-active={isActive ? 'true' : 'false'}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon className="operational-nav-icon" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className={`operational-nav-badge ${isActive ? 'bg-slate-950 text-white' : 'bg-slate-800 text-amber-400'}`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new Event('hoc-open-notification-shade'));
                  onClose();
                }}
                className="operational-nav-item operational-nav-item-inactive"
                data-public-admin-nav-item="true"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Bell className="operational-nav-icon" />
                  <span>Notifications</span>
                </span>
              </button>
            </nav>
          </div>

          <div data-theme-navigation className="p-3 border-t space-y-2 pb-8 shrink-0">
            <button
              onClick={onClose}
              data-vista-live-site-link="true"
              className="w-full flex min-h-[46px] items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
            >
              <Globe className="w-5 h-5 shrink-0" />
              <span>View Live Website</span>
            </button>
            <button
              onClick={() => {
                logoutAdmin();
                logout();
                onClose();
              }}
              className="w-full flex min-h-[46px] items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-5 h-5 shrink-0" />
              <span>Sign Out</span>
            </button>
            <div className="pt-1 text-[11px] text-slate-500 px-2">HOC Admin CMS v2.0 • Secured</div>
          </div>
        </div>
        ) : (
        <>
        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* 1. Account & Login Section */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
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
                      {adminUser?.email || 'lactoenterprise2016@gmail.com'}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 pt-1 border-t border-slate-200/80">
                  <button
                    onClick={() => {
                      onClose();
                      setCurrentView('admin-panel');
                    }}
                    className="flex-1 py-2 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black transition-colors text-center shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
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
                    className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors border border-slate-200 cursor-pointer"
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
                    className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors text-center cursor-pointer"
                  >
                    Rep CRM Portal
                  </button>
                  <button
                    onClick={() => {
                      logout();
                      onClose();
                    }}
                    className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors border border-slate-200 cursor-pointer"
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
                    className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors text-center cursor-pointer"
                  >
                    My Dashboard
                  </button>
                  <button
                    onClick={() => {
                      logout();
                      onClose();
                    }}
                    className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors border border-slate-200 cursor-pointer"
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
                    className="flex-1 py-2 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors text-center cursor-pointer"
                  >
                    Open Dashboard
                  </button>
                  <button
                    onClick={() => {
                      logout();
                      onClose();
                    }}
                    className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors border border-slate-200 cursor-pointer"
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
                  className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                  id="menu-login-btn"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In to Portal</span>
                </button>
              </div>
            )}
          </div>

          {/* 2. Single Install App Button (Exclusive location inside menu as requested) */}
          <div data-theme-surface-level="2" className="rounded-2xl p-4 space-y-2.5 shadow-md">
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
            <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider px-2 block mb-1">
              Main Menu
            </span>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  data-theme-menu-item="true"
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
              className="w-full p-3 bg-slate-100 hover:bg-amber-50 hover:border-amber-300 border border-slate-200 rounded-xl flex items-center justify-between text-xs font-bold text-slate-800 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Download className="w-4 h-4 text-amber-600" />
                <span>PDF Catalogue Download</span>
              </div>
              <span className="text-[10px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                {settings.catalogPdfSize || 'Official'}
              </span>
            </button>
          )}

          {/* 6. Company Contact Info */}
          <div className="pt-2 border-t border-slate-200 space-y-2 text-xs text-slate-600">
            <div className="flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span className="text-[11px] leading-relaxed">
                69, Hirachand Industrial, Udhana Magdalla Road, Surat - 395002
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <a href={`tel:${settings.phone || '+916356771469'}`} className="text-[11px] font-mono hover:text-amber-700">
                {settings.phone || '+91 63567 71469'}
              </a>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-[11px] truncate">
                {settings.email || 'sales@hoclighting.com'}
              </span>
            </div>
          </div>
        </div>
        </>
        )}
      </div>

      {/* Share Brochure WhatsApp Modal */}
      <ShareBrochureModal
        isOpen={isBrochureModalOpen}
        onClose={() => setIsBrochureModalOpen(false)}
      />
    </div>
  );
};
