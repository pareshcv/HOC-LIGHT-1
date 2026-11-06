import React, { useState, useEffect } from 'react';
import { 
  Trash2, 
  ShieldCheck, 
  AlertTriangle, 
  Clock, 
  Calendar, 
  RefreshCw, 
  CheckCircle2, 
  Database, 
  HardDrive, 
  Layers, 
  FileText, 
  MessageSquare, 
  ShoppingBag, 
  Boxes, 
  Bell, 
  Lock, 
  Sparkles,
  Info,
  Archive,
  Check,
  X
} from 'lucide-react';
import { useCustomerAuth } from '../../context/CustomerAuthContext';

export interface HistoryCleanerStats {
  orders: number;
  inquiries: number;
  auditLogs: number;
  notifications: number;
  total: number;
}

export interface HistoryCleanerPreview {
  days: number;
  cutoffDate: string;
  counts: HistoryCleanerStats;
  estimatedStorageKb: number;
  estimatedStorageByCategoryKb?: { orders?: number; auditLogs?: number; notifications?: number };
}

export const AdminHistoryCleanerTab: React.FC = () => {
  const { memberUser, currentUser } = useCustomerAuth();
  const adminName = memberUser?.name || currentUser?.fullName || 'Super Admin';

  const [selectedDays, setSelectedDays] = useState<number>(90);
  const [customDate, setCustomDate] = useState<string>('');
  const [isCustomDate, setIsCustomDate] = useState<boolean>(false);
  const [protectActive, setProtectActive] = useState<boolean>(true);

  // Selected categories to purge
  const [targetCategories, setTargetCategories] = useState<{
    orders: boolean;
    inquiries: boolean;
    auditLogs: boolean;
    notifications: boolean;
  }>({
    orders: true,
    inquiries: false,
    auditLogs: true,
    notifications: true
  });

  const [preview, setPreview] = useState<HistoryCleanerPreview | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState<boolean>(false);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [executionResult, setExecutionResult] = useState<any | null>(null);
  const [lastPurgedAt, setLastPurgedAt] = useState<string>('');

  // F17: reversible archive is separate from the existing permanent History Cleaner.
  const [archivableOrders, setArchivableOrders] = useState<Array<{id:string; customerShopName?:string; orderStatus:string; factoryStage?:string}>>([]);
  const [archivedOrders, setArchivedOrders] = useState<Array<{id:string; customerShopName?:string; archivedAt?:string}>>([]);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveMessage, setArchiveMessage] = useState('');
  const archiveHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + (localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '')
  });
  const refreshArchiveList = async () => {
    const [activeResponse, archiveResponse] = await Promise.all([
      fetch('/api/orders', { headers: archiveHeaders() }),
      fetch('/api/orders/archived', { headers: archiveHeaders() })
    ]);
    if (!activeResponse.ok || !archiveResponse.ok) throw new Error('Could not load archive records');
    const active = await activeResponse.json();
    const archived = await archiveResponse.json();
    setArchivableOrders((Array.isArray(active) ? active : []).filter((o: any) =>
      o.orderStatus === 'completed' || o.orderStatus === 'cancelled' ||
      o.factoryStage === 'completed' || o.factoryStage === 'cancelled'));
    setArchivedOrders(Array.isArray(archived) ? archived : []);
  };
  useEffect(() => { refreshArchiveList().catch(() => {}); }, []);

  const archiveAction = async (id: string, action: 'archive' | 'restore') => {
    const wording = action === 'archive' ? 'archive this completed/cancelled order without deleting history' : 'restore this archived order';
    if (!window.confirm('Are you sure you want to ' + wording + '?')) return;
    setArchiveBusy(true);
    setArchiveMessage('');
    try {
      const response = await fetch('/api/orders/' + encodeURIComponent(id) + '/' + action, {
        method: 'POST', headers: archiveHeaders(),
        body: JSON.stringify(action === 'archive' ? { reason: 'Admin archival via History screen' } : {})
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Archive operation failed');
      setArchiveMessage('Order #' + id + ' ' + (action === 'archive' ? 'archived' : 'restored') + ' successfully. Accounting records were retained.');
      await refreshArchiveList();
    } catch (error: any) { setArchiveMessage(error.message || 'Archive request failed'); }
    finally { setArchiveBusy(false); }
  };

  const PRESET_PERIODS = [
    { days: 30, label: '30 Days', subtitle: '1 Month Retained' },
    { days: 60, label: '60 Days', subtitle: '2 Months Retained' },
    { days: 90, label: '90 Days', subtitle: 'Quarterly (3 Mo)' },
    { days: 120, label: '120 Days', subtitle: '4 Months Retained' },
    { days: 180, label: '180 Days', subtitle: 'Half-Year (6 Mo)' },
    { days: 365, label: '365 Days', subtitle: '1 Year Retained' }
  ];

  // Fetch preview counts from server
  const fetchPreview = async (days: number, protect: boolean) => {
    setIsLoadingPreview(true);
    try {
      const res = await fetch(`/api/admin/history-cleaner/preview?days=${days}&protectActive=${protect}`);
      if (res.ok) {
        const data = await res.json();
        setPreview(data);
      }
    } catch (err) {
      console.error('Failed to fetch history cleaner preview:', err);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  useEffect(() => {
    let effectiveDays = selectedDays;
    if (isCustomDate && customDate) {
      const diffMs = Date.now() - new Date(customDate).getTime();
      effectiveDays = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    }
    fetchPreview(effectiveDays, protectActive);
  }, [selectedDays, isCustomDate, customDate, protectActive]);

  const handleExecutePurge = async () => {
    let effectiveDays = selectedDays;
    if (isCustomDate && customDate) {
      const diffMs = Date.now() - new Date(customDate).getTime();
      effectiveDays = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    }

    const categoriesList = Object.entries(targetCategories)
      .filter(([_, enabled]) => enabled)
      .map(([key]) => key);

    if (categoriesList.length === 0) {
      alert('Please select at least one data category to clean.');
      return;
    }

    setIsExecuting(true);
    try {
      const res = await fetch('/api/admin/history-cleaner/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          days: effectiveDays,
          categories: categoriesList,
          protectActive,
          adminName
        })
      });

      if (res.ok) {
        const data = await res.json();
        setExecutionResult(data);
        setLastPurgedAt(new Date().toLocaleTimeString());
        setShowConfirmModal(false);
        // Refresh preview after purge
        alert(`History Cleaner finished: ${data.deleted?.orders || 0} orders and their associated order data/photos were permanently removed; ${data.deleted?.auditLogs || 0} audit logs and ${data.deleted?.notifications || 0} alerts were cleaned. ${data.failedOrderIds?.length || 0} order(s) were kept because photo/file cleanup failed. ${data.mysqlFailureOrderIds?.length || 0} database sync deletion(s) need review.`);
        fetchPreview(effectiveDays, protectActive);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to execute history cleaner.');
      }
    } catch (error) {
      console.error('Purge execution error:', error);
      alert('Network error while running history cleaner.');
    } finally {
      setIsExecuting(false);
    }
  };

  const toggleCategory = (key: keyof typeof targetCategories) => {
    if (key === 'inquiries') return;
    setTargetCategories(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  return (
    <div data-theme-history-cleaner className="space-y-6 pb-12">
      {/* F17: Safe Archive / Restore — does not change the existing delete/purge functions. */}
      <section className="rounded-2xl border border-indigo-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2"><Archive className="w-5 h-5 text-indigo-600" /> Safe Order Archive & Restore</h2>
            <p className="text-xs text-slate-600">Completed/Cancelled only. Archived orders leave active staff queues; their financial/audit records stay intact. This does not alter Permanent History Cleaner.</p>
          </div>
          <button type="button" onClick={() => refreshArchiveList().catch(err => setArchiveMessage(err.message))}
            className="px-3 py-1.5 text-xs rounded-lg bg-indigo-50 text-indigo-700 font-bold border border-indigo-200">
            Refresh Orders
          </button>
        </div>
        {archiveMessage && <p className="text-xs p-2 bg-slate-50 rounded-lg" role="status">{archiveMessage}</p>}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 p-3">
            <h3 className="text-xs font-black text-slate-900 mb-2">Eligible for Archive ({archivableOrders.length})</h3>
            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {archivableOrders.length === 0 && <p className="text-xs text-slate-500">No completed/cancelled active orders.</p>}
              {archivableOrders.map(order => (
                <div key={order.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2 text-xs">
                  <span className="truncate text-slate-800 font-medium">#{order.id} · {order.customerShopName || 'Customer'} · {order.orderStatus}</span>
                  <button type="button" disabled={archiveBusy} onClick={() => archiveAction(order.id, 'archive')}
                    className="rounded-md bg-indigo-700 px-2 py-1 font-bold text-white disabled:opacity-50">Archive</button>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <h3 className="text-xs font-black text-slate-900 mb-2">Archived Orders ({archivedOrders.length})</h3>
            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {archivedOrders.length === 0 && <p className="text-xs text-slate-500">No archived orders.</p>}
              {archivedOrders.map(order => (
                <div key={order.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2 text-xs">
                  <span className="truncate text-slate-800 font-medium">#{order.id} · {order.customerShopName || 'Customer'}</span>
                  <button type="button" disabled={archiveBusy} onClick={() => archiveAction(order.id, 'restore')}
                    className="rounded-md bg-emerald-700 px-2 py-1 font-bold text-white disabled:opacity-50">Restore</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      {/* Header Banner */}
      <div data-theme-surface-level="2" className="p-5 sm:p-7 rounded-2xl border shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500 text-white flex items-center gap-1">
                <Trash2 className="w-3 h-3" />
                Data Retention System
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                Active Order Shield Active
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              All Pipelines & Dashboards History Cleaner
            </h1>
            <p className="text-xs sm:text-sm text-slate-700 max-w-2xl">
              Permanently wipe outdated history across all operational pipelines, accounting records, CRM inquiries, and audit logs. Safeguard active orders while keeping database size fast and optimized.
            </p>
          </div>

          <button
            onClick={() => {
              let effectiveDays = selectedDays;
              if (isCustomDate && customDate) {
                const diffMs = Date.now() - new Date(customDate).getTime();
                effectiveDays = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
              }
              fetchPreview(effectiveDays, protectActive);
            }}
            disabled={isLoadingPreview}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl flex items-center gap-2 transition-all cursor-pointer shrink-0 border border-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPreview ? 'animate-spin text-rose-400' : ''}`} />
            <span>Scan Eligible Records</span>
          </button>
        </div>
      </div>

      {/* Execution Toast / Result Banner */}
      {executionResult && (
        <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 sm:p-5 flex items-start justify-between gap-3 shadow-md animate-fade-in">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-emerald-500 text-white rounded-xl mt-0.5">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-black text-emerald-950">
                History Cleaner Executed Successfully!
              </h3>
              <p className="text-xs text-emerald-800">
                Purged records older than <strong>{executionResult.days} days</strong> (Cutoff: {executionResult.cutoffDate}). All pipelines are now clean and up-to-date.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <span className="px-2.5 py-1 bg-white text-emerald-900 border border-emerald-300 rounded-lg text-xs font-bold">
                  📦 Orders Purged: {executionResult.deleted?.orders || 0}
                </span>
                <span className="px-2.5 py-1 bg-white text-emerald-900 border border-emerald-300 rounded-lg text-xs font-bold">
                  💬 Inquiries Purged: {executionResult.deleted?.inquiries || 0}
                </span>
                <span className="px-2.5 py-1 bg-white text-emerald-900 border border-emerald-300 rounded-lg text-xs font-bold">
                  🛡️ Audit Logs Purged: {executionResult.deleted?.auditLogs || 0}
                </span>
                <span className="px-2.5 py-1 bg-white text-emerald-900 border border-emerald-300 rounded-lg text-xs font-bold">
                  🔔 Alerts Purged: {executionResult.deleted?.notifications || 0}
                </span>
              </div>
            </div>
          </div>
          <button 
            onClick={() => setExecutionResult(null)}
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Main Configuration Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column (2 Cols): Period Selector & Categories */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* 1. Retention Period Options */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-rose-50 text-rose-600 rounded-xl">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">1. Select Retention Cutoff Period</h3>
                  <p className="text-xs text-slate-500">Any completed or closed history older than this period will be wiped.</p>
                </div>
              </div>
              <span className="text-xs font-bold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-lg">
                Cutoff: {preview?.cutoffDate || 'Calculating...'}
              </span>
            </div>

            {/* Presets Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {PRESET_PERIODS.map(preset => {
                const isSelected = !isCustomDate && selectedDays === preset.days;
                return (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => {
                      setIsCustomDate(false);
                      setSelectedDays(preset.days);
                    }}
                    className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-rose-600 bg-rose-50/70 text-rose-950 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-black text-sm">{preset.label}</span>
                      {isSelected && <Check className="w-4 h-4 text-rose-600 font-bold" />}
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 block">{preset.subtitle}</span>
                  </button>
                );
              })}
            </div>

            {/* Custom Date Option */}
            <div className={`p-4 rounded-xl border-2 transition-all ${
              isCustomDate 
                ? 'border-rose-600 bg-rose-50/50' 
                : 'border-slate-200 bg-slate-50/50'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="period_type"
                    checked={isCustomDate}
                    onChange={() => setIsCustomDate(true)}
                    className="w-4 h-4 text-rose-600 focus:ring-rose-500"
                  />
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-600" />
                    Specific Custom Cutoff Date
                  </span>
                </label>
                {isCustomDate && (
                  <input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    max={new Date().toISOString().slice(0, 10)}
                    className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 text-slate-900"
                  />
                )}
              </div>
            </div>
          </div>

          {/* 2. Target Pipelines & Data Categories */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">2. Target Pipelines & Data Categories</h3>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Category 1: Completed Orders */}
              <div 
                onClick={() => toggleCategory('orders')}
                className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  targetCategories.orders 
                    ? 'border-indigo-600 bg-indigo-50/40 text-slate-900' 
                    : 'border-slate-200 bg-slate-50/30 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className={`w-4 h-4 ${targetCategories.orders ? 'text-indigo-600' : 'text-slate-400'}`} />
                    <span className="font-bold text-xs">Customer Orders & Pipeline</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={targetCategories.orders}
                    onChange={() => {}}
                    className="w-4 h-4 text-indigo-600 rounded-md"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Permanently delete eligible old orders and their order data, linked files, and photos.
                </p>
                <div className="mt-2 text-[10px] font-bold text-indigo-700 bg-indigo-100/60 px-2 py-0.5 rounded-md inline-block">
                  Eligible to wipe: {preview?.counts.orders ?? '...'} orders + related data
                </div>
              </div>

              {/* Category 2: Inquiries & CRM */}
              <div 
                onClick={() => toggleCategory('inquiries')}
                aria-disabled="true"
                className={`p-4 rounded-xl border-2 cursor-not-allowed transition-all ${
                  targetCategories.inquiries 
                    ? 'border-indigo-600 bg-indigo-50/40 text-slate-900' 
                    : 'border-slate-200 bg-slate-50/30 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <MessageSquare className={`w-4 h-4 ${targetCategories.inquiries ? 'text-indigo-600' : 'text-slate-400'}`} />
                    <span className="font-bold text-xs">CRM Inquiries & Routing</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={targetCategories.inquiries}
                    disabled
                    onChange={() => {}}
                    className="w-4 h-4 text-indigo-600 rounded-md"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Inquiry records are retained; only confirmed duplicates can be removed.
                </p>
                <div className="mt-2 text-[10px] font-bold text-indigo-700 bg-indigo-100/60 px-2 py-0.5 rounded-md inline-block">
                  Only verified duplicates may be removed
                </div>
              </div>

              {/* Category 3: Audit Logs */}
              <div 
                onClick={() => toggleCategory('auditLogs')}
                className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  targetCategories.auditLogs 
                    ? 'border-indigo-600 bg-indigo-50/40 text-slate-900' 
                    : 'border-slate-200 bg-slate-50/30 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <FileText className={`w-4 h-4 ${targetCategories.auditLogs ? 'text-indigo-600' : 'text-slate-400'}`} />
                    <span className="font-bold text-xs">System Activity & Audit Logs</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={targetCategories.auditLogs}
                    onChange={() => {}}
                    className="w-4 h-4 text-indigo-600 rounded-md"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Historical staff actions, login records, and status change audit records.
                </p>
                <div className="mt-2 text-[10px] font-bold text-indigo-700 bg-indigo-100/60 px-2 py-0.5 rounded-md inline-block">
                  Eligible to wipe: {preview?.counts.auditLogs ?? '...'} logs
                </div>
              </div>

              {/* Category 4: Alerts & Notifications */}
              <div 
                onClick={() => toggleCategory('notifications')}
                className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  targetCategories.notifications 
                    ? 'border-indigo-600 bg-indigo-50/40 text-slate-900' 
                    : 'border-slate-200 bg-slate-50/30 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <Bell className={`w-4 h-4 ${targetCategories.notifications ? 'text-indigo-600' : 'text-slate-400'}`} />
                    <span className="font-bold text-xs">Dashboard Alerts & Broadcasts</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={targetCategories.notifications}
                    onChange={() => {}}
                    className="w-4 h-4 text-indigo-600 rounded-md"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Read notifications, system dispatch alerts, and old event banners.
                </p>
                <div className="mt-2 text-[10px] font-bold text-indigo-700 bg-indigo-100/60 px-2 py-0.5 rounded-md inline-block">
                  Eligible to wipe: {preview?.counts.notifications ?? '...'} alerts
                </div>
              </div>
            </div>

            {/* Strict Protection Option */}
            <div className="mt-4 p-3.5 bg-amber-50/80 rounded-xl border border-amber-300 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="flex-1">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-xs text-amber-950">
                  <input
                    type="checkbox"
                    checked={protectActive}
                    onChange={(e) => setProtectActive(e.target.checked)}
                    className="w-4 h-4 text-amber-600 rounded-sm"
                  />
                  <span>Strict Active Order Safeguard (Recommended)</span>
                </label>
                <p className="text-[11px] text-amber-800 mt-1 leading-relaxed">
                  When enabled, any in-progress, pending, factory-accepted, in-production, or on-hold orders will <strong>NEVER</strong> be deleted, regardless of when they were created.
                </p>
              </div>
            </div>
          </div>

        </div>

        {/* Right Column (1 Col): Scan Summary & One-Click Wipe Action */}
        <div className="space-y-6">
          
          {/* Summary Card */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Database className="w-5 h-5 text-rose-600" />
              <div>
                <h3 className="text-sm font-black text-slate-900">Dry-Run Scan Summary</h3>
                <p className="text-[11px] text-slate-500">Live preview of records eligible for wipe</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-xs text-slate-600 flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-slate-400" />
                  Orders retained
                </span>
                <span className="text-xs font-black text-slate-900 font-mono">
                  {isLoadingPreview ? '...' : preview?.counts.orders || 0}
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-xs text-slate-600 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                  Inquiries retained
                </span>
                <span className="text-xs font-black text-slate-900 font-mono">
                  {isLoadingPreview ? '...' : preview?.counts.inquiries || 0}
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-xs text-slate-600 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  Audit Logs
                </span>
                <span className="text-xs font-black text-slate-900 font-mono">
                  {isLoadingPreview ? '...' : preview?.counts.auditLogs || 0}
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-xs text-slate-600 flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-slate-400" />
                  Dashboard Alerts
                </span>
                <span className="text-xs font-black text-slate-900 font-mono">
                  {isLoadingPreview ? '...' : preview?.counts.notifications || 0}
                </span>
              </div>

              <div className="p-3 bg-slate-950 text-white rounded-xl flex items-center justify-between shadow-inner">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                    Selected Records to Wipe
                  </span>
                  <span className="text-xl font-black text-rose-400 font-mono">
                    {isLoadingPreview ? '...' : ((targetCategories.orders ? (preview?.counts.orders || 0) : 0) + (targetCategories.auditLogs ? (preview?.counts.auditLogs || 0) : 0) + (targetCategories.notifications ? (preview?.counts.notifications || 0) : 0))} items
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                    Est. Space Freed
                  </span>
                  <span className="text-sm font-black text-emerald-400 font-mono">
                    ~{(targetCategories.orders ? (preview?.estimatedStorageByCategoryKb?.orders || 0) : 0) + (targetCategories.auditLogs ? (preview?.estimatedStorageByCategoryKb?.auditLogs || 0) : 0) + (targetCategories.notifications ? (preview?.estimatedStorageByCategoryKb?.notifications || 0) : 0)} KB
                  </span>
                </div>
              </div>
            </div>

            {/* One-Click Execute Wipe Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(true)}
                disabled={isExecuting || isLoadingPreview || (!preview || ((targetCategories.orders ? (preview.counts.orders || 0) : 0) + (targetCategories.auditLogs ? (preview.counts.auditLogs || 0) : 0) + (targetCategories.notifications ? (preview.counts.notifications || 0) : 0)) === 0)}
                className={`w-full py-3.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md ${
                  preview?.counts.total === 0
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                    : 'bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white shadow-rose-600/30'
                }`}
              >
                <Trash2 className="w-4 h-4" />
                <span>Run One-Click History Cleaner</span>
              </button>

              {preview?.counts.total === 0 && (
                <p className="text-[11px] text-center text-slate-400 mt-2 font-medium">
                  No records match the current cutoff period. System is optimized!
                </p>
              )}
            </div>

            {lastPurgedAt && (
              <p className="text-[10px] text-center text-slate-400">
                Last cleaned during this session: <strong>{lastPurgedAt}</strong>
              </p>
            )}
          </div>

          {/* Guidelines Box */}
          <div className="p-4 bg-slate-100 rounded-2xl border border-slate-200 space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <Info className="w-4 h-4 text-slate-600" />
              <span>Clean-Up Best Practices</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-500">
              <li>Running <strong>90 or 180 Days</strong> retention keeps recent order lookups fast while purging ancient data.</li>
              <li>Every cleaner run generates an immutable audit record in system logs.</li>
              <li>Customer accounts, product catalogue, and member users are permanently kept safe.</li>
            </ul>
          </div>

        </div>

      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border-2 border-rose-500 space-y-5">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 rounded-2xl">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">Confirm Data History Wipe</h3>
                <p className="text-xs text-slate-500">This operation cannot be undone</p>
              </div>
            </div>

            <div className="bg-rose-50 p-4 rounded-xl text-xs text-rose-950 space-y-2 border border-rose-200">
              <p className="font-bold">
                You are about to permanently delete the selected records older than {selectedDays} days (Cutoff: {preview?.cutoffDate}). Eligible orders include their linked order data and photos. Inquiries will be retained.
              </p>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-rose-800">
                {targetCategories.orders && <li>{preview?.counts.orders} orders and linked order data/photos</li>}
                {targetCategories.inquiries && <li>{preview?.counts.inquiries} inquiries (retained)</li>}
                {targetCategories.auditLogs && <li>{preview?.counts.auditLogs} past activity logs</li>}
                {targetCategories.notifications && <li>{preview?.counts.notifications} read dashboard alerts</li>}
              </ul>
              {protectActive && (
                <p className="text-[11px] font-bold text-emerald-800 pt-1 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Active orders are excluded by the safeguard. Turn it off only when you intend to purge all old order stages.
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={isExecuting}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecutePurge}
                disabled={isExecuting}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white font-black text-xs rounded-xl shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isExecuting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Cleaning Selected History...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clean Selected History</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
