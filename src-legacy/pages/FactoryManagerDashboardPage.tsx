import { OrderQuantityRevisionPanel } from '../components/dashboard/OrderQuantityRevisionPanel';
import { classifyFactoryOrderTab } from '../utils/crmOrderStatusUtils';
import { currentReportMonth } from '../utils/reportMonth';
import { getYearMonth } from '../utils/pipelineDateUtils';
import { InlineLoadMoreButton } from '../components/common/InlineLoadMoreButton';
import { useEnsureQueueRows } from '../hooks/useEnsureQueueRows';
import { MonthlyOrderReport } from '../components/dashboard/MonthlyOrderReport';
import { MixedPartStatuses, OrderRouteBadge } from '../components/dashboard/OrderRouteBadge';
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
import { formatOrderItemLine, getAlternatingOrderCardClass, isOrderCancelled, getOrderCardStateAttributes } from '../utils/universalOrderItemUtils';
import { getOrderStatusPresentation } from '../utils/crmOrderStatusUtils';
import { calculateOrderDeliverableQty, calculateOrderAcceptedQty } from '../utils/orderQuantityUtils';
import { sortByOldestFirst, sortByNewestFirst } from '../utils/pipelineDateUtils';
import { UniversalOrderSortOption, sortOrdersUniversally, UNIVERSAL_SORT_OPTIONS } from '../utils/orderSortingUtils';
import { getOrderUrgencyInfo, getOrderTimelineLabel, sortOrdersByUrgency, getCompletedOrderPerformanceInfo, getMobileCircleDaysBadge, DUE_DAYS_OPTIONS, filterOrdersByDueDays } from '../utils/urgencyUtils';
import { getCleanOrderInstructions } from '../utils/universalOrderItemUtils';
import { UrgentStamp } from '../components/dashboard/UrgentStamp';
import { 
  Factory, 
  Layers, 
  Boxes, 
  CheckCircle2, 
  Clock, 
  Search, 
  Truck, 
  Eye, 
  AlertCircle, 
  Filter,
  Check,
  X,
  FileText,
  Package,
  Wrench,
  ShieldCheck,
  ChevronRight,
  ArrowRight,
  ArrowUpDown,
  Building2,
  Phone,
  ExternalLink,
  AlertTriangle,
  Send,
  User,
  Key,
  RefreshCw,
  Printer,
  XCircle
} from 'lucide-react';
import { StaffProfileSettingsSection } from '../components/dashboard/StaffProfileSettingsSection';
import { MountingPcbTab } from '../components/dashboard/MountingPcbTab';
import { OperationalDashboardLayout, NavItem } from '../components/dashboard/OperationalDashboardLayout';
import { PipelineStageTabs, PipelineStageTabItem } from '../components/dashboard/PipelineStageTabs';
import { useHorizontalScrollRetention } from '../hooks/useHorizontalScrollRetention';
import { OrderItemMatrixTable } from '../components/dashboard/OrderItemMatrixTable';
import { MatrixScrollContainer } from '../components/common/MatrixScrollContainer';
import { ShopCardTitle } from '../components/dashboard/ShopCardTitle';
import { ProductionManagerDashboardPage } from './ProductionManagerDashboardPage';
import { StoreKeeperDashboardPage } from './StoreKeeperDashboardPage';
import { UniversalOrderSearchPage } from './UniversalOrderSearchPage';
import { OrderStagePhotosGrid } from '../components/dashboard/OrderStagePhotosGrid';
import { PrintOrderSelectorModal } from '../components/dashboard/PrintOrderSelectorModal';
import { ThermalPrintModal } from '../components/dashboard/ThermalPrintModal';
import { QrCodeScannerModal } from '../components/common/QrCodeScannerModal';
import { getNotificationCategory, getNotificationCategoryForTab, highlightNotificationTarget, useNotificationCategoryRead, useNotificationTargetListener } from '../utils/notificationNavigation';
import { isFactoryCompletedQueueOrder, isFactoryNewQueueOrder, isFactoryRunningQueueOrder } from '../utils/orderQueuePredicates';

export interface FactoryManagerDashboardPageProps {
  setCurrentView?: (view: string, slug?: string) => void;
  embeddedInAdmin?: boolean;
}

export const FactoryManagerDashboardPage: React.FC<FactoryManagerDashboardPageProps> = ({ 
  setCurrentView,
  embeddedInAdmin = false
}) => {
  const { memberUser, logout } = useCustomerAuth();

  const [activeNavTab, setActiveNavTab] = useState<string>(() => getAppNavigationSnapshotValue('hocDashboardTab', 'new_orders', ['new_orders', 'running_orders', 'production_line', 'skd_line', 'completed', 'all_orders', 'order_search', 'mounting_pcb'] as const));
  useNotificationCategoryRead('FACTORY_MANAGER', getNotificationCategoryForTab('FACTORY_MANAGER', activeNavTab));
  useNotificationTargetListener(['factory-manager'], target => {
    const category = getNotificationCategory({ ...target, role: 'FACTORY_MANAGER' });
    const stage = String(target.targetStage || '').toLowerCase();
    const division = String(target.targetDivision || '').toLowerCase();
    const tab = /complete|deliver|dispatch/.test(stage) || category === 'dispatch' ? 'completed'
      : /reject|cancel/.test(stage) ? 'all_orders'
        : category === 'production_orders' || division.includes('production') ? 'production_line'
          : category === 'factory_running' || division.includes('raw') || /run|progress|manufactur|skd/.test(stage) ? 'running_orders'
            : 'new_orders';
    setActiveNavTab(tab);
    setSearchQuery('');

    setDueDaysFilter('ALL');
    highlightNotificationTarget(target);
  });
  const [orders, setOrders] = useDashboardSnapshotState<OrderRecord[]>('factory-operations:orders', []);
  const [monthlyOrders, setMonthlyOrders] = useState<OrderRecord[] | null>(null);
  const [hasOlderOrders, setHasOlderOrders] = useState(false);
  const [olderOrdersCursor, setOlderOrdersCursor] = useState<string | null>(null);
  const [loadingOlderOrders, setLoadingOlderOrders] = useState(false);
  const [totalOrderCount, setTotalOrderCount] = useState(0);
  const [factoryOrderCounts, setFactoryOrderCounts] = useState({ total: 0, running: 0, completed: 0, cancelled: 0, rejected: 0 });
  const [dashboardStageCounts, setDashboardStageCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [ordersFetchStatus, setOrdersFetchStatus] = useState('');
  const [ordersFeedError, setOrdersFeedError] = useState('');
  const [ordersLastSuccessfulRefresh, setOrdersLastSuccessfulRefresh] = useState<string | null>(null);
  const ordersRequestSequenceRef = useRef(0);
  const [dueDaysFilter, setDueDaysFilter] = useState<string>('ALL');
  const [orderSortOption, setOrderSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');
  const [searchQuery, setSearchQuery] = useState<string>(() => getAppNavigationSnapshotValue('hocFactorySearch', ''));
  useEffect(() => { replaceAppNavigationSnapshot({ hocFactorySearch: searchQuery }); }, [searchQuery]);

  const handleDueDaysChange = (val: string) => {
    setDueDaysFilter(val);
    if (val !== 'ALL') {

    }
  };
  const [syncing, setSyncing] = useState(false);
  const [copyToast, setCopyToast] = useState<string>('');
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [incomingBanner, setIncomingBanner] = useState<string | null>(null);
  const prevNewOrderCountRef = useRef<number | null>(null);
  const hasInitializedOrdersRef = useRef(false);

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
      const isNew = !matched.factoryDivision || matched.factoryStage === 'new_order';
      const isProd = matched.factoryDivision === 'PRODUCTION_LINE' || matched.orderSource === 'PRODUCTION';
      const isSkd = matched.factoryDivision === 'RAW_MATERIAL' || matched.orderSource === 'DIRECT_SKD';
      const isComp = matched.orderStatus === 'completed' || matched.factoryStage === 'completed';

      if (isNew) {
        setActiveNavTab('new_orders');
      } else if (isProd) {
        setActiveNavTab('production_line');
        setActiveProdStage('all');
      } else if (isSkd) {
        setActiveNavTab('skd_line');
        setActiveSkdStage('all');
      } else if (isComp) {
        setActiveNavTab('completed');
      } else {
        setActiveNavTab('all_orders');
      }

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
      setCopyToast(`Order "${scannedText}" is not in your factory queue`);
      setTimeout(() => setCopyToast(''), 4000);
    }
  };

  // Active stage filter within selected pipeline (default to first active step, not 'all')
  const [activeProdStage, setActiveProdStage] = useState<string>(() => getAppNavigationSnapshotValue('hocFactoryProdStage', 'order_confirmed', ['order_confirmed', 'material_requested', 'material_issued', 'in_production', 'qc_inspection', 'packing', 'dispatch', 'completed', 'all'] as const));
  useEffect(() => { replaceAppNavigationSnapshot({ hocFactoryProdStage: activeProdStage }); }, [activeProdStage]);
  const [activeSkdStage, setActiveSkdStage] = useState<string>(() => getAppNavigationSnapshotValue('hocFactorySkdStage', 'material_skd', ['material_skd', 'store_issue', 'packing', 'dispatch', 'completed', 'all'] as const));
  useEffect(() => { replaceAppNavigationSnapshot({ hocFactorySkdStage: activeSkdStage }); }, [activeSkdStage]);
  const [runningFloorFilter, setRunningFloorFilter] = useState<'ALL' | 'PRODUCTION_LINE' | 'RAW_MATERIAL'>('ALL');
  const {
    scrollRef: productionStageTabsRef,
    rememberScroll: rememberProductionStageScroll,
    preserveScrollOnChange: preserveProductionStageScroll
  } = useHorizontalScrollRetention<HTMLDivElement>('factory-manager-production-substages', activeProdStage);
  const {
    scrollRef: skdStageTabsRef,
    rememberScroll: rememberSkdStageScroll,
    preserveScrollOnChange: preserveSkdStageScroll
  } = useHorizontalScrollRetention<HTMLDivElement>('factory-manager-skd-substages', activeSkdStage);

  // Routing Modal for New Orders ([PRODUCTION LINE] vs [RAW MATERIAL/SKD LINE])
  const [routingOrder, setRoutingOrder] = useState<OrderRecord | null>(null);
  const [selectedDivision, setSelectedDivision] = useState<'PRODUCTION_LINE' | 'RAW_MATERIAL' | 'MIXED'>('PRODUCTION_LINE');
  const [mixedLineAssignments, setMixedLineAssignments] = useState<Record<string, 'PRODUCTION_LINE' | 'RAW_MATERIAL'>>({});
  const [mixedProductionMemberId, setMixedProductionMemberId] = useState('');
  const [mixedStoreMemberId, setMixedStoreMemberId] = useState('');
  useEffect(() => {
    if (!routingOrder) return;
    setMixedLineAssignments(Object.fromEntries((routingOrder.items || []).map((item, index) => [
      String(item.id || `line-${index}`), item.workflowDivision || ''
    ]).filter((entry): entry is [string, 'PRODUCTION_LINE' | 'RAW_MATERIAL'] => Boolean(entry[1]))));
    setMixedProductionMemberId('');
    setMixedStoreMemberId('');
  }, [routingOrder?.id]);
  const [selectedRoutingMemberId, setSelectedRoutingMemberId] = useState('');
  const [routingNotes, setRoutingNotes] = useState('');
  const [routingSubmitting, setRoutingSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [assignableMembers, setAssignableMembers] = useDashboardSnapshotState<Array<{id: string; name: string; role: string}>>('factory-manager:assignable-members', []);
  const [assigningResponsible, setAssigningResponsible] = useState(false);

  const getStaffHeader = () => ({
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + (localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_admin_token') || '')
  });

  const changeResponsible = async (order: OrderRecord, memberId: string) => {
    setAssigningResponsible(true);
    try {
      const res = await fetchOrderWrite('/api/orders/' + order.id + '/assign-responsible', {
        method: 'POST', headers: getStaffHeader(), body: JSON.stringify({ memberId })
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Unable to assign staff');
      setInspectingOrder(body.order);
      await fetchOrders();
    } catch (error: any) { alert(error.message || 'Assignment failed'); }
    finally { setAssigningResponsible(false); }
  };

  const getAuthHeaders = () => {
    if (typeof window === 'undefined') return {};
    const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_rep_token') || sessionStorage.getItem('hoc_member_token') || '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  useEffect(() => {
    const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_admin_token');
    if (!token) return;
    fetchOrderWrite('/api/orders/assignable-members', { headers: { Authorization: 'Bearer ' + token } })
      .then(response => response.ok ? response.json() : [])
      .then(rows => setAssignableMembers(Array.isArray(rows) ? rows : []))
      .catch(() => setAssignableMembers([]));
  }, []);


  // Cancellation State (Requires Admin Approval)
  const [cancellingOrder, setCancellingOrder] = useState<OrderRecord | null>(null);
  const [cancellationReason, setCancellationReason] = useState<string>('');
  const [submittingCancellation, setSubmittingCancellation] = useState<boolean>(false);

  // Thermal Packing Slip Print States (4-Inch Thermal Printer Engine)
  const [isPrintSelectorOpen, setIsPrintSelectorOpen] = useState(false);
  const [directPrintOrder, setDirectPrintOrder] = useState<OrderRecord | null>(null);
  const [directPrintRoute, setDirectPrintRoute] = useState<'SKD' | 'FINISH' | undefined>(undefined);

  const handleConfirmCancellationRequest = async () => {
    if (!cancellingOrder) return;
    if (!cancellationReason.trim()) {
      alert('Please enter a valid explanation/reason for cancellation.');
      return;
    }
    setSubmittingCancellation(true);
    try {
      const res = await fetchOrderWrite(`/api/orders/${cancellingOrder.id}/request-approval`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'CANCEL',
          reason: cancellationReason.trim(),
          requestedBy: memberUser?.name || 'Kishore Patel (Factory Head)',
          requestedByRole: 'FACTORY_MANAGER'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit cancellation request');
      alert(`Order cancellation request submitted for Admin Approval! It will now appear in Admin Panel > Order Approval and Request.`);
      setCancellingOrder(null);
      setCancellationReason('');
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Error submitting cancellation');
    } finally {
      setSubmittingCancellation(false);
    }
  };

  // Selected Order Detail Inspection Modal
  const [inspectingOrder, setInspectingOrder] = useState<OrderRecord | null>(null);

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
      // pendingFirst returns every non-terminal actionable order before paging terminal history.
      // That already includes the running factory queue, so a second factoryBucket=running
      // request only repeats the same full server scan and adds load without adding records.
      const res = await fetchOrderWrite(`/api/orders?window=initial&limit=20&pendingFirst=1&orderMonth=${currentReportMonth()}`, {
        headers: getAuthHeaders(),
        credentials: 'same-origin'
      });
      if (requestSequence !== ordersRequestSequenceRef.current) return;
      if (!res.ok) {
        setOrdersFetchStatus(`HTTP ${res.status} — Factory order request failed.`);
        setOrdersFeedError(`Factory orders could not be read (HTTP ${res.status}). Retry the request.`);
      } else {
        const payload = await res.json();
        const list: OrderRecord[] = Array.isArray(payload) ? payload : payload.orders || [];
        setOrdersFetchStatus(`HTTP ${res.status}; ${list.length} records returned; ${Number(payload.totalMatches ?? list.length)} total matches.`);
        setOrdersFeedError('');
        setOrdersLastSuccessfulRefresh(new Date().toISOString());
        setHasOlderOrders(Boolean(payload.hasMore));
        setOlderOrdersCursor(payload.nextCursor || null);
        setTotalOrderCount(Number(payload.totalMatches ?? list.length));
        if (payload.factoryOrderCounts) setFactoryOrderCounts(payload.factoryOrderCounts);
        if (payload.dashboardStageCounts) setDashboardStageCounts(payload.dashboardStageCounts);
        const newCount = list.filter(o => !o.factoryDivision || o.factoryStage === 'new_order').length;
        if (hasInitializedOrdersRef.current && prevNewOrderCountRef.current !== null && newCount > prevNewOrderCountRef.current) {
          playIncomingChime();
          setIncomingBanner('📦 New Incoming Factory Order Received!');
          setTimeout(() => setIncomingBanner(null), 6000);
        }
        prevNewOrderCountRef.current = newCount;
        hasInitializedOrdersRef.current = true;
        setOrders(prev => {
          if (JSON.stringify(prev) === JSON.stringify(list)) return prev;
          return list;
        });
      }
    } catch (e) {
      setOrdersFetchStatus('Network error while loading Factory orders.');
      if (requestSequence === ordersRequestSequenceRef.current) setOrdersFeedError('Factory orders could not be read because the network request failed. Retry the request.');
      console.warn('Error fetching factory orders:', e);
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
    fetchOrders();
    const stopRefreshListener = onAppDataRefresh(() => { void fetchOrders(true); });
    const stopOrderRefresh = registerBackgroundRefresh(() => fetchOrders(true), 30000);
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

  // Keep list membership aligned with the server's dashboardStageCounts predicates.
  const newOrders = allOrdersForQueues.filter(o =>
    !isOrderCancelled(o) && isFactoryNewQueueOrder(o)
  );

  const productionLineOrders = allOrdersForQueues.filter(o => 
    !isOrderCancelled(o) && (o.factoryDivision === 'PRODUCTION_LINE' || o.orderSource === 'PRODUCTION' || Boolean(o.mixedPartStatuses?.B))
  );

  const skdLineOrders = allOrdersForQueues.filter(o => 
    !isOrderCancelled(o) && (o.factoryDivision === 'RAW_MATERIAL' || o.orderSource === 'DIRECT_SKD' || Boolean(o.mixedPartStatuses?.A))
  );

  const allFactoryMonthOrders = filterOrdersByDueDays(
    monthlyOrders ?? orders.filter(order => getYearMonth(order) === currentReportMonth()),
    dueDaysFilter
  );
  const completedOrders = allFactoryMonthOrders.filter(order =>
    classifyFactoryOrderTab(order) !== 'running' || isFactoryCompletedQueueOrder(order)
  );

  // Running orders use the same division fallbacks and normalized stage/status fields as the server.
  const runningOrders = allOrdersForQueues.filter(o =>
    !isOrderCancelled(o) && isFactoryRunningQueueOrder(o)
  );

  // Production Line Stages (all at the end)
  const prodStages: PipelineStageTabItem[] = [
    { id: 'order_confirmed', label: '1. Accepted', count: dashboardStageCounts['factory_production_stage:order_confirmed'] ?? productionLineOrders.filter(o => (o.mixedPartStatuses?.B?.factoryStage || o.factoryStage) === 'order_confirmed').length },
    { id: 'material_requested', label: '2. Ready Stock Check', count: dashboardStageCounts['factory_production_stage:material_requested'] ?? productionLineOrders.filter(o => (o.mixedPartStatuses?.B?.factoryStage || o.factoryStage) === 'material_requested').length },
    { id: 'material_issued', label: '3. Material Issued', count: dashboardStageCounts['factory_production_stage:material_issued'] ?? productionLineOrders.filter(o => (o.mixedPartStatuses?.B?.factoryStage || o.factoryStage) === 'material_issued').length },
    { id: 'in_production', label: '4. In Production', count: dashboardStageCounts['factory_production_stage:in_production'] ?? productionLineOrders.filter(o => (o.mixedPartStatuses?.B?.factoryStage || o.factoryStage) === 'in_production').length },
    { id: 'qc_inspection', label: '5. QC Check', count: dashboardStageCounts['factory_production_stage:qc_inspection'] ?? productionLineOrders.filter(o => (o.mixedPartStatuses?.B?.factoryStage || o.factoryStage) === 'qc_inspection').length },
    { id: 'packing', label: '6. Packing', count: dashboardStageCounts['factory_production_stage:packing'] ?? productionLineOrders.filter(o => (o.mixedPartStatuses?.B?.factoryStage || o.factoryStage) === 'packing').length },
    { id: 'dispatch', label: '7. Delivery / Dispatch', count: dashboardStageCounts['factory_production_stage:dispatch'] ?? productionLineOrders.filter(o => (o.mixedPartStatuses?.B?.factoryStage || o.factoryStage) === 'dispatch' && !(o as any).dispatchSubmittedAt).length },
    { id: 'completed', label: '8. Completed / Dispatched', count: dashboardStageCounts['factory_production_stage:completed'] ?? productionLineOrders.filter(isFactoryCompletedQueueOrder).length },
    { id: 'all', label: 'All Orders', count: dashboardStageCounts.factory_production_total ?? productionLineOrders.length }
  ];

  // SKD Line Stages (all at the end)
  const skdStages: PipelineStageTabItem[] = [
    { id: 'material_skd', label: '1. Accepted', count: dashboardStageCounts['factory_skd_stage:material_skd'] ?? skdLineOrders.filter(o => (o.mixedPartStatuses?.A?.factoryStage || o.factoryStage) === 'material_skd').length },
    { id: 'store_issue', label: '2. Material Issue', count: dashboardStageCounts.factory_skd_store_issue ?? skdLineOrders.filter(o => o.materialStatus === 'PENDING' || o.factoryStage === 'material_skd').length },
    { id: 'packing', label: '3. Packing', count: dashboardStageCounts['factory_skd_stage:packing'] ?? skdLineOrders.filter(o => (o.mixedPartStatuses?.A?.factoryStage || o.factoryStage) === 'packing').length },
    { id: 'dispatch', label: '4. Delivery / Dispatch', count: dashboardStageCounts['factory_skd_stage:dispatch'] ?? skdLineOrders.filter(o => (o.mixedPartStatuses?.A?.factoryStage || o.factoryStage) === 'dispatch' && !(o as any).dispatchSubmittedAt).length },
    { id: 'completed', label: '5. Completed / Dispatched', count: dashboardStageCounts['factory_skd_stage:completed'] ?? skdLineOrders.filter(isFactoryCompletedQueueOrder).length },
    { id: 'all', label: 'All SKD', count: dashboardStageCounts.factory_skd_total ?? skdLineOrders.length }
  ];

  const navItems: NavItem[] = [
    { id: 'order_search', label: 'Universal Order Search', icon: Search },
    { id: 'new_orders', label: '1. New Incoming Orders', icon: Clock, badge: (dashboardStageCounts.factory_new ?? newOrders.length) > 0 ? (dashboardStageCounts.factory_new ?? newOrders.length) : undefined },
    { id: 'running_orders', label: '2. Running Orders', icon: RefreshCw, badge: (dashboardStageCounts.factory_running ?? runningOrders.length) > 0 ? (dashboardStageCounts.factory_running ?? runningOrders.length) : undefined },
    { id: 'production_line', label: '3. Production Line', icon: Factory, badge: dashboardStageCounts.factory_production_total ?? productionLineOrders.length },
    { id: 'skd_line', label: '4. SKD Pipeline', icon: Boxes, badge: dashboardStageCounts.factory_skd_total ?? skdLineOrders.length },
    { id: 'completed', label: '5. Completed / Cancelled', icon: CheckCircle2, badge: completedOrders.length },
    { id: 'all_orders', label: '6. All Factory Orders', icon: Layers, badge: allFactoryMonthOrders.length },
    { id: 'mounting_pcb', label: 'Mounting PCB Records', icon: Layers }
  ];

  // Execute Division Routing
  const handleConfirmRouting = async () => {
    if (!routingOrder) return;
    if (selectedDivision === 'MIXED') {
      const activeItems = (routingOrder.items || []).filter(item => !item.isRejected && item.status !== 'rejected' && !item.rejected);
      const productionItems = activeItems.filter((item, index) => mixedLineAssignments[String(item.id || `line-${index}`)] === 'PRODUCTION_LINE');
      const skdItems = activeItems.filter((item, index) => mixedLineAssignments[String(item.id || `line-${index}`)] === 'RAW_MATERIAL');
      const productionMember = assignableMembers.find(member => member.id === mixedProductionMemberId && member.role === 'PRODUCTION_TEAM');
      const storeMember = assignableMembers.find(member => member.id === mixedStoreMemberId && member.role === 'STORE_KEEPER_WAREHOUSE');
      if (!productionItems.length || !skdItems.length) {
        setFeedbackMsg('Assign at least one active item to each line before routing a Mixed order.');
        return;
      }
      if (!productionMember || !storeMember) {
        setFeedbackMsg('Select an active Production Line Manager and Store Keeper for the two parts.');
        return;
      }
    }
    const eligibleRoutingMembers = assignableMembers.filter(member => member.role === (selectedDivision === 'RAW_MATERIAL' ? 'STORE_KEEPER_WAREHOUSE' : 'PRODUCTION_TEAM'));
    if (selectedDivision !== 'MIXED' && !eligibleRoutingMembers.some(member => member.id === selectedRoutingMemberId)) {
      setFeedbackMsg('Select an active operator for the chosen division before routing.');
      return;
    }
    if (isOrderCancelled(routingOrder)) {
      setRoutingOrder(null);
      setFeedbackMsg('This order is cancelled and cannot be routed.');
      return;
    }
    setRoutingSubmitting(true);
    setFeedbackMsg('');

    try {
      const res = await fetchOrderWrite(`/api/orders/${routingOrder.id}/route-division`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: Number((routingOrder as any).version) || 1,
          division: selectedDivision,
          memberId: selectedRoutingMemberId,
          ...(selectedDivision === 'MIXED' ? {
            lineAssignments: (routingOrder.items || []).map((item, index) => ({
              itemId: String(item.id || `line-${index}`),
              division: mixedLineAssignments[String(item.id || `line-${index}`)]
            })),
            productionMemberId: mixedProductionMemberId,
            storeMemberId: mixedStoreMemberId
          } : {}),
          notes: routingNotes,
          updatedBy: memberUser?.name || 'Kishore Patel (Factory Head)'
        })
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.order) {
          setOrders(current => current.map(order => mergeServerOrderAfterVersionConflict(order, data.order) || order));
          setRoutingOrder(current => mergeServerOrderAfterVersionConflict(current, data.order));
        }
        throw new Error(data.error || 'Failed to route order');
      }
      if (data.order?.version !== undefined) setOrders(prev => prev.map(o => o.id === routingOrder.id ? { ...o, version: Number(data.order.version) || 1 } : o));

      const targetDept = selectedDivision === 'MIXED' ? 'Mixed Line (Part A · SKD + Part B · Production)' : selectedDivision === 'PRODUCTION_LINE' ? 'Production Line' : 'Store Keeper (SKD Line)';
      const toastText = `Order #${routingOrder.masterOrderId || routingOrder.id} successfully diverted to ${targetDept}!`;
      setCopyToast(toastText);
      setTimeout(() => setCopyToast(''), 5000);
      setRoutingOrder(null);
      await fetchOrders();
      // Remain on current tab without auto-navigating away
    } catch (err: any) {
      alert(err.message || 'Error routing order');
    } finally {
      setRoutingSubmitting(false);
    }
  };

  // Determine which orders list to show based on active nav tab and stage filter
  let displayedOrders: OrderRecord[] = [];
  if (activeNavTab === 'new_orders') {
    displayedOrders = newOrders;
  } else if (activeNavTab === 'running_orders') {
    displayedOrders = runningOrders.filter(o => {
      if (runningFloorFilter === 'ALL') return true;
      if (runningFloorFilter === 'PRODUCTION_LINE') return o.factoryDivision === 'PRODUCTION_LINE' || o.orderSource === 'PRODUCTION' || Boolean(o.mixedPartStatuses?.B);
      if (runningFloorFilter === 'RAW_MATERIAL') return o.factoryDivision === 'RAW_MATERIAL' || o.orderSource === 'DIRECT_SKD' || Boolean(o.mixedPartStatuses?.A);
      return true;
    });
  } else if (activeNavTab === 'production_line') {
    displayedOrders = activeProdStage === 'all' 
      ? productionLineOrders 
      : productionLineOrders.filter(o => (o.mixedPartStatuses?.B?.factoryStage || o.factoryStage) === activeProdStage);
  } else if (activeNavTab === 'skd_line') {
    displayedOrders = activeSkdStage === 'all'
      ? skdLineOrders
      : skdLineOrders.filter(o => (o.mixedPartStatuses?.A?.factoryStage || o.factoryStage) === activeSkdStage);
  } else if (activeNavTab === 'completed') {
    displayedOrders = completedOrders;
  } else if (activeNavTab === 'all_orders') {
    displayedOrders = allFactoryMonthOrders;
  }

  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    const includesQuery = (value: unknown) => String(value ?? '').toLowerCase().includes(q);
    displayedOrders = displayedOrders.filter(o =>
      includesQuery(o.masterOrderId || o.id) ||
      includesQuery(o.customerShopName) ||
      includesQuery(o.customerName) ||
      includesQuery(o.customerCity) ||
      (o.items || []).some(i => includesQuery(i?.modelNumber) || includesQuery(i?.productName) || includesQuery(i?.description))
    );
  }

  displayedOrders = sortOrdersUniversally(displayedOrders, orderSortOption);

  const activeQueueCount =
    activeNavTab === 'new_orders' ? (dashboardStageCounts.factory_new ?? newOrders.length) :
    activeNavTab === 'running_orders' ? (dashboardStageCounts.factory_running ?? runningOrders.length) :
    activeNavTab === 'production_line' ? (activeProdStage === 'all'
      ? (dashboardStageCounts.factory_production_total ?? productionLineOrders.length)
      : (dashboardStageCounts[`factory_production_stage:${activeProdStage}`] ?? prodStages.find(stage => stage.id === activeProdStage)?.count ?? 0)) :
    activeNavTab === 'skd_line' ? (activeSkdStage === 'all'
      ? (dashboardStageCounts.factory_skd_total ?? skdLineOrders.length)
      : (dashboardStageCounts[`factory_skd_stage:${activeSkdStage}`] ?? skdStages.find(stage => stage.id === activeSkdStage)?.count ?? 0)) :
    activeNavTab === 'completed' ? (completedOrders.length) : 0;
  useEnsureQueueRows({
    queueKey: `factory:${activeNavTab}:${activeProdStage}:${activeSkdStage}`,
    expectedCount: activeQueueCount,
    visibleCount: displayedOrders.length,
    hasMore: hasOlderOrders,
    loadingMore: loadingOlderOrders,
    searchActive: Boolean(searchQuery.trim()) || dueDaysFilter !== 'ALL',
    loadMore: loadOlderOrders
  });

  return (
    <OperationalDashboardLayout
      departmentTitle="Factory Operations"
      departmentCode="HOC-FM-101"
      userName={memberUser?.name || 'Factory Manager'}
      userEmployeeId={memberUser?.memberId || ''}
      userMobile={memberUser?.mobile || ''}
      navItems={navItems}
      activeNavTab={activeNavTab}
      onSelectNavTab={(tab) => setActiveNavTab(tab)}
      onSyncData={handleSyncData}
      onLogout={logout}
      syncing={syncing}
      embeddedInAdmin={embeddedInAdmin}
      onScanClick={() => setIsScannerOpen(true)}
    >
      {incomingBanner && (
        <div className="mb-4 bg-amber-500 text-white font-bold px-4 py-3 rounded-xl shadow-lg flex items-center justify-between animate-bounce">
          <span>{incomingBanner}</span>
          <button onClick={() => setIncomingBanner(null)} className="text-white bg-amber-600 px-2 py-1 rounded-lg text-sm">Dismiss</button>
        </div>
      )}
      {activeNavTab === 'mounting_pcb' ? (
        <MountingPcbTab hideJobWorkPaymentTracking />
      ) : activeNavTab === 'order_search' ? (
        <UniversalOrderSearchPage
          setCurrentView={setCurrentView}
          onBack={() => setActiveNavTab('new_orders')}
          staffRole="FACTORY_MANAGER"
          staffName={memberUser?.name || 'Kishore Patel (Factory Head)'}
        />
      ) : activeNavTab === 'profile_settings' ? (
        <div className="p-2 sm:p-4 md:p-6">
          <StaffProfileSettingsSection roleName="Factory Head Manager" />
        </div>
      ) : activeNavTab === 'production_line' ? (
        <ProductionManagerDashboardPage embeddedInAdmin={true} setCurrentView={setCurrentView} />
      ) : activeNavTab === 'skd_line' ? (
        <StoreKeeperDashboardPage embeddedInAdmin={true} setCurrentView={setCurrentView} />
      ) : (
        /* Main Content Card (Optimized for 1-2mm mobile screen margins) */
        <div data-theme-surface-level="2" className="bg-white p-1.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-xs space-y-3 sm:space-y-4">
        {/* Top Factory Operations Pipeline Navigation Bar with Live Data Sync */}
        <PipelineStageTabs
          title="Factory Operations Pipeline"
          totalCount={monthlyOrders ? allOrdersForQueues.length : totalOrderCount}
          stages={[
            { id: 'new_orders', label: '1. New Incoming Orders', count: newOrders.length },
            { id: 'running_orders', label: '2. Running Orders', count: runningOrders.length },
            { id: 'completed', label: '3. Completed Deliveries', count: completedOrders.length },
            { id: 'all_orders', label: '4. All Factory Orders', count: allFactoryMonthOrders.length }
          ]}
          activeStageId={activeNavTab}
          onSelectStage={(s) => setActiveNavTab(s)}
          onSyncData={handleSyncData}
          headerExtra={!['mounting_pcb', 'order_search', 'profile_settings', 'production_line', 'skd_line'].includes(activeNavTab) ? <MonthlyOrderReport scope="factory" onMonthOrdersChange={setMonthlyOrders} refreshKey={orders} /> : undefined}
          syncing={syncing}
        />

        {/* Floor Filter Pills for Running Orders */}
        {activeNavTab === 'running_orders' && (
          <div data-theme-surface-level="3" className="p-2.5 sm:p-3 rounded-xl border space-y-2">
            <div className="flex items-center justify-between px-1 flex-wrap gap-2">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wide flex items-center gap-1.5">
                <RefreshCw className="w-4 h-4 text-[var(--theme-accent)] animate-spin-slow" />
                Active Running Orders Across Factory Floors
              </span>
              <span className="text-xs text-[var(--theme-muted)] font-semibold">
                Total Active: <strong className="font-mono">{runningOrders.length}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none" role="tablist" aria-label="Factory floor filters">
              <button
                type="button"
                role="tab"
                data-theme-stage-tab="true"
                aria-selected={runningFloorFilter === 'ALL'}
                aria-pressed={runningFloorFilter === 'ALL'}
                onClick={() => setRunningFloorFilter('ALL')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all border"
              >
                All Floors ({runningOrders.length})
              </button>
              <button
                type="button"
                role="tab"
                data-theme-stage-tab="true"
                aria-selected={runningFloorFilter === 'PRODUCTION_LINE'}
                aria-pressed={runningFloorFilter === 'PRODUCTION_LINE'}
                onClick={() => setRunningFloorFilter('PRODUCTION_LINE')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all border flex items-center gap-1.5"
              >
                <Factory className="w-3.5 h-3.5" />
                Production Line ({runningOrders.filter(o => o.factoryDivision === 'PRODUCTION_LINE' || o.orderSource === 'PRODUCTION' || Boolean(o.mixedPartStatuses?.B)).length})
              </button>
              <button
                type="button"
                role="tab"
                data-theme-stage-tab="true"
                aria-selected={runningFloorFilter === 'RAW_MATERIAL'}
                aria-pressed={runningFloorFilter === 'RAW_MATERIAL'}
                onClick={() => setRunningFloorFilter('RAW_MATERIAL')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all border flex items-center gap-1.5"
              >
                <Boxes className="w-3.5 h-3.5" />
                Raw Material Line ({runningOrders.filter(o => o.factoryDivision === 'RAW_MATERIAL' || o.orderSource === 'DIRECT_SKD' || Boolean(o.mixedPartStatuses?.A)).length})
              </button>
            </div>
          </div>
        )}

        {/* Sub-stage tabs for Production Line */}
        {activeNavTab === 'production_line' && (
          <div data-theme-surface-level="3" className="p-2.5 sm:p-3 rounded-xl border space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wide">
                Production Line Assembly Stages
              </span>
              <span className="text-[10px] text-[var(--theme-muted)] font-semibold">
                {productionLineOrders.length} in Assembly
              </span>
            </div>
            <div
              ref={productionStageTabsRef}
              onScroll={rememberProductionStageScroll}
              role="tablist"
              aria-label="Production Line assembly stages"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
            >
              {prodStages.map(s => {
                const isActive = activeProdStage === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    data-theme-stage-tab="true"
                    aria-selected={isActive}
                    aria-pressed={isActive}
                    onClick={() => preserveProductionStageScroll(() => setActiveProdStage(s.id))}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap cursor-pointer transition-all border ${
                      isActive ? 'font-bold shadow-xs' : 'font-semibold'
                    }`}
                  >
                    <span>{s.label}</span>
                    <span className={`pipeline-stage-tab-count pipeline-stage-substage-count ${isActive ? 'pipeline-stage-substage-count-active' : ''} px-1.5 py-0.2 rounded-full text-[10px] font-bold`}>
                      {s.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Sub-stage tabs for SKD Line */}
        {activeNavTab === 'skd_line' && (
          <div data-theme-surface-level="3" className="p-2.5 sm:p-3 rounded-xl border space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wide">
                Raw Material & SKD Stages
              </span>
              <span className="text-[10px] text-[var(--theme-muted)] font-semibold">
                {skdLineOrders.length} in Store/SKD
              </span>
            </div>
            <div
              ref={skdStageTabsRef}
              onScroll={rememberSkdStageScroll}
              role="tablist"
              aria-label="Raw Material and SKD stages"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
            >
              {skdStages.map(s => {
                const isActive = activeSkdStage === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    data-theme-stage-tab="true"
                    aria-selected={isActive}
                    aria-pressed={isActive}
                    onClick={() => preserveSkdStageScroll(() => setActiveSkdStage(s.id))}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap cursor-pointer transition-all border ${
                      isActive ? 'font-bold shadow-xs' : 'font-semibold'
                    }`}
                  >
                    <span>{s.label}</span>
                    <span className={`pipeline-stage-tab-count pipeline-stage-substage-count ${isActive ? 'pipeline-stage-substage-count-active' : ''} px-1.5 py-0.2 rounded-full text-[10px] font-bold`}>
                      {s.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeNavTab === 'new_orders' && (
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                New Incoming Orders (Pending Route)
              </h3>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              Total: <strong className="text-slate-900 font-mono">{newOrders.length}</strong> New
            </span>
          </div>
        )}

        {activeNavTab === 'completed' && (
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
            <h3 className="text-lg font-bold text-slate-900 tracking-tight">
              Completed / Cancelled Orders & Archive
            </h3>
            <span className="text-xs font-semibold text-slate-500">
              Total: <strong className="text-slate-900 font-mono">{completedOrders.length}</strong> Finished
            </span>
          </div>
        )}

        {activeNavTab === 'all_orders' && (
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
            <h3 className="text-lg font-bold text-slate-900 tracking-tight">
              All Factory Operations Orders
            </h3>
            <span className="text-xs font-semibold text-slate-500">
              Total: <strong className="text-slate-900 font-mono">{allOrdersForQueues.length}</strong> Master Orders
            </span>
          </div>
        )}

        {/* Search & Filter Toolbar */}
        <div className="crm-scroll-row flex flex-row items-center gap-2 overflow-x-auto flex-nowrap pt-1 py-0.5">
          <div className="relative flex-1 min-w-[165px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Master Order #, Client, City, or Product Model..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-amber-400 focus:outline-hidden transition-all"
            />
          </div>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl cursor-pointer shrink-0"
            >
              Clear
            </button>
          )}

          {/* Due Days & Order Sorting */}
          <div data-operational-order-filter-row className="flex items-center gap-2 shrink-0">
            <div data-theme-due-days-filter="true" className="flex items-center gap-1.5 min-w-0 w-[145px] sm:w-auto bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-3xs shrink-0">
              <span className="text-xs font-bold text-slate-500 whitespace-nowrap hidden md:inline">Due Days:</span>
              <select
                value={dueDaysFilter}
                onChange={(e) => handleDueDaysChange(e.target.value)}
                className="w-full sm:w-auto bg-transparent text-slate-800 text-xs font-semibold outline-none cursor-pointer focus:text-amber-600 truncate"
              >
                {DUE_DAYS_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>{/* Universal Sort Selector */}
            <div className="flex items-center gap-1.5 min-w-0 w-[135px] sm:w-auto bg-amber-500/10 border border-amber-500/30 rounded-xl px-2.5 py-1.5 shadow-3xs shrink-0">
              <ArrowUpDown className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="text-[11px] font-black text-amber-900 whitespace-nowrap hidden sm:inline">Sort:</span>
              <select
                value={orderSortOption}
                onChange={(e) => setOrderSortOption(e.target.value as UniversalOrderSortOption)}
                className="w-full sm:w-auto bg-transparent text-slate-900 text-xs font-bold outline-none cursor-pointer focus:text-amber-700 truncate"
                title="Universal order sorting — Newest First by default"
              >
                {UNIVERSAL_SORT_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Top Bar: Print Packing Slip Button */}
          <button
            type="button"
            onClick={() => setIsPrintSelectorOpen(true)}
            data-theme-button="primary" className="px-4 py-2 text-xs font-black rounded-xl border flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-98 transition-all shrink-0"
            title="Open running jobs to print packing slip"
          >
            <Printer className="w-4 h-4" />
            <span>Print Packing Slip</span>
          </button>
        </div>

        {/* Orders List / Empty State */}
        {ordersFeedError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
            <div><p className="font-bold">{ordersFeedError}</p><p className="mt-1 text-xs">{ordersLastSuccessfulRefresh ? `Last successful refresh: ${new Date(ordersLastSuccessfulRefresh).toLocaleString('en-IN')}` : 'No successful refresh is available yet.'}</p></div>
            <button type="button" onClick={() => { void fetchOrders(false); }} className="rounded-lg border border-red-400 bg-white px-3 py-2 text-xs font-bold text-red-800">Retry</button>
          </div>
        ) : displayedOrders.length === 0 ? (
          <div data-theme-surface-level="2" className="border-2 border-dashed border-slate-200 rounded-2xl p-10 text-center space-y-2 bg-slate-50/50">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
              <Package className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-700">No orders found in this view</p>
            <p className="text-xs text-slate-400">
              {activeNavTab === 'new_orders'
                ? 'All incoming sales orders have been routed to their respective factory lines.'
                : 'Orders will appear here as they advance through factory operations.'}
            </p>
            {ordersFetchStatus && (
              <p role="status" className="text-xs font-medium text-slate-500">
                {ordersFetchStatus} Loaded {orders.length}; visible in this tab {displayedOrders.length}.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            {displayedOrders.map((order, orderIndex) => {
              const masterId = order.id;
              const isNew = !order.factoryDivision || activeNavTab === 'new_orders';
              const uInfo = getOrderUrgencyInfo(order);
              const perfInfo = getCompletedOrderPerformanceInfo(order);
              const isOrderCompleted = perfInfo.isCompleted;

              return (
                <div
                  key={order.id}
                  id={`order-card-${order.id}`}
                  data-order-id={order.masterOrderId || order.id} data-theme-order-card="true" {...getOrderCardStateAttributes(order)}
                  className={`${getAlternatingOrderCardClass(orderIndex)} rounded-xl sm:rounded-2xl p-2 sm:p-3 hover:border-amber-400 hover:shadow-xs transition-all space-y-2 relative overflow-hidden`}
                >
                  {/* Urgent Overlapping Stamp for active running orders */}
                  {!isOrderCompleted && (
                    <span className="hidden sm:contents"><UrgentStamp isEmergency={uInfo.isEmergency} isTodayUrgent={uInfo.isTodayUrgent} remainingDays={uInfo.remainingDays} /></span>
                  )}

                  {/* Big CANCELED stamp watermark if order is cancelled */}
                  {isOrderCancelled(order) && (
                    <div data-cancelled-stamp="true" className="absolute top-6 right-6 z-20 pointer-events-none select-none rotate-[-12deg] border-4 border-rose-600/95 bg-rose-50/95 text-rose-700 px-5 py-2 rounded-xl shadow-xl font-black font-mono tracking-widest text-lg sm:text-2xl uppercase">
                      ❌ CANCELLED ORDER
                    </div>
                  )}

                  {/* Pending Cancellation Warning Banner */}
                  {order.approvalPendingStatus === 'PENDING_CANCELLATION' && (
                    <div className="bg-amber-50 border border-amber-300 p-2 sm:p-2.5 rounded-xl text-xs flex items-center gap-2 text-amber-900 font-bold mb-1.5">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 animate-spin" />
                      <span>⏳ Cancellation Request Pending Admin Approval: "{order.cancellationReason || (order.pendingApproval as any)?.reason}"</span>
                    </div>
                  )}

                  {/* Single Unified Header: Shop Title + Metadata / Status */}
                  <div className="pb-1.5 border-b border-slate-100 space-y-1">
                    {((order as any).quantityRevisionParts || []).map((part: any) =>
                      <OrderQuantityRevisionPanel key={part.id} order={part} audience="factory" onChanged={() => { void fetchOrders(true); }} />)}
                    <OrderQuantityRevisionPanel order={order} audience="factory" onChanged={() => { void fetchOrders(true); }} />
                  {/* Primary Card Title: Shop Logo + Big Shop Name */}
                    <div className="">
                      <ShopCardTitle
                        shopName={order.customerShopName || order.shopName}
                        shopLogoUrl={order.shopLogoUrl || (order as any).customerPhotoUrl}
                        city={order.city || order.customerCity}
                      />
                    </div>

                    {/* Order ID & Status Bar (Mobile + Desktop Responsive) */}
                    {/* Mobile View */}
                    <div className={`sm:hidden flex items-center gap-x-2 gap-y-1 w-full pt-0.5 ${!isOrderCompleted && (uInfo.isEmergency || uInfo.isTodayUrgent || (uInfo.remainingDays ?? 4) <= 1) ? 'flex-wrap justify-start' : 'justify-between'}`}>
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const oid = String(masterId);
                            navigator.clipboard.writeText(oid);
                            setCopyToast(`Order ID #${oid} copied!`);
                            setTimeout(() => setCopyToast(''), 2000);
                          }}
                          title="Tap to copy Order ID"
                          className={`font-mono font-black text-xs text-amber-800 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 px-2 py-0.5 rounded-md border border-amber-300 shrink-0 cursor-pointer transition-colors ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}
                        >
                          #{masterId}
                        </button>
                        <span className="hidden sm:contents"><OrderRouteBadge order={order} /></span>
                        {(order as any).mixedPartCode && <span className="rounded-full border border-rose-700 bg-rose-600 px-2 py-0.5 text-[9px] font-black text-white">PART {(order as any).mixedPartCode}</span>}
                        {(() => {
                          const mobileBadge = getMobileCircleDaysBadge(order);
                          return (
                            <span title={getOrderTimelineLabel(order)} data-order-timeline-badge data-theme-foreground="fixed" className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-tight shrink-0 shadow-2xs ${mobileBadge.badgeColorClass}`}>
                              {mobileBadge.label}
                            </span>
                          );
                        })()}
                      </div>
                      <div className={`font-mono text-[10px] text-slate-500 shrink-0 leading-tight ${!isOrderCompleted && (uInfo.isEmergency || uInfo.isTodayUrgent || (uInfo.remainingDays ?? 4) <= 1) ? 'flex items-center gap-1.5 text-left' : 'text-right'}`}>
                        <span className="font-bold text-slate-700 block">{order.date}</span>
                        <span className="text-[9px] text-slate-400 block">{order.time}</span>
                      </div>
                    </div>

                    {/* Desktop View */}
                    <div className="hidden sm:flex sm:items-center gap-3 flex-wrap pt-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const oid = String(masterId);
                          navigator.clipboard.writeText(oid);
                          setCopyToast(`Order ID #${oid} copied!`);
                          setTimeout(() => setCopyToast(''), 2000);
                        }}
                        title="Tap to copy Order ID"
                        className={`font-mono font-black text-sm text-amber-800 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 px-2.5 py-0.5 rounded-lg border border-amber-300 shrink-0 cursor-pointer transition-colors ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}
                      >
                        #{masterId}
                      </button>
                      <span className="hidden sm:contents"><OrderRouteBadge order={order} /></span>
                      {(order as any).mixedPartCode && <span className="rounded-full border border-rose-700 bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white">PART {(order as any).mixedPartCode}</span>}
                      <div className="font-mono text-xs text-slate-500 shrink-0 leading-tight flex items-center gap-1.5">
                        <span className="font-bold text-slate-700">{order.date}</span>
                        <span className="text-[10px] text-slate-400">{order.time}</span>
                      </div>
                      {isOrderCompleted ? (
                        <span className={`text-xs font-black font-sans px-2.5 py-0.5 rounded-md uppercase tracking-wide shrink-0 ${perfInfo.badgeColorClass}`}>
                          {perfInfo.label}
                        </span>
                      ) : (
                        <span data-theme-foreground="fixed" className={`text-xs font-black font-mono px-2 py-0.5 rounded-md shrink-0 ${getMobileCircleDaysBadge(order).badgeColorClass}`}>
                          {getOrderTimelineLabel(order)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Multi-Item Specifications Breakdown Matrix Table & Action Buttons */}
                  {(() => {
                    const isSkdOrder = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL';

                    const matrixElement = (
                      <OrderItemMatrixTable
                        items={order.items || []}
                        isSkdOrder={isSkdOrder}
                        factoryDivision={order.factoryDivision}
                        isAllocated={Boolean(order.factoryDivision)}
                        showSupplyTypeWhenUnallocated
                        hideMatrixTitle={true}
                        mobileMiddleBadge={<OrderRouteBadge order={order} />}
                        headerAction={
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectingOrder(order);
                            }}
                            className="px-2 sm:px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] sm:text-xs font-black rounded-lg flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-all shadow-2xs active:scale-95 shrink-0"
                            title="View complete specifications and order line items"
                          >
                            <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span className="whitespace-nowrap">Order Details</span>
                          </button>
                        }
                      />
                    );

                    if (!order.factoryDivision && !isOrderCancelled(order)) {
                      return (
                        <>
                          {/* Desktop View: Item matrix on left (slightly smaller flex-1), Where to Send & Reject Order stacked on right */}
                          <div className="hidden sm:flex sm:items-center sm:gap-3.5">
                            <div className="flex-1 min-w-0">
                              {matrixElement}
                            </div>
                            <div className="w-48 md:w-56 shrink-0 bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80 flex flex-col justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setRoutingOrder(order);
                                  setSelectedDivision(order.orderSource === 'DIRECT_SKD' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE');
                                  setRoutingNotes(order.factoryInstructions || '');
                                }}
                                className="w-full py-2.5 px-3 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 active:scale-[0.99] text-white font-black text-xs sm:text-sm rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
                              >
                                <Send className="w-4 h-4 shrink-0" />
                                <span>Where to Send</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCancellingOrder(order);
                                  setCancellationReason('');
                                }}
                                data-theme-button="danger"
                                className="w-full py-2.5 px-3 bg-rose-600 hover:bg-rose-700 active:scale-[0.99] text-white border border-rose-700 font-bold text-xs sm:text-sm rounded-xl shadow-2xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
                              >
                                <XCircle className="w-4 h-4 text-white shrink-0" />
                                <span>Reject Order</span>
                              </button>
                            </div>
                          </div>

                          {/* Mobile View: Item matrix full width, 2 buttons side-by-side underneath (unchanged) */}
                          <div className="block sm:hidden space-y-2">
                            {matrixElement}
                            <div className="pt-1.5 border-t border-slate-100">
                              <div className="grid grid-cols-2 gap-2 w-full">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRoutingOrder(order);
                                    setSelectedDivision(order.orderSource === 'DIRECT_SKD' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE');
                                    setRoutingNotes(order.factoryInstructions || '');
                                  }}
                                  className="w-full py-2 px-3 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 active:scale-[0.99] text-white font-black text-xs rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
                                >
                                  <Send className="w-4 h-4 shrink-0" />
                                  <span>Where to Send</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancellingOrder(order);
                                    setCancellationReason('');
                                  }}
                                  data-theme-button="danger"
                                  className="w-full py-2 px-3 bg-rose-600 hover:bg-rose-700 active:scale-[0.99] text-white border border-rose-700 font-bold text-xs rounded-xl shadow-2xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
                                >
                                  <XCircle className="w-4 h-4 text-white shrink-0" />
                                  <span>Reject Order</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </>
                      );
                    }

                    return (
                      <div>
                        {matrixElement}
                      </div>
                    );
                  })()}

                  <div className="flex flex-wrap items-center gap-2">
                    {order.factoryDivision !== 'MIXED' && (order as any).responsibleMemberName && <span className="rounded-full border border-cyan-300 bg-cyan-50 px-2 py-1 text-[10px] font-bold text-cyan-900" data-theme-foreground="fixed">Assigned: {(order as any).responsibleMemberName}</span>}
                    <MixedPartStatuses order={order} />
                  {/* Edit Department / Transfer button */}
                  {order.factoryDivision && (() => {
                    const isCompletedOrDispatched = order.factoryStage === 'completed' || 
                      order.factoryStage === 'dispatch' || 
                      order.factoryStage === 'billing' || 
                      order.factoryStage === 'packed' || 
                      order.factoryStage === 'parcel_packed' || 
                      order.orderStatus === 'completed' || 
                      (order.orderStatus as string) === 'COMPLETED' || 
                      isOrderCancelled(order);

                    const isAcceptedAndProcessing = Boolean((order as any).productionAccepted) || 
                      Boolean((order as any).storekeeperAccepted) || 
                      Boolean((order as any).materialIssuedByStore) || 
                      Boolean((order as any).materialAcceptedByFactory) || 
                      ['material_issued', 'in_production', 'qc', 'qc_inspection', 'packing', 'packed', 'parcel_packed', 'billing', 'dispatch', 'completed', 'cancelled'].includes(order.factoryStage || '');

                    const canChangeRoute = order.factoryDivision !== 'MIXED' && !isCompletedOrDispatched && !isAcceptedAndProcessing;

                    if (!canChangeRoute) return null;

                    return (
                      <div className="ml-auto flex flex-wrap items-center gap-2">
                        {order.mixedPartCode && order.mixedPartStatus !== 'MERGED' && (order.items || []).some(item => !item.isRejected && item.status !== 'rejected' && !item.rejected) && (
                          <button
                            type="button"
                            onClick={async () => {
                              const destination = order.mixedPartCode === 'A' ? 'Part B · Production' : 'Part A · SKD';
                              if (!window.confirm(`Move all remaining active lines from Part ${order.mixedPartCode} to ${destination}? The destination line will continue through its normal workflow.`)) return;
                              try {
                                const response = await fetchOrderWrite(`/api/orders/${order.id}/mixed-transfer`, {
                                  method: 'POST', headers: getStaffHeader(),
                                  body: JSON.stringify({ updatedBy: memberUser?.name || 'Factory Head', version: Number((order as any).version) || 1 })
                                });
                                const result = await response.json();
                                if (!response.ok || !result.success) throw new Error(result.message || result.error || 'Transfer failed.');
                                setCopyToast(result.message || `Part transferred to ${destination}.`);
                                setTimeout(() => setCopyToast(''), 5000);
                                await fetchOrders(true);
                              } catch (error: any) {
                                setCopyToast(error?.message || 'Transfer failed. Refresh and try again.');
                                setTimeout(() => setCopyToast(''), 6000);
                              }
                            }}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg border border-rose-700 flex items-center gap-1.5 cursor-pointer transition-colors"
                            title="Transfer the remaining active lines to the other Mixed Line part"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                            <span>Move remaining lines to {order.mixedPartCode === 'A' ? 'Production' : 'SKD'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRoutingOrder(order);
                            setSelectedDivision(order.factoryDivision === 'PRODUCTION_LINE' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE');
                          }}
                          className="ml-auto px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg border border-slate-300 flex items-center gap-1.5 cursor-pointer transition-colors"
                          title="Transfer order to another department"
                        >
                          <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                          <span>Edit Department / Transfer</span>
                        </button>
                      </div>
                    );
                  })()}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    )}

      {/* MODAL 1: Factory Manager Routing Modal */}
      {/* MODAL 1: Factory Manager Routing Modal */}
      {routingOrder && !isOrderCancelled(routingOrder) && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-lg my-auto max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            {/* Header */}
            <div data-theme-navigation className="p-3.5 sm:p-4 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2">
                <Factory className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-bold text-sm">Route Order #{routingOrder.masterOrderId || routingOrder.id}</h3>
                  <p className="text-[11px] text-slate-400">
                    {routingOrder.customerShopName || routingOrder.customerName || 'Customer'} • {routingOrder.items?.reduce((s, i) => s + ((i.isRejected || i.status === 'rejected' || i.rejected) ? 0 : (Number(i.quantity) || 0)), 0) || 0} Pcs Active
                  </p>
                </div>
              </div>
              <button onClick={() => setRoutingOrder(null)} className="text-slate-400 hover:text-white p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto min-h-0 flex-1 overscroll-contain">
              {routingOrder.piRequired && routingOrder.piStatus !== 'PI_APPROVED' && (
                <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs" role="status">
                  PI approval pending ({routingOrder.piStatus || 'PI_PENDING'}). Please coordinate with Sales / Accounting.
                  Routing continues under existing rules; this notice does not block the Confirm button.
                </div>
              )}
              <div>
                <label className="text-xs font-bold text-slate-800 block mb-2">
                  Select Department to Send:
                </label>
                {/* 2 Routing Choices */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div
                    onClick={() => { setSelectedDivision('PRODUCTION_LINE'); setSelectedRoutingMemberId(''); }}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      selectedDivision === 'PRODUCTION_LINE'
                        ? 'border-blue-600 bg-blue-50/70 shadow-xs ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Factory className={`w-6 h-6 ${selectedDivision === 'PRODUCTION_LINE' ? 'text-blue-600' : 'text-slate-400'}`} />
                      <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        selectedDivision === 'PRODUCTION_LINE' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
                      }`}>
                        {selectedDivision === 'PRODUCTION_LINE' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                    </div>
                    <h4 className="font-bold text-xs text-slate-900">Production Line</h4>
                    <p className="text-[11px] text-slate-500 mt-1 leading-tight">
                      Full luminaire assembly, wiring, QC testing & finished packaging.
                    </p>
                  </div>

                  <div
                    onClick={() => { setSelectedDivision('RAW_MATERIAL'); setSelectedRoutingMemberId(''); }}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      selectedDivision === 'RAW_MATERIAL'
                        ? 'border-purple-600 bg-purple-50/70 shadow-xs ring-2 ring-purple-500/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Boxes className={`w-6 h-6 ${selectedDivision === 'RAW_MATERIAL' ? 'text-purple-600' : 'text-slate-400'}`} />
                      <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        selectedDivision === 'RAW_MATERIAL' ? 'border-purple-600 bg-purple-600' : 'border-slate-300'
                      }`}>
                        {selectedDivision === 'RAW_MATERIAL' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                    </div>
                    <h4 className="font-bold text-xs text-slate-900">Raw Material / SKD Line</h4>
                    <p className="text-[11px] text-slate-500 mt-1 leading-tight">
                      Storekeeper supply, knocked-down profile & kit dispatch.
                    </p>
                  </div>

                  <div
                    onClick={() => { setSelectedDivision('MIXED'); setSelectedRoutingMemberId(''); }}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      selectedDivision === 'MIXED'
                        ? 'border-rose-600 bg-rose-50/80 shadow-xs ring-2 ring-rose-500/20'
                        : 'border-slate-200 hover:border-rose-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Layers className={`w-6 h-6 ${selectedDivision === 'MIXED' ? 'text-rose-600' : 'text-slate-400'}`} />
                      <span className={`rounded-md border border-rose-700 bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white ${selectedDivision === 'MIXED' ? 'shadow-sm' : ''}`}>MIXED</span>
                    </div>
                    <h4 className="font-bold text-xs text-slate-900">Mixed Line</h4>
                    <p className="text-[11px] text-slate-500 mt-1 leading-tight">Split active order lines into Part A (SKD) and Part B (Production).</p>
                  </div>
                </div>
              </div>

              {selectedDivision === 'MIXED' ? (
                <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50/40 p-3">
                  <div>
                    <div className="text-xs font-black text-slate-800">Assign each active order line</div>
                    <div className="text-[10px] text-slate-500">Part A will follow the existing SKD flow. Part B will follow the existing Production flow.</div>
                  </div>
                  <div className="max-h-64 space-y-2 overflow-y-auto">
                    {(routingOrder.items || []).map((item, index) => {
                      if (item.isRejected || item.status === 'rejected' || item.rejected) return null;
                      const key = String(item.id || `line-${index}`);
                      return <div key={key} className="grid grid-cols-[1fr_150px] items-center gap-2 rounded-lg border border-slate-200 bg-white p-2">
                        <div className="min-w-0"><div className="truncate text-[11px] font-bold text-slate-800">{item.productName || item.modelNumber}</div><div className="text-[10px] text-slate-500">{item.modelNumber} · {item.quantity} {item.unit || 'pcs'}</div></div>
                        <select aria-label={`Route ${item.modelNumber}`} value={mixedLineAssignments[key] || ''} onChange={event => setMixedLineAssignments(previous => ({ ...previous, [key]: event.target.value as 'PRODUCTION_LINE' | 'RAW_MATERIAL' }))} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-800">
                          <option value="">Choose line</option><option value="RAW_MATERIAL">Part A · SKD</option><option value="PRODUCTION_LINE">Part B · Production</option>
                        </select>
                      </div>;
                    })}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="text-[10px] font-bold text-slate-700">Part B · Production Manager<select required value={mixedProductionMemberId} onChange={event => setMixedProductionMemberId(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"><option value="">Select Production Line Manager</option>{assignableMembers.filter(member => member.role === 'PRODUCTION_TEAM').map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
                    <label className="text-[10px] font-bold text-slate-700">Part A · Store Keeper<select required value={mixedStoreMemberId} onChange={event => setMixedStoreMemberId(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"><option value="">Select Store Keeper</option>{assignableMembers.filter(member => member.role === 'STORE_KEEPER_WAREHOUSE').map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
                  </div>
                  <div className="rounded-lg border border-rose-300 bg-rose-600 px-3 py-2 text-[10px] font-bold text-white">The two parts stay linked to one master order. Billing and dispatch remain gated until both parts are ready.</div>
                </div>
              ) : <div>
                <label htmlFor="routing-operator-select" className="text-xs font-bold text-slate-700 block mb-1">
                  Assign to active operator:
                </label>
                <select id="routing-operator-select" required value={selectedRoutingMemberId}
                  onChange={event => setSelectedRoutingMemberId(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
                  <option value="">Select {selectedDivision === 'RAW_MATERIAL' ? 'Storekeeper' : 'Production Line Manager'}</option>
                  {assignableMembers.filter(member => member.role === (selectedDivision === 'RAW_MATERIAL' ? 'STORE_KEEPER_WAREHOUSE' : 'PRODUCTION_TEAM'))
                    .map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select>
              </div>}

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Routing Instructions / Notes (Optional):
                </label>
                <textarea
                  value={routingNotes}
                  onChange={(e) => setRoutingNotes(e.target.value)}
                  placeholder="Enter specific instructions, priority delivery timeline, or floor notes for this order..."
                  rows={2}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Footer: Exactly 3 buttons (Print Order Slip, Confirm & Route, Cancel) */}
            <div className="bg-slate-50 p-2.5 sm:p-4 border-t border-slate-200 flex flex-row items-center gap-2 sm:gap-3 shrink-0">
              {/* 1. Print Order Slip */}
              <button
                type="button"
                onClick={() => {
                  setDirectPrintOrder(routingOrder);
                  setDirectPrintRoute(selectedDivision === 'PRODUCTION_LINE' ? 'FINISH' : 'SKD');
                }}
                className="flex-1 min-w-0 py-2 sm:py-2.5 px-2 sm:px-3 bg-slate-950 hover:bg-slate-900 text-amber-400 text-[11px] sm:text-xs font-black rounded-xl border border-slate-800 flex items-center justify-center gap-1 sm:gap-1.5 shadow-xs cursor-pointer active:scale-98 transition-all text-center leading-tight whitespace-nowrap"
                title="Print Order Slip"
              >
                <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
                <span>Print Order Slip</span>
              </button>

              {/* 2. Confirm & Route */}
              <button
                type="button"
                onClick={handleConfirmRouting}
                disabled={routingSubmitting}
                className="flex-[1.2] min-w-0 py-2 sm:py-2.5 px-2 sm:px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] sm:text-xs font-black rounded-xl shadow-xs cursor-pointer active:scale-98 transition-all flex items-center justify-center gap-1.5 text-center leading-tight whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                <span>{routingSubmitting ? 'Routing...' : 'Confirm & Route'}</span>
              </button>

              {/* 3. Cancel */}
              <button
                type="button"
                onClick={() => setRoutingOrder(null)}
                disabled={routingSubmitting}
                className="py-2 sm:py-2.5 px-3 sm:px-4 text-[11px] sm:text-xs font-bold text-slate-700 hover:bg-slate-200 bg-white border border-slate-300 rounded-xl cursor-pointer active:scale-98 transition-all shrink-0 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Full Order Inspector (Internally Scrollable & Mobile Optimized) */}
      {inspectingOrder && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div data-theme-surface-level="2" className="w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border my-auto max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div data-theme-navigation data-vista-order-title-bar="true" className="p-3.5 sm:p-4 flex flex-col gap-1.5 shrink-0 border-b">
              <div className="flex items-center justify-between gap-2">
                <h3 data-theme-foreground="navigation" className="font-bold text-sm sm:text-base text-white truncate">Full Order Details</h3>
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDirectPrintOrder(inspectingOrder)}
                    data-theme-button="primary" className="px-2.5 sm:px-3 py-1.5 font-black text-[11px] sm:text-xs rounded-lg transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer shadow-2xs whitespace-nowrap"
                    title="Print packing slip"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                    <span>Print Packing Slip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      window.location.hash = `order-detail/${encodeURIComponent(String(inspectingOrder.id))}`;
                    }}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] rounded-lg transition-all hidden sm:flex items-center gap-1 cursor-pointer border border-slate-700"
                    title="Open full timeline history page"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Timeline Page</span>
                  </button>
                  <button 
                    type="button"
                    onClick={() => setInspectingOrder(null)} 
                    data-theme-button="close"
                    className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-mono">
                <span data-vista-order-id="true" className="font-bold text-amber-400 shrink-0">#{inspectingOrder.id}</span>
                <OrderRouteBadge order={inspectingOrder} />
                <span className="truncate">• {inspectingOrder.customerShopName || inspectingOrder.customerName} ({inspectingOrder.customerCity || 'Surat'})</span>
              </div>
            </div>

            {(() => {
              const activeItems = (inspectingOrder.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);
              const rejectedItems = (inspectingOrder.items || []).filter(i => Boolean(i.isRejected || i.status === 'rejected' || i.rejected));
              const activeOrderedQty = activeItems.length > 0 
                ? activeItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)
                : (inspectingOrder.totalOrderedQty || 100);

              const isInspectingSkd = inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL';
              const inspectingReady = inspectingOrder.readyStockQty ?? 0;
              const inspectingProduced = inspectingOrder.producedQty !== undefined 
                ? inspectingOrder.producedQty 
                : (inspectingOrder.materialIssuedQty !== undefined 
                  ? inspectingOrder.materialIssuedQty 
                  : (inspectingOrder.toManufactureQty !== undefined ? inspectingOrder.toManufactureQty : Math.max(0, activeOrderedQty - inspectingReady)));
              const calculatedInspectingDeliverable = isInspectingSkd 
                ? (inspectingOrder.materialIssuedQty !== undefined ? inspectingOrder.materialIssuedQty : activeOrderedQty) 
                : (inspectingReady + inspectingProduced);

              return (
                <div className="p-3 sm:p-5 space-y-4 overflow-y-auto overflow-x-auto min-h-0 flex-1 text-xs">
                  {inspectingOrder.piReviewRecommendedAt && (
                    <div className="rounded-lg p-2 border border-orange-300 bg-orange-50 text-orange-900 font-semibold">
                      {inspectingOrder.piReviewReason || 'Order changed after PI creation. Please review commercial PI.'}
                    </div>
                  )}
                  {inspectingOrder.productionReportedQty !== undefined && (
                    <div className="rounded-lg p-2 border border-blue-200 bg-blue-50 text-blue-900 font-semibold">
                      Store issued: {inspectingOrder.materialIssuedQty ?? 'N/A'} · Supervisor reported: {inspectingOrder.productionReportedQty} ·
                      Variance: {inspectingOrder.materialIssuedQty !== undefined ? inspectingOrder.productionReportedQty - inspectingOrder.materialIssuedQty : 'N/A'} units.
                      Existing billed/stock quantity is unchanged.
                    </div>
                  )}
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 flex items-center flex-wrap gap-2">
                    <label htmlFor="responsible-staff-select" className="text-slate-800 font-bold">Responsible staff (optional):</label>
                    <select id="responsible-staff-select"
                      className="border border-slate-300 rounded-lg bg-white px-2 py-1"
                      value={inspectingOrder.responsibleMemberId || ''}
                      disabled={assigningResponsible || isOrderCancelled(inspectingOrder)}
                      onChange={event => changeResponsible(inspectingOrder, event.target.value)}>
                      <option value="">Unassigned (existing department alerts continue)</option>
                      {assignableMembers.filter(member =>
                        member.id === inspectingOrder.responsibleMemberId ||
                        (!(inspectingOrder.factoryDivision === 'RAW_MATERIAL' && member.role === 'PRODUCTION_TEAM') &&
                         !(inspectingOrder.factoryDivision === 'PRODUCTION_LINE' && member.role === 'STORE_KEEPER_WAREHOUSE'))
                      ).map(member => <option key={member.id} value={member.id}>{member.name} ({member.role})</option>)}
                    </select>
                  </div>
                  {/* Summary Metric Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-2.5 sm:p-3 rounded-2xl border border-slate-200">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase">Ordered Qty (Active)</span>
                      <strong className="text-base text-slate-900">{activeOrderedQty}</strong>
                      {rejectedItems.length > 0 && (
                        <span className="text-[10px] text-rose-600 block">({rejectedItems.length} rejected excluded)</span>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase">Ready Stock</span>
                      <strong className="text-base text-emerald-600">{inspectingOrder.readyStockQty ?? 0}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase">Manufacturing</span>
                      <strong className="text-base text-blue-600">{inspectingOrder.toManufactureQty ?? '-'}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase">Total Deliverable</span>
                      <strong className="text-base text-amber-600">{calculatedInspectingDeliverable}</strong>
                    </div>
                  </div>



                  {/* Order Items Table (Production Line Aligned) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <h4 className="font-bold text-slate-800 text-xs sm:text-sm">Production Specification Line Items</h4>
                      <span className="text-slate-500 font-medium text-[11px]">
                        {activeItems.length} Active / {(inspectingOrder.items || []).length} Total Lines
                      </span>
                    </div>

                    {/* Table View (Internally Scrollable Left to Right) */}
                    <OrderItemMatrixTable
                      items={inspectingOrder.items || []}
                      isSkdOrder={inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL'}
                      factoryDivision={inspectingOrder.factoryDivision}
                      isAllocated={Boolean(inspectingOrder.factoryDivision)}
                      showSupplyTypeWhenUnallocated
                      showQuotedPrice
                      showTitleHeader={false}
                      maxHeightClass="max-h-96"
                    />

                  </div>

                  {/* Instructions / Remarks */}
                  {(() => {
                    const cleanInst = getCleanOrderInstructions(inspectingOrder);
                    if (!cleanInst) return null;
                    return (
                      <div className="p-3 bg-amber-50/90 border border-amber-200/90 rounded-2xl">
                        <span className="text-[10px] uppercase font-bold text-amber-900 block mb-1">
                          Special Client & Factory Instructions
                        </span>
                        <p className="text-xs text-amber-950 font-medium break-words whitespace-pre-wrap leading-relaxed">
                          {cleanInst}
                        </p>
                      </div>
                    );
                  })()}

                  {/* Operations, Packing, Parcel & Bilty Photos Gallery */}
                  <OrderStagePhotosGrid thumbnailPreviewsOnly 
                    order={inspectingOrder} 
                    showTitle={true}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-2xl"
                  />
                </div>
              );
            })()}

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
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULLSCREEN BLOCKING ALERT OVERLAY (Admin Order Modification Alert) */}
      {/* MODAL 3: Factory Head Cancellation / Rejection Request Modal */}
      {cancellingOrder && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div data-theme-surface-level="2" className="bg-white w-full max-w-lg my-auto max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div data-theme-navigation className="p-3.5 sm:p-4 flex items-start justify-between gap-2 border-b shrink-0">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <h3 data-theme-foreground="navigation" className="font-bold text-sm truncate">Cancel / Reject Order</h3>
                  <p className="text-[11px] font-mono truncate">Order #{cancellingOrder.masterOrderId || cancellingOrder.id}</p>
                </div>
              </div>
              <button type="button" onClick={() => setCancellingOrder(null)} data-theme-button="close" aria-label="Close Cancel Order modal" className="text-slate-400 hover:text-white p-1.5 cursor-pointer shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto min-h-0 flex-1 overscroll-contain">
              <div className="bg-rose-50 border border-rose-200 p-2.5 rounded-xl text-xs text-rose-800 font-bold">
                ⚠️ Factory Head Cancellation Request (Requires Admin Approval)
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800 block">
                  Explanation / Reason for Cancellation *
                </label>
                <textarea
                  required
                  value={cancellationReason}
                  onChange={(e) => setCancellationReason(e.target.value)}
                  placeholder="Explain clearly to the Administrator why this order must be cancelled..."
                  rows={4}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden"
                />
              </div>
            </div>

            <div className="bg-slate-50 p-3 sm:p-4 border-t border-slate-200 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={handleConfirmCancellationRequest}
                disabled={submittingCancellation}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {submittingCancellation ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Submit Cancellation Request</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Factory Head Order Print Selector (Running & Recent 48h Deliveries) */}
      {isPrintSelectorOpen && (
        <PrintOrderSelectorModal
          orders={orders}
          onClose={() => setIsPrintSelectorOpen(false)}
        />
      )}

      {/* MODAL 5: Direct 4-Inch Thermal Packing Slip Print Preview & Export */}
      {directPrintOrder && (
        <ThermalPrintModal
          orders={[directPrintOrder]}
          overrideRoute={directPrintRoute}
          onClose={() => {
            setDirectPrintOrder(null);
            setDirectPrintRoute(undefined);
          }}
        />
      )}

      {/* Tap-to-Copy Feedback Toast */}
      {copyToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] bg-slate-900/95 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 border border-slate-700">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{copyToast}</span>
        </div>
      )}

      <QrCodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={handleScanSuccess}
      />
      {hasOlderOrders && ['new_orders', 'running_orders', 'completed', 'all_orders'].includes(activeNavTab) && <InlineLoadMoreButton hasMore loading={loadingOlderOrders} onClick={() => { void loadOlderOrders(); }} label="Load more orders" loadingLabel="Loading orders…" />}
    </OperationalDashboardLayout>
  );
};

