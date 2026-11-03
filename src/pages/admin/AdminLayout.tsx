import React, { useEffect, useState } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { DynamicBrandLogo } from '../../components/logos/DynamicBrandLogo';
import { NotificationCenter } from '../../components/dashboard/NotificationCenter';
import { getNotificationCategory, getNotificationCategoryForTab, highlightNotificationTarget, useNotificationCategoryRead, useNotificationTargetListener } from '../../utils/notificationNavigation';
import { AdminQuickControls } from './AdminQuickControls';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import { cssThemeValues, useThemeController } from '../../theme/ThemeProvider';
import { resolveThemeScope } from '../../theme/themeConfig';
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
  Trash2
} from 'lucide-react';

interface AdminLayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onExitAdmin: () => void;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  children,
  activeTab,
  setActiveTab,
  onExitAdmin
}) => {
  const { logoutAdmin, enquiries, products } = useCatalogue();
  const { activeTheme, dashboardPresets } = useThemeController();
  const adminThemeStyle = {
    ...cssThemeValues(resolveThemeScope(activeTheme, 'admin', dashboardPresets.admin)),
    background: 'var(--theme-canvas, #68717a)',
    backgroundImage: 'var(--theme-canvas-image, none)',
    color: 'var(--theme-body, #f8fafc)',
  } as React.CSSProperties;
  const { silentLogout, memberUser } = useCustomerAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useNotificationCategoryRead('MAIN_ADMIN', getNotificationCategoryForTab('MAIN_ADMIN', activeTab));
  useNotificationTargetListener(['admin'], target => {
    const category = getNotificationCategory({ ...target, role: 'MAIN_ADMIN' });
    setActiveTab(category === 'inquiries' ? 'enquiries' : 'dashboard');
    highlightNotificationTarget(target);
  });

  const pendingEnquiries = enquiries.filter(e => e.status === 'pending').length;

  useEffect(() => {
    const htmlOverflow = document.documentElement.style.overflow;
    const bodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = htmlOverflow;
      document.body.style.overflow = bodyOverflow;
    };
  }, []);

  const navItems = [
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

  const handleNavClick = (tabId: string) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="h-dvh min-h-0 overflow-hidden flex flex-col md:flex-row w-full max-w-full overflow-x-hidden" id="admin-layout" data-theme-scope="admin" style={adminThemeStyle}>
      <NotificationCenter />
      {/* Mobile Top Header */}
      <div className="md:hidden bg-slate-950 text-white p-3 flex items-center justify-between border-b border-slate-800 sticky top-0 z-30">
        <div className="flex items-center gap-2">
          <div className="bg-white px-2 py-1 rounded-lg flex items-center gap-1.5">
            <DynamicBrandLogo type="hoc" className="h-5 w-auto max-w-[80px]" />
            <span className="text-[10px] text-slate-400">/</span>
            <DynamicBrandLogo type="lacto" className="h-4 w-auto max-w-[80px]" showSubtitle={false} />
          </div>
          <span className="font-bold text-xs text-slate-200">CMS</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onExitAdmin}
            className="px-2.5 py-1 text-xs bg-slate-800 text-slate-300 rounded-lg hover:text-white"
          >
            Live Site
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle Navigation Menu"
            aria-expanded={mobileMenuOpen}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <aside className={`
        ${mobileMenuOpen ? 'fixed inset-x-0 top-14 bottom-0 flex' : 'hidden'}
        md:static md:flex w-full md:w-64 max-h-[calc(100dvh-3.5rem)] md:h-dvh md:max-h-dvh md:min-h-0 bg-slate-950 text-white flex-col justify-between shrink-0 border-r border-slate-800 z-50 md:z-30 overflow-y-auto overscroll-contain touch-pan-y md:sticky md:top-0
      `}>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* Logo Brand Header */}
          <div className="p-2 border-b border-slate-800/80 hidden md:block">
            <div className="bg-white p-2 rounded-xl flex items-center justify-between gap-2 shadow-xs min-h-[50px]">
              <div className="flex-1 flex items-center justify-center">
                <DynamicBrandLogo type="hoc" className="h-7.5 w-auto max-w-[95px] object-contain" />
              </div>
              <div className="h-6 w-px bg-slate-200 shrink-0" />
              <div className="flex-1 flex items-center justify-center">
                <DynamicBrandLogo type="lacto" className="h-8 w-auto max-w-[125px] object-contain" showSubtitle={false} />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleNavClick('profile_settings')}
            aria-label="Open admin profile and password settings"
            className="m-3 md:m-2 w-[calc(100%-1.5rem)] md:w-[calc(100%-1rem)] rounded-xl border border-slate-800 bg-slate-900/90 p-3 text-left text-white hover:border-amber-500/70 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-colors"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/20 text-sm font-black text-amber-400">{(memberUser?.name || 'Admin').charAt(0).toUpperCase()}</span>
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
                    <span className={`operational-nav-badge ${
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
        <div className="p-3 md:p-2 border-t border-slate-800/80 space-y-2 md:space-y-1 pb-8 md:pb-2 shrink-0 bg-slate-950">
          <button
            onClick={onExitAdmin}
            className="w-full flex min-h-[46px] md:min-h-7 items-center gap-3 md:gap-2 px-3.5 py-2.5 md:px-2.5 md:py-1.5 rounded-xl md:rounded-lg text-sm md:text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-slate-900 transition-colors cursor-pointer"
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
      <main data-theme-surface-level="1" className="flex-1 min-h-0 min-w-0 w-full max-w-full overflow-y-auto overflow-x-hidden p-0 overscroll-contain">
        <AdminQuickControls activeTab={activeTab} setActiveTab={setActiveTab} />
        <div className={activeTab === 'dashboard' ? 'px-1.5 py-1 sm:p-4' : 'px-1.5 py-1 sm:p-8'}>{children}</div>
      </main>
    </div>
  );
};

