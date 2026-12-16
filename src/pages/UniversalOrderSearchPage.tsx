import { matchesPartySearch } from '../utils/partySearch';
import { MixedPartStatuses, OrderRouteBadge } from '../components/dashboard/OrderRouteBadge';
import { onAppDataRefresh } from '../utils/appDataRefresh';
import React, { useState, useEffect, useMemo, useLayoutEffect } from 'react';
import { useDashboardSnapshotState } from '../utils/dashboardSnapshotState';
import { 
  Search, 
  ShoppingBag, 
  ArrowLeft, 
  Store, 
  MapPin,
  User, 
  Calendar, 
  Briefcase, 
  Package, 
  Copy, 
  Check, 
  Filter, 
  X, 
  RefreshCw,
  Eye,
  AlertTriangle,
  Scan,
  ArrowUpDown
} from 'lucide-react';
import { UniversalOrderSortOption, sortOrdersUniversally, UNIVERSAL_SORT_OPTIONS } from '../utils/orderSortingUtils';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { OrderRecord } from '../types';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { ShopCardTitle } from '../components/dashboard/ShopCardTitle';
import { QrCodeScannerModal } from '../components/common/QrCodeScannerModal';
import { getAlternatingOrderCardClass, isOrderCancelled, getOrderCardStateAttributes } from '../utils/universalOrderItemUtils';
import { getOrderStatusPresentation } from '../utils/crmOrderStatusUtils';

export interface UniversalOrderSearchPageProps {
  setCurrentView?: (view: string, slug?: string) => void;
  onBack?: () => void;
  staffRole?: string;
  staffName?: string;
}

export const UniversalOrderSearchPage: React.FC<UniversalOrderSearchPageProps> = ({
  setCurrentView,
  onBack,
  staffRole,
  staffName
}) => {
  const { memberUser, memberRole, currentRep } = useCustomerAuth();
  const storedAdminToken = typeof window !== 'undefined' ? localStorage.getItem('hoc_admin_token') : null;
  const isAdminAuthed = Boolean(storedAdminToken) || memberRole === 'MAIN_ADMIN';

  const [searchQuery, setSearchQuery] = useDashboardSnapshotState<string>('universal-order-search:query', '');
  const [statusFilter, setStatusFilter] = useDashboardSnapshotState<string>('universal-order-search:status-filter', 'ALL');
  const [repFilter, setRepFilter] = useDashboardSnapshotState<string>('universal-order-search:rep-filter', 'ALL');
  const [orderSortOption, setOrderSortOption] = useDashboardSnapshotState<UniversalOrderSortOption>('universal-order-search:sort-option', 'NEWEST_FIRST');
  const [orders, setOrders] = useDashboardSnapshotState<OrderRecord[]>('universal-order-search:orders', []);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingOlder, setLoadingOlder] = useState<boolean>(false);
  const [hasOlderOrders, setHasOlderOrders] = useState<boolean>(false);
  const [olderOrdersCursor, setOlderOrdersCursor] = useState<string | null>(null);
  const [totalOrderCount, setTotalOrderCount] = useState<number>(0);
  const [factoryOrderCounts, setFactoryOrderCounts] = useState({ total: 0, running: 0, completed: 0, cancelled: 0, rejected: 0 });
  const [copyToast, setCopyToast] = useState<string>('');
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [salesRepsList, setSalesRepsList] = useDashboardSnapshotState<{ id: string; name: string }[]>('universal-order-search:sales-reps', []);

  const [stickyHeaderOffset, setStickyHeaderOffset] = useState(() => {
    if (typeof document === 'undefined') return 0;
    const adminControls = document.querySelector('[aria-label="Administrator Dashboard Quick Controls"]')?.closest('[data-theme-navigation]');
    const dashboardHeader = document.querySelector('[data-theme-role-header="true"]');
    return adminControls?.getBoundingClientRect().height || dashboardHeader?.getBoundingClientRect().height || 0;
  });

  useLayoutEffect(() => {
    const adminControls = document.querySelector('[aria-label="Administrator Dashboard Quick Controls"]')?.closest('[data-theme-navigation]');
    const dashboardHeader = document.querySelector('[data-theme-role-header="true"]');
    const stickyHeader = adminControls || dashboardHeader;
    if (!stickyHeader) {
      setStickyHeaderOffset(0);
      return;
    }

    const syncOffset = () => setStickyHeaderOffset(stickyHeader.getBoundingClientRect().height);
    syncOffset();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncOffset) : null;
    observer?.observe(stickyHeader);
    window.addEventListener('resize', syncOffset);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncOffset);
    };
  }, []);

  // Determine user display info
  const effectiveRole = staffRole || memberRole || (currentRep ? 'SALES_REPRESENTATIVE' : isAdminAuthed ? 'MAIN_ADMIN' : 'STAFF');
  const effectiveName = staffName || memberUser?.name || currentRep?.name || 'Staff Member';

  // Role friendly label & back destination
  const getRoleInfo = () => {
    switch (effectiveRole) {
      case 'SALES_REPRESENTATIVE':
      case 'sales_rep':
        return { label: 'Sales Representative CRM', backView: 'rep-dashboard' };
      case 'SALES_HEAD':
        return { label: 'Sales Head CRM', backView: 'rep-dashboard' };
      case 'FACTORY_MANAGER':
        return { label: 'Factory Operations Head', backView: 'factory-manager' };
      case 'ACCOUNTING':
        return { label: 'Accounting & Billing Hub', backView: 'accounting-dashboard' };
      case 'PRODUCTION_TEAM':
        return { label: 'Production Line Assembly', backView: 'production-manager' };
      case 'STORE_KEEPER_WAREHOUSE':
        return { label: 'Storekeeper Warehouse Hub', backView: 'store-keeper' };
      case 'MAIN_ADMIN':
      case 'admin':
        return { label: 'Admin CMS Panel', backView: 'admin-panel' };
      default:
        return { label: 'Staff Dashboard', backView: 'home' };
    }
  };

  const roleInfo = getRoleInfo();

  // Initial load is bounded to actionable orders plus terminal orders from the last 48 hours.
  // Search/filter requests intentionally query the full history so older records remain discoverable.
  const fetchAllOrders = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    const isDefaultWindow = !searchQuery.trim();
    const params = new URLSearchParams({ status: statusFilter, limit: '50' });
    if (repFilter !== 'ALL') params.set('rep', repFilter);
    if (searchQuery.trim()) {
      params.set('q', searchQuery.trim());
      params.set('paginate', '1');
    }
    if (isDefaultWindow) params.set('window', 'initial');
    try {
      const res = await fetch(`/api/orders/universal-search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
        setTotalOrderCount(Number(data.totalMatches) || 0);
        if (data.factoryOrderCounts) setFactoryOrderCounts(data.factoryOrderCounts);
        setHasOlderOrders(Boolean(data.hasMore));
        setOlderOrdersCursor(data.nextCursor || null);
      }
    } catch (err) {
      console.error('Failed to fetch orders for search:', err);
    } finally {
      if (!isSilent) setLoading(false);
    }
  };

  const loadOlderOrders = async (): Promise<boolean | null> => {
    if (!hasOlderOrders) return false;
    if (loadingOlder) return null;
    setLoadingOlder(true);
    try {
      const params = new URLSearchParams({ status: statusFilter, limit: '50' });
      if (repFilter !== 'ALL') params.set('rep', repFilter);
      if (olderOrdersCursor) params.set('cursor', olderOrdersCursor);
      if (searchQuery.trim()) {
        params.set('q', searchQuery.trim());
        params.set('paginate', '1');
      } else {
        params.set('window', 'older');
      }
      const res = await fetch(`/api/orders/universal-search?${params.toString()}`);
      if (!res.ok) return res.status >= 500 ? null : false;
      const data = await res.json();
      const page: OrderRecord[] = data.orders || [];
      setOrders(current => {
        const ids = new Set(current.map(order => order.id));
        return [...current, ...page.filter(order => !ids.has(order.id))];
      });
      setTotalOrderCount(Number(data.totalMatches ?? totalOrderCount));
      if (data.factoryOrderCounts) setFactoryOrderCounts(data.factoryOrderCounts);
      setOlderOrdersCursor(data.nextCursor || null);
      const hasMore = Boolean(data.hasMore);
      setHasOlderOrders(hasMore);
      return hasMore;
    } catch (err) {
      console.error('Failed to load older orders:', err);
      return null;
    } finally {
      setLoadingOlder(false);
    }
  };

  // Load Sales Rep list for filter
  const fetchSalesReps = async () => {
    try {
      const res = await fetch('/api/sales-reps');
      if (res.ok) {
        const data = await res.json();
        const reps = Array.isArray(data) ? data : data.reps || [];
        setSalesRepsList(reps.map((r: any) => ({ id: r.id, name: r.name })));
      }
    } catch {
      // Ignored
    }
  };

  useEffect(() => {
    void fetchSalesReps();
    return onAppDataRefresh(() => { void fetchAllOrders(true); });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void fetchAllOrders(); }, searchQuery.trim() ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [searchQuery, statusFilter, repFilter]);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopyToast(`${label} copied!`);
    setTimeout(() => setCopyToast(''), 2500);
  };

  const handleNavigateBack = () => {
    if (onBack) {
      onBack();
    } else if (setCurrentView) {
      setCurrentView(roleInfo.backView);
    } else {
      window.location.hash = roleInfo.backView;
    }
  };

  const handleOpenOrderDetail = (orderId: string) => {
    if (setCurrentView) {
      setCurrentView('order-detail', orderId);
    } else {
      window.location.hash = `order-detail/${orderId}`;
    }
  };

  // Multi-field fuzzy search filter
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');

    const matches = orders.filter(ord => {
      if (!ord) return false;

      // Status filter
      if (statusFilter !== 'ALL') {
        const statusKey = getOrderStatusPresentation(ord).key.toLowerCase();
        if (statusFilter === 'HOLD') {
          if (statusKey !== 'hold') return false;
        } else if (statusFilter === 'NEW_ORDER') {
          if (statusKey !== 'new_order') return false;
        } else if (statusFilter === 'CONFIRMED') {
          if (statusKey !== 'confirmed' && statusKey !== 'new_order') return false;
        } else if (statusFilter === 'IN_PRODUCTION') {
          if (statusKey !== 'in_production') return false;
        } else if (statusFilter === 'RAW_MATERIAL') {
          if (!statusKey.startsWith('material_')) return false;
        } else if (statusFilter === 'COMPLETED') {
          if (statusKey !== 'dispatched' && statusKey !== 'completed') return false;
        } else if (statusKey !== statusFilter.toLowerCase()) {
          return false;
        }
      }

      // Rep filter
      if (repFilter !== 'ALL') {
        if (ord.salesRepId !== repFilter && ord.salesRepName !== repFilter) return false;
      }

      // Query filter
      if (!q) return true;
      if (matchesPartySearch(q, ord.id, ord.masterOrderId, ord.shopName, ord.customerShopName,
        ord.customerName, ord.customerMobile, ord.customerCity, (ord as any).city, ord.salesRepName,
        ord.salesRepId, (ord as any).customerEmail, (ord as any).customerPhone)) return true;

      // 1. Order ID & Master Order ID
      const orderId = String(ord.id || '').toLowerCase();
      const masterId = String(ord.masterOrderId || '').toLowerCase();
      if (orderId.includes(q) || masterId.includes(q)) return true;

      // 2. Shop Name & Customer Name
      const shopName = String(ord.shopName || ord.customerShopName || '').toLowerCase();
      const customerName = String(ord.customerName || '').toLowerCase();
      if (shopName.includes(q) || customerName.includes(q)) return true;

      // 3. Customer Mobile Number
      const mobile = String(ord.customerMobile || (ord as any).mobile || '').replace(/\D/g, '');
      if (qDigits && mobile.includes(qDigits)) return true;

      // 4. Sales Representative Name / ID
      const repName = String(ord.salesRepName || '').toLowerCase();
      const repId = String(ord.salesRepId || '').toLowerCase();
      if (repName.includes(q) || repId.includes(q)) return true;

      // 5. City
      const city = String(ord.customerCity || (ord as any).city || '').toLowerCase();
      if (city.includes(q)) return true;

      // 6. Items Model Number / Description
      if (Array.isArray(ord.items)) {
        const hasItemMatch = ord.items.some((it: any) => {
          const model = String(it.modelNumber || '').toLowerCase();
          const desc = String(it.productName || it.description || '').toLowerCase();
          return model.includes(q) || desc.includes(q);
        });
        if (hasItemMatch) return true;
      }

      return false;
    });

    return sortOrdersUniversally(matches, orderSortOption);
  }, [orders, searchQuery, statusFilter, repFilter, orderSortOption]);

  // Keep Universal Search aligned with the canonical live pipeline status used by order history.
  const getStatusBadge = (order: OrderRecord) => {
    const presentation = getOrderStatusPresentation(order);
    return { label: presentation.label, bg: presentation.className };
  };

  return (
    <div id="universal-order-search-page" className={`flex flex-col font-sans overflow-x-clip ${staffRole ? "min-h-0 pb-0" : "min-h-screen pb-16"}`}>
      {/* Top Header Navigation Bar */}
      <header data-theme-navigation data-universal-search-toolbar data-universal-search-role="admin" className="bg-slate-950 text-white border-b border-slate-800 sticky z-30 px-2 sm:px-6 py-1.5" style={{ top: stickyHeaderOffset }}>
        <div className="w-full flex items-center justify-between gap-2 sm:gap-3">
          
          {/* Left: Back Button & Title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              onClick={handleNavigateBack}
              className="p-2 bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-slate-200 rounded-xl flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer border border-slate-700 shrink-0"
              title={`Return to ${roleInfo.label}`}
            >
              <ArrowLeft className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Back to {roleInfo.label}</span>
            </button>

            <div className="h-5 w-px bg-slate-800 hidden sm:block shrink-0" />

            <div className="flex items-center gap-2 min-w-0">
              <div className="bg-white px-2 py-1 rounded-lg hidden sm:flex items-center gap-1 shadow-2xs shrink-0">
                <DynamicBrandLogo type="hoc" className="h-4 w-auto max-w-[70px]" />
              </div>
              <div className="min-w-0">
                <h1 data-theme-foreground="navigation" className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5 leading-tight whitespace-nowrap">
                  <Search data-universal-search-icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span className="whitespace-nowrap">Universal Order Search</span>
                </h1>
                <p data-theme-foreground="navigation" className="text-[10px] hidden sm:block opacity-80">
                  Cross-department lookup across all commercial pipelines
                </p>
              </div>
            </div>
          </div>

          {/* Right: Loaded Count, QR Scanner & Refresh */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="text-right hidden md:block mr-1">
              <span className="text-[10px] text-amber-400 font-bold uppercase block tracking-wider">
                {roleInfo.label}
              </span>
              <span className="text-xs font-semibold text-slate-300">
                {effectiveName}
              </span>
            </div>
            <span
              data-universal-search-count="true"
              className="text-[10px] sm:text-[11px] font-semibold text-slate-300/90 leading-tight text-right whitespace-nowrap"
            >
              <span className="block">{filteredOrders.length} loaded</span>
              <span className="block">{totalOrderCount} total</span>
            </span>
            <button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              data-theme-scan-qr="true"
              data-theme-button="primary"
              className="px-2.5 sm:px-3 py-2 font-extrabold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer text-xs shadow-xs shrink-0"
              title="Scan Packing Slip QR Code"
            >
              <Scan className="w-4 h-4" />
              <span className="hidden sm:inline">Scan QR</span>
            </button>
            <button
              onClick={() => { void fetchAllOrders(); }}
              disabled={loading}
              data-universal-search-refresh="true"
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-xl border border-slate-500/80 transition-all cursor-pointer shadow-2xs shrink-0"
              title="Refresh database"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
            </button>
          </div>

        </div>
      </header>

      {/* Main Search Experience Container */}
      <main className={`w-full ${staffRole ? "px-0" : "px-1.5"} sm:px-6 py-3 sm:py-5 space-y-3.5 sm:space-y-5`}>
        
        {/* Copy Toast */}
        {copyToast && (
          <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-amber-400 text-xs font-bold px-4 py-2.5 rounded-xl shadow-2xl border border-amber-500/40 flex items-center gap-2 animate-bounce-once">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{copyToast}</span>
          </div>
        )}

        {/* Search & Live Filter Card: Single Horizontally Scrollable Row */}
        <div data-theme-surface-level="2" className="bg-white p-2.5 sm:p-3.5 rounded-2xl border border-slate-200 shadow-sm">
          <div
            data-theme-crm-order-filters="true"
            data-order-filter-row
            data-scroll-container
            className="crm-scroll-row flex w-full min-w-0 items-center gap-2 overflow-x-auto flex-nowrap pb-1 scrollbar-thin touch-auto"
          >
            {/* 1. Search Bar */}
            <div data-theme-crm-order-search="true" className="relative min-w-[230px] sm:min-w-[300px] flex-[1.6] shrink-0">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-amber-500" />
              </div>
              <input
                data-universal-order-search-input="true"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Order ID (#ORD-1001), Shop Name, Person Name, Mobile..."
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-500 focus:bg-white focus:border-amber-500 focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  data-search-clear="true"
                  aria-label="Clear order search"
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* 2. Order Status Dropdown */}
            <label className="sr-only" htmlFor="universal-order-status-filter">Order status</label>
            <select
              id="universal-order-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-w-[140px] sm:min-w-[165px] shrink-0 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
            >
              <option value="ALL">All Orders</option>
              <option value="NEW_ORDER">New</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="IN_PRODUCTION">In Production</option>
              <option value="RAW_MATERIAL">Material SKD</option>
              <option value="COMPLETED">Dispatch / Won</option>
              <option value="HOLD">On Hold</option>
            </select>

            {/* 3. Sales Representative Dropdown */}
            <label className="sr-only" htmlFor="universal-order-rep">Sales representative</label>
            <select
              id="universal-order-rep"
              value={repFilter}
              onChange={(e) => setRepFilter(e.target.value)}
              className="min-w-[150px] sm:min-w-[175px] shrink-0 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
            >
              <option value="ALL">All Sales Reps</option>
              {salesRepsList.map(r => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>

            {/* 4. Sorting Method Dropdown */}
            <label className="sr-only" htmlFor="universal-order-sort">Sort orders</label>
            <select
              id="universal-order-sort"
              value={orderSortOption}
              onChange={(e) => setOrderSortOption(e.target.value as UniversalOrderSortOption)}
              className="min-w-[190px] sm:min-w-[215px] shrink-0 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
              title="Universal order sorting — Newest First by default"
            >
              {UNIVERSAL_SORT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Results List / Grid */}
        {loading && orders.length === 0 ? (
          <div data-theme-surface-level="2" className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm space-y-3">
            <div className="w-10 h-10 border-3 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Searching Universal Database...
            </p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div data-theme-surface-level="2" className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm space-y-3">
            <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center text-slate-400 mx-auto">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-black text-slate-800">No Orders Matched Your Search</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              No results found for current search criteria.
            </p>
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                  setRepFilter('ALL');
                }}
                className="px-4 py-2 bg-slate-950 text-amber-400 text-xs font-bold rounded-xl hover:bg-slate-900 cursor-pointer"
              >
                Clear All Filters
              </button>
            )}
          </div>
        ) : (
          <div data-theme-universal-order-list="true" className="space-y-3.5">
            {filteredOrders.map((ord, orderIndex) => {
              const badge = getStatusBadge(ord);
              const shopDisplayName = ord.shopName || ord.customerShopName || ord.customerName || 'Customer Shop';
              const totalPieces = Array.isArray(ord.items) 
                ? ord.items.reduce((sum: number, it: any) => sum + (parseInt(String(it.quantity), 10) || 0), 0)
                : ((ord as any).quantity || 0);
              const createdAtDate = ord.createdAt ? new Date(ord.createdAt) : null;
              const hasValidCreatedAt = Boolean(createdAtDate && !Number.isNaN(createdAtDate.getTime()));
              const dateLabel = hasValidCreatedAt
                ? createdAtDate!.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                : ord.date || 'Recent';
              const timeLabel = hasValidCreatedAt
                ? createdAtDate!.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase()
                : ord.time ? String(ord.time).toUpperCase() : '';
              const dateStr = ord.createdAt
                ? new Date(ord.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                : ord.date || 'Recent';

              return (
                <div
                  key={ord.id}
                  id={`order-card-${ord.id}`}
                  data-theme-order-card="true"
                  data-order-id={ord.masterOrderId || ord.id}
                  {...getOrderCardStateAttributes(ord)}
                  className={`rounded-2xl border hover:border-amber-400 shadow-sm hover:shadow-md transition-all p-2.5 sm:p-5 space-y-0.5 sm:space-y-3.5 ${getAlternatingOrderCardClass(orderIndex, isOrderCancelled(ord))}`}
                >
                  {/* Compact mobile header: order ID, current status, and small timestamp. */}
                  <div className="flex flex-wrap sm:hidden min-w-0 items-center gap-1 border-b border-slate-100 pb-1">
                    <button
                      onClick={() => handleCopy(ord.masterOrderId || ord.id, 'Order ID')}
                      className={`shrink-0 whitespace-nowrap rounded-lg bg-slate-950 px-2 py-1 font-mono text-[10px] font-black text-amber-400 ${isOrderCancelled(ord) ? 'cancelled-order-id' : ''}`}
                      title="Click to copy Master Order ID"
                    >
                      {ord.masterOrderId || `#${ord.id}`}
                    </button>
                    <span className={`shrink-0 whitespace-nowrap rounded-md border px-1 py-1 text-[8px] font-black uppercase leading-tight ${badge.bg}`}>
                      {badge.label}
                    </span>
                    {ord.holdStatus === 'ON_HOLD' && (
                      <span className="shrink-0 whitespace-nowrap rounded-md bg-rose-500 px-1 py-1 text-[8px] font-black text-white">HOLD</span>
                    )}
                    <div className="ml-auto flex w-[68px] shrink-0 flex-col items-end font-mono text-[8px] leading-tight text-slate-500" title={`${dateLabel} ${timeLabel}`}>
                      <span className="whitespace-nowrap">{dateLabel}</span>
                      {timeLabel && <span className="whitespace-nowrap">{timeLabel}</span>}
                    </div>
                  </div>

                  {/* Top Line: Master ID, Status Badge & Actions */}
                  <div className="hidden sm:flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
                    
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleCopy(ord.masterOrderId || ord.id, 'Order ID')}
                        className={`px-2.5 py-1 bg-slate-950 text-amber-400 font-mono font-black text-xs rounded-lg flex items-center gap-1.5 hover:bg-slate-900 cursor-pointer shadow-2xs ${isOrderCancelled(ord) ? 'cancelled-order-id' : ''}`}
                        title="Click to copy Master Order ID"
                      >
                        <span>{ord.masterOrderId || `#${ord.id}`}</span>
                        <Copy className="w-3 h-3 text-slate-400" />
                      </button>

                      <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${badge.bg}`}>
                        {badge.label}
                      </span>

                      {ord.holdStatus === 'ON_HOLD' && (
                        <span className="px-2 py-0.5 bg-rose-500 text-white text-[10px] font-black rounded-md flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> ON HOLD
                        </span>
                      )}
                      <span className="hidden sm:contents"><OrderRouteBadge order={ord} /></span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {dateStr}
                      </span>

                      <button
                        onClick={() => handleOpenOrderDetail(ord.id)}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 text-xs font-black rounded-xl flex items-center gap-1 transition-all cursor-pointer shadow-xs shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Timeline & Details</span>
                      </button>
                    </div>

                  </div>

                  <div className="flex flex-wrap items-center gap-1">

                    <MixedPartStatuses order={ord} />
                  </div>
                  {/* Middle Line: Customer & Sales Rep Information */}
                  <div className="hidden lg:block overflow-x-auto text-xs"><div className="flex min-w-max items-center gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-amber-500 text-slate-950"><Store className="h-4 w-4" /></span>
                      <span className="whitespace-nowrap text-lg font-black text-slate-900">{shopDisplayName}</span>
                      {(ord.customerCity || (ord as any).city) && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700"><MapPin className="h-[11px] w-[11px]" />{ord.customerCity || (ord as any).city}</span>}
                    </div>
                    <div className="flex shrink-0 flex-col items-end">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Contact Person</span>
                      <span className="font-bold text-slate-800">{ord.customerName || 'Direct Retailer'}</span>
                      {(ord.customerMobile || (ord as any).mobile) && <a className="font-mono text-[10px] text-blue-600 hover:underline" href={`tel:+91${ord.customerMobile || (ord as any).mobile}`}>+91 {ord.customerMobile || (ord as any).mobile}</a>}
                    </div>
                    <div className="flex shrink-0 flex-col items-end">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Sales Representative</span>
                      <span className="font-bold text-slate-800">{ord.salesRepName || 'Head Office / Direct'}</span>
                    </div>
                    <div className="flex shrink-0 flex-col items-end">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Total Deliverable</span>
                      <span className="whitespace-nowrap font-mono text-sm font-black text-emerald-700">{totalPieces} Pcs Total</span>
                    </div>
                  </div></div>
                  <div className="hidden sm:grid lg:hidden grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    
                    {/* Customer Shop */}
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                        <Store className="w-3 h-3 text-amber-600" /> Customer Shop
                      </span>
                      <ShopCardTitle
                        shopName={shopDisplayName}
                        city={ord.customerCity || (ord as any).city}
                        largerShopName
                        compactCity
                        universalSearchStyle
                        className="font-black text-slate-900 text-xs"
                      />
                    </div>

                    {/* Contact Person */}
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                        <User className="w-3 h-3 text-slate-400" /> Contact Person
                      </span>
                      <p className="font-bold text-slate-800">
                        {ord.customerName || 'Direct Retailer'}
                      </p>
                      {(ord.customerMobile || (ord as any).mobile) && (
                        <a 
                          href={`tel:+91${ord.customerMobile || (ord as any).mobile}`}
                          className="text-[11px] text-blue-600 font-mono font-semibold hover:underline block"
                        >
                          +91 {ord.customerMobile || (ord as any).mobile}
                        </a>
                      )}
                    </div>

                    {/* Assigned Sales Rep */}
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                        <Briefcase className="w-3 h-3 text-indigo-600" /> Sales Representative
                      </span>
                      <p className="font-bold text-slate-800">
                        {ord.salesRepName || 'Head Office / Direct'}
                      </p>
                      {(ord as any).salesRepEmployeeId && (
                        <span className="text-[10px] font-mono text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                          {(ord as any).salesRepEmployeeId}
                        </span>
                      )}
                    </div>

                    {/* Quantity & Deliverable */}
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                        <Package className="w-3 h-3 text-emerald-600" /> Total Deliverable
                      </span>
                      <p className="font-black text-emerald-700 text-sm font-mono">
                        {totalPieces} Pcs Total
                      </p>
                      <span className="text-[10px] text-slate-500">
                        {Array.isArray(ord.items) ? `${ord.items.length} Product Models` : 'Standard Order'}
                      </span>
                    </div>

                  </div>

                  {/* Compact mobile customer, representative, quantity, and history action rows. */}
                  <div className="sm:hidden space-y-0.5 text-[11px]">
                    <ShopCardTitle
                      shopName={shopDisplayName}
                      city={ord.customerCity || (ord as any).city}
                      largerShopName
                      compactCity
                        universalSearchStyle
                      className="!min-w-0"
                    />
                    <div className="flex min-w-0 items-center gap-2 border-t border-slate-100 pt-1">
                      <div className="flex min-w-0 items-center gap-1">
                        <span className="min-w-0 truncate font-semibold text-slate-800">{ord.customerName || 'Direct Retailer'}</span>
                        {(ord.customerMobile || (ord as any).mobile) && (
                          <a
                            href={`tel:+91${ord.customerMobile || (ord as any).mobile}`}
                            className="shrink-0 whitespace-nowrap font-mono text-[9px] text-blue-700"
                          >
                            +91 {ord.customerMobile || (ord as any).mobile}
                          </a>
                        )}
                      </div>
                      <div className="ml-auto min-w-0 max-w-[48%] truncate text-right text-[9px] text-slate-600">
                        <span className="font-bold text-slate-400">Rep: </span>
                        <span className="font-semibold text-slate-800">{ord.salesRepName || 'Head Office / Direct'}</span>
                        {(ord as any).salesRepEmployeeId && <span className="text-slate-500"> · {(ord as any).salesRepEmployeeId}</span>}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5">
                      <span className="whitespace-nowrap font-mono text-xs font-black text-emerald-700">{totalPieces} Pcs Total</span>
                      <OrderRouteBadge order={ord} />
                      <button
                        onClick={() => handleOpenOrderDetail(ord.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[10px] font-black text-slate-950 shadow-xs"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Timeline & Details</span>
                      </button>
                    </div>
                  </div>

                  {/* Items Preview Matrix (Hidden on Mobile view as requested, accessible via Timeline & Details) */}
                  {Array.isArray(ord.items) && ord.items.length > 0 && (
                    <div data-theme-surface-level="3" className="hidden sm:block bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <div className="flex flex-wrap gap-2 items-center">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Items Breakdown:
                        </span>
                        {ord.items.map((it: any, idx: number) => (
                          <div 
                            key={idx}
                            data-theme-surface-level="4"
                            className="bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-800 flex items-center gap-1.5 shadow-2xs"
                          >
                            <span className="text-amber-700">{it.modelNumber || 'ITEM'}</span>
                            <span className="text-slate-400 font-normal">|</span>
                            <span className="font-mono text-slate-900">{it.quantity} {it.unit || 'Pcs'}</span>
                            {it.isCustom && (
                              <span className="text-[9px] bg-amber-100 text-amber-800 px-1 rounded font-bold">
                                {it.itemType || 'Custom'}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                </div>
              );
            })}
            {hasOlderOrders && (
              <button
                type="button"
                data-theme-button="secondary"
                onClick={() => { void loadOlderOrders(); }}
                disabled={loadingOlder}
                className="mx-auto my-4 block rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {loadingOlder ? 'Loading more orders…' : 'Load 50 more orders'}
              </button>
            )}
          </div>
        )}

      </main>

      <QrCodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={(scannedText) => {
          setSearchQuery(scannedText);
          setIsScannerOpen(false);
        }}
      />
    </div>
  );
};
