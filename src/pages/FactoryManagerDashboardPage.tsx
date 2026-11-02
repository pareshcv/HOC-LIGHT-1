import { InlineLoadMoreButton } from '../components/common/InlineLoadMoreButton';
import { onAppDataRefresh, registerBackgroundRefresh } from '../utils/appDataRefresh';
import React, { useState, useEffect, useRef } from 'react';
import { useDashboardSnapshotState } from '../utils/dashboardSnapshotState';
import { getAppNavigationSnapshotValue, replaceAppNavigationSnapshot } from '../utils/appNavigationHistory';
import { playSirenAlarm } from '../utils/sirenAlarm';
import { playIncomingChime } from '../utils/incomingChime';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { OrderRecord } from '../types';
import { formatOrderItemLine, getAlternatingOrderCardClass, isOrderCancelled } from '../utils/universalOrderItemUtils';
import { getOrderStatusPresentation } from '../utils/crmOrderStatusUtils';
import { calculateItemQuantities, calculateOrderDeliverableQty, calculateOrderAcceptedQty } from '../utils/orderQuantityUtils';
import { 
  usePipelineMonthFilter, 
  isItemInSelectedMonth, 
  sortByOldestFirst,
  sortByNewestFirst 
} from '../utils/pipelineDateUtils';
import { UniversalOrderSortOption, sortOrdersUniversally, UNIVERSAL_SORT_OPTIONS } from '../utils/orderSortingUtils';
import { getOrderUrgencyInfo, sortOrdersByUrgency, getCompletedOrderPerformanceInfo, getMobileCircleDaysBadge, DUE_DAYS_OPTIONS, filterOrdersByDueDays } from '../utils/urgencyUtils';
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
import { PipelineDistributionCards, DistributionCardItem } from '../components/dashboard/PipelineDistributionCards';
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
    const tab = category === 'production_orders' ? 'production_line' : category === 'factory_running' ? 'running_orders' : category === 'dispatch' ? 'completed' : 'new_orders';
    setActiveNavTab(tab);
    setSearchQuery('');
    setSelectedMonth('ALL');
    setDueDaysFilter('ALL');
    highlightNotificationTarget(target);
  });
  const [orders, setOrders] = useDashboardSnapshotState<OrderRecord[]>('factory-operations:orders', []);
  const [hasOlderOrders, setHasOlderOrders] = useState(false);
  const [olderOrdersCursor, setOlderOrdersCursor] = useState<string | null>(null);
  const [loadingOlderOrders, setLoadingOlderOrders] = useState(false);
  const [totalOrderCount, setTotalOrderCount] = useState(0);
  const [factoryOrderCounts, setFactoryOrderCounts] = useState({ total: 0, running: 0, completed: 0, cancelled: 0, rejected: 0 });
  const [dashboardStageCounts, setDashboardStageCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const { selectedMonth, setSelectedMonth, monthOptions } = usePipelineMonthFilter();
  const [dueDaysFilter, setDueDaysFilter] = useState<string>('ALL');
  const [orderSortOption, setOrderSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');
  const [searchQuery, setSearchQuery] = useState('');

  const handleDueDaysChange = (val: string) => {
    setDueDaysFilter(val);
    if (val !== 'ALL') {
      setSelectedMonth('ALL');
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
  const [selectedDivision, setSelectedDivision] = useState<'PRODUCTION_LINE' | 'RAW_MATERIAL'>('PRODUCTION_LINE');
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
      const res = await fetch('/api/orders/' + order.id + '/assign-responsible', {
        method: 'POST', headers: getStaffHeader(), body: JSON.stringify({ memberId })
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Unable to assign staff');
      setInspectingOrder(body.order);
      await fetchOrders();
    } catch (error: any) { alert(error.message || 'Assignment failed'); }
    finally { setAssigningResponsible(false); }
  };

  const confirmReceipt = async (order: OrderRecord) => {
    if (!window.confirm('Confirm that this parcel was physically delivered to the customer?')) return;
    try {
      const res = await fetch('/api/orders/' + order.id + '/confirm-delivery', {
        method: 'POST', headers: getStaffHeader(), body: JSON.stringify({})
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Unable to confirm receipt');
      setInspectingOrder(body.order);
      await fetchOrders();
    } catch (error: any) { alert(error.message || 'Delivery update failed'); }
  };

  useEffect(() => {
    const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_admin_token');
    if (!token) return;
    fetch('/api/orders/assignable-members', { headers: { Authorization: 'Bearer ' + token } })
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
      const res = await fetch(`/api/orders/${cancellingOrder.id}/request-approval`, {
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

  // Fullscreen Alert Overlay state
  const [activeAlerts, setActiveAlerts] = useDashboardSnapshotState<any[]>('factory-manager:alerts', []);

  useEffect(() => {
    if (activeAlerts.length > 0) {
      playSirenAlarm();
    }
  }, [activeAlerts.length]);

  const getAuthHeaders = () => {
    if (typeof window === 'undefined') return {};
    const token = localStorage.getItem('hoc_member_token') ||
                  localStorage.getItem('hoc_admin_token') ||
                  localStorage.getItem('hoc_rep_token') ||
                  sessionStorage.getItem('hoc_member_token') || '';
    return token ? { 'Authorization': `Bearer ${token}` } : {};
  };

  const fetchActiveAlerts = async () => {
    try {
      const res = await fetch('/api/admin/alerts?role=FACTORY_MANAGER', {
        headers: getAuthHeaders(),
        credentials: 'same-origin'
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setActiveAlerts(data.filter((alert: any) => alert.eventType !== 'ORDER_CANCELLED'));
        }
      }
    } catch (e) {
      console.warn('Error fetching alerts:', e);
    }
  };

  const handleAcknowledgeAlert = async (alertId: string, orderId: string) => {
    try {
      const res = await fetch(`/api/admin/alerts/${alertId}/acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'same-origin',
        body: JSON.stringify({ role: 'FACTORY_MANAGER' })
      });
      if (res.ok) {
        setActiveAlerts([]);
        fetchActiveAlerts();
        setTimeout(() => {
          const el = document.getElementById(`order-card-${orderId}`) || document.querySelector(`[data-order-id="${orderId}"]`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('ring-4', 'ring-sky-400', 'transition-all', 'duration-500');
            setTimeout(() => el.classList.remove('ring-4', 'ring-sky-400'), 4000);
          }
        }, 300);
      }
    } catch {
      alert('Error acknowledging alert.');
    }
  };

  useEffect(() => {
    const handleOrderNavigation = (event: Event) => {
      const orderId = (event as CustomEvent<{ orderId?: string }>).detail?.orderId;
      if (orderId) handleScanSuccess(orderId);
    };
    window.addEventListener('hoc-navigate-order', handleOrderNavigation);
    return () => window.removeEventListener('hoc-navigate-order', handleOrderNavigation);
  }, [orders]);

  const fetchOrders = async (isBackground = false) => {
    try {
      if (!isBackground && orders.length === 0) {
        setLoading(true);
      }
      const [res, runningRes] = await Promise.all([
        fetch('/api/orders?window=initial', {
          headers: getAuthHeaders(),
          credentials: 'same-origin'
        }),
        fetch('/api/orders?window=initial&factoryBucket=running', {
          headers: getAuthHeaders(),
          credentials: 'same-origin'
        }).catch(() => null)
      ]);
      if (res.ok) {
        const payload = await res.json();
        const list: OrderRecord[] = Array.isArray(payload) ? payload : payload.orders || [];
        const runningPayload = runningRes?.ok ? await runningRes.json().catch(() => ({})) : {};
        const fullRunningOrders: OrderRecord[] = Array.isArray(runningPayload) ? runningPayload : runningPayload.orders || [];
        const mergedList = [...list, ...fullRunningOrders.filter(order => !list.some(existing => existing.id === order.id))];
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
          if (JSON.stringify(prev) === JSON.stringify(mergedList)) return prev;
          return mergedList;
        });
      }
    } catch (e) {
      console.warn('Error fetching factory orders:', e);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };


  const loadOlderOrders = async (): Promise<boolean | null> => {
    if (!hasOlderOrders) return false;
    if (loadingOlderOrders) return null;
    setLoadingOlderOrders(true);
    try {
      const params = new URLSearchParams({ window: 'older', limit: '50' });
      if (olderOrdersCursor) params.set('cursor', olderOrdersCursor);
      const res = await fetch(`/api/orders?${params.toString()}`, {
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
    fetchActiveAlerts();
    const stopAlertRefresh = registerBackgroundRefresh(() => fetchActiveAlerts(), 15000);
    const stopRefreshListener = onAppDataRefresh(() => { void fetchOrders(true); });
    const stopOrderRefresh = registerBackgroundRefresh(() => fetchOrders(true), 30000);
    return () => {
      stopRefreshListener();
      stopAlertRefresh();
      stopOrderRefresh();
    };
  }, []);

  const handleSyncData = async () => {
    setSyncing(true);
    await fetchOrders(true);
    setSyncing(false);
  };

  // Filter datasets by selectedMonth & dueDaysFilter and apply universal sorting (default NEWEST FIRST)
  const monthFilteredOrders = sortOrdersUniversally(
    filterOrdersByDueDays(
      (selectedMonth === 'ALL' 
        ? orders 
        : orders.filter(o => isItemInSelectedMonth(o, selectedMonth))
      ).slice(),
      dueDaysFilter
    ),
    orderSortOption
  );

  // Core Rule: Orders without factoryDivision or in new_order are "New Orders"
  const newOrders = monthFilteredOrders.filter(o => 
    !isOrderCancelled(o) && (!o.factoryDivision || o.factoryStage === 'new_order')
  );

  const productionLineOrders = monthFilteredOrders.filter(o => 
    !isOrderCancelled(o) && (o.factoryDivision === 'PRODUCTION_LINE' || o.orderSource === 'PRODUCTION')
  );

  const skdLineOrders = monthFilteredOrders.filter(o => 
    !isOrderCancelled(o) && (o.factoryDivision === 'RAW_MATERIAL' || o.orderSource === 'DIRECT_SKD')
  );

  const completedOrders = monthFilteredOrders.filter(o => 
    isOrderCancelled(o) || o.orderStatus === 'completed' || o.factoryStage === 'completed'
  );

  // Running Orders: Active orders that are allocated to a floor line and not completed/cancelled
  const runningOrders = monthFilteredOrders.filter(o => 
    Boolean(o.factoryDivision) &&
    !isOrderCancelled(o) &&
    o.factoryStage !== 'completed' &&
    o.orderStatus !== 'completed' &&
    o.orderStatus !== 'cancelled'
  );

  // Production Line Stages (all at the end)
  const prodStages: PipelineStageTabItem[] = [
    { id: 'order_confirmed', label: '1. Accepted', count: dashboardStageCounts['factory_production_stage:order_confirmed'] ?? productionLineOrders.filter(o => o.factoryStage === 'order_confirmed').length },
    { id: 'material_requested', label: '2. Ready Stock Check', count: dashboardStageCounts['factory_production_stage:material_requested'] ?? productionLineOrders.filter(o => o.factoryStage === 'material_requested').length },
    { id: 'material_issued', label: '3. Material Issued', count: dashboardStageCounts['factory_production_stage:material_issued'] ?? productionLineOrders.filter(o => o.factoryStage === 'material_issued').length },
    { id: 'in_production', label: '4. In Production', count: dashboardStageCounts['factory_production_stage:in_production'] ?? productionLineOrders.filter(o => o.factoryStage === 'in_production').length },
    { id: 'qc_inspection', label: '5. QC Check', count: dashboardStageCounts['factory_production_stage:qc_inspection'] ?? productionLineOrders.filter(o => o.factoryStage === 'qc_inspection').length },
    { id: 'packing', label: '6. Packing', count: dashboardStageCounts['factory_production_stage:packing'] ?? productionLineOrders.filter(o => o.factoryStage === 'packing').length },
    { id: 'dispatch', label: '7. Delivery / Dispatch', count: dashboardStageCounts['factory_production_stage:dispatch'] ?? productionLineOrders.filter(o => o.factoryStage === 'dispatch').length },
    { id: 'completed', label: '8. Completed ✓', count: dashboardStageCounts['factory_production_stage:completed'] ?? productionLineOrders.filter(o => o.factoryStage === 'completed').length },
    { id: 'all', label: 'All Orders', count: dashboardStageCounts.factory_production_total ?? productionLineOrders.length }
  ];

  // SKD Line Stages (all at the end)
  const skdStages: PipelineStageTabItem[] = [
    { id: 'material_skd', label: '1. Accepted', count: dashboardStageCounts['factory_skd_stage:material_skd'] ?? skdLineOrders.filter(o => o.factoryStage === 'material_skd').length },
    { id: 'store_issue', label: '2. Material Issue', count: dashboardStageCounts.factory_skd_store_issue ?? skdLineOrders.filter(o => o.materialStatus === 'PENDING' || o.factoryStage === 'material_skd').length },
    { id: 'packing', label: '3. Packing', count: dashboardStageCounts['factory_skd_stage:packing'] ?? skdLineOrders.filter(o => o.factoryStage === 'packing').length },
    { id: 'dispatch', label: '4. Delivery / Dispatch', count: dashboardStageCounts['factory_skd_stage:dispatch'] ?? skdLineOrders.filter(o => o.factoryStage === 'dispatch').length },
    { id: 'completed', label: '5. Completed ✓', count: dashboardStageCounts['factory_skd_stage:completed'] ?? skdLineOrders.filter(o => o.factoryStage === 'completed').length },
    { id: 'all', label: 'All SKD', count: dashboardStageCounts.factory_skd_total ?? skdLineOrders.length }
  ];

  // Pipeline distribution cards matching Screenshot 2
  const distributionCards: DistributionCardItem[] = [
    { id: 'new', label: '1. New Orders', count: dashboardStageCounts.factory_new ?? newOrders.length, colorClass: 'text-amber-600' },
    { id: 'running', label: '2. Running Orders', count: dashboardStageCounts.factory_running ?? runningOrders.length, colorClass: 'text-blue-600' },
    { id: 'completed', label: '3. Completed / Cancelled', count: dashboardStageCounts.factory_completed ?? completedOrders.length, colorClass: 'text-emerald-600' },
    { id: 'total', label: '4. Total Orders', count: totalOrderCount, colorClass: 'text-slate-800' }
  ];

  const navItems: NavItem[] = [
    { id: 'new_orders', label: '1. New Incoming Orders', icon: Clock, badge: (dashboardStageCounts.factory_new ?? newOrders.length) > 0 ? (dashboardStageCounts.factory_new ?? newOrders.length) : undefined },
    { id: 'running_orders', label: '2. Running Orders', icon: RefreshCw, badge: (dashboardStageCounts.factory_running ?? runningOrders.length) > 0 ? (dashboardStageCounts.factory_running ?? runningOrders.length) : undefined },
    { id: 'production_line', label: '3. Production Line', icon: Factory, badge: dashboardStageCounts.factory_production_total ?? productionLineOrders.length },
    { id: 'skd_line', label: '4. SKD Pipeline', icon: Boxes, badge: dashboardStageCounts.factory_skd_total ?? skdLineOrders.length },
    { id: 'completed', label: '5. Completed / Cancelled', icon: CheckCircle2, badge: dashboardStageCounts.factory_completed ?? completedOrders.length },
    { id: 'all_orders', label: '6. All Factory Orders', icon: Layers, badge: totalOrderCount },
    { id: 'mounting_pcb', label: 'Mounting PCB Records', icon: Layers },
    { id: 'order_search', label: 'Universal Order Search', icon: Search }
  ];

  // Execute Division Routing
  const handleConfirmRouting = async () => {
    if (!routingOrder) return;
    if (isOrderCancelled(routingOrder)) {
      setRoutingOrder(null);
      setFeedbackMsg('This order is cancelled and cannot be routed.');
      return;
    }
    setRoutingSubmitting(true);
    setFeedbackMsg('');

    try {
      const res = await fetch(`/api/orders/${routingOrder.id}/route-division`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          division: selectedDivision,
          notes: routingNotes,
          updatedBy: memberUser?.name || 'Kishore Patel (Factory Head)'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to route order');

      const targetDept = selectedDivision === 'PRODUCTION_LINE' ? 'Production Line' : 'Store Keeper (SKD Line)';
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
      if (runningFloorFilter === 'PRODUCTION_LINE') return o.factoryDivision === 'PRODUCTION_LINE' || o.orderSource === 'PRODUCTION';
      if (runningFloorFilter === 'RAW_MATERIAL') return o.factoryDivision === 'RAW_MATERIAL' || o.orderSource === 'DIRECT_SKD';
      return true;
    });
  } else if (activeNavTab === 'production_line') {
    displayedOrders = activeProdStage === 'all' 
      ? productionLineOrders 
      : productionLineOrders.filter(o => o.factoryStage === activeProdStage);
  } else if (activeNavTab === 'skd_line') {
    displayedOrders = activeSkdStage === 'all'
      ? skdLineOrders
      : skdLineOrders.filter(o => o.factoryStage === activeSkdStage);
  } else if (activeNavTab === 'completed') {
    displayedOrders = completedOrders;
  } else if (activeNavTab === 'all_orders') {
    displayedOrders = orders;
  }

  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    displayedOrders = displayedOrders.filter(o => 
      (o.masterOrderId && o.masterOrderId.toLowerCase().includes(q)) ||
      (o.customerShopName && o.customerShopName.toLowerCase().includes(q)) ||
      (o.customerName && o.customerName.toLowerCase().includes(q)) ||
      (o.customerCity && o.customerCity.toLowerCase().includes(q)) ||
      (o.items && o.items.some(i => i.modelNumber.toLowerCase().includes(q) || i.productName.toLowerCase().includes(q)))
    );
  }

  displayedOrders = sortOrdersUniversally(displayedOrders, orderSortOption);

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
        <div className="bg-white p-1.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-xs space-y-3 sm:space-y-4">
        {/* Top Factory Operations Pipeline Navigation Bar with Live Data Sync */}
        <PipelineStageTabs
          title="Factory Operations Pipeline"
          totalCount={totalOrderCount}
          stages={[
            { id: 'new_orders', label: '1. New Incoming Orders', count: newOrders.length },
            { id: 'running_orders', label: '2. Running Orders', count: runningOrders.length },
            { id: 'completed', label: '3. Completed Deliveries', count: completedOrders.length },
            { id: 'all_orders', label: '4. All Factory Orders', count: orders.length }
          ]}
          activeStageId={activeNavTab}
          onSelectStage={(s) => setActiveNavTab(s)}
          onSyncData={handleSyncData}
          syncing={syncing}
        />

        {/* Floor Filter Pills for Running Orders */}
        {activeNavTab === 'running_orders' && (
          <div className="bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between px-1 flex-wrap gap-2">
              <span className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                <RefreshCw className="w-4 h-4 text-amber-500 animate-spin-slow" />
                Active Running Orders Across Factory Floors
              </span>
              <span className="text-xs text-slate-500 font-semibold">
                Total Active: <strong className="text-slate-900 font-mono">{runningOrders.length}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => setRunningFloorFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all border ${
                  runningFloorFilter === 'ALL'
                    ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-xs'
                    : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-200'
                }`}
              >
                All Floors ({runningOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setRunningFloorFilter('PRODUCTION_LINE')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all border flex items-center gap-1.5 ${
                  runningFloorFilter === 'PRODUCTION_LINE'
                    ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs'
                    : 'bg-white text-indigo-700 hover:bg-indigo-50 border-indigo-200'
                }`}
              >
                <Factory className="w-3.5 h-3.5" />
                Production Line ({runningOrders.filter(o => o.factoryDivision === 'PRODUCTION_LINE' || o.orderSource === 'PRODUCTION').length})
              </button>
              <button
                type="button"
                onClick={() => setRunningFloorFilter('RAW_MATERIAL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all border flex items-center gap-1.5 ${
                  runningFloorFilter === 'RAW_MATERIAL'
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                    : 'bg-white text-amber-800 hover:bg-amber-50 border-amber-200'
                }`}
              >
                <Boxes className="w-3.5 h-3.5" />
                Raw Material Line ({runningOrders.filter(o => o.factoryDivision === 'RAW_MATERIAL' || o.orderSource === 'DIRECT_SKD').length})
              </button>
            </div>
          </div>
        )}

        {/* Sub-stage tabs for Production Line */}
        {activeNavTab === 'production_line' && (
          <div className="bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                Production Line Assembly Stages
              </span>
              <span className="text-[10px] text-slate-500 font-semibold">
                {productionLineOrders.length} in Assembly
              </span>
            </div>
            <div
              ref={productionStageTabsRef}
              onScroll={rememberProductionStageScroll}
              className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
            >
              {prodStages.map(s => {
                const isActive = activeProdStage === s.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => preserveProductionStageScroll(() => setActiveProdStage(s.id))}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-all border ${
                      isActive 
                        ? 'bg-slate-900 text-amber-400 font-bold border-slate-900 shadow-xs' 
                        : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-200'
                    }`}
                  >
                    <span>{s.label}</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-100 text-slate-600'
                    }`}>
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
          <div className="bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                Raw Material & SKD Stages
              </span>
              <span className="text-[10px] text-slate-500 font-semibold">
                {skdLineOrders.length} in Store/SKD
              </span>
            </div>
            <div
              ref={skdStageTabsRef}
              onScroll={rememberSkdStageScroll}
              className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
            >
              {skdStages.map(s => {
                const isActive = activeSkdStage === s.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => preserveSkdStageScroll(() => setActiveSkdStage(s.id))}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-all border ${
                      isActive 
                        ? 'bg-slate-900 text-amber-400 font-bold border-slate-900 shadow-xs' 
                        : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-200'
                    }`}
                  >
                    <span>{s.label}</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-100 text-slate-600'
                    }`}>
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
              Total: <strong className="text-slate-900 font-mono">{monthFilteredOrders.length}</strong> Master Orders
            </span>
          </div>
        )}

        {/* Search & Filter Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
          <div className="relative flex-1">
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
              className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
            >
              Clear
            </button>
          )}

          {/* Due Days & Month Filter Dropdowns */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
            <div className="flex items-center gap-1.5 min-w-0 w-full sm:w-auto bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-3xs">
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
            </div>

            <div className="flex items-center gap-1.5 min-w-0 w-full sm:w-auto bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-3xs">
              <span className="text-xs font-bold text-slate-500 whitespace-nowrap hidden md:inline">Month:</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full sm:w-auto bg-transparent text-slate-800 text-xs font-semibold outline-none cursor-pointer focus:text-amber-600 truncate"
              >
                {monthOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            {/* Universal Sort Selector */}
            <div className="flex items-center gap-1.5 min-w-0 w-full sm:w-auto bg-amber-500/10 border border-amber-500/30 rounded-xl px-2.5 py-1.5 shadow-3xs col-span-2 sm:col-span-1">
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
            className="px-4 py-2 bg-slate-950 hover:bg-slate-900 text-amber-400 text-xs font-black rounded-xl border border-slate-800 flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-98 transition-all shrink-0"
            title="Open running jobs to print packing slip"
          >
            <Printer className="w-4 h-4 text-amber-400" />
            <span>Print Packing Slip</span>
          </button>
        </div>

        {/* Orders List / Empty State */}
        {displayedOrders.length === 0 ? (
          <div className="border-2 border-dashed border-slate-200 rounded-2xl p-10 text-center space-y-2 bg-slate-50/50">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
              <Package className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-700">No orders found in this view</p>
            <p className="text-xs text-slate-400">
              {activeNavTab === 'new_orders'
                ? 'All incoming sales orders have been routed to their respective factory lines.'
                : 'Orders will appear here as they advance through factory operations.'}
            </p>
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
                  data-order-id={order.masterOrderId || order.id}
                  className={`${isOrderCancelled(order) ? getAlternatingOrderCardClass(orderIndex, true) : order.isModifiedBySalesRep ? 'bg-green-100 border-2 border-green-700 shadow-md ring-1 ring-green-300' : order.isModifiedByAdmin ? 'bg-sky-100 border-2 border-sky-700 shadow-md ring-1 ring-sky-300' : getAlternatingOrderCardClass(orderIndex)} rounded-xl sm:rounded-2xl p-2 sm:p-3 hover:border-amber-400 hover:shadow-xs transition-all space-y-2 relative overflow-hidden`}
                >
                  {/* Urgent Overlapping Stamp for active running orders */}
                  {!isOrderCompleted && (
                    <UrgentStamp isEmergency={uInfo.isEmergency} isTodayUrgent={uInfo.isTodayUrgent} remainingDays={uInfo.remainingDays} />
                  )}

                  {/* Big CANCELED stamp watermark if order is cancelled */}
                  {isOrderCancelled(order) && (
                    <div className="absolute top-6 right-6 z-20 pointer-events-none select-none rotate-[-12deg] border-4 border-rose-600/95 bg-rose-50/95 text-rose-700 px-5 py-2 rounded-xl shadow-xl font-black font-mono tracking-widest text-lg sm:text-2xl uppercase">
                      ❌ CANCELLED ORDER
                    </div>
                  )}

                  {/* Option B: informational badges never block old stages. */}
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    {order.piRequired && order.piStatus !== 'PI_APPROVED' && <span className="px-2 py-1 bg-amber-50 text-amber-900 border border-amber-300 rounded-md">PI {order.piStatus || 'PENDING'} — Check</span>}
                    {order.piReviewRecommendedAt && <span className="px-2 py-1 bg-orange-50 text-orange-900 border border-orange-300 rounded-md">Review existing PI</span>}
                    {order.responsibleMemberName && <span className="px-2 py-1 bg-blue-50 text-blue-900 rounded-md">Responsible: {order.responsibleMemberName}</span>}
                    {order.productionReportedQty !== undefined && order.materialIssuedQty !== undefined && order.productionReportedQty !== order.materialIssuedQty && <span className="px-2 py-1 bg-rose-50 text-rose-900 rounded-md">Production variance {order.productionReportedQty - order.materialIssuedQty}</span>}
                    {order.factoryStage === 'completed' && <span className="px-2 py-1 bg-indigo-50 text-indigo-900 rounded-md">Delivery: {order.deliveryStatus === 'DELIVERED' ? 'Delivered' : 'Not confirmed'}</span>}
                  </div>
                  {/* Pending Cancellation Warning Banner */}
                  {order.approvalPendingStatus === 'PENDING_CANCELLATION' && (
                    <div className="bg-amber-50 border border-amber-300 p-2 sm:p-2.5 rounded-xl text-xs flex items-center gap-2 text-amber-900 font-bold mb-1.5">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 animate-spin" />
                      <span>⏳ Cancellation Request Pending Admin Approval: "{order.cancellationReason || (order.pendingApproval as any)?.reason}"</span>
                    </div>
                  )}

                  {/* Single Unified Header: Shop Title + Metadata / Status */}
                  <div className="pb-1.5 border-b border-slate-100 space-y-1">
                    {/* Primary Card Title: Shop Logo + Big Shop Name */}
                    <ShopCardTitle
                      shopName={order.customerShopName || order.shopName}
                      shopLogoUrl={order.shopLogoUrl || (order as any).customerPhotoUrl}
                      city={order.city || order.customerCity}
                    />

                    {/* Order ID & Status Bar (Mobile + Desktop Responsive) */}
                    {/* Mobile View */}
                    <div className="sm:hidden flex items-center justify-between gap-1.5 w-full pt-0.5">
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
                        {order.factoryDivision && (() => {
                          const isSkd = order.factoryDivision === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD' || order.orderType === 'SKD';
                          return (
                            <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider shrink-0 ${
                              isSkd ? 'bg-blue-600 text-white' : 'bg-red-600 text-white'
                            }`}>
                              {isSkd ? 'SKD' : 'Finish'}
                            </span>
                          );
                        })()}
                        {(() => {
                          const mobileBadge = getMobileCircleDaysBadge(order);
                          return (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-tight shrink-0 shadow-2xs ${mobileBadge.badgeColorClass}`}>
                              {mobileBadge.label}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="text-right font-mono text-[10px] text-slate-500 shrink-0 leading-tight">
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
                      {order.factoryDivision && (() => {
                        const isSkd = order.factoryDivision === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD' || order.orderType === 'SKD';
                        return (
                          <span className={`text-xs font-black uppercase px-2.5 py-0.5 rounded-full tracking-wider shrink-0 ${
                            isSkd ? 'bg-blue-600 text-white' : 'bg-red-600 text-white'
                          }`}>
                            {isSkd ? 'SKD' : 'Finish'}
                          </span>
                        );
                      })()}
                      <div className="font-mono text-xs text-slate-500 shrink-0 leading-tight flex items-center gap-1.5">
                        <span className="font-bold text-slate-700">{order.date}</span>
                        <span className="text-[10px] text-slate-400">{order.time}</span>
                      </div>
                      {isOrderCompleted ? (
                        <span className={`text-xs font-black font-sans px-2.5 py-0.5 rounded-md uppercase tracking-wide shrink-0 ${perfInfo.badgeColorClass}`}>
                          {perfInfo.label}
                        </span>
                      ) : (
                        <span className="text-xs font-black font-mono text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md shrink-0">
                          Timeline: {order.deliveryTimeline !== undefined ? order.deliveryTimeline : 4} Days ({uInfo.label})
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
                        hideMatrixTitle={true}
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
                                className="w-full py-2.5 px-3 bg-white hover:bg-rose-50 active:scale-[0.99] text-rose-700 hover:text-rose-800 border border-rose-300 font-bold text-xs sm:text-sm rounded-xl shadow-2xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
                              >
                                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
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
                                  className="w-full py-2 px-3 bg-white hover:bg-rose-50 active:scale-[0.99] text-rose-700 hover:text-rose-800 border border-rose-300 font-bold text-xs rounded-xl shadow-2xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
                                >
                                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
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

                    const canChangeRoute = !isCompletedOrDispatched && !isAcceptedAndProcessing;

                    if (!canChangeRoute) return null;

                    return (
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setRoutingOrder(order);
                            setSelectedDivision(order.factoryDivision === 'PRODUCTION_LINE' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE');
                          }}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg border border-slate-300 flex items-center gap-1.5 cursor-pointer transition-colors ml-auto"
                          title="Transfer order to another department"
                        >
                          <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                          <span>Edit Department / Transfer</span>
                        </button>
                      </div>
                    );
                  })()}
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
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    onClick={() => setSelectedDivision('PRODUCTION_LINE')}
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
                    onClick={() => setSelectedDivision('RAW_MATERIAL')}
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
                </div>
              </div>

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
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 my-auto max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between shrink-0 border-b border-slate-800">
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm text-white">Full Order Details: #{inspectingOrder.id}</h3>
                  {inspectingOrder.factoryDivision && (
                    <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full shadow-xs tracking-wider ${
                      inspectingOrder.factoryDivision === 'RAW_MATERIAL' || inspectingOrder.orderSource === 'DIRECT_SKD'
                        ? 'bg-blue-600 text-white'
                        : 'bg-red-600 text-white'
                    }`}>
                      {inspectingOrder.factoryDivision === 'RAW_MATERIAL' || inspectingOrder.orderSource === 'DIRECT_SKD' ? 'SKD Line' : 'Production Finish'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-amber-400 font-mono mt-0.5 truncate">
                  Client: {inspectingOrder.customerShopName || inspectingOrder.customerName} ({inspectingOrder.customerCity || 'Surat'})
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setDirectPrintOrder(inspectingOrder)}
                  className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-lg transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  title="Print packing slip"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-950" />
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
                  onClick={() => setInspectingOrder(null)} 
                  className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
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
                  {inspectingOrder.orderStatus === 'completed' && (
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-2 flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-indigo-900 font-bold">
                        Delivery: {inspectingOrder.deliveryStatus === 'DELIVERED' ? 'Delivered and confirmed' : 'Awaiting receipt confirmation'}
                        {inspectingOrder.deliveredAt && ' · ' + inspectingOrder.deliveredAt}
                      </span>
                      {inspectingOrder.deliveryStatus !== 'DELIVERED' && (
                        <button type="button" onClick={() => confirmReceipt(inspectingOrder)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-700 text-white font-bold">
                          Confirm Received
                        </button>
                      )}
                    </div>
                  )}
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
                    {(() => {
                      const isDirectSkd = inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL' || inspectingOrder.orderType === 'SKD';
                      const activeItemsForTotals = (inspectingOrder.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);
                      const sumOrdQty = activeItemsForTotals.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
                      const sumReadyStock = activeItemsForTotals.reduce((s, i) => s + (isDirectSkd ? 0 : (Number(i.readyStockQty) || 0)), 0);
                      const sumIssuedQty = activeItemsForTotals.reduce((s, i) => s + (Number(i.producedQuantity ?? i.issuedQuantity ?? i.actualIssuedQty ?? i.toManufactureQty) || 0), 0);
                      const sumDeliverable = activeItemsForTotals.reduce((s, i) => {
                        const r = isDirectSkd ? 0 : (Number(i.readyStockQty) || 0);
                        const p = Number(i.producedQuantity ?? i.issuedQuantity ?? i.actualIssuedQty ?? i.toManufactureQty) || 0;
                        return s + (isDirectSkd ? p : (r + p));
                      }, 0);

                      return (
                        <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                          <MatrixScrollContainer minWidth="min-w-[800px]" maxHeightClass="max-h-96">
                            <table className="w-full min-w-[800px] text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-200/90 text-slate-950 font-extrabold uppercase tracking-wider text-[10px] border-b-2 border-slate-300 sticky top-0 z-10 shadow-2xs">
                                  <th className="p-2.5 w-10 text-center text-slate-950">#</th>
                                  <th className="p-2.5 min-w-[120px] text-slate-950">Supply Type</th>
                                  <th className="p-2.5 min-w-[180px] text-slate-950">Product Description & Specs</th>
                                  <th className="p-2.5 text-right min-w-[80px] text-slate-950">Ordered Qty</th>
                                  <th className="p-2.5 text-right min-w-[80px] text-emerald-900">Ready Stock</th>
                                  <th className="p-2.5 text-right min-w-[80px] text-blue-900">To Make / Issued</th>
                                  <th className="p-2.5 text-right min-w-[90px] text-amber-950 bg-amber-100/50">Deliverable Qty</th>
                                  <th className="p-2.5 text-right min-w-[90px] text-slate-950">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-xs">
                                {(inspectingOrder.items || []).map((it, idx) => {
                                  const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
                                  const ordQty = Number(it.quantity) || 0;
                                  const itemReady = isDirectSkd ? 0 : (it.readyStockQty ?? 0);
                                  const itemProduced = isRej ? 0 : (it.producedQuantity !== undefined 
                                    ? it.producedQuantity 
                                    : (it.issuedQuantity !== undefined 
                                      ? it.issuedQuantity 
                                      : (it.actualIssuedQty !== undefined 
                                        ? it.actualIssuedQty 
                                        : (it.toManufactureQty !== undefined ? it.toManufactureQty : Math.max(0, ordQty - itemReady)))));
                                  const itemDeliverableQty = isRej ? 0 : (isDirectSkd ? itemProduced : (itemReady + itemProduced));

                                  const modelStr = (it.modelNumber || '').trim();
                                  const rawSupplyTag = String(it.supplyType || it.supply_type || it.supplyPrefix || it.itemType || '');
                                  const supplyTypeLabel = /housing/i.test(rawSupplyTag) ? 'Housing' : (isDirectSkd || /skd/i.test(rawSupplyTag) ? 'SKD' : 'Finish');

                                  return (
                                    <tr 
                                      key={idx} 
                                      className={`transition-colors ${
                                        isRej ? 'bg-rose-50/70 text-slate-400 line-through decoration-rose-500 decoration-2 opacity-75' : 'hover:bg-amber-50/30 text-slate-800'
                                      }`}
                                    >
                                      <td className="p-2.5 text-center font-mono font-bold text-slate-400">{idx + 1}</td>
                                      <td className={`p-2.5 font-mono font-bold ${isRej ? 'text-slate-400 line-through' : 'text-amber-900'} break-words`}>
                                        {supplyTypeLabel}
                                      </td>
                                      <td className="p-2.5 break-words whitespace-normal">
                                        <div className={`font-bold text-slate-900 ${isRej ? 'line-through text-slate-400' : ''}`}>{formatOrderItemLine(it, { includeSupplyType: false })}</div>
                                        {it.notes && <div className="text-[10px] text-slate-400 italic mt-0.5">Note: {it.notes}</div>}
                                      </td>
                                      <td className="p-2.5 text-right font-bold font-mono">
                                        {isRej ? (
                                          <span className="line-through text-slate-400">{it.quantity}</span>
                                        ) : (
                                          <span className="text-slate-900 font-bold">{it.quantity} pcs</span>
                                        )}
                                      </td>
                                      <td className="p-2.5 text-right font-mono text-emerald-700 font-bold bg-emerald-50/20">
                                        {isRej ? '0 pcs' : `${itemReady} pcs`}
                                      </td>
                                      <td className="p-2.5 text-right font-mono text-blue-800 font-bold bg-blue-50/20">
                                        {isRej ? '0 pcs' : `${itemProduced} pcs`}
                                      </td>
                                      <td className="p-2.5 text-right font-mono text-amber-950 font-black bg-amber-100/50">
                                        {isRej ? '0 pcs' : `${itemDeliverableQty} pcs`}
                                      </td>
                                      <td className="p-2.5 text-right">
                                        {isRej ? (
                                          <span className="no-underline px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-100 text-rose-700 border border-rose-200 uppercase tracking-wider inline-block">
                                            REJECTED
                                          </span>
                                        ) : (
                                          <span className="no-underline px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase tracking-wide inline-block">
                                            ACTIVE
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                              <tfoot>
                                <tr className="bg-slate-200/95 text-slate-950 font-bold border-t-2 border-amber-500 sticky bottom-0 z-10 shadow-2xs">
                                  <td colSpan={3} className="p-3 uppercase tracking-wider text-[11px] text-slate-950 font-black">
                                    Total Quantities Summary:
                                  </td>
                                  <td className="p-3 text-right font-mono text-xs text-slate-950 font-black">
                                    {sumOrdQty} pcs
                                  </td>
                                  <td className="p-3 text-right font-mono text-xs text-emerald-900 font-black bg-emerald-100/40">
                                    {sumReadyStock} pcs
                                  </td>
                                  <td className="p-3 text-right font-mono text-xs text-blue-950 font-black bg-blue-100/40">
                                    {sumIssuedQty} pcs
                                  </td>
                                  <td className="p-3 text-right font-mono text-sm text-amber-950 font-black bg-amber-200/60 border-l border-amber-300">
                                    {sumDeliverable} pcs
                                  </td>
                                  <td className="p-3 text-right text-slate-950 font-bold text-xs">
                                    -
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </MatrixScrollContainer>
                        </div>
                      );
                    })()}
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
                  <OrderStagePhotosGrid 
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
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULLSCREEN BLOCKING ALERT OVERLAY (Admin Order Modification Alert) */}
      {activeAlerts.length > 0 && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-4 bg-slate-950/95 text-white backdrop-blur-md">
          <div className={`w-full max-w-xl border-4 rounded-3xl p-6 sm:p-8 space-y-6 text-center shadow-2xl ${activeAlerts[0]?.colorVariant === 'admin-edit' ? 'bg-emerald-50 border-emerald-600 shadow-emerald-900/20' : 'bg-sky-50 border-sky-600 shadow-sky-900/20'}`}>
            <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto border-2 animate-pulse ${activeAlerts[0]?.colorVariant === 'admin-edit' ? 'bg-emerald-100 text-emerald-700 border-emerald-600' : 'bg-sky-100 text-sky-700 border-sky-600'}`}>
              <AlertTriangle className="w-10 h-10 animate-bounce" />
            </div>

            <div className="space-y-2">
              <h2 className={`text-2xl sm:text-3xl font-black tracking-tight ${activeAlerts[0]?.colorVariant === 'admin-edit' ? 'text-emerald-900' : 'text-sky-900'}`}>
                ORDER SPECIFICATION CHANGES!
              </h2>
              <p className="text-slate-800 font-extrabold text-sm sm:text-base">
                {activeAlerts[0]?.updatedBy || (activeAlerts[0]?.colorVariant === 'admin-edit' ? 'Admin' : 'Sales Representative')} modified the specifications or quantities of this active order.
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <span className="text-slate-600 text-xs block font-bold uppercase">Impacted Order ID</span>
              <span className={`font-mono font-black text-xl sm:text-2xl tracking-wider block mt-1 ${activeAlerts[0]?.colorVariant === 'admin-edit' ? 'text-emerald-900' : 'text-sky-900'}`}>
                #{activeAlerts[0].orderId}
              </span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed font-semibold">
              The specifications for this order have been updated. You must acknowledge this notice to review the revised order requirements.
            </p>

            <button
              onClick={() => handleAcknowledgeAlert(activeAlerts[0].id, activeAlerts[0].orderId)}
              className={`w-full py-4 active:scale-[0.98] text-slate-950 font-black text-sm rounded-2xl shadow-lg cursor-pointer transition-all uppercase tracking-wider flex items-center justify-center gap-2 ${activeAlerts[0]?.colorVariant === 'admin-edit' ? 'bg-emerald-300 hover:bg-emerald-400 shadow-emerald-700/20' : 'bg-sky-300 hover:bg-sky-400 shadow-sky-700/20'}`}
            >
              <Check className="w-5 h-5 stroke-[2.5]" />
              <span>OK, Accept & View Changes</span>
            </button>
          </div>
        </div>
      )}

      {/* MODAL 3: Factory Head Cancellation / Rejection Request Modal */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-lg my-auto max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-500" />
                <h3 className="font-bold text-sm">Cancel / Reject Order #{cancellingOrder.masterOrderId || cancellingOrder.id}</h3>
              </div>
              <button onClick={() => setCancellingOrder(null)} className="text-slate-400 hover:text-white p-1 cursor-pointer">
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

