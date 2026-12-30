import React, { useEffect, useRef, useState } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { HeaderBrandLogo } from '../../components/logos/HeaderBrandLogo';
import { UserAvatar } from '../../components/common/UserAvatar';
import { NotificationCenter } from '../../components/dashboard/NotificationCenter';
import { onAppDataRefresh, registerBackgroundRefresh } from '../../utils/appDataRefresh';
import { getNotificationCategory, getNotificationCategoryForTab, highlightNotificationTarget, useNotificationCategoryRead, useNotificationTargetListener } from '../../utils/notificationNavigation';
import { AdminQuickControls } from './AdminQuickControls';
import { PageDesignStudio } from '../../components/admin/PageDesignStudio';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import { cssThemeValues, useThemeController } from '../../theme/ThemeProvider';
import { 
  LayoutDashboard, 
  Layers, 
  Package, 
  MessageSquare, 
  Settings, 
  LogOut, 
  Globe, 
  Zap, 
  Menu, 
  X, 
  ShieldCheck,
  Factory,
  Briefcase,
  FileText,
  Users,
  Boxes,
  Wrench,
  Lightbulb,
  Bell,
  User,
  Key,
  Search,
  Trash2,
  Paintbrush
} from 'lucide-react';

interface AdminLayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onExitAdmin: () => void;
  onOpenPage: (view: string) => void;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  children,
  activeTab,
  setActiveTab,
  onExitAdmin,
  onOpenPage
}) => {
  const { logoutAdmin, enquiries, products, isAdminAuthenticated, adminUser } = useCatalogue();
  const isMainAdmin = Boolean(isAdminAuthenticated && ['SUPER_ADMIN', 'MAIN_ADMIN', 'ADMIN'].includes(String(adminUser?.role || '').toUpperCase()));
  const { activeTheme } = useThemeController();
  const adminThemeStyle = {
    ...cssThemeValues(activeTheme),
    background: 'var(--theme-canvas, #68717a)',
    backgroundImage: 'var(--theme-canvas-image, none)',
    color: 'var(--theme-body, #f8fafc)',
  } as React.CSSProperties;
  const { silentLogout, memberUser } = useCustomerAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dashboardNavCounts, setDashboardNavCounts] = useState<Record<string, number>>({});
  const lastDrawerCountRefreshAt = useRef(0);
  const loadDashboardNavCounts = async (throttleDrawerOpen = false) => {
    if (throttleDrawerOpen) {
      const now = Date.now();
      if (now - lastDrawerCountRefreshAt.current < 5000) return;
      lastDrawerCountRefreshAt.current = now;
    }
    try {
      const response = await fetch('/api/dashboard/nav-counts', { cache: 'no-store' });
      if (!response.ok) return;
      const payload = await response.json();
      if (payload?.success && payload.counts && typeof payload.counts === 'object') {
        setDashboardNavCounts(payload.counts);
      }
    } catch (error) {
      console.warn('[Admin navigation] Could not refresh dashboard counts:', error);
    }
  };
  useEffect(() => {
    void loadDashboardNavCounts();
    const stopRefresh = onAppDataRefresh(() => { void loadDashboardNavCounts(); }, ['orders', 'enquiries', 'notifications', 'operations']);
    const stopBackground = registerBackgroundRefresh(() => { void loadDashboardNavCounts(); }, 30000);
    return () => { stopRefresh(); stopBackground(); };
  }, []);
  useEffect(() => {
    if (mobileMenuOpen) void loadDashboardNavCounts(true);
  }, [mobileMenuOpen]);
  useNotificationCategoryRead('MAIN_ADMIN', getNotificationCategoryForTab('MAIN_ADMIN', activeTab));
  useEffect(() => {
    const pageKey = `admin-${activeTab}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 100);
    document.documentElement.dataset.pageDesignKey = pageKey;
    window.dispatchEvent(new CustomEvent('hoc:page-design-key', { detail: pageKey }));
  }, [activeTab]);
  useNotificationTargetListener(['admin'], target => {
    const category = getNotificationCategory({ ...target, role: 'MAIN_ADMIN' });
    setActiveTab(category === 'inquiries' ? 'enquiries' : 'dashboard');
    highlightNotificationTarget(target);
  });

  const pendingEnquiries = enquiries.filter(e => e.status === 'pending').length;

  // Admin content scrolls inside its own viewport; keep document scrolling enabled
  // so switching back to the public site never inherits a stale body scroll lock.

  const navItems = [
    { id: 'order_search', label: 'Universal Order Search', icon: Search },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'members', label: 'Member Management', icon: Users },
    { id: 'order_requests', label: 'Order Approvals & Requests', icon: ShieldCheck, badge: dashboardNavCounts.orderApprovals || undefined },
    { id: 'crm', label: 'CRM & Sales Reps', icon: Briefcase, badge: dashboardNavCounts.crmRunningOrders || undefined },
    { id: 'accounting_hub', label: 'Accounting & PI Hub', icon: FileText, badge: dashboardNavCounts.accountingPiHub || undefined },
    { id: 'factory_production_pipeline', label: 'Factory Operations Pipeline', icon: Factory, badge: dashboardNavCounts.factoryIncoming || undefined },
    { id: 'production_manager_pipeline', label: 'Production Line Pipeline', icon: Wrench, badge: dashboardNavCounts.productionLine || undefined },
    { id: 'store_keeper_pipeline', label: 'Store Keeper Pipeline', icon: Boxes, badge: dashboardNavCounts.storeKeeper || undefined },
    { id: 'history_cleaner', label: 'History Cleaner', icon: Trash2 },
    { id: 'products', label: 'All Products', icon: Package, badge: products.length },
    { id: 'categories', label: 'Categories', icon: Layers },
    { id: 'enquiries', label: 'WhatsApp Enquiries', icon: MessageSquare, badge: pendingEnquiries > 0 ? pendingEnquiries : undefined },
    { id: 'lighting_simulator', label: 'HOC Lighting Simulator', icon: Lightbulb },
    { id: 'catalogue_studio', label: 'Catalogue Studio', icon: FileText },
    { id: 'settings', label: 'Website Settings', icon: Settings },
    { id: 'item_suggestions', label: 'Item Suggestion & Tax Settings', icon: FileText },
    ...(isMainAdmin ? [{ id: 'design_studio', label: 'Show All Pages & Dashboards', icon: Paintbrush }] : [])
  ];

  const handleNavClick = (tabId: string) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="h-dvh min-h-0 overflow-hidden flex flex-col md:flex-row w-full max-w-full overflow-x-hidden" id="admin-layout" data-theme-scope="admin" style={adminThemeStyle}>
      <NotificationCenter />

      {/* Mobile Top Header */}
      <div data-theme-navigation data-brand-header-row className="md:hidden p-3 flex items-center justify-between border-b sticky top-0 z-30">
        <div className="flex items-center gap-2">
          <HeaderBrandLogo />
          <span className="font-bold text-xs">CMS</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onExitAdmin}
            data-vista-live-site-link="true"
            className="px-2.5 py-1 text-xs rounded-lg font-semibold transition-colors cursor-pointer"
          >
            Live Site
          </button>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle Navigation Menu"
            aria-expanded={mobileMenuOpen}
            className="shrink-0 rounded-full transition-colors cursor-pointer"
            data-shared-header-menu="true"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <aside data-theme-navigation className={`
        ${mobileMenuOpen ? 'fixed inset-x-0 top-14 bottom-0 flex' : 'hidden'}
        md:static md:flex w-full md:w-64 max-h-[calc(100dvh-3.5rem)] md:h-full md:max-h-dvh md:min-h-0 flex-col justify-between shrink-0 border-r z-50 md:z-30 overflow-hidden overscroll-contain touch-pan-y md:sticky md:top-0
      `}>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* Logo Brand Header */}
          <div className="p-2 border-b border-slate-800/80 hidden md:block">
            <HeaderBrandLogo className="brand-header-logo-panel--sidebar" />
          </div>

          <button
            type="button"
            onClick={() => handleNavClick('profile_settings')}
            aria-label="Open admin profile and password settings"
            data-vista-profile-card="true"
            className="m-3 md:m-2 w-[calc(100%-1.5rem)] md:w-[calc(100%-1rem)] rounded-xl border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-colors cursor-pointer"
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
                <span className="block truncate text-xs font-bold">{memberUser?.name || 'Administrator'}</span>
                <span className="block truncate font-mono text-[10px] text-amber-400">{memberUser?.memberId || 'Admin account'}</span>
                <span className="block truncate text-[10px] text-slate-400">{memberUser?.mobile ? `Ref: +91 ${memberUser.mobile}` : 'Profile & password settings'}</span>
              </span>
            </span>
          </button>

          {/* Navigation Links */}
          <nav className="operational-nav-menu p-3 md:p-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavClick(item.id)}
                  className={`operational-nav-item ${
                    isActive ? 'operational-nav-item-active' : 'operational-nav-item-inactive'
                  }`}
                  id={`admin-nav-${item.id}`}
                >
                  <span className="flex min-w-0 items-center gap-3 md:gap-2">
                    <Icon className="operational-nav-icon" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span aria-label={`${item.label}: ${item.badge}`} className={`operational-nav-badge shrink-0 tabular-nums ${
                      isActive ? 'bg-slate-950 text-white' : 'bg-slate-800 text-amber-400'
                    }`}>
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
                setMobileMenuOpen(false);
              }} 
              className="operational-nav-item operational-nav-item-inactive"
            >
              <span className="flex min-w-0 items-center gap-3 md:gap-2">
                <Bell className="operational-nav-icon" />
                <span>Notifications</span>
              </span>
            </button>
          </nav>
        </div>

        {/* Bottom Sidebar Action Items */}
        <div data-theme-navigation className="p-3 md:p-2 border-t space-y-2 md:space-y-1 pb-8 md:pb-2 shrink-0">
          <button
            onClick={onExitAdmin}
            data-vista-live-site-link="true"
            className="w-full flex min-h-[46px] md:min-h-7 items-center gap-3 md:gap-2 px-3.5 py-2.5 md:px-2.5 md:py-1.5 rounded-xl md:rounded-lg text-sm md:text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <Globe className="w-5 h-5 md:w-4 md:h-4 text-emerald-400 shrink-0" />
            <span>View Live Website</span>
          </button>

          <button
            onClick={() => {
              logoutAdmin();
              silentLogout();
              onExitAdmin();
            }}
            className="w-full flex min-h-[46px] md:min-h-7 items-center gap-3 md:gap-2 px-3.5 py-2.5 md:px-2.5 md:py-1.5 rounded-xl md:rounded-lg text-sm md:text-[11px] font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5 md:w-4 md:h-4 shrink-0" />
            <span>Sign Out</span>
          </button>

          <div className="pt-1 text-[11px] md:text-[9px] text-slate-500 px-2">
            HOC Admin CMS v2.0 • Secured
          </div>
        </div>
      </aside>

      {/* Main Admin Content Container */}
      <main data-theme-surface-level="1" className={`flex-1 min-h-0 min-w-0 w-full max-w-full overflow-x-hidden p-0 overscroll-contain ${activeTab === 'item_suggestions' ? 'flex flex-col overflow-hidden [&>div:first-child]:shrink-0' : 'overflow-y-auto'}`}>
        <AdminQuickControls activeTab={activeTab} setActiveTab={setActiveTab} />
        <div className={activeTab === 'item_suggestions' ? 'flex min-h-0 flex-1 flex-col px-1.5 py-1 sm:px-4 sm:py-4 md:pt-6' : activeTab === 'dashboard' ? 'px-1.5 py-1 sm:p-4' : 'px-1.5 py-1 sm:px-4 sm:py-4'}>{activeTab === 'design_studio' && isMainAdmin ? <PageDesignStudio setCurrentView={onOpenPage} /> : children}</div>
      </main>
    </div>
  );
};

