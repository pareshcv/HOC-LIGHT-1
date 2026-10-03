import React, { useState } from 'react';
import { 
  LucideIcon, 
  Menu, 
  X, 
  RefreshCw, 
  LogOut 
} from 'lucide-react';
import { DynamicBrandLogo } from '../logos/DynamicBrandLogo';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number | string;
}

export interface OperationalDashboardLayoutProps {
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
  children: React.ReactNode;
}

export const OperationalDashboardLayout: React.FC<OperationalDashboardLayoutProps> = ({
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
  children
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initialLetter = userName ? userName.charAt(0).toUpperCase() : 'H';

  // If embedded in Admin Panel: render clean horizontal pipeline tabs without duplicate sidebar or user profile
  if (embeddedInAdmin) {
    return (
      <div className="w-full space-y-3 sm:space-y-4 font-sans">
        {/* Horizontal Navigation Sub-Tabs Bar inside Admin Panel */}
        <div className="bg-white rounded-2xl p-2.5 sm:p-3.5 border border-slate-200/90 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-3 flex-wrap border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-amber-500/15 text-amber-800 border border-amber-500/30 uppercase tracking-wide">
                {departmentCode || 'CONSOLE'}
              </span>
              <h2 className="font-extrabold text-sm sm:text-base text-slate-900 tracking-tight">
                {departmentTitle}
              </h2>
            </div>

            {onSyncData && (
              <button
                type="button"
                onClick={onSyncData}
                disabled={syncing}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${syncing ? 'animate-spin text-amber-500' : ''}`} />
                <span>{syncing ? 'Syncing...' : 'Sync Live Data'}</span>
              </button>
            )}
          </div>

          {/* Clean Horizontal Stage / Sub-Tabs (No duplicate sidebar) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNavTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectNavTab(item.id)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-slate-950 text-amber-400 shadow-xs ring-1 ring-amber-400/40'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-amber-400' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className={`px-2 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      isActive ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pipeline Content Area */}
        <div className="w-full">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      {/* Mobile Top Header */}
      <div className="md:hidden bg-slate-950 text-white p-3 flex items-center justify-between border-b border-slate-800 sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <div className="bg-white px-2 py-1 rounded-lg flex items-center gap-1.5 shadow-2xs">
            <DynamicBrandLogo type="hoc" className="h-4 w-auto max-w-[70px]" />
          </div>
          <span className="font-bold text-xs text-amber-400">{departmentTitle}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white cursor-pointer"
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5 text-amber-400" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation (Replicating exact Sales Rep Dashboard style) */}
      <aside className={`
        ${mobileMenuOpen ? 'block' : 'hidden'} 
        md:block w-full md:w-64 bg-slate-950 text-white flex flex-col justify-between shrink-0 border-r border-slate-800 z-30 md:min-h-screen md:sticky md:top-0
      `}>
        <div className="p-4 space-y-4">
          {/* Logo Brand Header */}
          <div className="hidden md:block pb-3 border-b border-slate-800/80">
            <div className="bg-white p-2 rounded-xl flex items-center justify-between gap-2 shadow-xs min-h-[44px]">
              <DynamicBrandLogo type="hoc" className="h-6 w-auto max-w-[95px]" />
              <div className="h-5 w-px bg-slate-200" />
              <DynamicBrandLogo type="lacto" className="h-4 w-auto max-w-[95px]" showSubtitle={false} />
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
          <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-black text-sm shrink-0">
              {initialLetter}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="font-bold text-xs text-white truncate">{userName}</h4>
              <p className="text-[10px] text-amber-400 font-mono font-medium">{userEmployeeId || departmentCode}</p>
              <p className="text-[10px] text-slate-400 truncate">Ref: +91 {userMobile}</p>
            </div>
          </div>

          {/* Navigation Items */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNavTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectNavTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-slate-950' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-slate-950 text-amber-400' : 'bg-slate-800 text-slate-300'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer Actions */}
        <div className="p-4 border-t border-slate-800/80 space-y-2">
          {onSyncData && (
            <button
              onClick={onSyncData}
              disabled={syncing}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-900 hover:text-white rounded-xl transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 text-slate-400 ${syncing ? 'animate-spin text-amber-400' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync CRM Data'}</span>
            </button>
          )}

          {onLogout && (
            <button
              onClick={onLogout}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-950/30 rounded-xl transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-rose-400" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area: Optimized to px-1.5 on mobile leaving 1-2mm gutters */}
      <main className="flex-1 min-w-0 px-1.5 py-2.5 sm:p-6 space-y-3 sm:space-y-5 max-w-7xl mx-auto w-full">
        {children}
      </main>
    </div>
  );
};
