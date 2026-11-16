import { onAppDataRefresh } from '../../utils/appDataRefresh';
import React, { useState, useEffect } from 'react';
import { useDashboardSnapshotState } from '../../utils/dashboardSnapshotState';
import { useCatalogue } from '../../context/CatalogueContext';
import { OrderRecord } from '../../types';
import { OrderItemMatrixTable } from '../../components/dashboard/OrderItemMatrixTable';
import { getOrderStatusPresentation } from '../../utils/crmOrderStatusUtils';
import { isOrderCancelled } from '../../utils/universalOrderItemUtils';
import { highlightNotificationTarget, useNotificationTargetListener } from '../../utils/notificationNavigation';
import { sortOrdersUniversally } from '../../utils/orderSortingUtils';
import { 
  Package, 
  Layers, 
  MessageSquare, 
  Eye, 
  ArrowUpRight, 
  TrendingUp, 
  Clock, 
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Briefcase,
  Users,
  Factory,
  FileText,
  Search,
  Truck,
  AlertTriangle,
  RefreshCw,
  Database,
  Info,
  Check,
  Server,
  Copy,
  Download,
  Upload,
  Sliders,
  Key,
  Lock,
  Unlock,
  Wifi,
  WifiOff,
  RotateCcw,
  X
} from 'lucide-react';
                                            
interface AdminDashboardPageProps {
  setActiveTab: (tab: string) => void;
  hideTopHeader?: boolean;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ 
  setActiveTab,
  hideTopHeader = false
}) => {
  const { products, categories, enquiries, settings } = useCatalogue();

  const activeCount = products.filter(p => p.status === 'active').length;
  const hiddenCount = products.filter(p => p.status === 'hidden').length;
  const totalEnquiries = enquiries.length;
  const pendingEnquiries = enquiries.filter(e => e.status === 'pending').length;

  const recentEnquiries = enquiries.slice(0, 5);
  const recentProducts = products.slice(0, 6);

  // Recent customer orders on the admin landing page.
  const [orderSnapshot, setOrderSnapshot] = useDashboardSnapshotState<{
    total: number;
    items: OrderRecord[];
    loaded: boolean;
  }>('admin-dashboard:recent-orders-v2', { total: 0, items: [], loaded: false });
  const [ordersLoading, setOrdersLoading] = useState(!orderSnapshot.loaded);
  const [matrixOrder, setMatrixOrder] = useState<OrderRecord | null>(null);
  const recentOrders = orderSnapshot.items;
  useNotificationTargetListener(['admin'], target => {
    if (!(target.masterOrderId || target.orderId)) return;
    // Admin order notifications belong in the CRM Orders table, where the
    // order is selected and highlighted without changing the search field.
    setActiveTab('crm');
  });

  const loadOrders = async (isSilent = false) => {
    if (!isSilent) setOrdersLoading(true);
    try {
      const res = await fetch('/api/orders');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const sorted = sortOrdersUniversally(data, 'NEWEST_FIRST');
          setOrderSnapshot({ total: data.length, items: sorted.slice(0, 5), loaded: true });
        }
      }
    } catch (e) {
      console.warn('Failed to fetch orders:', e);
    } finally {
      if (!isSilent) setOrdersLoading(false);
    }
  };

  // Hostinger MySQL Database Status State
  const [dbStatus, setDbStatus] = useState<{
    configured?: boolean;
    connected?: boolean;
    database?: string;
    host?: string;
    port?: number;
    user?: string;
    message?: string;
    accessDeniedIp?: string | null;
    lastError?: string | null;
  } | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [showDbDetails, setShowDbDetails] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [copiedIp, setCopiedIp] = useState(false);

  // Database Connection Form State
  const [configForm, setConfigForm] = useState({
    host: '193.203.184.73',
    port: 3306,
    user: 'u615518074_admin',
    password: '',
    database: 'u615518074_HOCLIGHT'
  });
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<{
    success?: boolean;
    message?: string;
    latencyMs?: number;
    error?: string;
    accessDeniedIp?: string | null;
    productCount?: number;
    tables?: string[];
  } | null>(null);
  const [saveLoading, setSaveLoading] = useState(false);
  const [pullLoading, setPullLoading] = useState(false);

  const getAdminAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '') : '';
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'x-auth-token': token
    };
  };

  const fetchDbStatus = async () => {
    try {
      const res = await fetch('/api/admin/hostinger-db-status');
      if (res.ok) {
        const data = await res.json();
        setDbStatus(data);
      }
    } catch (e) {
      console.warn('Failed to load database status:', e);
    }
  };

  const loadSavedConfig = async () => {
    try {
      const res = await fetch('/api/admin/mysql-config', { headers: getAdminAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setConfigForm(prev => ({
          ...prev,
          host: data.host || prev.host,
          port: Number(data.port) || prev.port,
          user: data.user || prev.user,
          database: data.database || prev.database,
        }));
      }
    } catch (e) {}
  };

  const handleTestConnection = async () => {
    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/mysql-test', {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(configForm)
      });
      const data = await res.json();
      setTestResult(data);
      fetchDbStatus();
    } catch (err: any) {
      setTestResult({ success: false, message: err.message || 'Connection test failed' });
    } finally {
      setTestLoading(false);
    }
  };

  const handleSaveConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaveLoading(true);
    try {
      const res = await fetch('/api/admin/mysql-config', {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify(configForm)
      });
      const data = await res.json();
      if (data.success) {
        setSyncFeedback(data.connected ? 'Credentials saved to server and MySQL connected!' : 'Credentials saved to server! Check IP Whitelist in Hostinger.');
        fetchDbStatus();
        setTimeout(() => setSyncFeedback(null), 6000);
      } else {
        setSyncFeedback(data.error || 'Failed to save configuration');
      }
    } catch (err: any) {
      setSyncFeedback(err.message || 'Network error saving config');
    } finally {
      setSaveLoading(false);
    }
  };

  const handlePullFromMySQL = async () => {
    if (!window.confirm('Restore all catalog products and categories from Hostinger MySQL? This will hydrate the local server database with the MySQL records.')) return;
    setPullLoading(true);
    try {
      const res = await fetch('/api/admin/mysql-pull', {
        method: 'POST',
        headers: getAdminAuthHeaders()
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        window.location.reload();
      } else {
        alert(data.message || 'Failed to pull from MySQL');
      }
    } catch (err: any) {
      alert('Error: ' + err.message);
    } finally {
      setPullLoading(false);
    }
  };

  const handleDownloadBackup = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '') : '';
    const link = document.createElement('a');
    link.href = `/api/admin/database-export?token=${encodeURIComponent(token)}`;
    link.download = `hoc_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm(`Are you sure you want to restore database from "${file.name}"? This will update products and categories.`)) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const json = JSON.parse(evt.target?.result as string);
        const res = await fetch('/api/admin/database-import', {
          method: 'POST',
          headers: getAdminAuthHeaders(),
          body: JSON.stringify(json)
        });
        const data = await res.json();
        if (data.success) {
          alert(data.message);
          window.location.reload();
        } else {
          alert(data.message || 'Import failed');
        }
      } catch (err: any) {
        alert('Invalid JSON file format: ' + err.message);
      }
    };
    reader.readAsText(file);
  };

  const handleCopyIp = (ip: string) => {
    navigator.clipboard.writeText(ip);
    setCopiedIp(true);
    setTimeout(() => setCopiedIp(false), 3000);
  };

  // Safe Read-Only MySQL Reconciliation Diagnostic State
  const [reconciliationLoading, setReconciliationLoading] = useState(false);
  const [reconciliationReport, setReconciliationReport] = useState<any | null>(null);
  const [showReconciliationModal, setShowReconciliationModal] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);
  const [reconciliationTab, setReconciliationTab] = useState<'summary' | 'products' | 'enquiries' | 'raw'>('summary');

  const handleRunReconciliation = async () => {
    setReconciliationLoading(true);
    try {
      const res = await fetch('/api/admin/mysql-reconciliation', {
        headers: getAdminAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setReconciliationReport(data);
        setShowReconciliationModal(true);
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || 'Failed to generate reconciliation report.');
      }
    } catch (err: any) {
      alert(err.message || 'Error connecting to reconciliation endpoint.');
    } finally {
      setReconciliationLoading(false);
    }
  };

  const handleCopyReport = () => {
    if (!reconciliationReport) return;
    navigator.clipboard.writeText(JSON.stringify(reconciliationReport, null, 2));
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 3000);
  };

  const [reconcileRecoveryLoading, setReconcileRecoveryLoading] = useState(false);

  const handleRecoverMissingRecords = async (options?: { specificProductIds?: string[]; specificEnquiryIds?: string[] }) => {
    const isSpecific = options?.specificProductIds || options?.specificEnquiryIds;
    const confirmMsg = isSpecific
      ? `Confirm recovery of selected record(s) from MySQL relational table into active catalogue? A safe pre-recovery backup snapshot will be created automatically.`
      : `Confirm recovery of ALL missing relational records from Hostinger MySQL into active catalogue? This will safely merge products (e.g. HOC-LIVE-TEST-002) and enquiries without deleting or overwriting any existing records.`;

    if (!confirm(confirmMsg)) return;

    setReconcileRecoveryLoading(true);
    try {
      const res = await fetch('/api/admin/mysql-reconciliation-recover', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminAuthHeaders()
        },
        body: JSON.stringify({
          recoverProducts: true,
          recoverEnquiries: true,
          specificProductIds: options?.specificProductIds,
          specificEnquiryIds: options?.specificEnquiryIds
        })
      });

      const data = await res.json();
      if (data.success) {
        alert(`Recovery Successful!\n\n${data.message}`);
        window.location.reload();
      } else {
        alert(data.message || 'Recovery failed.');
      }
    } catch (err: any) {
      alert(err.message || 'Error executing recovery.');
    } finally {
      setReconcileRecoveryLoading(false);
    }
  };

  const handleManualSync = async () => {
    setSyncLoading(true);
    setSyncFeedback(null);
    try {
      const res = await fetch('/api/admin/mysql-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (data.success) {
        setSyncFeedback(data.connected ? 'Saved & Synced to Hostinger MySQL (Live)!' : 'All data saved to local store! (Whitelist needed for live MySQL sync)');
        fetchDbStatus();
        setTimeout(() => setSyncFeedback(null), 6000);
      } else {
        setSyncFeedback(data.message || 'Sync failed');
      }
    } catch (e: any) {
      setSyncFeedback(e.message || 'Network error');
    } finally {
      setSyncLoading(false);
    }
  };

  useEffect(() => {
    const handleSyncRequest = () => { void handleManualSync(); };
    const handleConfigureRequest = () => {
      setShowConfigModal(true);
      void loadSavedConfig();
    };
    window.addEventListener('hoc-admin-sync-database', handleSyncRequest);
    window.addEventListener('hoc-admin-open-db-config', handleConfigureRequest);
    return () => {
      window.removeEventListener('hoc-admin-sync-database', handleSyncRequest);
      window.removeEventListener('hoc-admin-open-db-config', handleConfigureRequest);
    };
  });

  useEffect(() => {
    void loadOrders();
    fetchDbStatus();
    loadSavedConfig();
    const stopRefreshListener = onAppDataRefresh(() => { void loadOrders(true); });
    const interval = window.setInterval(() => {
      void loadOrders(true);
      fetchDbStatus();
    }, 20000);
    return () => {
      stopRefreshListener();
      window.clearInterval(interval);
    };
  }, []);

  return (
    <div className="w-full min-w-0 space-y-4 sm:space-y-5" id="admin-dashboard-page">
      {/* The shared title and controls live in the sticky AdminLayout header. */}
      {!hideTopHeader && <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Administrator Dashboard
          </h1>
        </div>

        <div className="flex w-full lg:w-auto min-w-0 items-center justify-start lg:justify-end gap-1.5 sm:gap-2 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[10px] sm:text-xs font-semibold whitespace-nowrap ${
              dbStatus?.connected
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
            aria-label={dbStatus?.connected ? 'Hostinger MySQL Connected · Live' : 'Hostinger MySQL Disconnected'}
            title={dbStatus?.connected ? 'Hostinger MySQL Connected · Live' : 'Hostinger MySQL Disconnected'}
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${dbStatus?.connected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
            <span>{dbStatus?.connected ? 'Connected · Live' : 'Disconnected'}</span>
          </span>

          <button
            type="button"
            onClick={() => { setShowConfigModal(true); loadSavedConfig(); }}
            className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-lg border border-slate-200 transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 text-[10px] sm:text-xs font-semibold"
            title="Configure & Test Hostinger MySQL Credentials and Disaster Recovery"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Configure</span>
          </button>

          <button
            type="button"
            onClick={handleManualSync}
            disabled={syncLoading}
            className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 active:scale-95 text-white rounded-lg border border-slate-800 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 text-[10px] sm:text-xs font-semibold whitespace-nowrap shrink-0"
            title="Immediately synchronize all records and photos to Hostinger MySQL Database"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncLoading ? 'animate-spin' : ''}`} />
            <span>{syncLoading ? 'Syncing...' : 'Sync'}</span>
          </button>
        </div>
      </div>}

      {/* Keep operational feedback without the former database banner. */}
      <div className="space-y-2">
        {!dbStatus?.connected && dbStatus?.accessDeniedIp && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />Hostinger MySQL is disconnected. Check the Remote MySQL whitelist.</span>
            <button type="button" onClick={() => handleCopyIp(dbStatus.accessDeniedIp!)} className="font-bold underline underline-offset-2">
              {copiedIp ? 'Copied!' : 'Copy IP'}
            </button>
          </div>
        )}
        {syncFeedback && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> <span>{syncFeedback}</span>
          </div>
        )}
      </div>

      {/* Database Configuration & Disaster Recovery Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div data-theme-db-config="true" className="bg-slate-900 border border-slate-800 text-white rounded-2xl max-w-2xl w-full max-h-[calc(100dvh-2rem)] shadow-2xl overflow-y-auto overscroll-contain my-auto sm:my-8 animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div data-theme-db-config-title="true" className="bg-slate-950 p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">Hostinger MySQL & Disaster Recovery</h3>
                  <p className="text-[11px] text-slate-400">Configure connection credentials and disaster recovery backups</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                data-theme-db-config-close="true" className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div data-theme-db-config-body="true" className="p-4 sm:p-6 space-y-6 text-xs max-h-[75vh] overflow-y-auto">
              {/* Credentials Form */}
              <form onSubmit={handleSaveConfig} className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-amber-400" />
                    MySQL Connection Credentials (Persistent)
                  </span>
                  <span className="text-[10px] text-slate-400">Saved to server persistent storage</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 text-[11px] font-semibold mb-1">Host / Server IP</label>
                    <input
                      type="text"
                      required
                      value={configForm.host}
                      onChange={e => setConfigForm({ ...configForm, host: e.target.value })}
                      placeholder="193.203.184.73 or localhost"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-white font-mono text-xs focus:border-amber-400 focus:outline-hidden"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">Use 'localhost' if running directly on Hostinger</span>
                  </div>

                  <div>
                    <label className="block text-slate-300 text-[11px] font-semibold mb-1">Port</label>
                    <input
                      type="number"
                      required
                      value={configForm.port}
                      onChange={e => setConfigForm({ ...configForm, port: Number(e.target.value) || 3306 })}
                      placeholder="3306"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-white font-mono text-xs focus:border-amber-400 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 text-[11px] font-semibold mb-1">Database Name</label>
                    <input
                      type="text"
                      required
                      value={configForm.database}
                      onChange={e => setConfigForm({ ...configForm, database: e.target.value })}
                      placeholder="u615518074_HOCLIGHT"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-white font-mono text-xs focus:border-amber-400 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 text-[11px] font-semibold mb-1">MySQL Username</label>
                    <input
                      type="text"
                      required
                      value={configForm.user}
                      onChange={e => setConfigForm({ ...configForm, user: e.target.value })}
                      placeholder="u615518074_admin"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-white font-mono text-xs focus:border-amber-400 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 text-[11px] font-semibold mb-1">MySQL Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={configForm.password}
                      onChange={e => setConfigForm({ ...configForm, password: e.target.value })}
                      placeholder="Enter MySQL password (e.g. Lacto@2016)"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 pr-10 text-white font-mono text-xs focus:border-amber-400 focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
                    >
                      {showPassword ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Test Result Feedback */}
                {testResult && (
                  <div className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                    testResult.success 
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' 
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}>
                    {testResult.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <div className="font-bold">{testResult.message}</div>
                      {testResult.latencyMs && (
                        <div className="text-[11px] text-emerald-400 mt-0.5">Latency: {testResult.latencyMs}ms</div>
                      )}
                      {testResult.accessDeniedIp && (
                        <div className="mt-2 bg-slate-950/80 p-2 rounded-lg border border-slate-800 text-[11px] text-amber-300 flex items-center justify-between">
                          <span>Remote IP needing whitelist: <strong>{testResult.accessDeniedIp}</strong></span>
                          <button
                            type="button"
                            onClick={() => handleCopyIp(testResult.accessDeniedIp!)}
                            className="px-2 py-0.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded text-[10px]"
                          >
                            Copy IP
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Form Buttons */}
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={testLoading}
                    data-theme-db-action="secondary" className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testLoading ? 'animate-spin' : ''}`} />
                    <span>{testLoading ? 'Testing Ping...' : 'Test Connection'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={saveLoading}
                    data-theme-db-action="primary" className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 shadow-xs"
                  >
                    <Server className="w-3.5 h-3.5" />
                    <span>{saveLoading ? 'Saving...' : 'Save & Reconnect'}</span>
                  </button>
                </div>
              </form>

              {/* Disaster Recovery & Backup Tools */}
              <div className="space-y-3 pt-4 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Disaster Recovery & Backup Tools
                  </span>
                  <span className="text-[10px] text-slate-400">Protects against Git redeployment data wipes</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Pull From MySQL */}
                  <div data-theme-db-config-card="true" className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 space-y-2">
                    <div className="flex items-center gap-2">
                      <RotateCcw className="w-4 h-4 text-amber-400" />
                      <span className="font-bold text-white text-xs">Restore from Hostinger MySQL</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      If a Git redeployment reset your products or categories, this instantly pulls all data from Hostinger MySQL back into the server memory.
                    </p>
                    <button
                      type="button"
                      onClick={handlePullFromMySQL}
                      disabled={pullLoading}
                      data-theme-db-action="warning" className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className={`w-3.5 h-3.5 ${pullLoading ? 'animate-spin' : ''}`} />
                      <span>{pullLoading ? 'Restoring...' : 'Restore from MySQL Now'}</span>
                    </button>
                  </div>

                  {/* JSON Backup Download & Import */}
                  <div data-theme-db-config-card="true" className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 space-y-2">
                    <div className="flex items-center gap-2">
                      <Download className="w-4 h-4 text-blue-400" />
                      <span className="font-bold text-white text-xs">Full JSON File Backup</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Download a complete backup snapshot of all products, categories, orders & inquiries to your computer.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadBackup}
                        data-theme-db-action="primary" className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Backup</span>
                      </button>

                      <label className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer border border-slate-700">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Restore File</span>
                        <input
                          type="file"
                          accept=".json"
                          onChange={handleImportBackup}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  {/* Safe Read-Only MySQL Reconciliation Diagnostic */}
                  <div className="bg-slate-950/60 p-3.5 rounded-xl border border-emerald-900/50 space-y-2 sm:col-span-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Search className="w-4 h-4 text-emerald-400" />
                        <span className="font-bold text-white text-xs">MySQL Reconciliation Diagnostic</span>
                      </div>
                      <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30 font-semibold">
                        Safe • 100% Read-Only
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Deeply inspects MySQL relational tables (<code className="text-emerald-400">products</code>, <code className="text-emerald-400">enquiries</code>) against the <code className="text-slate-300">hoc_kv_store</code> JSON snapshot. Detects missing items like <strong className="text-amber-300">HOC-LIVE-TEST-002</strong> and unsynced enquiries with <strong>zero writes, zero mutations, and zero deletes</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={handleRunReconciliation}
                      disabled={reconciliationLoading}
                      className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Search className={`w-3.5 h-3.5 ${reconciliationLoading ? 'animate-spin' : ''}`} />
                      <span>{reconciliationLoading ? 'Running Read-Only Comparison...' : 'Run Safe Reconciliation Diagnostic'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-950 p-4 border-t border-slate-800 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Safe Read-Only Reconciliation Diagnostic Modal */}
      {showReconciliationModal && reconciliationReport && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-black/80 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-4xl max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] my-auto sm:my-0 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-200">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white tracking-tight">MySQL Reconciliation Diagnostic</h3>
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30 font-bold uppercase tracking-wider">
                      Read-Only
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      reconciliationReport.status === 'DIVERGENT'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        : reconciliationReport.status === 'IN_SYNC'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-red-500/20 text-red-300 border border-red-500/30'
                    }`}>
                      {reconciliationReport.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Hostinger MySQL (<code className="text-emerald-400">{reconciliationReport.connection?.host}</code> / <code className="text-emerald-400">{reconciliationReport.connection?.database}</code>) • {new Date(reconciliationReport.timestamp).toLocaleTimeString()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReconciliationModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Read-Only Guarantee Notice */}
            <div className="px-5 py-2.5 bg-emerald-950/40 border-b border-emerald-900/40 flex items-center justify-between text-xs text-emerald-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  <strong>Safe Execution Guarantee:</strong> Zero writes or modifications were executed. Customer contacts (phone numbers, emails) are masked for privacy.
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyReport}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
              >
                {copiedReport ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedReport ? 'Copied' : 'Copy Report'}</span>
              </button>
            </div>

            {/* Tabs */}
            <div className="px-5 pt-3 bg-slate-900 border-b border-slate-800 flex gap-2">
              <button
                type="button"
                onClick={() => setReconciliationTab('summary')}
                className={`pb-2 px-3 text-xs font-bold transition-all border-b-2 cursor-pointer ${
                  reconciliationTab === 'summary'
                    ? 'border-amber-400 text-amber-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Overview & Special Checks
              </button>
              <button
                type="button"
                onClick={() => setReconciliationTab('products')}
                className={`pb-2 px-3 text-xs font-bold transition-all border-b-2 cursor-pointer ${
                  reconciliationTab === 'products'
                    ? 'border-amber-400 text-amber-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Products Comparison ({reconciliationReport.counts?.products?.relationalTable} vs {reconciliationReport.counts?.products?.kvSnapshot})
              </button>
              <button
                type="button"
                onClick={() => setReconciliationTab('enquiries')}
                className={`pb-2 px-3 text-xs font-bold transition-all border-b-2 cursor-pointer ${
                  reconciliationTab === 'enquiries'
                    ? 'border-amber-400 text-amber-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Enquiries Comparison ({reconciliationReport.counts?.enquiries?.relationalTable} vs {reconciliationReport.counts?.enquiries?.kvSnapshot})
              </button>
              <button
                type="button"
                onClick={() => setReconciliationTab('raw')}
                className={`pb-2 px-3 text-xs font-bold transition-all border-b-2 cursor-pointer ${
                  reconciliationTab === 'raw'
                    ? 'border-amber-400 text-amber-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Raw JSON Diagnostics
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              {reconciliationTab === 'summary' && (
                <div className="space-y-4">
                  {/* Counts Matrix */}
                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
                    <span className="text-xs font-bold text-white uppercase tracking-wider block">
                      Record Counts Matrix (Relational Tables vs JSON Snapshot)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
                        <span className="text-[11px] text-slate-400 block">MySQL Products Table</span>
                        <span className="text-xl font-black text-amber-400">
                          {reconciliationReport.counts?.products?.relationalTable || 0}
                        </span>
                        <span className="text-[10px] text-slate-500 block">`products` table</span>
                      </div>
                      <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
                        <span className="text-[11px] text-slate-400 block">JSON Snapshot Products</span>
                        <span className="text-xl font-black text-blue-400">
                          {reconciliationReport.counts?.products?.kvSnapshot || 0}
                        </span>
                        <span className="text-[10px] text-slate-500 block">`hoc_kv_store` (hoc_app_db)</span>
                      </div>
                      <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
                        <span className="text-[11px] text-slate-400 block">MySQL Enquiries Table</span>
                        <span className="text-xl font-black text-amber-400">
                          {reconciliationReport.counts?.enquiries?.relationalTable || 0}
                        </span>
                        <span className="text-[10px] text-slate-500 block">`enquiries` table</span>
                      </div>
                      <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
                        <span className="text-[11px] text-slate-400 block">JSON Snapshot Enquiries</span>
                        <span className="text-xl font-black text-blue-400">
                          {reconciliationReport.counts?.enquiries?.kvSnapshot || 0}
                        </span>
                        <span className="text-[10px] text-slate-500 block">`hoc_kv_store` (hoc_app_db)</span>
                      </div>
                    </div>
                  </div>

                  {/* Safe Recovery Action Banner (if divergent or missing records exist) */}
                  {reconciliationReport.status === 'DIVERGENT' && (
                    <div className="p-4 bg-gradient-to-r from-amber-950/60 via-amber-900/40 to-slate-950 border border-amber-500/50 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <div className="font-bold text-amber-300 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>MySQL Relational Records Ready For Safe Recovery</span>
                        </div>
                        <p className="text-slate-300 text-[11px] leading-relaxed">
                          MySQL relational tables contain records not present in the JSON snapshot (e.g. <strong className="text-amber-300">HOC-LIVE-TEST-002</strong> and unsynced enquiries). You can safely restore them into the active catalogue. A backup snapshot is created automatically prior to recovery.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRecoverMissingRecords()}
                        disabled={reconcileRecoveryLoading}
                        className="px-4 py-2 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shrink-0 shadow-lg cursor-pointer transition-all disabled:opacity-50"
                      >
                        <RotateCcw className={`w-3.5 h-3.5 ${reconcileRecoveryLoading ? 'animate-spin' : ''}`} />
                        <span>{reconcileRecoveryLoading ? 'Recovering All...' : 'Recover All Missing Records'}</span>
                      </button>
                    </div>
                  )}

                  {/* Special Verification Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* HOC-LIVE-TEST-002 Focus Card */}
                    <div className="p-4 bg-slate-950 rounded-xl border border-amber-900/40 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                          <Package className="w-4 h-4" />
                          Product Verification: HOC-LIVE-TEST-002
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          reconciliationReport.specialVerifications?.productTest002?.status === 'MISSING_FROM_SNAPSHOT'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}>
                          {reconciliationReport.specialVerifications?.productTest002?.status}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        {reconciliationReport.specialVerifications?.productTest002?.summary}
                      </p>

                      <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800 text-[11px] space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-400">In MySQL Relational Table:</span>
                          <span className={reconciliationReport.specialVerifications?.productTest002?.foundInRelational ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                            {reconciliationReport.specialVerifications?.productTest002?.foundInRelational ? 'YES (Present)' : 'NO'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">In hoc_kv_store (hoc_app_db):</span>
                          <span className={reconciliationReport.specialVerifications?.productTest002?.foundInSnapshot ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                            {reconciliationReport.specialVerifications?.productTest002?.foundInSnapshot ? 'YES (Present)' : 'NO (Missing)'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">In Local Server Memory:</span>
                          <span className={reconciliationReport.specialVerifications?.productTest002?.foundInLocalDisk ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
                            {reconciliationReport.specialVerifications?.productTest002?.foundInLocalDisk ? 'YES' : 'NO'}
                          </span>
                        </div>
                      </div>

                      {reconciliationReport.specialVerifications?.productTest002?.status === 'MISSING_FROM_SNAPSHOT' && (
                        <button
                          type="button"
                          onClick={() => handleRecoverMissingRecords({ specificProductIds: ['HOC-LIVE-TEST-002'] })}
                          disabled={reconcileRecoveryLoading}
                          className="w-full mt-2 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className={`w-3.5 h-3.5 ${reconcileRecoveryLoading ? 'animate-spin' : ''}`} />
                          <span>{reconcileRecoveryLoading ? 'Recovering...' : 'Recover HOC-LIVE-TEST-002 Only'}</span>
                        </button>
                      )}
                    </div>

                    {/* Missing Enquiry Focus Card */}
                    <div className="p-4 bg-slate-950 rounded-xl border border-amber-900/40 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                          <MessageSquare className="w-4 h-4" />
                          Enquiry Verification
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          reconciliationReport.specialVerifications?.missingEnquiry?.recordsInRelationalOnlyCount > 0
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}>
                          {reconciliationReport.specialVerifications?.missingEnquiry?.recordsInRelationalOnlyCount > 0
                            ? `${reconciliationReport.specialVerifications?.missingEnquiry?.recordsInRelationalOnlyCount} MISSING FROM SNAPSHOT`
                            : 'IN SYNC'}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        {reconciliationReport.specialVerifications?.missingEnquiry?.summary}
                      </p>

                      {reconciliationReport.specialVerifications?.missingEnquiry?.records?.length > 0 ? (
                        <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800 text-[11px] space-y-1">
                          {reconciliationReport.specialVerifications.missingEnquiry.records.map((rec: any) => (
                            <div key={rec.id} className="space-y-0.5">
                              <div className="flex justify-between font-mono text-[10px] text-slate-400">
                                <span>ID: {rec.id}</span>
                                <span>Status: {rec.status}</span>
                              </div>
                              <div className="text-white font-medium">Customer: {rec.maskedCustomerName}</div>
                              <div className="text-slate-400 flex gap-3 text-[10px]">
                                <span>Phone: {rec.maskedMobile}</span>
                                <span>Email: {rec.maskedEmail}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500 italic">No orphaned enquiries found in relational table.</div>
                      )}

                      {reconciliationReport.specialVerifications?.missingEnquiry?.recordsInRelationalOnlyCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleRecoverMissingRecords({ specificEnquiryIds: reconciliationReport.specialVerifications.missingEnquiry.records.map((r: any) => r.id) })}
                          disabled={reconcileRecoveryLoading}
                          className="w-full mt-2 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className={`w-3.5 h-3.5 ${reconcileRecoveryLoading ? 'animate-spin' : ''}`} />
                          <span>{reconcileRecoveryLoading ? 'Recovering...' : 'Recover Missing Enquiry Only'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Root Causes & Recommendations */}
                  <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-3">
                    <span className="text-xs font-bold text-white uppercase tracking-wider block">
                      Root Cause Findings & Safe Next Steps
                    </span>
                    <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                      {reconciliationReport.rootCauses?.map((cause: string, i: number) => (
                        <li key={i} className="leading-relaxed">{cause}</li>
                      ))}
                    </ul>

                    <div className="pt-2 border-t border-slate-800 space-y-1.5">
                      <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wider block">
                        Safe Action Recommendations:
                      </span>
                      <ul className="space-y-1 text-xs text-slate-300 list-disc list-inside">
                        {reconciliationReport.safeRecommendations?.map((rec: string, i: number) => (
                          <li key={i} className="leading-relaxed">{rec}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {reconciliationTab === 'products' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                      Products Present in MySQL Relational Table Only (Missing from JSON Snapshot) ({reconciliationReport.productsDiagnostic?.inRelationalOnly?.length || 0})
                    </h4>
                    {reconciliationReport.productsDiagnostic?.inRelationalOnly?.length > 0 ? (
                      <div className="border border-slate-800 rounded-xl overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
                            <tr>
                              <th className="p-2.5">ID</th>
                              <th className="p-2.5">Model Number</th>
                              <th className="p-2.5">Name</th>
                              <th className="p-2.5">Price</th>
                              <th className="p-2.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800 bg-slate-900/60 font-mono text-[11px]">
                            {reconciliationReport.productsDiagnostic.inRelationalOnly.map((p: any) => (
                              <tr key={p.id} className="hover:bg-slate-800/40">
                                <td className="p-2.5 text-amber-400 font-bold">{p.id}</td>
                                <td className="p-2.5 text-white font-sans">{p.modelNumber || '—'}</td>
                                <td className="p-2.5 font-sans text-slate-300">{p.name || '—'}</td>
                                <td className="p-2.5 text-emerald-400">₹{p.price || 0}</td>
                                <td className="p-2.5"><span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px]">{p.status}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">No products found exclusively in relational table.</p>
                    )}
                  </div>

                  <div className="space-y-2 pt-3 border-t border-slate-800">
                    <h4 className="text-xs font-bold text-blue-400 uppercase tracking-wider">
                      Products Present in JSON Snapshot Only ({reconciliationReport.productsDiagnostic?.inSnapshotOnly?.length || 0})
                    </h4>
                    {reconciliationReport.productsDiagnostic?.inSnapshotOnly?.length > 0 ? (
                      <div className="border border-slate-800 rounded-xl overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
                            <tr>
                              <th className="p-2.5">ID</th>
                              <th className="p-2.5">Model Number</th>
                              <th className="p-2.5">Name</th>
                              <th className="p-2.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800 bg-slate-900/60 font-mono text-[11px]">
                            {reconciliationReport.productsDiagnostic.inSnapshotOnly.map((p: any) => (
                              <tr key={p.id}>
                                <td className="p-2.5 text-blue-400">{p.id}</td>
                                <td className="p-2.5 text-white font-sans">{p.modelNumber || '—'}</td>
                                <td className="p-2.5 font-sans text-slate-300">{p.name || '—'}</td>
                                <td className="p-2.5"><span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px]">{p.status}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">No products found exclusively in snapshot.</p>
                    )}
                  </div>
                </div>
              )}

              {reconciliationTab === 'enquiries' && (
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                    Enquiries in MySQL Relational Table Only ({reconciliationReport.enquiriesDiagnostic?.inRelationalOnly?.length || 0})
                  </h4>
                  {reconciliationReport.enquiriesDiagnostic?.inRelationalOnly?.length > 0 ? (
                    <div className="border border-slate-800 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
                          <tr>
                            <th className="p-2.5">ID</th>
                            <th className="p-2.5">Customer (Masked)</th>
                            <th className="p-2.5">Mobile (Masked)</th>
                            <th className="p-2.5">Email (Masked)</th>
                            <th className="p-2.5">Shop Name</th>
                            <th className="p-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 bg-slate-900/60 font-mono text-[11px]">
                          {reconciliationReport.enquiriesDiagnostic.inRelationalOnly.map((e: any) => (
                            <tr key={e.id} className="hover:bg-slate-800/40">
                              <td className="p-2.5 text-amber-400 font-bold">{e.id}</td>
                              <td className="p-2.5 text-white font-sans">{e.maskedCustomerName}</td>
                              <td className="p-2.5 text-slate-400">{e.maskedMobile}</td>
                              <td className="p-2.5 text-slate-400">{e.maskedEmail}</td>
                              <td className="p-2.5 font-sans text-slate-300">{e.shopName || '—'}</td>
                              <td className="p-2.5"><span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px]">{e.status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">No un-synced enquiries found.</p>
                  )}
                </div>
              )}

              {reconciliationTab === 'raw' && (
                <pre className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-[11px] font-mono text-emerald-400 overflow-x-auto max-h-[500px]">
                  {JSON.stringify(reconciliationReport, null, 2)}
                </pre>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Status: <strong className="text-white">{reconciliationReport.status}</strong> • Mutations: <strong className="text-emerald-400">0</strong>
              </span>
              <div className="flex items-center gap-2">
                {reconciliationReport.status === 'DIVERGENT' && (
                  <button
                    type="button"
                    onClick={() => handleRecoverMissingRecords()}
                    disabled={reconcileRecoveryLoading}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${reconcileRecoveryLoading ? 'animate-spin' : ''}`} />
                    <span>{reconcileRecoveryLoading ? 'Recovering...' : 'Recover Missing Records'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowReconciliationModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  Close Diagnostic
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {/* Total Products */}
        <div 
          onClick={() => setActiveTab('products')}
          data-theme-surface-level="2" className="admin-summary-stat-card bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-400 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span data-admin-summary-label className="text-sm font-bold text-slate-800">Total Products</span>
            <Package className="w-5 h-5 text-amber-600" />
          </div>
          <div data-admin-summary-value className="text-2xl sm:text-3xl font-black text-slate-900">
            {products.length}
          </div>
          <div data-admin-summary-support className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{activeCount} Active in Catalogue</span>
          </div>
        </div>

        {/* Hidden Products */}
        <div 
          onClick={() => setActiveTab('products')}
          data-theme-surface-level="2" className="admin-summary-stat-card bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-400 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span data-admin-summary-label className="text-sm font-bold text-slate-800">Hidden / Draft</span>
            <AlertCircle className="w-5 h-5 text-slate-400" />
          </div>
          <div data-admin-summary-value className="text-2xl sm:text-3xl font-black text-slate-900">
            {hiddenCount}
          </div>
          <div data-admin-summary-support className="text-xs text-slate-700 font-semibold">
            Not visible on public site
          </div>
        </div>

        {/* Categories */}
        <div 
          onClick={() => setActiveTab('categories')}
          data-theme-surface-level="2" className="admin-summary-stat-card bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-400 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span data-admin-summary-label className="text-sm font-bold text-slate-800">Categories</span>
            <Layers className="w-5 h-5 text-blue-600" />
          </div>
          <div data-admin-summary-value className="text-2xl sm:text-3xl font-black text-slate-900">
            {categories.length}
          </div>
          <div data-admin-summary-support className="text-[11px] text-blue-600 font-medium">
            Architectural Lighting Groups
          </div>
        </div>

        {/* Inquiries */}
        <div 
          onClick={() => setActiveTab('enquiries')}
          data-theme-surface-level="2" className="admin-summary-stat-card bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-400 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span data-admin-summary-label className="text-sm font-bold text-slate-800">WhatsApp Inquiries</span>
            <MessageSquare className="w-5 h-5 text-emerald-600" />
          </div>
          <div data-admin-summary-value className="text-2xl sm:text-3xl font-black text-slate-900">
            {totalEnquiries}
          </div>
          <div data-admin-summary-support className="text-[11px] text-emerald-700 font-medium">
            {pendingEnquiries} Pending Follow-up
          </div>
        </div>
      </div>

      {/* Enterprise Operations Quick Access Hubs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
        <div onClick={() => setActiveTab('members')} data-theme-surface-level="2" className="relative bg-white p-4 pr-28 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-500 hover:shadow-md transition-all cursor-pointer group">
          <div className="flex items-center gap-2.5"><div className="w-9 h-9 shrink-0 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform"><Users className="w-5 h-5" /></div><h3 className="font-bold text-sm text-slate-900 group-hover:text-amber-600 transition-colors">Staff & Members</h3></div>
          <p className="mt-2 text-xs text-slate-500 line-clamp-2">Manage accounts across all 6 roles with WhatsApp credential sharing.</p>
          <div className="absolute right-3 top-3 text-[10px] font-bold text-amber-600 flex items-center gap-1"><span>Manage Staff</span><ArrowUpRight className="w-3.5 h-3.5" /></div>
        </div>
        <div onClick={() => setActiveTab('order_requests')} data-theme-surface-level="2" className="relative bg-white p-4 pr-32 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-500 hover:shadow-md transition-all cursor-pointer group">
          <div className="flex items-center gap-2.5"><div className="w-9 h-9 shrink-0 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform"><ShieldCheck className="w-5 h-5" /></div><h3 className="font-bold text-sm text-slate-900 group-hover:text-amber-600 transition-colors">Order Approvals & Requests</h3></div>
          <p className="mt-2 text-xs text-slate-500 line-clamp-2">Manage customer cancellations, factory modifications, and automated PI cascades.</p>
          <div className="absolute right-3 top-3 text-[10px] font-bold text-amber-600 flex items-center gap-1"><span>Approval Center</span><ArrowUpRight className="w-3.5 h-3.5" /></div>
        </div>
        <div onClick={() => setActiveTab('crm')} data-theme-surface-level="2" className="relative bg-white p-4 pr-32 rounded-2xl border border-slate-200 shadow-2xs hover:border-blue-500 hover:shadow-md transition-all cursor-pointer group">
          <div className="flex items-center gap-2.5"><div className="w-9 h-9 shrink-0 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform"><Briefcase className="w-5 h-5" /></div><h3 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 transition-colors">CRM & Sales Reps</h3></div>
          <p className="mt-2 text-xs text-slate-500 line-clamp-2">Manage sales representatives, assigned customer portfolios, and pipeline targets.</p>
          <div className="absolute right-3 top-3 text-[10px] font-bold text-blue-600 flex items-center gap-1"><span>Manage CRM</span><ArrowUpRight className="w-3.5 h-3.5" /></div>
        </div>
        <div onClick={() => setActiveTab('accounting_hub')} data-theme-surface-level="2" className="relative bg-white p-4 pr-32 rounded-2xl border border-slate-200 shadow-2xs hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer group">
          <div className="flex items-center gap-2.5"><div className="w-9 h-9 shrink-0 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform"><FileText className="w-5 h-5" /></div><h3 className="font-bold text-sm text-slate-900 group-hover:text-emerald-600 transition-colors">Accounting & PI Hub</h3></div>
          <p className="mt-2 text-xs text-slate-500 line-clamp-2">Issue immutable PI revisions, payment notices, and execute split billing with invoices.</p>
          <div className="absolute right-3 top-3 text-[10px] font-bold text-emerald-600 flex items-center gap-1"><span>Accounting</span><ArrowUpRight className="w-3.5 h-3.5" /></div>
        </div>
        <div onClick={() => setActiveTab('factory_production_pipeline')} data-theme-surface-level="2" className="relative bg-white p-4 pr-32 rounded-2xl border border-slate-200 shadow-2xs hover:border-indigo-500 hover:shadow-md transition-all cursor-pointer group">
          <div className="flex items-center gap-2.5"><div className="w-9 h-9 shrink-0 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition-transform"><Factory className="w-5 h-5" /></div><h3 className="font-bold text-sm text-slate-900 group-hover:text-indigo-600 transition-colors">Factory Operations</h3></div>
          <p className="mt-2 text-xs text-slate-500 line-clamp-2">Production stage progression with mandatory camera photo uploads and bilty dispatch.</p>
          <div className="absolute right-3 top-3 text-[10px] font-bold text-indigo-600 flex items-center gap-1"><span>Factory Floor</span><ArrowUpRight className="w-3.5 h-3.5" /></div>
        </div>
      </div>

      {/* Recent Customer Orders */}
      <div data-theme-surface-level="2" className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0"><Truck className="w-5 h-5 text-amber-600 shrink-0" /><h2 className="font-bold text-base sm:text-lg text-slate-900 tracking-tight">Recent Customer Orders</h2></div>
          <button onClick={() => setActiveTab('crm')} data-theme-inline-link="true" className="text-xs font-bold text-amber-700 hover:text-amber-800 shrink-0">View All ({orderSnapshot.total}) →</button>
        </div>
        {recentOrders.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">{ordersLoading ? 'Loading recent orders…' : 'No customer orders recorded yet.'}</div>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {recentOrders.map((ord) => {
              const totalUnits = ord.totalOrderedQty || (ord.items || []).reduce((acc, item) => acc + (Number(item.quantity) || 1), 0);
              const status = getOrderStatusPresentation(ord);
              return (
                <div key={ord.id} data-admin-recent-order-row="true" data-theme-surface-level="3" className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 py-3">
                  <div className="min-w-0">
                    <div className="flex min-w-0 flex-nowrap items-center gap-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setMatrixOrder(ord)}
                        aria-label={`View item details for order ${ord.id}`}
                        data-admin-recent-order-id="true"
                        className={`shrink-0 whitespace-nowrap rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 font-mono text-[15px] font-extrabold text-blue-700 hover:border-sky-300 hover:bg-sky-100 hover:text-blue-800 underline-offset-2 hover:underline ${isOrderCancelled(ord) ? 'cancelled-order-id' : ''}`}
                      >
                        #{ord.id}
                      </button>
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-1.5 py-0.5 text-[8px] font-bold uppercase leading-tight text-slate-600">{status.label}</span>
                    </div>
                    <div className="mt-1 truncate font-semibold text-slate-800">{ord.customerShopName || ord.customerName || 'Direct B2B'}</div>
                    <div className="truncate text-[11px] text-slate-500">{ord.customerCity || 'Commercial Order'}{ord.salesRepName ? ` · Rep: ${ord.salesRepName}` : ''}</div>
                  </div>
                  <div className="shrink-0 whitespace-nowrap text-right">
                    <div className="font-bold tabular-nums text-emerald-700">{totalUnits} pcs</div>
                    <div className="text-[10px] text-slate-400">{ord.date} {ord.time}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {matrixOrder && (
        <div
          data-theme-overlay="true" className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto p-3 pt-16 sm:items-center sm:p-6"
          role="presentation"
          onClick={() => setMatrixOrder(null)}
        >
          <div
            data-theme-surface-level="2" className="my-auto max-h-[calc(100dvh-5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl p-3 shadow-2xl sm:max-h-[90dvh] sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label={`Order item details for ${matrixOrder.id}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-black text-slate-900">Order Item Details</h2>
                <p className="truncate text-xs text-slate-500">{matrixOrder.customerShopName || matrixOrder.customerName || 'Direct B2B'} · #{matrixOrder.id}</p>
              </div>
              <button type="button" onClick={() => setMatrixOrder(null)} className="shrink-0 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700">Close</button>
            </div>
            <OrderItemMatrixTable
              items={matrixOrder.items || []}
              factoryDivision={matrixOrder.factoryDivision}
              title="Order Items"
              showTitleHeader={false}
              maxHeightClass="max-h-[70dvh]"
              showQuotedPrice={true}
            />
          </div>
        </div>
      )}

      {/* Recent Enquiries & Top Products Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent WhatsApp Enquiries (7 Cols) */}
        <div data-theme-surface-level="2" className="admin-recent-enquiries lg:col-span-12 bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <h2 className="font-bold text-base text-slate-900">Recent Customer Enquiries</h2>
            </div>
            <button
              onClick={() => setActiveTab('enquiries')}
              data-theme-inline-link="true"
              className="text-xs font-bold text-amber-700 hover:text-amber-800"
            >
              View All ({enquiries.length}) →
            </button>
          </div>

          {recentEnquiries.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-xs">
              No inquiries recorded yet. Customer WhatsApp clicks and quotation forms will appear here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {recentEnquiries.map((enq) => (
                <div key={enq.id} className="admin-dashboard-enquiry-row py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span data-admin-enquiry-name className="font-bold text-slate-900 truncate">
                        {enq.customerShopName || enq.shopName || enq.companyName || enq.customerName || enq.createdByName || 'B2B Client'}
                      </span>
                      {enq.customerName && (enq.customerShopName || enq.shopName || enq.companyName) && enq.customerName.toLowerCase() !== (enq.customerShopName || enq.shopName || enq.companyName)?.toLowerCase() && (
                        <span className="text-[10px] text-slate-500 truncate">
                          ({enq.customerName})
                        </span>
                      )}
                    </div>
                    <div data-admin-enquiry-detail className="text-[11px] mt-0.5 truncate">
                      {enq.modelNumber} • {enq.productName}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-400 block">
                      {new Date(enq.createdAt).toLocaleDateString()}
                    </span>
                    {enq.customerPhone && (
                      <a
                        href={`https://wa.me/${enq.customerPhone.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-emerald-600 font-bold hover:underline"
                      >
                        Reply on WA
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

