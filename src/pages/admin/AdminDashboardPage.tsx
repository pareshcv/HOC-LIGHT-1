import React, { useState, useEffect } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { OrderRecord } from '../../types';
import { getOrderStatusPresentation } from '../../utils/crmOrderStatusUtils';
import { 
  usePipelineMonthFilter, 
  isItemInSelectedMonth, 
  sortByOldestFirst 
} from '../../utils/pipelineDateUtils';
import { 
  Package, 
  Layers, 
  MessageSquare, 
  Eye, 
  Plus, 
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
  onOpenAddProduct: () => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ 
  setActiveTab, 
  onOpenAddProduct 
}) => {
  const { products, categories, enquiries, settings } = useCatalogue();

  const activeCount = products.filter(p => p.status === 'active').length;
  const hiddenCount = products.filter(p => p.status === 'hidden').length;
  const totalEnquiries = enquiries.length;
  const pendingEnquiries = enquiries.filter(e => e.status === 'pending').length;

  const recentEnquiries = enquiries.slice(0, 5);
  const recentProducts = products.slice(0, 6);

  // Master Order Tracking Console State (Phase 49)
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const { selectedMonth, setSelectedMonth, monthOptions } = usePipelineMonthFilter();
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'ALL' | 'PI_PENDING' | 'IN_FACTORY' | 'DISPATCHED' | 'MODIFICATION_PENDING'>('ALL');

  const loadOrders = async () => {
    setOrdersLoading(true);
    try {
      const res = await fetch('/api/orders');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setOrders(data);
      }
    } catch (e) {
      console.warn('Failed to fetch orders:', e);
    } finally {
      setOrdersLoading(false);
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
    const token = typeof window !== 'undefined' ? (localStorage.getItem('hoc_admin_token') || 'admin_master_session') : 'admin_master_session';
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
    const token = typeof window !== 'undefined' ? (localStorage.getItem('hoc_admin_token') || 'admin_master_session') : 'admin_master_session';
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
    loadOrders();
    fetchDbStatus();
    loadSavedConfig();
    const interval = setInterval(() => {
      loadOrders();
      fetchDbStatus();
    }, 20000);
    return () => clearInterval(interval);
  }, []);

  const filteredOrders = orders
    .filter(o => {
      if (!isItemInSelectedMonth(o, selectedMonth)) return false;

      if (orderFilter === 'PI_PENDING' && !(o.piRequired && (o.piStatus === 'PI_PENDING' || o.piStatus === 'PI_REVISION_REQUIRED'))) return false;
      if (orderFilter === 'IN_FACTORY' && !(o.factoryStage && o.factoryStage !== 'dispatch' && o.factoryStage !== 'completed')) return false;
      if (orderFilter === 'DISPATCHED' && !(o.factoryStage === 'dispatch' || o.factoryStage === 'completed' || o.orderStatus === 'dispatched')) return false;
      if (orderFilter === 'MODIFICATION_PENDING' && !(o.approvalPendingStatus && o.approvalPendingStatus !== 'NONE')) return false;

      if (!orderSearch.trim()) return true;
      const q = orderSearch.toLowerCase();
      return (
        (o.id && o.id.toLowerCase().includes(q)) ||
        (o.masterOrderId && o.masterOrderId.toLowerCase().includes(q)) ||
        (o.customerShopName && o.customerShopName.toLowerCase().includes(q)) ||
        (o.customerName && o.customerName.toLowerCase().includes(q)) ||
        (o.customerMobile && o.customerMobile.includes(q)) ||
        (o.customerCity && o.customerCity.toLowerCase().includes(q)) ||
        (o.salesRepName && o.salesRepName.toLowerCase().includes(q)) ||
        (o.lrNumber && o.lrNumber.toLowerCase().includes(q)) ||
        (o.items && o.items.some(it => it.modelNumber?.toLowerCase().includes(q) || it.productName?.toLowerCase().includes(q)))
      );
    })
    .slice()
    .sort(sortByOldestFirst);

  return (
    <div className="max-w-6xl mx-auto space-y-8" id="admin-dashboard-page">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Administrator Dashboard
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setActiveTab('members')}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer border border-slate-700"
          >
            <Users className="w-4 h-4 text-amber-400" />
            <span>Staff Members</span>
          </button>

          <button
            onClick={() => setActiveTab('crm')}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer border border-slate-700"
          >
            <Briefcase className="w-4 h-4 text-blue-400" />
            <span>CRM & Reps</span>
          </button>

          <button
            onClick={onOpenAddProduct}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
            id="admin-dash-add-product-btn"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Product</span>
          </button>
        </div>
      </div>

      {/* Hostinger MySQL Database Persistent Sync Banner */}
      <div className="bg-slate-900 border border-slate-800 text-white rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col gap-4 w-full overflow-hidden">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 w-full">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border ${
              dbStatus?.connected 
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
                : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
            }`}>
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">
                  Hostinger MySQL Database
                </h3>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed whitespace-normal break-words">
                All models, uploaded photos, inquiries, orders & settings are permanently stored and synchronized with your Hostinger MySQL database.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap w-full md:w-auto justify-between md:justify-end shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-slate-800">
            {/* Real Connection Status Badge */}
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] sm:text-xs font-semibold shrink-0 shadow-2xs ${
              dbStatus?.connected 
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                : 'bg-rose-500/15 text-rose-300 border border-rose-500/25'
            }`}>
              <span className={`w-2 h-2 rounded-full ${dbStatus?.connected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
              <span>{dbStatus?.connected ? 'Hostinger MySQL: Connected (Live)' : 'Hostinger MySQL: Disconnected (Local Fallback)'}</span>
            </span>

            {/* Configure & Test Database Button */}
            <button
              type="button"
              onClick={() => { setShowConfigModal(true); loadSavedConfig(); }}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 hover:text-amber-300 rounded-xl border border-slate-700 transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 text-xs font-bold"
              title="Configure & Test Hostinger MySQL Credentials and Disaster Recovery"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Configure & Backups</span>
            </button>

            {/* Sync to MySQL Now Button */}
            <button
              type="button"
              onClick={handleManualSync}
              disabled={syncLoading}
              className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 shadow-xs whitespace-nowrap shrink-0"
              title="Immediately synchronize all records and photos to Hostinger MySQL Database"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncLoading ? 'animate-spin' : ''}`} />
              <span>{syncLoading ? 'Syncing...' : 'Sync to MySQL Now'}</span>
            </button>
          </div>
        </div>

        {/* IP Whitelist Warning Box if Disconnected */}
        {!dbStatus?.connected && dbStatus?.accessDeniedIp && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs animate-in fade-in duration-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-amber-200">Hostinger Remote MySQL Whitelist Needed</div>
                <div className="text-slate-300 text-[11px] mt-0.5 leading-relaxed">
                  Add Remote IP <code className="bg-slate-950 px-1.5 py-0.5 rounded font-mono text-amber-400 font-bold">{dbStatus.accessDeniedIp}</code> (or <code className="bg-slate-950 px-1 py-0.5 rounded font-mono text-amber-400">%</code> for Any Host) in <strong className="text-white">Hostinger hPanel &gt; Databases &gt; Remote MySQL</strong> for user <code className="font-mono text-slate-200 font-bold">{dbStatus.user || 'u615518074_admin'}</code>.
                  <span className="block text-slate-400 mt-0.5 text-[10px]">
                    Note: When deployed directly on Hostinger Node.js server, setting Host to <code className="font-mono text-amber-300">localhost</code> connects internally without needing IP whitelisting.
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopyIp(dbStatus.accessDeniedIp!)}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg shrink-0 flex items-center gap-1.5 transition-all text-xs cursor-pointer active:scale-95"
            >
              {copiedIp ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedIp ? 'Copied!' : 'Copy IP'}</span>
            </button>
          </div>
        )}

        {/* Sync Feedback Message */}
        {syncFeedback && (
          <div className="flex items-center gap-2 p-2.5 bg-emerald-500/10 border border-emerald-500/25 rounded-xl text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{syncFeedback}</span>
          </div>
        )}
      </div>

      {/* Database Configuration & Disaster Recovery Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 text-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden my-8 animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-slate-950 p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between">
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
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-6 text-xs max-h-[75vh] overflow-y-auto">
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
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testLoading ? 'animate-spin' : ''}`} />
                    <span>{testLoading ? 'Testing Ping...' : 'Test Connection'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={saveLoading}
                    className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 shadow-xs"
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
                  <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 space-y-2">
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
                      className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className={`w-3.5 h-3.5 ${pullLoading ? 'animate-spin' : ''}`} />
                      <span>{pullLoading ? 'Restoring...' : 'Restore from MySQL Now'}</span>
                    </button>
                  </div>

                  {/* JSON Backup Download & Import */}
                  <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 space-y-2">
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
                        className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-4xl max-h-[92vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-200">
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
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-400 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold text-slate-600">Total Products</span>
            <Package className="w-5 h-5 text-amber-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900">
            {products.length}
          </div>
          <div className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{activeCount} Active in Catalogue</span>
          </div>
        </div>

        {/* Hidden Products */}
        <div 
          onClick={() => setActiveTab('products')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-400 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold text-slate-600">Hidden / Draft</span>
            <AlertCircle className="w-5 h-5 text-slate-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900">
            {hiddenCount}
          </div>
          <div className="text-[11px] text-slate-500 font-medium">
            Not visible on public site
          </div>
        </div>

        {/* Categories */}
        <div 
          onClick={() => setActiveTab('categories')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-400 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold text-slate-600">Categories</span>
            <Layers className="w-5 h-5 text-blue-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900">
            {categories.length}
          </div>
          <div className="text-[11px] text-blue-600 font-medium">
            Architectural Lighting Groups
          </div>
        </div>

        {/* Inquiries */}
        <div 
          onClick={() => setActiveTab('enquiries')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-400 cursor-pointer transition-all space-y-2"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold text-slate-600">WhatsApp Inquiries</span>
            <MessageSquare className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900">
            {totalEnquiries}
          </div>
          <div className="text-[11px] text-emerald-700 font-medium">
            {pendingEnquiries} Pending Follow-up
          </div>
        </div>
      </div>

      {/* Enterprise Operations Quick Access Hubs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Enterprise Operations & Approval Workflows
          </h2>
          <span className="text-[11px] text-amber-600 font-semibold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
            Integrated Lifecycle
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {/* 0. Staff & Member Management */}
          <div
            onClick={() => setActiveTab('members')}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-500 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Users className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-amber-600 transition-colors">
                Staff & Members
              </h3>
              <p className="text-xs text-slate-500 line-clamp-2">
                Manage accounts across all 6 roles with WhatsApp credential sharing.
              </p>
            </div>
            <div className="pt-3 text-[11px] font-bold text-amber-600 flex items-center gap-1">
              <span>Manage Staff</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* 1. Order Approvals & Modification Requests */}
          <div
            onClick={() => setActiveTab('order_requests')}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-500 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-amber-600 transition-colors">
                Order Approvals & Requests
              </h3>
              <p className="text-xs text-slate-500 line-clamp-2">
                Manage customer cancellations, factory modifications, and automated PI cascades.
              </p>
            </div>
            <div className="pt-3 text-[11px] font-bold text-amber-600 flex items-center gap-1">
              <span>Open Approval Center</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* 2. CRM & Sales Rep Performance */}
          <div
            onClick={() => setActiveTab('crm')}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-blue-500 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Briefcase className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 transition-colors">
                CRM & Sales Reps
              </h3>
              <p className="text-xs text-slate-500 line-clamp-2">
                Manage sales representatives, assigned customer portfolios, and pipeline targets.
              </p>
            </div>
            <div className="pt-3 text-[11px] font-bold text-blue-600 flex items-center gap-1">
              <span>Manage CRM & Accounts</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* 3. Accounting & PI Hub */}
          <div
            onClick={() => setActiveTab('accounting_hub')}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                <FileText className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-emerald-600 transition-colors">
                Accounting & PI Hub
              </h3>
              <p className="text-xs text-slate-500 line-clamp-2">
                Issue immutable PI revisions, payment notices, and execute split billing with invoices.
              </p>
            </div>
            <div className="pt-3 text-[11px] font-bold text-emerald-600 flex items-center gap-1">
              <span>Open Accounting Dashboard</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* 4. Factory Pipeline */}
          <div
            onClick={() => setActiveTab('factory_hub')}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:border-indigo-500 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Factory className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-indigo-600 transition-colors">
                Factory Operations
              </h3>
              <p className="text-xs text-slate-500 line-clamp-2">
                Production stage progression with mandatory camera photo uploads and bilty dispatch.
              </p>
            </div>
            <div className="pt-3 text-[11px] font-bold text-indigo-600 flex items-center gap-1">
              <span>Open Factory Floor</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>
      </div>

      {/* Master Order Tracking Console (Phase 49) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Truck className="w-5 h-5 text-amber-600 shrink-0" />
              <h2 className="font-bold text-base sm:text-lg text-slate-900 tracking-tight">
                Master Order Tracking Console
              </h2>
            </div>
          </div>

          {/* Right Side Upper Corner: Circle Order Counter Widget + Refresh Button */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Number inside circle, 'Order' exactly below circle */}
            <div className="flex flex-col items-center justify-center">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-amber-500 text-slate-950 font-black text-sm sm:text-base flex items-center justify-center border-2 border-amber-400 shadow-2xs">
                {filteredOrders.length}
              </div>
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 tracking-wider uppercase mt-0.5">
                Order
              </span>
            </div>

            <button
              onClick={loadOrders}
              disabled={ordersLoading}
              className="p-2 sm:px-3 sm:py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-all border border-slate-200 shadow-2xs"
              title="Refresh order pipeline"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Search Bar & Filter Strip */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Search by Order ID (OD...), Master Order ID, Shop Name, Phone, City, Transporter LR..."
              className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
          </div>

          {/* Month Dropdown Selector */}
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 shadow-3xs shrink-0">
            <span className="text-xs font-bold text-slate-500 whitespace-nowrap">Filter Month:</span>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-slate-800 text-xs font-semibold outline-none cursor-pointer focus:text-amber-600"
            >
              {monthOptions.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {/* Segmented Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs">
            <button
              onClick={() => setOrderFilter('ALL')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                orderFilter === 'ALL'
                  ? 'bg-slate-900 text-amber-400 shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All ({orders.length})
            </button>
            <button
              onClick={() => setOrderFilter('PI_PENDING')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                orderFilter === 'PI_PENDING'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
              }`}
            >
              PI Pending ({orders.filter(o => o.piRequired && (o.piStatus === 'PI_PENDING' || o.piStatus === 'PI_REVISION_REQUIRED')).length})
            </button>
            <button
              onClick={() => setOrderFilter('IN_FACTORY')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                orderFilter === 'IN_FACTORY'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              Factory ({orders.filter(o => o.factoryStage && o.factoryStage !== 'dispatch' && o.factoryStage !== 'completed').length})
            </button>
            <button
              onClick={() => setOrderFilter('DISPATCHED')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                orderFilter === 'DISPATCHED'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              Dispatched ({orders.filter(o => o.factoryStage === 'dispatch' || o.factoryStage === 'completed' || o.orderStatus === 'dispatched').length})
            </button>
            <button
              onClick={() => setOrderFilter('MODIFICATION_PENDING')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                orderFilter === 'MODIFICATION_PENDING'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              Approvals ({orders.filter(o => o.approvalPendingStatus && o.approvalPendingStatus !== 'NONE').length})
            </button>
          </div>
        </div>

        {/* Master Order High-Density Table */}
        {filteredOrders.length === 0 ? (
          <div className="py-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
            <Truck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-600">No matching orders found</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Try searching by Order ID, Shop Name, or City</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Master Order ID</th>
                  <th className="py-3 px-4">Customer & City</th>
                  <th className="py-3 px-4">Item Models & Stock Split</th>
                  <th className="py-3 px-4">PI Status</th>
                  <th className="py-3 px-4">Factory Stage</th>
                  <th className="py-3 px-4">Gate Approval</th>
                  <th className="py-3 px-4 text-right">Quick Jump</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.slice(0, 15).map((ord) => {
                  const totalUnits = ord.totalOrderedQty || (ord.items || []).reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);
                  const isApprovalPending = ord.approvalPendingStatus && ord.approvalPendingStatus !== 'NONE';

                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <span className="text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 font-extrabold">
                            {ord.id}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 block mt-0.5 font-normal">
                          {ord.date} {ord.time}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{ord.customerShopName || ord.customerName || 'Direct B2B'}</div>
                        <div className="text-[11px] text-slate-500">
                          {ord.customerCity ? `📍 ${ord.customerCity}` : ord.salesRepName ? `Rep: ${ord.salesRepName}` : 'Commercial Order'}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">
                          {(ord.items || []).map(i => i.modelNumber).join(', ') || 'Custom Job'}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5 tabular-nums">
                          <span className="font-bold text-slate-700">Total: {totalUnits} pcs</span>
                          {typeof ord.readyStockQty === 'number' && (
                            <span className="text-emerald-700 bg-emerald-50 px-1 rounded font-semibold text-[10px]">
                              Ready: {ord.readyStockQty}
                            </span>
                          )}
                          {typeof ord.toManufactureQty === 'number' && (
                            <span className="text-blue-700 bg-blue-50 px-1 rounded font-semibold text-[10px]">
                              Mfg: {ord.toManufactureQty}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          ord.piStatus === 'PI_APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ord.piStatus === 'PI_PENDING'
                            ? 'bg-blue-100 text-blue-800 animate-pulse'
                            : ord.piStatus === 'PI_REVISION_REQUIRED'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}>
                          {ord.piStatus ? ord.piStatus.replace(/_/g, ' ') : 'NOT REQUIRED'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          ord.factoryStage === 'dispatch' || ord.factoryStage === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ord.factoryStage === 'in_production'
                            ? 'bg-blue-100 text-blue-800'
                            : ord.factoryStage === 'qc' || ord.factoryStage === 'qc_inspection'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {getOrderStatusPresentation(ord).label}
                        </span>
                        {ord.lrNumber && (
                          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                            LR: {ord.lrNumber}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        {isApprovalPending ? (
                          <button
                            onClick={() => setActiveTab('order_requests')}
                            className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1 hover:bg-rose-200 cursor-pointer animate-pulse"
                          >
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            <span>Action Required</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Clear</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setActiveTab('factory_hub')}
                            className="px-2 py-1 bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                            title="Open in Factory Pipeline"
                          >
                            Factory
                          </button>
                          <button
                            onClick={() => setActiveTab('accounting_hub')}
                            className="px-2 py-1 bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-900 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                            title="Open in Accounting Hub"
                          >
                            Billing
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Action Banner */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 border border-slate-800 shadow-md flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1">
          <div className="font-bold text-sm text-amber-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>Catalogue Authenticity Lock</span>
          </div>
          <p className="text-xs text-slate-300 max-w-xl">
            All {products.length} product models from the official HOC Lighting Solution Catalogue are currently populated with authentic technical specifications, dimensions, driver options, and lumen outputs.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setActiveTab('settings')}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Configure WhatsApp Phone
          </button>
        </div>
      </div>

      {/* Recent Enquiries & Top Products Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent WhatsApp Enquiries (7 Cols) */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <h2 className="font-bold text-base text-slate-900">Recent Customer Enquiries</h2>
            </div>
            <button
              onClick={() => setActiveTab('enquiries')}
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
                <div key={enq.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 truncate">
                        {enq.customerName || 'Anonymous Visitor'}
                      </span>
                      {enq.companyName && (
                        <span className="text-[10px] text-slate-500 truncate">
                          ({enq.companyName})
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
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

        {/* Quick Catalogue Shortcuts (5 Cols) */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-600" />
              <h2 className="font-bold text-base text-slate-900">Featured Models</h2>
            </div>
            <button
              onClick={() => setActiveTab('products')}
              className="text-xs font-bold text-amber-700 hover:text-amber-800"
            >
              All Models →
            </button>
          </div>

          <div className="space-y-2 text-xs">
            {recentProducts.map((p) => (
              <div key={p.id} className="p-2.5 rounded-xl bg-slate-50 hover:bg-amber-50/50 flex items-center justify-between transition-colors">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                    {p.modelNumber}
                  </span>
                  <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                </div>
                <span className="text-[10px] text-slate-500 shrink-0 ml-2">{p.wattage}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
