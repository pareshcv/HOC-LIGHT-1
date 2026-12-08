Warning: truncated output (original token count: 29293)
Total output lines: 2073

import { classifyFactoryOrderTab } from '../utils/crmOrderStatusUtils';
import { currentReportMonth } from '../utils/reportMonth';
import { getYearMonth } from '../utils/pipelineDateUtils';
import { InlineLoadMoreButton } from '../components/common/InlineLoadMoreButton';
import { useEnsureQueueRows } from '../hooks/useEnsureQueueRows';
import { MonthlyOrderReport } from '../components/dashboard/MonthlyOrderReport';
import { OrderRouteBadge } from '../components/dashboard/OrderRouteBadge';
import { onAppDataRefresh, registerBackgroundRefresh } from '../utils/appDataRefresh';
import React, { useState, useEffect, useRef } from 'react';
import { fetchOrderWrite } from '../utils/orderWriteIdempotency';
import { mergeServerOrderAfterVersionConflict } from '../utils/orderVersionConflict';
import { useDashboardSnapshotState } from '../utils/dashboardSnapshotState';
import { getAppNavigationSnapshotValue, replaceAppNavigationSnapshot } from '../utils/appNavigationHistory';
import { playSirenAlarm } from '../utils/sirenAlarm';
import { playIncomingChime } from '../utils/incomingChime';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { OrderRecord } from '../types';
import { formatOrderItemLine, getAlternatingOrderCardClass, getSupplyTypeBadgeKey, isOrderCancelled, isProductionLineManufacturedItem, parseFinishedStockChangeQuantity, tryNormalizeSupplyType } from '../utils/universalOrderItemUtils';
import { getOrderStatusPresentation } from '../utils/crmOrderStatusUtils';
import { isProductionLineOrder, normalizeOrderStage } from '../utils/orderQueuePredicates';
import { calculateItemQuantities, calculateOrderDeliverableQty, calculateOrderAcceptedQty, calculatePipelineItemQuantities, hasRecordedMaterialIssue } from '../utils/orderQuantityUtils';
import { sortByOldestFirst } from '../utils/pipelineDateUtils';
import { getCleanOrderInstructionEntries } from '../utils/universalOrderItemUtils';
import { getInstructionAuthor } from '../utils/instructionHistoryUtils';
import { 
  Wrench, 
  Factory, 
  CheckCircle2, 
  Clock, 
  Search, 
  Eye, 
  AlertCircle, 
  Layers, 
  Check, 
  X, 
  Upload, 
  FileText, 
  Send,
  Camera,
  Truck,
  ShieldCheck,
  ChevronRight,
  Boxes,
  Package,
  CheckSquare,
  AlertTriangle,
  ExternalLink,
  User,
  Key,
  Info,
  ArrowUpDown
} from 'lucide-react';
import { UniversalOrderSortOption, sortOrdersUniversally, UNIVERSAL_SORT_OPTIONS } from '../utils/orderSortingUtils';
import { StaffProfileSettingsSection } from '../components/dashboard/StaffProfileSettingsSection';
import { OperationalDashboardLayout, NavItem } from '../components/dashboard/OperationalDashboardLayout';
import { PipelineStageTabs, PipelineStageTabItem } from '../components/dashboard/PipelineStageTabs';
import { OrderItemMatrixTable } from '../components/dashboard/OrderItemMatrixTable';
import { MatrixScrollContainer } from '../components/common/MatrixScrollContainer';
import { DispatchPhotoFields } from '../components/dashboard/DispatchPhotoFields';
import { ShopCardTitle } from '../components/dashboard/ShopCardTitle';
import { PhotoUploadModal } from '../components/dashboard/PhotoUploadModal';
import { sortOrdersByUrgency, getOrderUrgencyInfo, getCompletedOrderPerformanceInfo, getMobileCircleDaysBadge, DUE_DAYS_OPTIONS, filterOrdersByDueDays } from '../utils/urgencyUtils';
import { UrgentStamp } from '../components/dashboard/UrgentStamp';
import { UniversalOrderSearchPage } from './UniversalOrderSearchPage';
import { OrderStagePhotosGrid } from '../components/dashboard/OrderStagePhotosGrid';
import { QrCodeScannerModal } from '../components/common/QrCodeScannerModal';
import { getNotificationCategory, getNotificationCategoryForTab, highlightNotificationTarget, useNotificationCategoryRead, useNotificationTargetListener } from '../utils/notificationNavigation';

export interface ProductionManagerDashboardPageProps {
  setCurrentView?: (view: string, slug?: string) => void;
  embeddedInAdmin?: boolean;
}

export const ProductionManagerDashboardPage: React.FC<ProductionManagerDashboardPageProps> = ({ 
  setCurrentView,
  embeddedInAdmin = false
}) => {
  const { memberUser, logout } = useCustomerAuth();

  const [activeNavTab, setActiveNavTab] = useState<string>(() => getAppNavigationSnapshotValue('hocDashboardTab', 'new_orders', ['order_search', 'new_orders', 'production_line', 'ready_stock', 'qc_queue', 'packing_dispatch', 'completed', 'all_orders'] as const));
  useNotificationCategoryRead('PRODUCTION_TEAM', getNotificationCategoryForTab('PRODUCTION_TEAM', activeNavTab));
  useNotificationTargetListener(['production-manager'], target => {
    const category = getNotificationCategory({ ...target, role: 'PRODUCTION_TEAM' });
    const stage = String(target.targetStage || '').toLowerCase();
    const tab = /complete|delivered/.test(stage) ? 'completed' : /reject|cancel/.test(stage) ? 'all_orders' : category === 'production_material' ? 'ready_stock' : category === 'production_qc' ? 'qc_queue' : 'new_orders';
    setActiveNavTab(tab);
    setActiveStage('all');
    setSearchQuery('');

    setDueDaysFilter('ALL');
    highlightNotificationTarget(target);
  });
  const [orders, setOrders] = useDashboardSnapshotState<OrderRecord[]>('factory-operations:orders', []);
  const [monthlyOrders, setMonthlyOrders] = useState<OrderRecord[] | null>(null);
  const [ordersFeedError, setOrdersFeedError] = useState('');
  const [ordersLastSuccessfulRefresh, setOrdersLastSuccessfulRefresh] = useState<string | null>(null);
  const ordersRequestSequenceRef = useRef(0);
  const [hasOlderOrders, setHasOlderOrders] = useState(false);
  const [olderOrdersCursor, setOlderOrdersCursor] = useState<string | null>(null);
  const [loadingOlderOrders, setLoadingOlderOrders] = useState(false);
  const [totalOrderCount, setTotalOrderCount] = useState(0);
  const [factoryOrderCounts, setFactoryOrderCounts] = useState({ total: 0, running: 0, completed: 0, cancelled: 0, rejected: 0 });
  const [dashboardStageCounts, setDashboardStageCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [dueDaysFilter, setDueDaysFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>(() => getAppNavigationSnapshotValue('hocProductionSearch', ''));
  useEffect(() => { replaceAppNavigationSnapshot({ hocProductionSearch: searchQuery }); }, [searchQuery]);
  const [orderSortOption, setOrderSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');

  const handleDueDaysChange = (val: string) => {
    setDueDaysFilter(val);
    if (val !== 'ALL') {

    }
  };
  const [syncing, setSyncing] = useState(false);
  const [copyToast, setCopyToast] = useState<string>('');
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [incomingBanner, setIncomingBanner] = useState<string | null>(null);
  const prevIncomingCountRef = useRef<number | null>(null);
  const hasInitializedRef = useRef(false);

  const handleScanSuccess = (scannedText: string) => {
    setIsScannerOpen(false);
    const q = scannedText.toLowerCase().trim();
    const matched = orders.find(o => 
      String(o.id).toLowerCase() === q || 
      String(o.masterOrderId).toLowerCase() === q ||
      String((o as any).orderNumber || '').toLowerCase() === q ||
      q.includes(String(o.id).toLowerCase()) ||
      (o.masterOrderId && q.includes(String(o.masterOrderId).toLowerCase()))
    );

    if (matched) {
      setActiveStage('all');
      setActiveNavTab('all_orders');
      setSearchQuery(matched.masterOrderId || matched.id);
      setCopyToast(`Order #${matched.masterOrderId || matched.id} located on dashboard`);
      setTimeout(() => setCopyToast(''), 4000);

      setTimeout(() => {
        const el = document.getElementById(`order-card-${matched.id}`) || document.getElementById(`order-card-${matched.masterOrderId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('ring-4', 'ring-amber-400');
          setTimeout(() => el.classList.remove('ring-4', 'ring-amber-400'), 3000);
        }
      }, 300);
    } else {
      setCopyToast(`Order "${scannedText}" is not in your production queue`);
      setTimeout(() => setCopyToast(''), 4000);
    }
  };

  // Active stage filter (default to first step 1. New / Stock Check)
  const [activeStage, setActiveStage] = useState<string>(() => getAppNavigationSnapshotValue('hocProductionStage', 'stock_check', ['stock_check', 'material_requested', 'material_issued', 'in_production', 'qc_inspection', 'packing', 'dispatch', 'completed', 'all'] as const));
  useEffect(() => { replaceAppNavigationSnapshot({ hocProductionStage: activeStage }); }, [activeStage]);

  const getAuthHeaders = () => {
    if (typeof window === 'undefined') return {};
    const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_rep_token') || sessionStorage.getItem('hoc_member_token') || '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  useEffect(() => {
    let isActive = true;
    const loadStoreKeepers = async () => {
      try {
        const response = await fetchOrderWrite('/api/orders/assignable-members');
        if (!response.ok) throw new Error('Unable to load active Store Keepers.');
        const members = await response.json();
        if (!isActive || !Array.isArray(members)) return;
        setStoreKeepers(members
          .filter((member: any) => String(member.role || '').toUpperCase().replace(/[\s-]+/g, '_') === 'STORE_KEEPER_WAREHOUSE')
          .map((member: any) => ({ id: String(member.id || ''), name: String(member.name || '') }))
          .filter((member: { id: string; name: string }) => member.id && member.name));
      } catch (error) {
        console.warn('Error loading Store Keeper assignments:', error);
      }
    };
    void loadStoreKeepers();
    return () => { isActive = false; };
  }, []);

  // Modal 1: Ready Stock Check & Manufacturing Qty Request
  const [stockCheckOrder, setStockCheckOrder] = useState<OrderRecord | null>(null);
  const [storeKeepers, setStoreKeepers] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedStoreKeeperId, setSelectedStoreKeeperId] = useState('');
  const [itemSplits, setItemSplits] = useState<Array<{
    id?: string;
    modelNumber: string;
    productName: string;
    variant?: string;
    supplyType?: string;
    supply_type?: string;
    itemType?: string;
    orderedQty: number;
    readyStockQty: number;
    toManufactureQty: number;
    requiresProduction: boolean;
    materialRequestQty: number;
    isRejected?: boolean;
    rejected?: boolean;
    status?: string;
    originalQty?: number;
  }>>([]);
  const [stockCheckNotes, setStockCheckNotes] = useState<string>('');
  const [requestFinishedStockChange, setRequestFinishedStockChange] = useState<boolean>(false);
  const [finishedStockChangeNotes, setFinishedStockChangeNotes] = useState<string>('');
  const [submittingStockCheck, setSubmittingStockCheck] = useState<boolean>(false);

  // Modal 2: Accept Material from Store Keeper
  const [acceptingMaterialOrder, setAcceptingMaterialOrder] = useState<OrderRecord | null>(null);
  const [acceptMaterialNotes, setAcceptMaterialNotes] = useState<string>('');
  const [submittingAcceptMaterial, setSubmittingAcceptMaterial] = useState<boolean>(false);

  // Modal 3: Complete Production (Moves to QC & Queues for Billing)
  const [completingOrder, setCompletingOrder] = useState<OrderRecord | null>(null);
  const [producedQuantityInput, setProducedQuantityInput] = useState<string>('');
  const [completeNotes, setCompleteNotes] = useState<string>('');
  const [submittingComplete, setSubmittingComplete] = useState<boolean>(false);

  // Modal 4: QC Technical Inspection Modal (LED, Driver, 3-in-1, Qty)
  const [qcOrder, setQcOrder] = useState<OrderRecord | null>(null);
  const [ledCheck, setLedCheck] = useState<boolean>(true);
  const [driverCheck, setDriverCheck] = useState<boolean>(true);
  const [threeInOneCheck, setThreeInOneCheck] = useState<boolean>(true);
  const [qtyCheck, setQtyCheck] = useState<boolean>(true);
  const [qcMismatchNotes, setQcMismatchNotes] = useState<string>('');
  const [submittingQc, setSubmittingQc] = useState<boolean>(false);

  // Modal 5: Packing Photo Modal
  const [packingOrder, setPackingOrder] = useState<OrderRecord | null>(null);
  const [submittingPacking, setSubmittingPacking] = useState<boolean>(false);

  // Modal 6: Dispatch Dual Photo Modal (Parcel Label + Bilty)
  const [dispatchOrder, setDispatchOrder] = useState<OrderRecord | null>(null);
  const [parcelPhotos, setParcelPhotos] = useState<string[]>([]);
  const [biltyPhoto, setBiltyPhoto] = useState<string>('');
  const [dispatchPhotoBusy, setDispatchPhotoBusy] = useState(false);
  const [isLocalDelivery, setIsLocalDelivery] = useState<boolean>(false);
  const [submittingDispatch, setSubmittingDispatch] = useState<boolean>(false);

  // Modal 7: Inspect Order Detail
  const [inspectingOrder, setInspectingOrder] = useState<OrderRecord | null>(null);
  const inspectingOrderRef = useRef<OrderRecord | null>(null);
  inspectingOrderRef.current = inspectingOrder;
  const packingOrderRef = useRef<OrderRecord | null>(null);
  packingOrderRef.current = packingOrder;
  const dispatchOrderRef = useRef<OrderRecord | null>(null);
  dispatchOrderRef.current = dispatchOrder;

  useEffect(() => {
    const handleOrderNavigation = (event: Event) => {
      const orderId = (event as CustomEvent<{ orderId?: string }>).detail?.orderId;
      if (orderId) handleScanSuccess(orderId);
    };
    window.addEventListener('hoc-navigate-order', handleOrderNavigation);
    return () => window.removeEventListener('hoc-navigate-order', handleOrderNavigation);
  }, [orders]);

  const fetchOrders = async (isBackground = false) => {
    const requestSequence = ++ordersRequestSequenceRef.current;
    try {
      if (!isBackground && orders.length === 0) {
        setLoading(true);
      }
      const res = await fetchOrderWrite(`/api/orders?window=initial&pendingFirst=1&orderMonth=${currentReportMonth()}`, {
        headers: getAuthHeaders(),
        credentials: 'same-origin'
      });
      if (!res.ok) {
        if (requestSequence === ordersRequestSequenceRef.current) setOrdersFeedError(`Production orders could not be read (HTTP ${res.status}). Retry the request.`);
      } else {
        const payload = await res.json();
        if (requestSequence !== ordersRequestSequenceRef.current) return;
        const list: OrderRecord[] = Array.isArray(payload) ? payload : payload.orders || [];
        setHasOlderOrders(Boolean(payload.hasMore));
        setOlderOrdersCursor(payload.nextCursor || null);
        setTotalOrderCount(Number(payload.totalMatches ?? list.length));
        if (payload.factoryOrderCounts) setFactoryOrderCounts(payload.factoryOrderCounts);
        if (payload.dashboardStageCounts) setDashboardStageCounts(payload.dashboardStageCounts);
        const incomingCount = list.filter(o => isProductionLineOrder(o) && normalizeOrderStage(o.factoryStage) === 'order_confirmed').length;
        if (hasInitializedRef.current && prevIncomingCountRef.current !== null && incomingCount > prevIncomingCountRef.current) {
          playIncomingChime();
          setIncomingBanner('⚙️ New Production Order Incoming!');
          setTimeout(() => setIncomingBanner(null), 6000);
        }
        prevIncomingCountRef.current = incomingCount;
        hasInitializedRef.current = true;
        setOrders(prev => {
          if (JSON.stringify(prev) === JSON.stringify(list)) {
            return prev;
          }
          return list;
        });
        setOrdersFeedError('');
        setOrdersLastSuccessfulRefresh(new Date().toISOString());
      }
    } catch (e) {
      console.warn('Error fetching production orders:', e);
      if (requestSequence === ordersRequestSequenceRef.current) setOrdersFeedError('Production orders could not be read because the network request failed. Retry the request.');
    } finally {
      if (requestSequence === ordersRequestSequenceRef.current && !isBackground) setLoading(false);
    }
  };


  const loadOlderOrders = async (): Promise<boolean | null> => {
    if (!hasOlderOrders) return false;
    if (loadingOlderOrders) return null;
    setLoadingOlderOrders(true);
    try {
      const params = new URLSearchParams({ window: 'older', limit: '20', pendingFirst: '1', orderMonth: currentReportMonth() });
      if (olderOrdersCursor) params.set('cursor', olderOrdersCursor);
      const res = await fetchOrderWrite(`/api/orders?${params.toString()}`, {
        headers: getAuthHeaders(),
        credentials: 'same-origin'
      });
      if (!res.ok) return res.status >= 500 ? null : false;
      const payload = await res.json();
      const page: OrderRecord[] = Array.isArray(payload) ? payload : payload.orders || [];
      setOrders(current => {
        const ids = new Set(current.map(order => order.id));
        return [...current, ...page.filter(order => !ids.has(order.id))];
      });
      const hasMore = Boolean(payload.hasMore);
      setHasOlderOrders(hasMore);
      setOlderOrdersCursor(payload.nextCursor || null);
      setTotalOrderCount(Number(payload.totalMatches ?? totalOrderCount));
      if (payload.factoryOrderCounts) setFactoryOrderCounts(payload.factoryOrderCounts);
      return hasMore;
    } catch (error) {
      console.warn('Unable to load older factory order history:', error);
      return null;
    } finally {
      setLoadingOlderOrders(false);
    }
  };

  useEffect(() => {
    fetchOrders(false);
    const stopRefreshListener = onAppDataRefresh(() => {
      if (inspectingOrderRef.current || packingOrderRef.current || dispatchOrderRef.current) return;
      void fetchOrders(true);
    });
    const stopOrderRefresh = registerBackgroundRefresh(() => {
      if (inspectingOrderRef.current || packingOrderRef.current || dispatchOrderRef.current) return;
      return fetchOrders(true);
    }, 30000);
    return () => {
      stopRefreshListener();
      stopOrderRefresh();
    };
  }, []);

  const handleSyncData = async () => {
    setSyncing(true);
    await fetchOrders(true);
    setSyncing(false);
  };

  // Work queues are ordered across all months; only pagination limits loaded records.
  const allOrdersForQueues = sortOrdersUniversally(
    filterOrdersByDueDays(
      monthlyOrders
        ? Array.from(new Map([
            ...monthlyOrders,
            ...orders.filter(order => classifyFactoryOrderTab(order) === 'running')
          ].map(order => [order.id, order])).values())
        : orders.filter(order => classifyFactoryOrderTab(order) === 'running' || getYearMonth(order) === currentReportMonth()),
      dueDaysFilter
    ),
    orderSortOption
  );

  // CORE RULE: Production Manager receives ONLY Production Line orders from Factory Manager
  const productionOrders = allOrdersForQueues.filter(isProductionLineOrder);
  const isProductionTerminal = (order: OrderRecord) =>
    classifyFactoryOrderTab(order) !== 'running';

  // Sub-stages for Production Line
  const newQueue = productionOrders.filter(o => 
    !isProductionTerminal(o) && (['order_confirmed', '', 'new_order'].includes(normalizeOrderStage(o.factoryStage)))
  );
  const stockCheckQueue = productionOrders.filter(o => 
    !isProductionTerminal(o) && ['order_confirmed', '', 'new_order'].includes(normalizeOrderStage(o.factoryStage)) && !o.readyStockQty && !o.materialRequestedQty
  );
  const materialReqQueue = productionOrders.filter(o => 
    !isProductionTerminal(o) && normalizeOrderStage(o.factoryStage) === 'material_requested'
  );
  const materialIssuedQueue = productionOrders.filter(o => 
    !isProductionTerminal(o) && (normalizeOrderStage(o.factoryStage) === 'material_issued' || (!normalizeOrderStage(o.factoryStage) && normalizeOrderStage(o.productionStatus) === 'material_issued'))
  );
  const inProductionQueue = productionOrders.filter(o => 
    !isProductionTerminal(o) && (normalizeOrderStage(o.factoryStage) === 'in_production' || (!normalizeOrderStage(o.factoryStage) && normalizeOrderStage(o.productionStatus) === 'started'))
  );
  const qcQueue = productionOrders.filter(o => 
    !isProductionTerminal(o) && normalizeOrderStage(o.factoryStage) === 'qc_inspection'
  );
  const packingQueue = productionOrders.filter(o => 
    !isProductionTerminal(o) && normalizeOrderStage(o.factoryStage) === 'packing'
  );
  const dispatchQueue = productionOrders.filter(o => 
    !isProductionTerminal(o) && normalizeOrderStage(o.factoryStage) === 'dispatch'
  );
  const completedQueue = productionOrders.filter(isProductionTerminal);

  const stageCount = (key: string, fallback: number) => monthlyOrders ? fallback : (dashboardStageCounts[key] ?? fallback);

  // Pipeline Stage Tabs (First is 1. New / Stock Check, All Orders is LAST)
  const stageTabs: PipelineStageTabItem[] = [
    { id: 'stock_check', label: '1. New / Stock Check', count: stageCount('production_stock_check', stockCheckQueue.length) },
    { id: 'material_requested', label: '2. Material Requested', count: stageCount('production_material_requested', materialReqQueue.length) },
    { id: 'material_issued', label: '3. Material Issued', count: stageCount('production_material_issued', materialIssuedQueue.length) },
    { id: 'in_production', label: '4. In Production', count: stageCount('production_in_production', inProductionQueue.length) },
    { id: 'qc_inspection', label: '5. QC Check', count: stageCount('production_qc_inspection', qcQueue.length) },
    { id: 'packing', label: '6. Packing', count: stageCount('production_packing', packingQueue.length) },
    { id: 'dispatch', label: '7. Delivery / Dispatch', count: stageCount('production_dispatch', dispatchQueue.length) },
    { id: 'completed', label: '8. Completed / Cancelled', count: stageCount('production_completed', completedQueue.length) },
    { id: 'all', label: 'All Orders', count: stageCount('production_total', productionOrders.length) }
  ];

  const navItems: NavItem[] = [
    { id: 'order_search', label: 'Universal Order Search', icon: Search },
    { id: 'new_orders', label: '1. New / Stock Check', icon: Clock, badge: (stageCount('production_stock_check', stockCheckQueue.length)) || undefined },
    { id: 'production_line', label: '2. Active Production Line', icon: Factory, badge: stageCount('production_in_production', inProductionQueue.length) },
    { id: 'ready_stock', label: '3. Material Requests & Issues', icon: Boxes, badge: ((stageCount('production_material_requested', materialReqQueue.length)) + (stageCount('production_material_issued', materialIssuedQueue.length))) || undefined },
    { id: 'qc_queue', label: '4. QC Inspection', icon: ShieldCheck, badge: (stageCount('production_qc_inspection', qcQueue.length)) || undefined },
    { id: 'packing_dispatch', label: '5. Packing & Dispatch', icon: Truck, badge: ((stageCount('production_packing', packingQueue.length)) + (stageCount('production_dispatch', dispatchQueue.length))) || undefined },
    { id: 'completed', label: '6. Completed / Cancelled', icon: CheckCircle2, badge: stageCount('production_completed', completedQueue.length) },
    { id: 'all_orders', label: '7. All Production Orders', icon: Layers, badge: stageCount('production_total', productionOrders.length) }
  ];

  // Filtered orders list
  const filteredOrders = productionOrders.filter(order => {
    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match = 
        (order.masterOrderId || '').toLowerCase().includes(q) ||
        (order.customerName || '').toLowerCase().includes(q) ||
        (order.customerShopName || '').toLowerCase().includes(q) ||
        (order.city || '').toLowerCase().includes(q) ||
        (order.items || []).some(it => it.modelNumber?.toLowerCase().includes(q) || it.productName?.toLowerCase().includes(q));
      if (!match) return false;
    }

    // Nav Tab routing
    if (activeNavTab === 'new_orders') {
      const stage = normalizeOrderStage(order.factoryStage);
      return !isProductionTerminal(order) && (stage === 'order_confirmed' || !stage || stage === 'new_order') && !order.readyStockQty && !order.materialRequestedQty;
    }
    if (activeNavTab === 'ready_stock') {
      const stage = normalizeOrderStage(order.factoryStage);
      return !isProductionTerminal(order) && (stage === 'material_requested' || stage === 'material_issued');
    }
    if (activeNavTab === 'qc_queue') {
      return !isProductionTerminal(order) && normalizeOrderStage(order.factoryStage) === 'qc_inspection';
    }
    if (activeNavTab === 'packing_dispatch') {
      const stage = normalizeOrderStage(order.factoryStage);
      return !isProductionTerminal(order) && (stage === 'packing' || stage === 'dispatch');
    }
    if (activeNavTab === 'completed') {
      return isProductionTerminal(order);
    }
    if (activeNavTab === 'all_orders') {
      return true;
    }

    // Default: 'production_line' view with stage tabs
    if (activeStage === 'all') return true;
    if (activeStage === 'completed') return isProductionTerminal(order);
    if (isProductionTerminal(order)) return false;
    if (activeStage === 'stock_check') {
      const stage = normalizeOrderStage(order.factoryStage);
      return (stage === 'order_confirmed' || !stage || stage === 'new_order') && !order.readyStockQty && !order.materialRequestedQty;
    }
    if (activeStage === 'material_issued') return normalizeOrderStage(order.factoryStage) === 'material_issued' || (!normalizeOrderStage(order.factoryStage) && normalizeOrderStage(order.productionStatus) === 'material_issued');
    if (activeStage === 'in_production') return normalizeOrderStage(order.factoryStage) === 'in_production' || (!normalizeOrderStage(order.factoryStage) && normalizeOrderStage(order.productionStatus) === 'started');
    return normalizeOrderStage(order.factoryStage) === activeStage;
  });

  const [readyStockOnly, setReadyStockOnly] = useState(false);
  const activeStockSplits = itemSplits.filter(item => !item.isRejected && item.status !== 'rejected');
  const stockReadyQuantity = activeStockSplits.reduce((sum, item) => sum + item.readyStockQty, 0);
  const stockMakeQuantity = readyStockOnly ? 0 : activeStockSplits.reduce((sum, item) => sum + item.toManufactureQty, 0);

  // Action 1: Open Stock Check Modal
  const handleOpenStockCheck = (order: OrderRecord) => {
    setStockCheckOrder(order);
    setSelectedStoreKeeperId(order.materialStoreKeeperId || (storeKeepers.length === 1 ? storeKeepers[0].id : ''));
    const initialSplits = (order.items || []).map((it, idx) => {
      const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
      const qty = isRej ? 0 : (Number(it.quantity) || 1);
      const requiresProduction = !isRej && isProductionLineManufacturedItem(it);
      const ready = it.readyStockQty === undefined ? (requiresProduction ? 0 : qty) : Math.min(qty, Math.max(0, Number(it.readyStockQty) || 0));
      const make = requiresProduction ? (Number(it.toManufactureQty) || Math.max(0, qty - ready)) : 0;
      return {
        id: it.id || `item-${order.masterOrderId || order.id}-${idx + 1}`,
        itemIndex: idx,
        modelNumber: it.modelNumber,
        productName: it.productName,
        variant: it.variant,
        supplyType: it.supplyType,
        supply_type: it.supply_type,
        itemType: it.itemType,
        orderedQty: isRej ? 0 : qty,
        originalQty: Number(it.quantity) || 0,
        isRejected: isRej,
        readyStockQty: ready,
        toManufactureQty: make,
        requiresProduction,
        materialRequestQty: make
      };
    });
    setReadyStockOnly(initialSplits.every(item => !item.requiresProduction));
    setItemSplits(initialSplits);
    setStockCheckNotes('');
    setRequestFinishedStockChange(false);
    setFinishedStockChangeNotes('');
  };

  // Action 1 Submit: Submit Material Request for Manufacturing Qty ONLY
  const handleConfirmStockCheck = async () => {
    if (!stockCheckOrder) return;
    const totalReady = stockReadyQuantity;
    const totalMake = stockMakeQuantity;
    const totalMaterialRequest = totalMake;
    const finishedChangeQty = requestFinishedStockChange
      ? parseFinishedStockChangeQuantity(finishedStockChangeNotes, totalReady)
      : 0;
    if (requestFinishedStockChange && (totalReady <= 0 || !finishedChangeQty)) {
      alert('Include the changed-piece quantity in the description, for example: “10 pcs changed out of 50 ready”.');
      return;
    }
    if (totalReady + totalMake <= 0) {
      alert('The total quantity to deliver must be greater than zero.');
      return;
    }
    if (totalMaterialRequest > 0 && !selectedStoreKeeperId) {
      alert('Select the Store Keeper who will receive this material request.');
      return;
    }

    setSubmittingStockCheck(true);
    try {
      const res = await fetchOrderWrite(`/api/orders/${stockCheckOrder.id}/production-stock-check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: Number((stockCheckOrder as any).version) || 1,
          readyStockIssue: true,
          readyStockOnly,
          readyStockQty: totalReady,
          manufacturingQty: totalMake,
          materialRequestQty: totalMaterialRequest,
          storeKeeperId: totalMaterialRequest > 0 ? selectedStoreKeeperId : undefined,
          itemStockSplits: itemSplits.map((it, idx) => ({
            id: it.id,
            itemIndex: idx,
            modelNumber: it.modelNumber,
            productName: it.productName,
            orderedQty: it.orderedQty,
            readyStockQty: it.readyStockQty,
            toManufactureQty: readyStockOnly ? 0 : it.toManufactureQty,
            requiresProduction: it.requiresProduction,
            materialRequestQty: readyStockOnly ? 0 : it.toManufactureQty,
            isRejected: it.isRejected
          })),
          notes: stockCheckNotes,
          finishedStockChangeRequested: requestFinishedStockChange && totalReady > 0,
          finishedStockChangeQty: finishedChangeQty || 0,
          finishedStockChangeNotes: requestFinishedStockChange && totalReady > 0 ? finishedStockChangeNotes.trim() : '',
          updatedBy: memberUser?.name || 'Gopal Verma (Production Supervisor)'
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 409 && data.order) {
          setOrders(current => current.map(order => mergeServerOrderAfterVersionConflict(order, data.order) || order));
          setStockCheckOrder(current => mergeServerOrderAfterVersionConflict(current, data.order));
        }
        throw new Error(data.error || 'Failed to save ready stock check.');
      }
      if (data.order?.version !== undefined) setOrders(prev => prev.map(o => o.id === stockCheckOrder.id ? { ...o, version: Number(data.order.version) || 1 } : o));
      if (totalMaterialRequest === 0) {
        alert(`Ready stock available (${totalReady} units). Order routed directly to QC.`);
        setActiveStage('qc_inspection');
      } else {
        alert(`Stock checked. Store Keeper material request for ${totalMaterialRequest} units submitted.${finishedChangeQty ? ` Finished Stock Change JV for ${finishedChangeQty} affected pieces sent to Accounting.` : ''}`);
        setActiveStage('material_requested');
      }
      setStockCheckOrder(null);
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Error processing stock check');
    } finally {
      setSubmittingStockCheck(false);
    }
  };

  // Action 2: Accept Material from Store Keeper and Start Production
  const handleConfirmAcceptMaterial = async () => {
    if (!acceptingMaterialOrder) return;
    setSubmittingAcceptMaterial(true);
    try {
      const res = await fetchOrderWrite(`/api/orders/${acceptingMaterialOrder.id}/production-accept-material`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: Number((acceptingMaterialOrder as any).version) || 1,
          notes: acceptMaterialNotes,
          updatedBy: memberUser?.name || 'Gopal Verma (Production Supervisor)'
        })
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.order) {
          setOrders(current => current.map(order => mergeServerOrderAfterVersionConflict(order, data.order) || order));
          setAcceptingMaterialOrder(current => mergeServerOrderAfterVersionConflict(current, data.order));
        }
        throw new Error(data.error || 'Failed to accept materials');
      }
      if (data.order?.version !== undefined) setOrders(prev => prev.map(o => o.id === acceptingMaterialOrder.id ? { ...o, version: Number(data.order.version) || 1 } : o));

      alert('Materials accepted! Assembly line is now actively In Production.');
      setActiveStage('in_production');
      setAcceptingMaterialOrder(null);
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Error accepting materials');
    } finally {
      setSubmittingAcceptMaterial(false);
    }
  };

  // Action 3: Complete Production (Automatically triggers Billing Pending in Accounting)
  const handleConfirmCompleteProduction = async () => {
    if (!completingOrder) return;
    const pQty = Math.max(1, Number(producedQuantityInput) || completingOrder.toManufactureQty || completingOrder.totalOrderedQty || 1);

    setSubmittingComplete(true);
    try {
      const res = await fetchOrderWrite(`/api/orders/${completingOrder.id}/production-complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: Number((completingOrder as any).version) || 1,
          producedQuantity: pQty,
          notes: completeNotes,
          updatedBy: memberUser?.name || 'Gopal Verma (Production Supervisor)'
        })
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.order) {
          setOrders(current => current.map(order => mergeServerOrderAfterVersionConflict(order, data.order) || order));
          setCompletingOrder(current => mergeServerOrderAfterVersionConflict(current, data.order));
        }
        throw new Error(data.error || 'Failed to complete production');
      }
      if (data.order?.version !== undefined) setOrders(prev => prev.map(o => o.id === completingOrder.id ? { ...o, version: Number(data.order.version) || 1 } : o));

      alert(`Production assembly recorded (${pQty} units reported). QC / Accounting notified; original issued-based deliverable and billing totals remain unchanged.`);
      setActiveStage('qc_inspection');
      setCompletingOrder(null);
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Error completing production');
    } finally {
      setSubmittingComplete(false);
    }
  };

  // Action 4: QC 4-Point Verification
  const handleConfirmQc = async (status: 'MATCH' | 'MISMATCH') => {
    if (!qcOrder) return;
    if (status === 'MISMATCH' && !qcMismatchNotes.trim()) {
      alert('Please specify the mismatch reason to place the order on QC Hold.');
      return;
    }

    setSubmittingQc(true);
    try {
      const res = await fetchOrderWrite(`/api/orders/${qcOrder.id}/qc-verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: Number((qcOrder as any).version) || 1,
          status,
          ledTypeMatch: ledCheck,
          driverTypeMatch: driverCheck,
          threeInOneMatch: threeInOneCheck,
          quantityMatch: qtyCheck,
          mismatchReason: status === 'MISMATCH' ? qcMismatchNotes : undefined,
          notes: status === 'MATCH' ? 'Technical QC checks passed' : qcMismatchNotes,
          updatedBy: memberUser?.name || 'Gopal Verma (QC Supervisor)'
        })
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.order) {
          setOrders(current => current.map(order => mergeServerOrderAfterVersionConflict(order, data.order) || order));
          setQcOrder(current => mergeServerOrderAfterVersionConflict(current, data.order));
        }
        throw new Error(data.error || 'Failed to complete QC');
      }
      if (data.order?.version !== undefined) setOrders(prev => prev.map(o => o.id === qcOrder.id ? { ...o, version: Number(data.order.version) || 1 } : o));

      alert(status === 'MATCH' 
        ? 'QC Verification Passed! Order forwarded to Packing stage.' 
        : 'QC Mismatch logged. Order placed on hold.'
      );
      if (status === 'MATCH') {
        setActiveStage('packing');
      }
      setQcOrder(null);
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Error submitting QC');
    } finally {
      setSubmittingQc(false);
    }
  };

  // Action 5: Packing Photo Done (Multiple Photos Allowed)
  const handleConfirmPacking = async (photoUrls: string[] | string) => {
    if (!packingOrder) return;
    const urls = Array.isArray(photoUrls) ? photoUrls : [photoUrls];
    if (urls.length === 0) return;

    setSubmittingPacking(true);
    try {
      const res = await fetchOrderWrite(`/api/orders/${packingOrder.id}/packing-done`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: Number((packingOrder as any).version) || 1,
          photoUrl: urls[0],
          photoUrls: urls,
          notes: 'Assembly packaging verified and boxed',
          updatedBy: memberUser?.name || 'Gopal Verma (Production Supervisor)'
        })
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.order) {
          setOrders(current => current.map(order => mergeServerOrderAfterVersionConflict(order, data.order) || order));
          setPackingOrder(current => mergeServerOrderAfterVersionConflict(current, data.order));
        }
        throw new Error(data.error || 'Failed to save packing photo(s)');
      }
      if (data.order?.version !== undefined) setOrders(prev => prev.map(o => o.id === packingOrder.id ? { ...o, version: Number(data.order.version) || 1 } : o));

      alert(`Packing complete with ${urls.length} photo(s)! Order moved to Delivery/Dispatch queue.`);
      setActiveStage('dispatch');
      setPackingOrder(null);
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Error completing packing');
    } finally {
      setSubmittingPacking(false);
    }
  };

  // Action 6: Dispatch Photos (Multiple Parcel Photos + Optional/Compulsory Bilty Photo)
  const handleConfirmDispatch = async () => {
    if (!dispatchOrder) return;
    if (parcelPhotos.length === 0) {
      alert('Mandatory Photos Missing: At least one Parcel Box photo is strictly required.');
      return;
    }
    if (!isLocalDelivery && !biltyPhoto) {
      alert('Mandatory Photos Missing: Bilty / LR Transport Receipt Photo is strictly required unless "No Bilty Required — Local Delivery" is selected.');
      return;
    }

    setSubmittingDispatch(true);
    try {
      const res = await fetchOrderWrite(`/api/orders/${dispatchOrder.id}/dispatch-done`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: Number((dispatchOrder as any).version) || 1,
          parcelPhotoUrl: parcelPhotos[0],
          parcelPhotoUrls: parcelPhotos,
          biltyPhotoUrl: isLocalDelivery ? '' : biltyPhoto,
          isLocalDelivery,
          noBiltyRequired: isLocalDelivery,
          notes: isLocalDelivery ? 'L…9293 tokens truncated…ext-slate-500">Ready-made</span>}</td>
                          <td className="p-2.5 text-center font-mono font-bold">{isRej || readyStockOnly ? 0 : item.toManufactureQty} pcs</td></tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-xs">
                      <tr>
                        <td className="p-2.5 text-slate-700">Total Active Sum:</td>
                        <td className="p-2.5 text-center font-mono text-slate-900">
                          {itemSplits.reduce((acc, it) => acc + (it.isRejected || it.status === 'rejected' ? 0 : it.orderedQty), 0)} pcs
                        </td>
                        <td className="p-2.5 text-center font-mono text-emerald-700">
                          {itemSplits.reduce((acc, it) => acc + (it.isRejected || it.status === 'rejected' ? 0 : it.readyStockQty), 0)} Ready
                        </td>
                        <td className="p-2.5 text-center font-mono text-orange-700">{stockMakeQuantity} Mfg</td>
                        <td className="p-2.5 text-center font-mono">{stockMakeQuantity} Request</td>
                      </tr>
                    </tfoot>
                  </table>
                </MatrixScrollContainer>
              </div>
              </div>

              {/* Calculated Total Deliverable */}
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-amber-900">Total Deliverable / Billing Qty</span>
                  <p className="text-xs text-amber-800">
                    Finish Stock ({stockReadyQuantity}) + Mfg ({stockMakeQuantity})
                  </p>
                </div>
                <span className="text-xl font-black text-amber-950 font-mono">
                  {stockReadyQuantity + stockMakeQuantity} units
                </span>
              </div>

              {/* Ready stock routing summary */}
              {stockMakeQuantity === 0 && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-950 font-bold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <span className="block">Ready stock issue</span>
                    <span className="text-[11px] text-emerald-800 font-medium">
                      {requestFinishedStockChange ? 'Finished stock change requires QC.' : 'The entered quantity will move to Packing and Billing Pending.'}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Requisition Notes / Instructions (Optional)
                </label>
                <textarea
                  rows={2}
                  value={stockCheckNotes}
                  onChange={(e) => setStockCheckNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-slate-800"
                />
              </div>

              {itemSplits.reduce((sum, item) => sum + (item.isRejected || item.status === 'rejected' ? 0 : item.readyStockQty), 0) > 0 && (
                <div className="rounded-2xl border border-violet-200 bg-violet-50 p-3 space-y-2">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requestFinishedStockChange}
                      onChange={(e) => setRequestFinishedStockChange(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-violet-700"
                    />
                    <span className="space-y-0.5">
                      <strong className="block text-xs text-violet-950">Finished Stock Change JV</strong>
                    </span>
                  </label>
                  {requestFinishedStockChange && (
                    <div>
                      <textarea aria-label="Finished stock change description" rows={3} required maxLength={1000} value={finishedStockChangeNotes} onChange={(e) => setFinishedStockChangeNotes(e.target.value)} className="w-full px-3 py-2 text-xs bg-white border border-violet-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-violet-500 text-slate-800" />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div data-theme-surface-level="3" className="p-3 sm:p-4 border-t flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setStockCheckOrder(null)}
                data-theme-button="secondary" className="px-4 py-2 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmStockCheck}
                disabled={submittingStockCheck}
                className={`px-5 py-2.5 text-xs font-black rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5 transition-all ${
                  stockMakeQuantity===0
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-200 ring-2 ring-emerald-300'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                {submittingStockCheck
                  ? 'Processing...'
                  : stockMakeQuantity===0
                  ? (requestFinishedStockChange ? 'Send Ready Stock to QC' : 'Issue Ready Stock & Send to Packing')
                  : 'Submit Material Request to Store Keeper'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 2: Accept Material from Store Keeper
          ======================================================== */}
      {acceptingMaterialOrder && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div data-theme-surface-level="2" className="w-full max-w-lg max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] my-auto sm:my-0 rounded-2xl sm:rounded-3xl shadow-2xl border flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div data-theme-navigation className="p-3.5 sm:p-4 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-cyan-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">Accept Raw Materials from Store</h3>
                  <p className="text-[10px] text-cyan-400 font-mono">Order #{acceptingMaterialOrder.masterOrderId || acceptingMaterialOrder.id}</p>
                </div>
              </div>
              <button
                onClick={() => setAcceptingMaterialOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto min-h-0 flex-1 overscroll-contain">
              <div className="bg-cyan-50 p-3 rounded-2xl border border-cyan-200/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-cyan-900">Total Requested Mfg:</span>
                  <span className="font-mono font-bold text-cyan-950">{acceptingMaterialOrder.materialRequestedQty || acceptingMaterialOrder.toManufactureQty || 100} units</span>
                </div>
                <div className="flex items-center justify-between text-xs mt-1">
                  <span className="font-bold text-cyan-900">Total Store Issued:</span>
                  <span className="font-mono font-black text-cyan-950 text-sm">{acceptingMaterialOrder.materialIssuedQty || acceptingMaterialOrder.materialRequestedQty || 100} units</span>
                </div>
              </div>

              {/* Item-by-item verification list */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-slate-700">Item-Wise Verification Checklist:</span>
                <div className="border border-slate-200 rounded-2xl p-1 bg-slate-50 space-y-1 max-h-48 overflow-y-auto">
                  {(acceptingMaterialOrder.items || []).filter((it: any) => !it.isRejected && it.status !== 'rejected' && !it.rejected).map((it: any, idx: number) => {
                    const reqQty = it.toManufactureQty ?? 0;
                    const issQty = it.issuedQuantity ?? it.actualIssuedQty ?? reqQty;
                    return (
                      <div key={idx} className="bg-white p-2 sm:p-2.5 rounded-xl border border-slate-200 shadow-3xs flex items-center justify-between text-xs gap-2">
                        <div className="min-w-0 flex-1">
                          <span className="font-mono font-bold text-amber-800 block truncate">{it.modelNumber}</span>
                          <span className="text-[10px] text-slate-500 block truncate">{it.productName}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <span className="text-[10px] text-slate-400 block">Req: {reqQty}</span>
                            <span className="text-xs font-black text-cyan-800 bg-cyan-50 border border-cyan-200 px-1.5 py-0.5 rounded font-mono">Issued: {issQty} pcs</span>
                          </div>
                          <input
                            type="checkbox"
                            defaultChecked={true}
                            className="w-4 h-4 rounded text-cyan-600 focus:ring-cyan-500 cursor-pointer"
                            title="Verify item components"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="text-[11px] text-cyan-700 bg-cyan-50/50 p-2.5 rounded-xl border border-cyan-100">
                ✓ Accounting Stock Journal Pending has been posted for actual issued material.
              </div>

              {/* Attached Storekeeper Material Photos */}
              <OrderStagePhotosGrid thumbnailPreviewsOnly 
                order={acceptingMaterialOrder} 
                showTitle={true}
                className="p-3 bg-slate-50 border border-slate-200 rounded-2xl"
              />

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Production Acceptance Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={acceptMaterialNotes}
                  onChange={(e) => setAcceptMaterialNotes(e.target.value)}
                  placeholder="e.g. Components verified with store keeper and assembly floor loaded"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-cyan-500 text-slate-800"
                />
              </div>
            </div>

            <div data-theme-surface-level="3" className="p-3 sm:p-4 border-t flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAcceptingMaterialOrder(null)}
                data-theme-button="secondary" className="px-4 py-2 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAcceptMaterial}
                disabled={submittingAcceptMaterial}
                className="px-5 py-2.5 text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {submittingAcceptMaterial ? 'Starting Production...' : 'Accept Material & Start Production'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 3: Complete Production (Moves to QC & Queues for Billing)
          ======================================================== */}
      {completingOrder && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div data-theme-surface-level="2" className="w-full max-w-lg max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] my-auto sm:my-0 rounded-2xl sm:rounded-3xl shadow-2xl border flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div data-theme-navigation className="p-3.5 sm:p-4 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2">
                <Wrench className="w-5 h-5 text-blue-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">Complete Production Assembly</h3>
                  <p className="text-[10px] text-blue-400 font-mono">Order #{completingOrder.masterOrderId || completingOrder.id}</p>
                </div>
              </div>
              <button
                onClick={() => setCompletingOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto min-h-0 flex-1 overscroll-contain">
              <div data-theme-production-summary className="p-3 rounded-2xl border text-xs space-y-1">
                <div className="flex justify-between font-bold">
                  <span>Ready Stock:</span>
                  <span>{completingOrder.readyStockQty || 0} units</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Planned Mfg Deficit:</span>
                  <span>{completingOrder.toManufactureQty || completingOrder.totalOrderedQty || 100} units</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Actual Manufactured Units Reported (separate from material issued)
                </label>
                <input
                  type="number"
                  min="1"
                  value={producedQuantityInput}
                  onChange={e => setProducedQuantityInput(e.target.value)}
                  data-theme-production-input className="w-full px-3 py-2 text-sm border rounded-xl font-bold"
                />
                <p data-theme-production-helper className="text-[11px] mt-2">Issued: {completingOrder.materialIssuedQty ?? 'N/A'} · Reported: {producedQuantityInput || '0'} · Variance: {Number(producedQuantityInput || 0) - Number(completingOrder.materialIssuedQty || 0)} units. QC will review differences. Existing billing / Stock JV calculations remain unchanged.</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Assembly Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={completeNotes}
                  onChange={(e) => setCompleteNotes(e.target.value)}
                  placeholder="e.g. Wiring completed and initial burn-in test successful"
                  data-theme-production-input className="w-full px-3 py-2 text-xs border rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div data-theme-surface-level="3" className="p-3 sm:p-4 border-t flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCompletingOrder(null)}
                data-theme-button="secondary" className="px-4 py-2 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCompleteProduction}
                disabled={submittingComplete}
                data-theme-button="primary" className="px-5 py-2.5 text-xs font-bold rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {submittingComplete ? 'Completing...' : 'Complete Production → Send to QC'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 4: Technical 4-Point QC Modal
          ======================================================== */}
      {qcOrder && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div data-theme-surface-level="2" className="w-full max-w-lg max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] my-auto sm:my-0 rounded-2xl sm:rounded-3xl shadow-2xl border flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div data-theme-navigation className="p-3.5 sm:p-4 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">4-Point Quality Control (QC) Inspection</h3>
                  <p className="text-[10px] text-indigo-400 font-mono">Order #{qcOrder.masterOrderId || qcOrder.id}</p>
                </div>
              </div>
              <button
                onClick={() => setQcOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto min-h-0 flex-1 overscroll-contain">

              {/* 4 Checkpoints */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/80 rounded-2xl border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ledCheck}
                    onChange={(e) => setLedCheck(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded-sm focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">1. LED Type & CCT Colour Temperature Match</span>
                    <span className="text-[11px] text-slate-500">Verify luminaire chip type, wattage, and Kelvin output</span>
                  </div>
                </label>

                <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/80 rounded-2xl border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={driverCheck}
                    onChange={(e) => setDriverCheck(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded-sm focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">2. Driver Model & Voltage Match</span>
                    <span className="text-[11px] text-slate-500">Verify internal driver brand, milliamp rating & surge protection</span>
                  </div>
                </label>

                <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/80 rounded-2xl border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={threeInOneCheck}
                    onChange={(e) => setThreeInOneCheck(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded-sm focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">3. 3-in-1 Tuning Functionality (If Applicable)</span>
                    <span className="text-[11px] text-slate-500">Test color-switching toggle and dimming performance</span>
                  </div>
                </label>

                <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/80 rounded-2xl border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qtyCheck}
                    onChange={(e) => setQtyCheck(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded-sm focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">4. Physical Finished Quantity Verification</span>
                    <span className="text-[11px] text-slate-500">
                      Confirmed {qcOrder.totalDeliverableQty || (qcOrder.readyStockQty || 0) + (qcOrder.producedQty || qcOrder.totalOrderedQty || 100)} deliverable units
                    </span>
                  </div>
                </label>
              </div>

              {/* Mismatch Notes (if any checkbox is unticked) */}
              {(!ledCheck || !driverCheck || !threeInOneCheck || !qtyCheck) && (
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-rose-700">
                    QC Mismatch Reason (Mandatory for Hold)
                  </label>
                  <textarea
                    rows={2}
                    value={qcMismatchNotes}
                    onChange={(e) => setQcMismatchNotes(e.target.value)}
                    placeholder="Specify mismatch details (e.g. Wrong driver installed on 15 units)..."
                    className="w-full px-3 py-2 text-xs bg-rose-50 border border-rose-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-rose-500 text-rose-900"
                  />
                </div>
              )}
            </div>

            <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setQcOrder(null)}
                className="px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2">
                {(!ledCheck || !driverCheck || !threeInOneCheck || !qtyCheck) ? (
                  <button
                    type="button"
                    onClick={() => handleConfirmQc('MISMATCH')}
                    disabled={submittingQc}
                    className="px-4 py-2.5 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{submittingQc ? 'Flagging...' : 'Flag QC Mismatch & Hold'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleConfirmQc('MATCH')}
                    disabled={submittingQc}
                    className="px-5 py-2.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{submittingQc ? 'Passing QC...' : 'Pass QC → Forward to Packing'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 5: Packing Photo Modal (Multiple Photos Supported)
          ======================================================== */}
      {packingOrder && (
        <PhotoUploadModal
          stagePhotoKind="Packing"
          isOpen={Boolean(packingOrder)}
          onClose={() => setPackingOrder(null)}
          title="Mandatory Packing Photos Verification"
          description="Take live camera photos or select from gallery showing boxed products, cushioning, and protective packaging. Multiple photos are supported."
          orderNumber={packingOrder.masterOrderId || packingOrder.id}
          allowMultiple={true}
          onConfirmPhotos={handleConfirmPacking}
          submitting={submittingPacking}
        />
      )}

      {/* ========================================================
          MODAL 6: Dispatch Dual Photos (Multiple Parcel Photos + Single Bilty)
          ======================================================== */}
      {dispatchOrder && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl my-auto rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col">
            <div data-theme-navigation data-stage-dispatch-header className="bg-slate-950 text-white p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-rose-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">Delivery & Transport Dispatch</h3>
                  <p className="text-[10px] text-rose-400 font-mono">Order #{dispatchOrder.masterOrderId || dispatchOrder.id}</p>
                </div>
              </div>
              <button disabled={submittingDispatch}
                onClick={() => { setDispatchOrder(null); setIsLocalDelivery(false); }}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 sm:p-5 space-y-4 text-xs overflow-y-auto min-h-0 flex-1 touch-pan-y">
              <DispatchPhotoFields
                local={isLocalDelivery} onLocalChange={setIsLocalDelivery}
                parcels={parcelPhotos} onParcelChange={setParcelPhotos}
                bilty={biltyPhoto} onBiltyChange={setBiltyPhoto}
                orderNumber={dispatchOrder.masterOrderId || dispatchOrder.id}
                customerName={dispatchOrder.customerShopName || dispatchOrder.customerName}
                busy={dispatchPhotoBusy || submittingDispatch} onBusy={setDispatchPhotoBusy}
              />
            </div>

            <div data-theme-surface-level="3" className="p-3 sm:p-4 border-t flex items-center justify-end gap-2 shrink-0">
              <button
                disabled={submittingDispatch}
                type="button"
                onClick={() => {
                  setDispatchOrder(null);
                  setIsLocalDelivery(false);
                }}
                data-theme-button="secondary" className="px-4 py-2 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDispatch}
                disabled={dispatchPhotoBusy || submittingDispatch || parcelPhotos.length === 0 || (!isLocalDelivery && !biltyPhoto)}
                className="px-5 py-2.5 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {submittingDispatch ? 'Confirming Dispatch...' : 'Confirm Dispatch & Mark Completed'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 7: Inspect Order Details
          ======================================================== */}
      {inspectingOrder && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div data-theme-surface-level="2" className="bg-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 my-auto sm:my-0 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div data-theme-navigation data-vista-order-title-bar="true" className="p-3.5 sm:p-4 flex flex-col gap-1.5 border-b shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
                  <h3 data-theme-foreground="navigation" className="font-bold text-sm sm:text-base text-white truncate">Full Order Details</h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      window.location.hash = `order-detail/${encodeURIComponent(String(inspectingOrder.id))}`;
                    }}
                    className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] rounded-lg transition-all hidden sm:flex items-center gap-1 cursor-pointer"
                    title="Open full timeline history page"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Timeline Page</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectingOrder(null)}
                    data-theme-button="close"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-mono">
                <span data-vista-order-id="true" className="font-bold text-amber-400 shrink-0">
                  #{inspectingOrder.masterOrderId || inspectingOrder.id}
                </span>
                <OrderRouteBadge order={inspectingOrder} />
                <span className="truncate">
                  • {inspectingOrder.customerShopName || inspectingOrder.customerName} ({inspectingOrder.city || 'Surat'})
                </span>
              </div>
            </div>

            {/* Modal Body (Internally Scrollable in all directions) */}
            <div className="p-3 sm:p-5 space-y-4 overflow-y-auto overflow-x-auto min-h-0 flex-1 text-xs">
              <div className="grid grid-cols-2 gap-2 sm:gap-3 text-xs">
                <div className="p-2.5 sm:p-3 bg-slate-50 rounded-2xl border border-slate-200/60">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Customer</span>
                  <span className="font-bold text-slate-900 block truncate">{inspectingOrder.customerShopName || inspectingOrder.customerName}</span>
                  <span className="text-slate-500 block text-[11px] mt-0.5">{inspectingOrder.city || 'Surat'}</span>
                </div>
                <div className="p-2.5 sm:p-3 bg-slate-50 rounded-2xl border border-slate-200/60">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Pipeline Status</span>
                  <span className="font-bold text-slate-900 block uppercase">{getOrderStatusPresentation(inspectingOrder).label}</span>
                  <span className="text-slate-500 block text-[11px] mt-0.5">QC: {inspectingOrder.qcStatus || 'Pending'}</span>
                </div>
              </div>



              {/* Items Table (Horizontally Scrollable) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="text-xs sm:text-sm font-bold text-slate-900 block">Itemised Product Specifications</span>
                  <span className="text-slate-500 font-medium text-[11px]">
                    {(inspectingOrder.items || []).length} Item Types
                  </span>
                </div>

                <OrderItemMatrixTable
                  items={inspectingOrder.items || []}
                  isSkdOrder={inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL' || inspectingOrder.orderType === 'SKD'}
                  showQuotedPrice
                  showTitleHeader={false}
                  maxHeightClass="max-h-96"
                  quantityResolver={(item) => calculatePipelineItemQuantities(
                    item,
                    inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL' || inspectingOrder.orderType === 'SKD',
                    hasRecordedMaterialIssue(inspectingOrder)
                  )}
                />

              </div>

              {/* Quantities Summary */}
              {(() => {
                const readyQty = Number(inspectingOrder.readyStockQty) || 0;
                const mfgQty = inspectingOrder.toManufactureQty !== undefined
                  ? Number(inspectingOrder.toManufactureQty)
                  : (inspectingOrder.materialIssuedQty !== undefined
                    ? Number(inspectingOrder.materialIssuedQty)
                    : (inspectingOrder.producedQty !== undefined
                      ? Number(inspectingOrder.producedQty)
                      : 0));
                
                const deliverableTotal = calculateOrderDeliverableQty(inspectingOrder);

                return (
                  <div data-theme-production-tracking className="p-3 rounded-2xl border text-xs">
                    <span className="font-bold block mb-1">Production Tracking Summary</span>
                    <div className="grid grid-cols-3 gap-2 text-center pt-1 font-mono">
                      <div data-theme-surface-level="4" className="p-2 rounded-xl border">
                        <span className="block text-[9px] font-sans">Ready Stock</span>
                        <strong className="text-sm">{readyQty}</strong>
                      </div>
                      <div data-theme-surface-level="4" className="p-2 rounded-xl border">
                        <span className="block text-[9px] font-sans">Manufacturing</span>
                        <strong className="text-sm">{mfgQty}</strong>
                      </div>
                      <div data-theme-surface-level="4" className="p-2 rounded-xl border">
                        <span className="block text-[9px] font-sans">Total Deliverable</span>
                        <strong className="text-sm">{deliverableTotal}</strong>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Order creation and Factory Head routing instructions */}
              {(() => {
                const instructionEntries = getCleanOrderInstructionEntries(inspectingOrder);
                if (!instructionEntries.length) return null;
                return (
                  <div className="p-3 bg-amber-50/90 border border-amber-200/90 rounded-2xl">
                    <span className="text-[10px] uppercase font-bold text-amber-900 block mb-1">
                      Special Operations Instructions
                    </span>
                    <div className="space-y-2 text-xs text-amber-950 font-medium break-words whitespace-pre-wrap leading-relaxed">
                      {instructionEntries.map((entry, index) => (
                        <p key={index}>
                          <strong className="font-bold">{entry.label}:</strong> {entry.text}
                        </p>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* All Packing, Parcel, Bilty & Production Photos Grid */}
              <OrderStagePhotosGrid thumbnailPreviewsOnly 
                order={inspectingOrder} 
                showTitle={true}
                className="p-3 bg-slate-50 border border-slate-200 rounded-2xl"
              />
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 p-3 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  window.location.hash = `order-detail/${encodeURIComponent(String(inspectingOrder.id))}`;
                }}
                className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Full Timeline History Page</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectingOrder(null)}
                data-theme-button="secondary"
                className="px-5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULLSCREEN BLOCKING ALERT OVERLAY (Admin Order Modification Alert) */}
      {/* Tap-to-Copy Feedback Toast */}
      {copyToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] bg-slate-900/95 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 border border-slate-700">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{copyToast}</span>
        </div>
      )}
      </div>
      )}

      <QrCodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={handleScanSuccess}
      />
      {!monthlyOrders && !['order_search', 'mounting_pcb', 'profile_settings'].includes(activeNavTab) && <InlineLoadMoreButton hasMore={hasOlderOrders} loading={loadingOlderOrders} onClick={() => { void loadOlderOrders(); }} label="Load more orders" loadingLabel="Loading orders…" />}
    </OperationalDashboardLayout>
  );
};

