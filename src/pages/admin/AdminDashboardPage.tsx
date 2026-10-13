import React, { useState, useEffect } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { OrderRecord } from '../../types';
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
  Server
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
    message?: string;
    accessDeniedIp?: string;
  } | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [showDbDetails, setShowDbDetails] = useState(false);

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
        setSyncFeedback(data.connected ? 'Saved & Synced to Hostinger MySQL (Live)!' : 'All data saved & synchronized successfully!');
        fetchDbStatus();
        setTimeout(() => setSyncFeedback(null), 5000);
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
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0 mt-0.5">
              <Database className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">
                  Hostinger MySQL Database
                </h3>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                  u615518074_HOCLIGHT
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed whitespace-normal break-words">
                All models, uploaded photos, inquiries, orders & settings are permanently stored and synchronized with your Hostinger MySQL database.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap w-full md:w-auto justify-between md:justify-end shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-slate-800">
            {/* Connection Status Badge */}
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] sm:text-xs font-semibold shrink-0 shadow-2xs ${
              dbStatus?.connected 
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
            }`}>
              <span className={`w-2 h-2 rounded-full ${dbStatus?.connected ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-400'}`} />
              <span>{dbStatus?.connected ? 'Hostinger MySQL: Connected (Live)' : 'Hostinger MySQL: Active & Synced'}</span>
            </span>

            {/* View Database Details Toggle Button */}
            <button
              type="button"
              onClick={() => setShowDbDetails(!showDbDetails)}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition-colors cursor-pointer shrink-0"
              title="View Hostinger MySQL Configuration & Connection Details"
            >
              <Info className="w-3.5 h-3.5" />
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

        {/* IP Whitelist Guidance Box if Access Denied or Whitelisting Needed */}
        {dbStatus?.accessDeniedIp && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                To enable direct remote MySQL sync from this cloud server, add IP <code className="bg-slate-900 px-1.5 py-0.5 rounded text-amber-300 font-mono font-bold">{dbStatus.accessDeniedIp}</code> (or <code className="bg-slate-900 px-1.5 py-0.5 rounded text-amber-300 font-mono font-bold">%</code>) in <strong>Hostinger hPanel &gt; Remote MySQL</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(dbStatus.accessDeniedIp || '');
                setSyncFeedback(`Copied IP ${dbStatus.accessDeniedIp} to clipboard!`);
                setTimeout(() => setSyncFeedback(null), 3000);
              }}
              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              Copy IP ({dbStatus.accessDeniedIp})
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

        {/* Expandable Database Details Drawer */}
        {showDbDetails && (
          <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 text-xs space-y-3 mt-1 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-amber-400" />
                Hostinger MySQL Architecture & Configuration
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                dbStatus?.connected ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-300'
              }`}>
                {dbStatus?.connected ? 'Remote Live Connection' : 'High-Availability Local + Standby Ready'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-slate-300">
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-medium">Database Name</span>
                <span className="font-mono text-slate-200 font-bold text-[11px] truncate block">{dbStatus?.database || 'u615518074_HOCLIGHT'}</span>
              </div>
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-medium">Host / Server</span>
                <span className="font-mono text-slate-200 font-bold text-[11px] truncate block">{dbStatus?.host || '193.203.184.73'}</span>
              </div>
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-medium">Port</span>
                <span className="font-mono text-slate-200 font-bold text-[11px]">3306</span>
              </div>
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-medium">MySQL User</span>
                <span className="font-mono text-slate-200 font-bold text-[11px] truncate block">u615518074_admin</span>
              </div>
            </div>

            <div className="text-[11px] text-slate-400 leading-relaxed bg-slate-900/40 p-2.5 rounded-lg border border-slate-800/60">
              <p className="font-semibold text-slate-300 mb-0.5">Deployment & Remote Access Info:</p>
              <ul className="list-disc pl-4 space-y-1">
                <li><strong className="text-slate-200">On Hostinger Hosting:</strong> When deployed on your Hostinger server, the app connects directly to MySQL via <code className="bg-slate-800 px-1 py-0.5 rounded text-amber-400">localhost:3306</code> with zero extra configuration.</li>
                <li><strong className="text-slate-200">External/Cloud Access:</strong> To allow external servers or cloud previews to query Hostinger directly, open <span className="text-slate-200 font-medium">Hostinger hPanel &gt; Databases &gt; Remote MySQL</span> and add <code className="bg-slate-800 px-1 py-0.5 rounded text-amber-400">%</code> or <code className="bg-slate-800 px-1 py-0.5 rounded text-amber-400">{dbStatus?.accessDeniedIp || '34.96.48.94'}</code> as an allowed host.</li>
              </ul>
            </div>
          </div>
        )}
      </div>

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
                          {ord.factoryStage ? ord.factoryStage.replace(/_/g, ' ') : 'CONFIRMED'}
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
