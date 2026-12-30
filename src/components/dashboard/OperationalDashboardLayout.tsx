import React, { useState } from 'react';
import { 
  LucideIcon, 
  Menu, 
  X, 
  RefreshCw, 
  LogOut,
  Scan,
  Bell
} from 'lucide-react';
import { DynamicBrandLogo } from '../logos/DynamicBrandLogo';
import { HeaderBrandLogo } from '../logos/HeaderBrandLogo';
import { NotificationCenter } from './NotificationCenter';
import { isAppNavigationState, pushAppNavigationSnapshot, replaceAppNavigationSnapshot } from '../../utils/appNavigationHistory';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number | string;
}

export interface OperationalDashboardLayoutProps {
  enableRenderErrorFallback?: boolean;
  departmentTitle: string;
  departmentCode: string;
  userName: string;
  userEmployeeId: string;
  userMobile: string;
  navItems: NavItem[];
  activeNavTab: string;
  onSelectNavTab: (tabId: string) => void;
  onSyncData?: () => void;
  onLogout?: () => void;
  syncing?: boolean;
  embeddedInAdmin?: boolean;
  onScanClick?: () => void;
  profileCardClickable?: boolean;
  children: React.ReactNode;
}

class OperationalDashboardContentBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null; componentStack: string; copied: boolean }
> {
  state = { error: null as Error | null, componentStack: '', copied: false };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[OperationalDashboardLayout] Dashboard content render failed', error, info.componentStack);
    this.setState({ componentStack: info.componentStack || '' });
  }

  copyDiagnostics = async () => {
    const { error, componentStack } = this.state;
    if (!error || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(`Error: ${error.name}: ${error.message}\\nComponent stack: ${componentStack}`);
      this.setState({ copied: true });
    } catch {
      this.setState({ copied: false });
    }
  };

  render() {
    if (this.state.error) {
      return (
        <div className="w-full p-4 sm:p-8" role="alert">
          <div data-theme-surface-level="2" className="max-w-xl mx-auto bg-white border border-rose-200 rounded-2xl shadow-sm p-5 sm:p-7 text-center">
            <h2 className="text-base font-bold text-slate-900">This dashboard section could not be displayed.</h2>
            <p className="mt-2 text-sm text-slate-600">A render error was caught. Retry the section or copy its diagnostic details and send them to support.</p>
            <pre className="mt-3 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-2 text-left text-[11px] text-slate-700">{this.state.error.name}: {this.state.error.message}</pre>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => this.setState({ error: null, componentStack: '', copied: false })}
                className="px-4 py-2 text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
              >
                Retry section
              </button>
              <button
                type="button"
                onClick={this.copyDiagnostics}
                className="px-4 py-2 text-sm font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl"
              >
                {this.state.copied ? 'Copied' : 'Copy error details'}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const OperationalDashboardLayout: React.FC<OperationalDashboardLayoutProps> = ({
  enableRenderErrorFallback = false,
  departmentTitle,
  departmentCode,
  userName,
  userEmployeeId,
  userMobile,
  navItems,
  activeNavTab,
  onSelectNavTab,
  onSyncData,
  onLogout,
  syncing = false,
  embeddedInAdmin = false,
  onScanClick,
  profileCardClickable = true,
  children
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  React.useEffect(() => {
    replaceAppNavigationSnapshot({ hocDashboardTab: activeNavTab });
  }, [activeNavTab]);

  const initialLetter = userName ? userName.charAt(0).toUpperCase() : 'H';
  const handleNavSelect = (tabId: string) => {
    if (tabId !== activeNavTab) pushAppNavigationSnapshot({ hocDashboardTab: tabId });
    onSelectNavTab(tabId);
  };

  React.useEffect(() => {
    const restoreTab = (event: PopStateEvent) => {
      const state = event.state;
      if (isAppNavigationState(state) && typeof state.hocDashboardTab === 'string') {
        onSelectNavTab(state.hocDashboardTab);
      }
    };
    window.addEventListener('popstate', restoreTab);
    return () => window.removeEventListener('popstate', restoreTab);
  }, [onSelectNavTab]);

  // Keep Accounting's render diagnostics active in both standalone and embedded views.
  // Otherwise a child render failure inside the Admin panel can leave its content area blank.
  const dashboardContent = enableRenderErrorFallback
    ? <OperationalDashboardContentBoundary key={activeNavTab}>{children}</OperationalDashboardContentBoundary>
    : children;

  // If embedded in Admin Panel: render clean content without duplicate top bar
  if (embeddedInAdmin) {
    return (
      <div id="operational-dashboard-layout" data-theme-scope={departmentCode === 'HOC-ACC-101' ? 'accounting' : departmentCode === 'HOC-FM-101' ? 'factory' : departmentCode === 'HOC-PM-101' ? 'production' : departmentCode === 'HOC-SK-101' ? 'storeKeeper' : undefined} data-accounting-dashboard={departmentCode === 'HOC-ACC-101' ? 'true' : undefined} className="w-full font-sans">
        {dashboardContent}
      </div>
    );
  }

  return (
    <div id="operational-dashboard-layout" data-theme-scope={departmentCode === 'HOC-ACC-101' ? 'accounting' : departmentCode === 'HOC-FM-101' ? 'factory' : departmentCode === 'HOC-PM-101' ? 'production' : departmentCode === 'HOC-SK-101' ? 'storeKeeper' : undefined} data-accounting-dashboard={departmentCode === 'HOC-ACC-101' ? 'true' : undefined} className="min-h-screen md:h-dvh md:min-h-0 md:overflow-hidden flex flex-col md:flex-row font-sans">
      {/* Mobile Top Header */}
      <div data-theme-navigation data-theme-role-header="true" className="md:hidden px-2.5 py-2.5 flex items-center justify-between gap-2 border-b sticky top-0 z-30">
        <div className="flex flex-1 min-w-0 items-center gap-2 overflow-hidden">
          <HeaderBrandLogo />
          <span data-theme-foreground="navigation" className="min-w-0 truncate font-bold text-xs text-[var(--theme-navigation-text,#ffffff)]">{departmentTitle}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onScanClick && (
            <button
              type="button"
              onClick={onScanClick}
              data-theme-scan-qr="true"
              data-theme-button="primary"
              aria-label="Scan Packing Slip QR"
              title="Scan Packing Slip QR"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl cursor-pointer shadow-xs shrink-0"
            >
              <Scan className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="shrink-0 rounded-full transition-colors cursor-pointer"
            aria-label="Toggle Navigation Menu"
            aria-expanded={mobileMenuOpen}
            data-shared-header-menu="true"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5 text-amber-400" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <aside data-theme-navigation className={`
        ${mobileMenuOpen ? 'fixed inset-x-0 top-14 bottom-0 flex' : 'hidden'}
        md:static md:flex w-full md:w-64 max-h-[calc(100dvh-3.5rem)] md:h-full md:max-h-dvh md:min-h-0 flex-col justify-between shrink-0 border-r z-[70] md:z-30 overflow-hidden overscroll-contain touch-pan-y md:sticky md:top-0
      `}>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 md:p-4 space-y-3.5 md:space-y-4">
          {/* Logo Brand Header */}
          <div className="hidden md:block pb-3 border-b border-slate-800/80">
            <div data-brand-logo-panel style={{ background: "#fff", backgroundColor: "#fff", backgroundImage: "none", color: "#0f172a", opacity: 1, filter: "none", mixBlendMode: "normal" }} className="bg-white p-3 rounded-xl flex items-center justify-between gap-2 shadow-xs min-h-[58px]">
              <div className="flex-1 flex items-center justify-center">
                <DynamicBrandLogo type="hoc" className="h-10 w-auto max-w-[110px] object-contain" />
              </div>
              <div className="h-8 w-px bg-black shrink-0" />
              <div className="flex-1 flex items-center justify-center">
                <DynamicBrandLogo type="lacto" className="h-11 w-auto max-w-[135px] object-contain scale-110" showSubtitle={false} />
              </div>
            </div>
            <div className="flex items-center justify-between px-1 mt-2">
              <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">
                {departmentTitle}
              </span>
              <span className="text-[10px] text-slate-400">
                Surat Plant
              </span>
            </div>
          </div>

          {/* User Mini Profile Card */}
          <button
            type="button"
            onClick={profileCardClickable ? () => {
              handleNavSelect('profile_settings');
              setMobileMenuOpen(false);
            } : undefined}
            disabled={!profileCardClickable}
            aria-label={profileCardClickable ? `Open profile and password settings for ${userName}` : undefined}
            data-vista-profile-card="true"
            className={`w-full text-left bg-slate-900/90 p-3 rounded-xl border border-slate-800 ${profileCardClickable ? 'hover:border-amber-500/70 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400' : 'cursor-default'} flex items-center gap-3 transition-colors`}
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-black text-sm shrink-0">
              {initialLetter}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="font-bold text-xs text-white truncate">{userName}</h4>
              <p className="text-[10px] text-amber-400 font-mono font-medium">{userEmployeeId || departmentCode}</p>
              <p className="text-[10px] text-slate-400 truncate">{userMobile ? `Ref: +91 ${userMobile}` : 'Profile & password settings'}</p>
            </div>
          </button>

          {onScanClick && (
            <button
              type="button"
              onClick={() => {
                onScanClick();
                setMobileMenuOpen(false);
              }}
              data-theme-scan-qr="true"
              data-theme-button="primary"
              className="w-full min-h-[46px] md:min-h-9 py-2.5 font-black rounded-xl flex items-center justify-center gap-2 text-sm md:text-xs transition-all shadow-xs cursor-pointer"
            >
              <Scan className="w-5 h-5 md:w-4 md:h-4" />
              <span>Scan Packing Slip QR</span>
            </button>
          )}

          {/* Navigation Items */}
          <nav className="operational-nav-menu">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNavTab === item.id;
              return (
                <button
                  key={item.id}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    handleNavSelect(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`operational-nav-item ${
                    isActive ? 'operational-nav-item-active' : 'operational-nav-item-inactive'
                  }`}
                >
                  <div className="flex items-center gap-3 md:gap-2.5 min-w-0">
                    <Icon className={`operational-nav-icon ${isActive ? 'text-slate-950' : 'text-slate-400'}`} />
                    <span className="min-w-0 truncate">{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span aria-label={`${item.label}: ${item.badge}`} className={`operational-nav-badge shrink-0 tabular-nums ${
                      isActive ? 'bg-slate-950 text-amber-400' : 'bg-slate-800 text-slate-300'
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
              <div className="flex items-center gap-3 md:gap-2.5 min-w-0">
                <Bell className="operational-nav-icon text-slate-400" />
                <span>Notifications</span>
              </div>
            </button>
          </nav>
        </div>

        {/* Sidebar Footer Actions */}
        <div data-theme-navigation data-theme-navigation-footer="true" className="p-3.5 md:p-4 border-t space-y-2 pb-8 md:pb-4 shrink-0">
          {onSyncData && (
            <button
              onClick={() => {
                onSyncData();
                setMobileMenuOpen(false);
              }}
              disabled={syncing}
              data-theme-button="primary" className="w-full flex min-h-[46px] md:min-h-8 items-center gap-3 md:gap-2 px-3.5 py-2.5 md:px-3 md:py-2 text-sm md:text-xs font-semibold text-slate-300 hover:bg-slate-900 hover:text-white rounded-xl transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-5 h-5 md:w-4 md:h-4 text-slate-400 ${syncing ? 'animate-spin text-amber-400' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync CRM Data'}</span>
            </button>
          )}

          {onLogout && (
            <button
              onClick={() => {
                onLogout();
                setMobileMenuOpen(false);
              }}
              data-theme-button="logout" className="w-full flex min-h-[46px] md:min-h-8 items-center gap-3 md:gap-2 px-3.5 py-2.5 md:px-3 md:py-2 text-sm md:text-xs font-semibold text-rose-400 hover:bg-rose-950/30 rounded-xl transition-colors cursor-pointer"
            >
              <LogOut className="w-5 h-5 md:w-4 md:h-4 text-rose-400" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area: Optimized to px-1.5 on mobile leaving 1-2mm gutters */}
      <main data-theme-surface-level="1" className="flex-1 min-h-0 min-w-0 px-1.5 pt-2.5 pb-20 sm:p-6 space-y-3 sm:space-y-5 max-w-none mx-auto w-full md:h-auto md:overflow-y-auto md:overscroll-y-contain">
        {dashboardContent}
      </main>
      {!embeddedInAdmin && <NotificationCenter />}
    </div>
  );
};
