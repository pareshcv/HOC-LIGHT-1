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
    if (!window.confirm(`Inactivate all staff accounts and sign out the Administrator now? No account will be able to sign in for ${duration} hour${duration === 1 ? '' : 's'}.`)) return;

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
    <div className="sticky top-0 z-40 bg-slate-100/95 px-2 pb-1.5 pt-0 backdrop-blur-sm sm:px-4">
      <section className="rounded-b-xl border border-t-0 border-slate-200 bg-white px-2 py-1.5 shadow-sm sm:px-3" aria-label="Administrator Dashboard Quick Controls">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <h1 className="shrink-0 text-sm font-black tracking-tight text-slate-900 sm:text-base">Administrator Dashboard</h1>

          <label className="inline-flex min-w-0 items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-1">
            <input type="checkbox" checked={piEnabled} disabled={busy} onChange={event => void handlePiMasterChange(event.target.checked)} className="h-3 w-3 shrink-0 accent-blue-700" />
            <span className="whitespace-nowrap text-[9px] font-bold text-slate-800">Customer PI &amp; Accounting Data</span>
            <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1 py-0.5 text-[8px] font-black ${piEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
              {piEnabled ? <ShieldCheck className="h-2.5 w-2.5" /> : <ShieldAlert className="h-2.5 w-2.5" />}{piEnabled ? 'ON' : 'OFF'}
            </span>
          </label>

          <div className="flex flex-col items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5">
            <div className="flex items-center gap-1">
              <label htmlFor="admin-access-lock-duration" className="text-[9px] font-bold text-slate-600">Lock duration</label>
              <input
                id="admin-access-lock-duration"
                type="number"
                min={0.1}
                max={100}
                step={0.1}
                value={durationHours}
                onChange={event => setDurationHours(event.target.value)}
                disabled={busy || !shouldShowInactivate || lockActive}
                className="[appearance:textfield] w-[42px] border-0 bg-transparent p-0 text-center text-[10px] font-bold text-slate-800 outline-none disabled:bg-slate-100 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                aria-label="Global account lock duration in hours"
              />
              <span className="text-[9px] font-medium text-slate-500">hours</span>
            </div>
            <span className="whitespace-nowrap text-[8px] leading-none text-slate-500">0.1 to 100 hours</span>
          </div>

          <div className="flex flex-col items-center leading-none">
            {shouldShowInactivate ? (
              <button type="button" disabled={busy || lockActive} onClick={() => void handleInactivateAll()} className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-600 px-2 py-1 text-[10px] font-black text-white hover:bg-rose-700 disabled:opacity-50">
                <LockKeyhole className="h-3 w-3" /> Inactivate All
              </button>
            ) : (
              <button type="button" disabled={busy || lockActive || !status?.staff.inactiveStaff} onClick={() => void handleActivateAll()} className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-700 px-2 py-1 text-[10px] font-black text-white hover:bg-emerald-800 disabled:opacity-50">
                <UnlockKeyhole className="h-3 w-3" /> Activate All
              </button>
            )}
            <span className="mt-0.5 whitespace-nowrap text-[8px] font-medium text-slate-500">{status ? `${status.staff.activeStaff} active · ${status.staff.inactiveStaff} inactive` : 'Loading staff status…'}</span>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1">
            <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[9px] font-semibold sm:text-[10px] ${databaseConnected ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${databaseConnected ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              {databaseConnected ? 'Connected · Live' : databaseConnected === false ? 'Connection unavailable' : 'Checking connection'}
            </span>
            <button type="button" onClick={() => runDashboardAction('hoc-admin-open-db-config')} className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[9px] font-semibold text-slate-700 hover:bg-slate-50 sm:text-[10px]" title="Configure database connection">
              <Settings2 className="h-3 w-3" /> Configure
            </button>
            <button type="button" disabled={busy} onClick={() => runDashboardAction('hoc-admin-sync-database')} className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-[9px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 sm:text-[10px]" title="Synchronize with Hostinger MySQL">
              <RefreshCw className="h-3 w-3" /> Synchronize
            </button>
          </div>
        </div>

        {(lockActive || message || piSaveError) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[9px] font-semibold text-slate-600">
            {lockActive && <span className="inline-flex items-center gap-1 text-rose-700"><Activity className="h-3 w-3" /> Global login lock until {formatLockEnd}</span>}
            {message && <span role="status">{message}</span>}
            {piSaveError && <span role="alert" className="text-rose-700">{piSaveError}</span>}
          </div>
        )}
      </section>
    </div>
  );
};
