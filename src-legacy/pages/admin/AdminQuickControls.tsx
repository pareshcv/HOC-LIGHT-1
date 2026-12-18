import { onAppDataRefresh, registerBackgroundRefresh } from '../../utils/appDataRefresh';
import './AdminQuickControls.css';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ChevronDown, ChevronUp, LockKeyhole, RefreshCw, Settings2, ShieldAlert, ShieldCheck, UnlockKeyhole } from 'lucide-react';
import { useCatalogue } from '../../context/CatalogueContext';
import { useCustomerAuth } from '../../context/CustomerAuthContext';

interface AdminQuickControlsProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

interface QuickControlStatus {
  staff: { totalStaff: number; activeStaff: number; inactiveStaff: number };
  loginLockUntil: number;
}

const tokenHeaders = () => {
  const token = localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '';
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}`, 'x-auth-token': token } : {})
  };
};

export const AdminQuickControls: React.FC<AdminQuickControlsProps> = ({ activeTab, setActiveTab }) => {
  const { settings, updateSettings, logoutAdmin } = useCatalogue();
  const { silentLogout } = useCustomerAuth();
  const [status, setStatus] = useState<QuickControlStatus | null>(null);
  const [durationHours, setDurationHours] = useState('0.1');
  const [databaseConnected, setDatabaseConnected] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [piSaveError, setPiSaveError] = useState('');
  const [expanded, setExpanded] = useState<boolean>(false);

  const piEnabled = settings.customerFinancialDataEnabled !== false;
  const lockUntil = Number(status?.loginLockUntil || 0);
  const lockActive = lockUntil > Date.now();
  const shouldShowInactivate = (status?.staff.activeStaff || 0) > 0;

  const refreshStatus = useCallback(async () => {
    try {
      const [controls, db] = await Promise.all([
        fetch('/api/admin/quick-controls', { headers: tokenHeaders(), cache: 'no-store' }),
        fetch('/api/admin/hostinger-db-status', { headers: tokenHeaders(), cache: 'no-store' })
      ]);
      if (controls.ok) {
        const data = await controls.json();
        setStatus({ staff: data.staff, loginLockUntil: Number(data.loginLockUntil || 0) });
      }
      if (db.ok) {
        const data = await db.json();
        setDatabaseConnected(Boolean(data.connected));
      }
    } catch {
      setDatabaseConnected(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    const stopEvents = onAppDataRefresh(() => { void refreshStatus(); }, ['settings', 'crm']);
    // Periodic health checks remain available even without business changes.
    const stopPolling = registerBackgroundRefresh(refreshStatus, 30000, { suppressWhenRevisionHealthy: true });
    return () => { stopEvents(); stopPolling(); };
  }, [refreshStatus]);

  const formatLockEnd = useMemo(() => {
    if (!lockActive) return '';
    return new Date(lockUntil).toLocaleString();
  }, [lockActive, lockUntil]);

  const runDashboardAction = (eventName: string) => {
    if (activeTab === 'dashboard') {
      window.dispatchEvent(new Event(eventName));
      return;
    }
    setActiveTab('dashboard');
    window.setTimeout(() => window.dispatchEvent(new Event(eventName)), 250);
  };

  const handlePiMasterChange = async (enabled: boolean) => {
    setPiSaveError('');
    try {
      await updateSettings({ customerFinancialDataEnabled: enabled });
    } catch (error: any) {
      setPiSaveError(error?.message || 'Could not save the PI visibility setting.');
    }
  };

  const handleInactivateAll = async () => {
    const duration = Number(durationHours);
    if (!Number.isFinite(duration) || duration < 0.1 || duration > 100) {
      setMessage('Enter a lock duration from 0.1 to 100 hours.');
      return;
    }
    if (!window.confirm(`Inactivate all staff accounts and sign out the Administrator now? Admin and staff will not be able to sign in for ${duration} hour${duration === 1 ? '' : 's'}.`)) return;

    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/quick-controls/inactivate-all', {
        method: 'POST',
        headers: tokenHeaders(),
        body: JSON.stringify({ durationHours: duration })
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setMessage(data.message || 'The access lock was not saved. No accounts were changed.');
        setBusy(false);
        return;
      }
      logoutAdmin();
      silentLogout();
    } catch {
      setMessage('Could not reach the server. No successful lock was confirmed.');
      setBusy(false);
    }
  };

  const handleActivateAll = async () => {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/quick-controls/activate-all', {
        method: 'POST',
        headers: tokenHeaders(),
        body: JSON.stringify({})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        setMessage(data.message || 'Staff accounts could not be activated.');
        return;
      }
      setMessage('Staff accounts activated.');
      await refreshStatus();
    } catch {
      setMessage('Could not reach the server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-theme-navigation className="sticky top-0 z-40 bg-slate-950 px-2 shadow-md sm:px-4">
      <section data-vista-quick-controls="true" className="border-b border-slate-800 bg-slate-950 py-1.5 px-2 sm:px-3" aria-label="Administrator Dashboard Quick Controls">
        
        {/* ============================================================== */}
        {/* DESKTOP VIEW: STRICT SINGLE-ROW LAYOUT (All 7 items in 1 row) */}
        {/* ============================================================== */}
        <div className="hidden lg:flex items-center justify-between gap-3 w-full py-1">
          <h1 data-theme-foreground="navigation" className="text-base font-black tracking-tight text-white shrink-0 whitespace-nowrap lg:pl-[5.5rem]">
            Administrator Dashboard
          </h1>

          <div className="flex items-center justify-end gap-2 flex-1 min-w-0">
            <label data-vista-quick-surface="pi" className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-blue-400/30 bg-slate-900/90 px-3 py-1.5 cursor-pointer">
              <input 
                type="checkbox" 
                checked={piEnabled} 
                disabled={busy} 
                onChange={event => void handlePiMasterChange(event.target.checked)} 
                className="h-3.5 w-3.5 accent-blue-500 cursor-pointer" 
              />
              <span className="whitespace-nowrap text-xs font-bold text-slate-100">Customer PI &amp; Accounting Data</span>
              <span data-pi-state={piEnabled ? 'on' : 'off'} className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[9px] font-black ${piEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-600 text-white'}`}>
                {piEnabled ? <ShieldCheck className="h-2.5 w-2.5" /> : <ShieldAlert className="h-2.5 w-2.5" />}
                {piEnabled ? 'ON' : 'OFF'}
              </span>
            </label>

            <div data-vista-quick-surface="lock" className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5">
              <label htmlFor="admin-access-lock-duration-desktop" className="text-xs font-bold text-slate-100 whitespace-nowrap">Lock:</label>
              <input
                id="admin-access-lock-duration-desktop"
                type="number"
                min={0.1}
                max={100}
                step={0.1}
                value={durationHours}
                onChange={event => {
                  const nextValue = event.target.value;
                  if (nextValue === '') {
                    setDurationHours('');
                    setMessage('');
                    return;
                  }
                  const nextDuration = Number(nextValue);
                  if (Number.isFinite(nextDuration) && nextDuration > 100) {
                    setDurationHours('100');
                    setMessage('Maximum lock duration is 100 hours.');
                    return;
                  }
                  setDurationHours(nextValue);
                  setMessage('');
                }}
                disabled={busy || !shouldShowInactivate || lockActive}
                className="[appearance:textfield] h-6 w-12 rounded border border-slate-700 bg-white px-1 text-center text-xs font-black text-slate-950 outline-none focus:border-blue-500 disabled:bg-slate-200 disabled:text-slate-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                aria-label="Global account lock duration in hours"
              />
              <span className="text-xs font-semibold text-slate-300">hrs</span>
            </div>

            {shouldShowInactivate ? (
              <button 
                type="button" 
                disabled={busy || lockActive} 
                onClick={() => void handleInactivateAll()} 
                data-vista-quick-action="inactivate" className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-600 px-3 py-1 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-50 transition-colors cursor-pointer shadow-xs whitespace-nowrap"
              >
                <LockKeyhole className="h-3 w-3" /> Inactivate All
              </button>
            ) : (
              <button 
                type="button" 
                disabled={busy || lockActive || !status?.staff.inactiveStaff} 
                onClick={() => void handleActivateAll()} 
                data-vista-quick-action="activate" className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-700 px-3 py-1 text-xs font-black text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer shadow-xs whitespace-nowrap"
              >
                <UnlockKeyhole className="h-3 w-3" /> Activate All
              </button>
            )}

            <span 
              data-vista-quick-status="database" data-connection-state={databaseConnected ? 'live' : 'offline'} title={databaseConnected ? 'Database connection is live' : 'Database connection status'} 
              className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap ${databaseConnected ? 'border-emerald-500/40 bg-emerald-950/80 text-emerald-300' : 'border-slate-700 bg-slate-900 text-slate-300'}`}
            >
              <span className={`h-2 w-2 rounded-full ${databaseConnected ? 'bg-emerald-400' : 'bg-slate-400'}`} />
              {databaseConnected ? 'Live' : databaseConnected === false ? 'Offline' : 'Checking'}
            </span>

            <button 
              type="button" 
              onClick={() => runDashboardAction('hoc-admin-open-db-config')} 
              data-vista-quick-action="config"
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap" 
              title="Configure database connection"
            >
              <Settings2 className="h-3.5 w-3.5" /> Config
            </button>

            <button 
              type="button" 
              disabled={busy} 
              onClick={() => runDashboardAction('hoc-admin-sync-database')} 
              data-vista-quick-action="sync"
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500 px-3.5 py-1 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer shadow-xs whitespace-nowrap" 
              title="Synchronize with Hostinger MySQL"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Sync
            </button>
          </div>
        </div>

        {/* ============================================================== */}
        {/* MOBILE VIEW: EXACT 3-ROW EXPANDABLE LAYOUT (Smaller heights,     */}
        {/* uniform card heights, clean wrapped text & proper captions)    */}
        {/* ============================================================== */}
        <div className="lg:hidden">
          {/* ROW 1: Administrator Dashboard Title Belt (Click to expand/collapse) */}
          <div 
            onClick={() => setExpanded(v => !v)}
            className="flex items-center justify-between cursor-pointer py-1.5 select-none"
          >
            <h1 data-theme-foreground="fixed" className="text-lg font-black tracking-tight text-white">Administrator Dashboard</h1>
            <button 
              type="button" 
              data-theme-button="menu"
              className="p-1 rounded-lg border transition-colors"
              aria-label={expanded ? 'Collapse controls' : 'Expand controls'}
            >
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </div>

          {/* EXPANDABLE ROWS 2 & 3 */}
          {expanded && (
            <div className="space-y-2 pt-1 pb-2">
              {/* ROW 2: Exactly 2 side-by-side cards with identical compact height */}
              <div className="grid grid-cols-2 gap-2 items-stretch">
                {/* Left Card: Lock duration */}
                <div data-vista-quick-surface="lock" className="rounded-xl border border-slate-800 bg-slate-900/90 py-1.5 px-2 flex flex-col justify-between h-full">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-white whitespace-nowrap">Lock duration</span>
                    <div className="flex items-center gap-1">
                      <input
                        id="admin-access-lock-duration-mobile"
                        type="number"
                        min={0.1}
                        max={100}
                        step={0.1}
                        value={durationHours}
                        onChange={event => {
                          const nextValue = event.target.value;
                          if (nextValue === '') {
                            setDurationHours('');
                            setMessage('');
                            return;
                          }
                          const nextDuration = Number(nextValue);
                          if (Number.isFinite(nextDuration) && nextDuration > 100) {
                            setDurationHours('100');
                            setMessage('Maximum lock duration is 100 hours.');
                            return;
                          }
                          setDurationHours(nextValue);
                          setMessage('');
                        }}
                        disabled={busy || !shouldShowInactivate || lockActive}
                        className="[appearance:textfield] h-5 w-10 rounded border border-slate-700 bg-white px-0.5 text-center text-[11px] font-black text-slate-950 outline-none focus:border-blue-500 disabled:bg-slate-200 disabled:text-slate-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        aria-label="Global account lock duration in hours"
                      />
                      <span className="text-[10px] font-semibold text-slate-300">hrs</span>
                    </div>
                  </div>
                  <div className="text-[8px] text-slate-400 mt-0.5">0.1 to 100 hrs</div>
                </div>

                {/* Right Card: Customer PI & Accounting Data */}
                <div data-vista-quick-surface="pi" data-mobile-quick-pi="true" className="rounded-xl border border-blue-400/30 bg-slate-900/90 py-1.5 px-2 flex items-center justify-between gap-1 h-full">
                  <label className="flex items-center gap-1 cursor-pointer min-w-0 flex-1">
                    <input 
                      type="checkbox" 
                      checked={piEnabled} 
                      disabled={busy} 
                      onChange={event => void handlePiMasterChange(event.target.checked)} 
                      className="h-3.5 w-3.5 shrink-0 accent-blue-500 cursor-pointer" 
                      aria-label="Customer PI and Accounting Data toggle"
                    />
                    <span className="text-[10px] font-bold text-white leading-tight line-clamp-2">Customer PI &amp; Accounting</span>
                  </label>
                  <span data-pi-state={piEnabled ? 'on' : 'off'} className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[8px] font-black ${piEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-600 text-white'}`}>
                    {piEnabled ? 'ON' : 'OFF'}
                  </span>
                </div>
              </div>

              {/* ROW 3: Exactly 4 buttons in a single row with clean compact heights & captions underneath */}
              <div className="grid grid-cols-4 gap-1 items-start">
                {/* Button 1: Inactivate All / Activate All */}
                <div className="flex flex-col">
                  {shouldShowInactivate ? (
                    <button 
                      type="button" 
                      disabled={busy || lockActive} 
                      onClick={() => void handleInactivateAll()} 
                      data-vista-quick-action="inactivate" className="w-full inline-flex h-8 items-center justify-center gap-0.5 rounded-lg border border-rose-400/40 bg-rose-600 px-0.5 text-[9px] font-black text-white hover:bg-rose-700 disabled:opacity-50 transition-colors cursor-pointer shadow-xs truncate"
                      title="Inactivate All"
                    >
                      <LockKeyhole className="h-2.5 w-2.5 shrink-0" /> <span className="truncate">Inactivate</span>
                    </button>
                  ) : (
                    <button 
                      type="button" 
                      disabled={busy || lockActive || !status?.staff.inactiveStaff} 
                      onClick={() => void handleActivateAll()} 
                      data-vista-quick-action="activate" className="w-full inline-flex h-8 items-center justify-center gap-0.5 rounded-lg border border-emerald-400/40 bg-emerald-700 px-0.5 text-[9px] font-black text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer shadow-xs truncate"
                      title="Activate All"
                    >
                      <UnlockKeyhole className="h-2.5 w-2.5 shrink-0" /> <span className="truncate">Activate</span>
                    </button>
                  )}
                  <div className="text-[7.5px] text-slate-400 mt-0.5 text-center leading-tight truncate">
                    {status?.staff.activeStaff || 0} active · {status?.staff.inactiveStaff || 0} inactive
                  </div>
                </div>

                {/* Button 2: Live */}
                <div className="flex flex-col">
                  <span data-vista-quick-status="database" data-connection-state={databaseConnected ? 'live' : 'offline'}
                    title={databaseConnected ? 'Database connection is live' : 'Database connection status'} 
                    className={`w-full inline-flex h-8 items-center justify-center gap-1 rounded-lg border text-[9px] font-bold ${databaseConnected ? 'border-emerald-500/40 bg-emerald-950/80 text-emerald-300' : 'border-slate-700 bg-slate-900 text-slate-300'}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${databaseConnected ? 'bg-emerald-400' : 'bg-slate-400'}`} />
                    Live
                  </span>
                  <div className="text-[7.5px] text-transparent mt-0.5 text-center select-none">status</div>
                </div>

                {/* Button 3: Configure */}
                <div className="flex flex-col">
                  <button 
                    type="button" 
                    onClick={() => runDashboardAction('hoc-admin-open-db-config')} 
                    data-vista-quick-action="config"
                    className="w-full inline-flex h-8 items-center justify-center gap-0.5 rounded-lg border border-slate-700 bg-slate-800/90 px-0.5 text-[9px] font-bold text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer truncate" 
                    title="Configure database connection"
                  >
                    <Settings2 className="h-2.5 w-2.5 shrink-0" /> <span className="truncate">Config</span>
                  </button>
                  <div className="text-[7.5px] text-transparent mt-0.5 text-center select-none">setup</div>
                </div>

                {/* Button 4: Sync */}
                <div className="flex flex-col">
                  <button 
                    type="button" 
                    disabled={busy} 
                    onClick={() => runDashboardAction('hoc-admin-sync-database')} 
                    data-vista-quick-action="sync"
                    className="w-full inline-flex h-8 items-center justify-center gap-0.5 rounded-lg border border-amber-500/30 bg-amber-500 px-0.5 text-[9px] font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer shadow-xs truncate" 
                    title="Synchronize with Hostinger MySQL"
                  >
                    <RefreshCw className="h-2.5 w-2.5 shrink-0" /> <span className="truncate">Sync</span>
                  </button>
                  <div className="text-[7.5px] text-transparent mt-0.5 text-center select-none">mysql</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {(lockActive || message || piSaveError) && (
          <div className="pb-1 text-[10px] font-semibold text-slate-200">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              {lockActive && <span className="inline-flex items-center gap-1 text-rose-300"><Activity className="h-3 w-3" /> Global login lock until {formatLockEnd}</span>}
              {message && <span role="status">{message}</span>}
              {piSaveError && <span role="alert" className="text-rose-300">{piSaveError}</span>}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
