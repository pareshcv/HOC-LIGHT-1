import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, LockKeyhole, RefreshCw, Settings2, ShieldAlert, ShieldCheck, UnlockKeyhole } from 'lucide-react';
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
  const [durationMinutes, setDurationMinutes] = useState(5);
  const [databaseConnected, setDatabaseConnected] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [piSaveError, setPiSaveError] = useState('');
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
    const duration = Number(durationMinutes);
    if (!Number.isInteger(duration) || duration < 5 || duration > 4320) {
      setMessage('Select a duration from 5 minutes to 72 hours.');
      return;
    }
    const hours = Math.floor(duration / 60);
    const minutes = duration % 60;
    const durationText = [hours ? `${hours} hour${hours === 1 ? '' : 's'}` : '', minutes ? `${minutes} minute${minutes === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ');
    if (!window.confirm(`Inactivate all staff accounts and sign out the Administrator now? No account will be able to sign in for ${durationText}.`)) return;

    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/quick-controls/inactivate-all', {
        method: 'POST',
        headers: tokenHeaders(),
        body: JSON.stringify({ durationMinutes: duration })
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setMessage(data.message || 'The access lock was not saved. No accounts were changed.');
        setBusy(false);
        return;
      }
      // The API confirms the durable MySQL write before it clears server sessions.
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
    <div className="sticky top-0 z-40 -mx-3.5 -mt-3.5 px-3.5 pt-3.5 pb-3 bg-slate-100/95 backdrop-blur-sm sm:-mx-8 sm:-mt-8 sm:px-8 sm:pt-4">
      <section className="rounded-2xl border border-slate-200 bg-white px-3.5 py-3 shadow-sm sm:px-5" aria-label="Administrator Dashboard Quick Controls">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-2.5">
          <h1 className="min-w-0 text-lg font-black tracking-tight text-slate-900 sm:text-2xl">Administrator Dashboard</h1>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-semibold sm:text-xs ${databaseConnected ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
              <span className={`h-2 w-2 rounded-full ${databaseConnected ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              {databaseConnected ? 'Connected · Live' : databaseConnected === false ? 'Connection unavailable' : 'Checking connection'}
            </span>
            <button type="button" onClick={() => runDashboardAction('hoc-admin-open-db-config')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 sm:text-xs" title="Configure database connection">
              <Settings2 className="h-3.5 w-3.5" /> Configure
            </button>
            <button type="button" disabled={busy} onClick={() => runDashboardAction('hoc-admin-sync-database')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 sm:text-xs" title="Synchronize with Hostinger MySQL">
              <RefreshCw className="h-3.5 w-3.5" /> Synchronize
            </button>
          </div>
        </div>

        <div className="grid gap-3 pt-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.8fr)] lg:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <label htmlFor="admin-access-lock-duration" className="text-[10px] font-bold text-slate-600 sm:text-xs">Lock duration</label>
              <input
                id="admin-access-lock-duration"
                type="number"
                min={5}
                max={4320}
                step={5}
                value={durationMinutes}
                onChange={event => setDurationMinutes(Number(event.target.value))}
                disabled={busy || !shouldShowInactivate || lockActive}
                className="w-[76px] rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold text-slate-800 disabled:bg-slate-100"
                aria-label="Global account lock duration in minutes"
              />
              <span className="text-[10px] text-slate-500">min · 5–4320</span>
            </div>
            {shouldShowInactivate ? (
              <button type="button" disabled={busy || lockActive} onClick={() => void handleInactivateAll()} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-600 px-3 py-1.5 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-50">
                <LockKeyhole className="h-3.5 w-3.5" /> Inactivate All
              </button>
            ) : (
              <button type="button" disabled={busy || lockActive || !status?.staff.inactiveStaff} onClick={() => void handleActivateAll()} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-700 px-3 py-1.5 text-xs font-black text-white hover:bg-emerald-800 disabled:opacity-50">
                <UnlockKeyhole className="h-3.5 w-3.5" /> Activate All
              </button>
            )}
            <span className="text-[10px] text-slate-500">{status ? `${status.staff.activeStaff} active · ${status.staff.inactiveStaff} inactive staff` : 'Loading staff status…'}</span>
          </div>

          <label className="flex min-w-0 items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2">
            <input type="checkbox" checked={piEnabled} disabled={busy} onChange={event => void handlePiMasterChange(event.target.checked)} className="mt-0.5 h-4 w-4 accent-blue-700" />
            <span className="min-w-0 text-[11px] font-bold text-slate-800 sm:text-xs">
              Customer PI &amp; Accounting Data Master Control
              <span className="mt-0.5 block text-[10px] font-normal leading-snug text-slate-600">PI sharing also requires the Sales Representative’s approval choice. Invoice amounts remain hidden.</span>
            </span>
            <span className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[9px] font-black ${piEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
              {piEnabled ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}{piEnabled ? 'ON' : 'OFF'}
            </span>
          </label>
        </div>

        {(lockActive || message || piSaveError) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] font-semibold text-slate-600">
            {lockActive && <span className="inline-flex items-center gap-1 text-rose-700"><Activity className="h-3 w-3" /> Global login lock until {formatLockEnd}</span>}
            {message && <span role="status">{message}</span>}
            {piSaveError && <span role="alert" className="text-rose-700">{piSaveError}</span>}
          </div>
        )}
      </section>
    </div>
  );
};
