import React, { useEffect, useState } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { DynamicBrandLogo } from '../../components/logos/DynamicBrandLogo';
import { NotificationCenter } from '../../components/dashboard/NotificationCenter';
import { AdminQuickControls } from './AdminQuickControls';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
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
  Trash2,
  Search,
  Lightbulb,
  Bell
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
  const { logoutAdmin, enquiries, products, settings } = useCatalogue();
  const { silentLogout } = useCustomerAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    { id: 'settings', label: 'Website Settings', icon: Settings },
  ];

  const handleNavClick = (tabId: string) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="h-dvh min-h-0 overflow-hidden bg-slate-100 flex flex-col md:flex-row text-slate-900 w-full max-w-full overflow-x-hidden" id="admin-layout">
      <NotificationCenter />
      {/* Mobile Top Header */}
      <div className="md:hidden bg-slate-950 text-white p-3 flex items-center justify-between border-b border-slate-800 sticky top-0 z-50">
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
            className="p-1.5 rounded-lg text-slate-400 hover:text-white"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <aside className={`
        ${mobileMenuOpen ? 'fixed inset-x-0 top-14 bottom-0 flex' : 'hidden'}
        md:static md:flex w-full md:w-64 max-h-[calc(100dvh-3.5rem)] md:h-dvh md:max-h-dvh md:min-h-0 bg-slate-950 text-white flex-col justify-between shrink-0 border-r border-slate-800 z-40 md:z-30 overflow-y-auto overscroll-contain md:sticky md:top-0
      `}>
        <div>
          {/* Logo Brand Header */}
          <div className="p-4 border-b border-slate-800/80 hidden md:block space-y-2">
            <div className="bg-white p-3 rounded-xl flex items-center justify-between gap-2 shadow-xs min-h-[58px]">
              <div className="flex-1 flex items-center justify-center">
                <DynamicBrandLogo type="hoc" className="h-8.5 sm:h-9 w-auto max-w-[95px] object-contain" />
              </div>
              <div className="h-7 w-px bg-slate-200 shrink-0" />
              <div className="flex-1 flex items-center justify-center">
                <DynamicBrandLogo type="lacto" className="h-10 sm:h-11 w-auto max-w-[125px] object-contain scale-110" showSubtitle={false} />
              </div>
            </div>
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">
                B2B Master CMS
              </span>
              <span className="text-[10px] text-slate-500">
                {settings.locationCity || 'Surat, GJ'}
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                  id={`admin-nav-${item.id}`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isActive ? 'bg-slate-950 text-white' : 'bg-slate-800 text-amber-400'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
            <button type="button" onClick={() => window.dispatchEvent(new Event('hoc-open-notification-shade'))} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-900">
              <Bell className="h-4 w-4" /><span>Notifications</span>
            </button>
          </nav>
        </div>

        {/* Bottom Sidebar Action Items */}
        <div className="p-4 border-t border-slate-800/80 space-y-2">
          <button
            onClick={onExitAdmin}
            className="w-full flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 transition-colors cursor-pointer"
          >
            <Globe className="w-4 h-4 text-emerald-400" />
            <span>View Live Website</span>
          </button>

          <button
            onClick={() => {
              logoutAdmin();
              silentLogout();
              onExitAdmin();
            }}
            className="w-full flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>

          <div className="pt-2 text-[10px] text-slate-500 px-3">
            HOC Admin CMS v2.0 • Secured
          </div>
        </div>
      </aside>

      {/* Main Admin Content Container */}
      <main className="flex-1 min-h-0 min-w-0 w-full max-w-full overflow-y-auto overflow-x-hidden p-0 overscroll-contain">
        <AdminQuickControls activeTab={activeTab} setActiveTab={setActiveTab} />
        <div className="p-3.5 sm:p-8">{children}</div>
      </main>
    </div>
  );
};
