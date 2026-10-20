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
    const interval = window.setInterval(() => void refreshStatus(), 30000);
    return () => window.clearInterval(interval);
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
    <div className="sticky top-0 z-40 bg-slate-950 px-2 shadow-md sm:px-4">
      <section className="border-b border-slate-800 bg-slate-950 py-1.5 px-2 sm:px-3" aria-label="Administrator Dashboard Quick Controls">
        {/* ROW 1: Administrator Dashboard Title (Clickable to Expand/Collapse on Mobile, clean text without extra instruction) */}
        <div 
          onClick={() => setExpanded(v => !v)}
          className="flex items-center justify-between cursor-pointer py-1 select-none"
        >
          <h1 className="text-sm sm:text-base lg:text-lg font-black tracking-tight text-white">Administrator Dashboard</h1>
          <button 
            type="button" 
            className="p-1 text-slate-300 hover:text-white rounded-lg bg-slate-900 border border-slate-800 lg:hidden"
            aria-label={expanded ? 'Collapse controls' : 'Expand controls'}
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        {/* ROWS 2 & 3: Collapsible container (Always open on large screens, collapsible on mobile) */}
        <div className={`space-y-2 pt-1.5 pb-1.5 transition-all duration-200 ${expanded ? 'block' : 'hidden lg:block'}`}>
          {/* ROW 2: Side-by-side boxes for Lock duration (Left) & Customer PI & Accounting Data (Right) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {/* Lock Duration Box */}
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2">
              <div>
                <div className="text-xs font-bold text-white">Lock duration</div>
                <div className="text-[10px] text-slate-400">0.1 to 100 hours</div>
              </div>
              <div className="flex items-center gap-1.5">
                <input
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
                  className="[appearance:textfield] h-7 w-12 rounded border border-slate-700 bg-white px-1 text-center text-xs font-black text-slate-950 outline-none focus:border-blue-500 disabled:bg-slate-200 disabled:text-slate-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  aria-label="Global account lock duration in hours"
                />
                <span className="text-xs font-semibold text-slate-300">hours</span>
              </div>
            </div>

            {/* Customer PI & Accounting Data Box */}
            <div className="flex items-center justify-between rounded-xl border border-blue-400/30 bg-slate-900/90 px-3 py-2">
              <span className="text-xs font-bold text-white">Customer PI &amp; Accounting Data</span>
              <div className="flex items-center gap-2">
                <input 
                  type="checkbox" 
                  checked={piEnabled} 
                  disabled={busy} 
                  onChange={event => void handlePiMasterChange(event.target.checked)} 
                  className="h-4 w-4 accent-blue-500 cursor-pointer" 
                  aria-label="Customer PI and Accounting Data toggle"
                />
                <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-black ${piEnabled ? 'bg-emerald-400 text-emerald-950' : 'bg-slate-300 text-slate-900'}`}>
                  {piEnabled ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}{piEnabled ? 'ON' : 'OFF'}
                </span>
              </div>
            </div>
          </div>

          {/* ROW 3: Inactivate All / Activate All (Left), Live, Config, Sync (Right) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div>
              {shouldShowInactivate ? (
                <button 
                  type="button" 
                  disabled={busy || lockActive} 
                  onClick={() => void handleInactivateAll()} 
                  className="w-full sm:w-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                >
                  <LockKeyhole className="h-3.5 w-3.5" /> Inactivate All
                </button>
              ) : (
                <button 
                  type="button" 
                  disabled={busy || lockActive || !status?.staff.inactiveStaff} 
                  onClick={() => void handleActivateAll()} 
                  className="w-full sm:w-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-700 px-4 py-2 text-xs font-black text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                >
                  <UnlockKeyhole className="h-3.5 w-3.5" /> Activate All
                </button>
              )}
              <div className="text-[10px] text-slate-400 mt-0.5">
                {status?.staff.activeStaff || 0} active · {status?.staff.inactiveStaff || 0} inactive
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
              {/* Live Status Badge / Button */}
              <span 
                title={databaseConnected ? 'Database connection is live' : 'Database connection status'} 
                className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${databaseConnected ? 'border-emerald-500/40 bg-emerald-950/80 text-emerald-300' : 'border-slate-700 bg-slate-900 text-slate-300'}`}
              >
                <span className={`h-2 w-2 rounded-full ${databaseConnected ? 'bg-emerald-400' : 'bg-slate-400'}`} />
                {databaseConnected ? 'Live' : databaseConnected === false ? 'Offline' : 'Checking'}
              </span>

              {/* Config Button */}
              <button 
                type="button" 
                onClick={() => runDashboardAction('hoc-admin-open-db-config')} 
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800/90 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer" 
                title="Configure database connection"
              >
                <Settings2 className="h-3.5 w-3.5" /> Config
              </button>

              {/* Sync Button */}
              <button 
                type="button" 
                disabled={busy} 
                onClick={() => runDashboardAction('hoc-admin-sync-database')} 
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer shadow-xs" 
                title="Synchronize with Hostinger MySQL"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Sync
              </button>
            </div>
          </div>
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
