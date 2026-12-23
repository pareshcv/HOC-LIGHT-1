import { InlineOrderRow, PipelineSplitPane } from '../components/dashboard/CleanPipelineCard';
import { shouldShowPendingActionCount } from '../utils/salesPendingActions';
import { CompactOrderHeading, formatCardQuantity } from '../components/dashboard/CompactOrderHeading';
import { OrderCardItemMatrix } from '../components/dashboard/OrderCardItemMatrix';
import { OrderHistoryItemMatrix, getOrderHistoryMatrixRows } from '../components/dashboard/OrderHistoryItemMatrix';
import { MatrixScrollContainer } from '../components/common/MatrixScrollContainer';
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
import { matchesDisplayOrderReference } from '../utils/orderRouteBadge';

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
      params.set('q', searchQuery.trim().replace(/-[AB]$/i, ''));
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
        params.set('q', searchQuery.trim().replace(/-[AB]$/i, ''));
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
      if (matchesDisplayOrderReference(ord, q)) return true;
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
            <PipelineSplitPane>{filteredOrders.map((ord, orderIndex) => {
              const badge = getStatusBadge(ord);
              const shopDisplayName = ord.shopName || ord.customerShopName || ord.customerName || 'Customer Shop';
              const totalPieces = Array.isArray(ord.items)
                ? ord.items.reduce((sum: number, item: any) => sum + (Number(item.quantity) || 0), 0)
                : Number((ord as any).quantity || 0);
              const created = ord.createdAt ? new Date(ord.createdAt) : null;
              const timestamp = created && !Number.isNaN(created.getTime())
                ? created.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                : [ord.date, ord.time].filter(Boolean).join(' · ');
              return (
                <div
                  key={ord.id}
                  id={`order-card-${ord.id}`}
                  data-theme-order-card="true"
                  data-order-id={ord.masterOrderId || ord.id}
                  {...getOrderCardStateAttributes(ord)}
                  className={`rounded-xl border overflow-hidden ${getAlternatingOrderCardClass(orderIndex, isOrderCancelled(ord))}`}
                >
                  <InlineOrderRow hidePending={String(effectiveRole).trim().toUpperCase() === 'ACCOUNTING' || !shouldShowPendingActionCount(effectiveRole)} summary={<CompactOrderHeading deliveryOrder={ord} name={shopDisplayName} city={ord.customerCity || (ord as any).city}
                    reference={ord.masterOrderId || ord.id} timestamp={timestamp} quantity={formatCardQuantity(ord.items, totalPieces)} stage={<span data-order-stage-badge className={badge.bg}>{badge.label}</span>}
                    badges={<><OrderRouteBadge order={ord} />{ord.holdStatus === 'ON_HOLD' && <span className="text-xs font-bold">On hold</span>}
                      </>} />}
                    controls={<button type="button" data-theme-button="primary" data-universal-timeline
                      onClick={() => handleOpenOrderDetail(ord.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold"><Eye size={15} />
                      <span data-universal-timeline-desktop>Timeline</span>
                      <span data-universal-timeline-mobile>Timeline and Order History</span>
                    </button>}>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      {ord.customerName && <span>{ord.customerName}</span>}
                      {ord.customerMobile && <a data-order-contact-phone href={`tel:+91${ord.customerMobile}`}>{ord.customerMobile}</a>}
                      {ord.salesRepName && <span>Rep: {ord.salesRepName}</span>}
                    </div>
                    <MixedPartStatuses order={ord} />
                    <MatrixScrollContainer itemMatrix label="Order item matrix">
                      <OrderHistoryItemMatrix order={ord} visibleMatrixRows={getOrderHistoryMatrixRows(ord)}
                        isSkd={ord.factoryDivision === 'RAW_MATERIAL' || ord.orderSource === 'DIRECT_SKD' || ord.orderType === 'SKD'}
                        canViewQuotedPrice={['MAIN_ADMIN', 'ADMIN', 'SALES_HEAD', 'SALES_REPRESENTATIVE', 'ACCOUNTING'].includes(String(effectiveRole).toUpperCase())} />
                    </MatrixScrollContainer>
                    <OrderCardItemMatrix order={ord} compact instructionsOnly />
                  </InlineOrderRow>
                </div>
              );
            })}</PipelineSplitPane>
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
