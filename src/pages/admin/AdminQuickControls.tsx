import './AdminQuickControls.css';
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
  const [durationHours, setDurationHours] = useState('0.1');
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
    <div className="sticky top-0 z-40 bg-slate-950 px-2 shadow-md sm:px-4">
      <section className="border-b border-slate-700 bg-slate-950 px-2 sm:px-3" aria-label="Administrator Dashboard Quick Controls">
        <div className="admin-quick-bar flex min-h-[76px] flex-wrap items-center gap-x-1 gap-y-2 py-2 lg:flex-nowrap lg:gap-y-0 xl:gap-x-4 2xl:gap-x-8">
          <h1 className="min-w-[160px] max-w-[190px] flex-1 text-xl font-black leading-[1.05] tracking-tight text-white sm:text-2xl lg:w-auto lg:max-w-none lg:flex-none lg:whitespace-nowrap lg:text-lg lg:leading-none xl:basis-[24%] xl:text-xl 2xl:basis-[24%] 2xl:text-[26px]">Administrator Dashboard</h1>

          <div className="admin-quick-controls flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1 xl:grid xl:justify-normal xl:grid-cols-[minmax(224px,1.1fr)_minmax(145px,0.8fr)_minmax(132px,0.5fr)_max-content] xl:gap-1.5 2xl:grid-cols-[minmax(276px,1.2fr)_minmax(160px,0.9fr)_minmax(150px,0.4fr)_max-content] 2xl:gap-2">
          <label className="admin-quick-pi inline-flex min-w-0 shrink-0 items-center justify-center gap-1 rounded-lg border border-blue-400/40 bg-slate-900 px-1.5 py-1.5 2xl:gap-2 2xl:px-3">
            <input type="checkbox" checked={piEnabled} disabled={busy} onChange={event => void handlePiMasterChange(event.target.checked)} className="h-4 w-4 shrink-0 accent-blue-500" />
            <span className="whitespace-nowrap text-[10px] font-extrabold text-slate-100 2xl:text-xs">Customer PI &amp; Accounting Data</span>
            <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[8px] font-black 2xl:px-2 2xl:text-[10px] ${piEnabled ? 'bg-emerald-300 text-emerald-950' : 'bg-slate-300 text-slate-900'}`}>
              {piEnabled ? <ShieldCheck className="h-2.5 w-2.5" /> : <ShieldAlert className="h-2.5 w-2.5" />}{piEnabled ? 'ON' : 'OFF'}
            </span>
          </label>

          <div className="admin-quick-duration flex shrink-0 flex-col items-center gap-0.5 rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1 2xl:px-2">
            <div className="flex items-center gap-1">
              <label htmlFor="admin-access-lock-duration" className="text-[10px] font-extrabold text-slate-100 2xl:text-xs">Lock duration</label>
              <input
                id="admin-access-lock-duration"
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
                className="[appearance:textfield] h-7 w-[50px] rounded-md border border-slate-300 bg-white px-1 text-center text-[14px] font-extrabold text-slate-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-300 disabled:bg-slate-200 disabled:text-slate-500 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none 2xl:h-8 2xl:w-[56px] 2xl:text-base"
                aria-label="Global account lock duration in hours"
                aria-describedby="admin-access-lock-duration-range"
              />
              <span className="text-[10px] font-semibold text-slate-200 2xl:text-xs">hours</span>
            </div>
            <span id="admin-access-lock-duration-range" className="whitespace-nowrap text-[8px] leading-none text-slate-300 2xl:text-[9px]">0.1 to 100 hours</span>
          </div>

          <div className="admin-quick-staff flex shrink-0 flex-col items-center leading-none">
            {shouldShowInactivate ? (
              <button type="button" disabled={busy || lockActive} onClick={() => void handleInactivateAll()} className="inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-lg border border-rose-300 bg-rose-600 px-2 py-1.5 text-[11px] font-black text-white hover:bg-rose-700 disabled:opacity-50 2xl:min-h-10 2xl:px-3 2xl:text-sm">
                <LockKeyhole className="h-3 w-3" /> Inactivate All
              </button>
            ) : (
              <button type="button" disabled={busy || lockActive || !status?.staff.inactiveStaff} onClick={() => void handleActivateAll()} className="inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-emerald-700 px-2 py-1.5 text-[11px] font-black text-white hover:bg-emerald-800 disabled:opacity-50 2xl:min-h-10 2xl:px-3 2xl:text-sm">
                <UnlockKeyhole className="h-3 w-3" /> Activate All
              </button>
            )}
            <span className="mt-0.5 whitespace-nowrap text-[8px] font-medium text-slate-400">{status ? `${status.staff.activeStaff} active · ${status.staff.inactiveStaff} inactive` : 'Loading staff status…'}</span>
          </div>

            <div className="admin-quick-utilities flex min-w-0 items-center justify-end gap-1.5 2xl:gap-2">
            <span title={databaseConnected ? 'Database connection is live' : 'Database connection status'} className={`inline-flex min-h-8 shrink-0 items-center justify-center gap-1 rounded-full border px-2 py-1 text-[9px] font-semibold 2xl:min-h-9 2xl:px-2.5 2xl:text-[11px] ${databaseConnected ? 'border-emerald-400/50 bg-emerald-950 text-emerald-200' : 'border-slate-600 bg-slate-900 text-slate-200'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${databaseConnected ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              {databaseConnected ? 'Live' : databaseConnected === false ? 'Offline' : 'Checking'}
            </span>
            <button type="button" onClick={() => runDashboardAction('hoc-admin-open-db-config')} className="inline-flex min-h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-500 bg-slate-800 px-2 py-1 text-[10px] font-bold text-slate-100 hover:bg-slate-700 2xl:min-h-9 2xl:px-2.5 2xl:text-[11px]" title="Configure database connection">
              <Settings2 className="h-3 w-3" /> Configure
            </button>
            <button type="button" disabled={busy} onClick={() => runDashboardAction('hoc-admin-sync-database')} className="inline-flex min-h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white px-2 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-slate-200 disabled:opacity-50 2xl:min-h-9 2xl:px-2.5 2xl:text-xs" title="Synchronize with Hostinger MySQL">
              <RefreshCw className="h-3.5 w-3.5" /> Sync
            </button>
            </div>
          </div>
        </div>

        {(lockActive || message || piSaveError) && (
          <div className="pb-2 text-[10px] font-semibold text-slate-200">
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
