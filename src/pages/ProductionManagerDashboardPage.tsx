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
import { calculateItemQuantities, calculateOrderDeliverableQty, calculateOrderAcceptedQty, calculatePipelineItemQuantities, hasRecordedMaterialIssue } from '../utils/orderQuantityUtils';
import { 
  usePipelineMonthFilter, 
  isItemInSelectedMonth, 
  sortByOldestFirst 
} from '../utils/pipelineDateUtils';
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
import { PipelineDistributionCards, DistributionCardItem } from '../components/dashboard/PipelineDistributionCards';
import { OrderItemMatrixTable } from '../components/dashboard/OrderItemMatrixTable';
import { MatrixScrollContainer } from '../components/common/MatrixScrollContainer';
import { compressImageFile } from '../utils/imageCompression';
import { ShopCardTitle } from '../components/dashboard/ShopCardTitle';
import { PhotoUploadModal } from '../components/dashboard/PhotoUploadModal';
import { useDocumentViewer } from '../context/DocumentViewerContext';
import { sortOrdersByUrgency, getOrderUrgencyInfo, getCompletedOrderPerformanceInfo, getMobileCircleDaysBadge, DUE_DAYS_OPTIONS, filterOrdersByDueDays } from '../utils/urgencyUtils';
import { UrgentStamp } from '../components/dashboard/UrgentStamp';
import { UniversalOrderSearchPage } from './UniversalOrderSearchPage';
import { OrderStagePhotosGrid } from '../components/dashboard/OrderStagePhotosGrid';
import { AuthenticatedMediaImage } from '../components/common/AuthenticatedMediaImage';
import { getStaffAuthHeaders, getThumbnailMediaUrl } from '../utils/privateMedia';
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
  const { openDocumentViewer } = useDocumentViewer();

  const [activeNavTab, setActiveNavTab] = useState<string>(() => getAppNavigationSnapshotValue('hocDashboardTab', 'new_orders', ['order_search', 'new_orders', 'production_line', 'ready_stock', 'qc_queue', 'packing_dispatch', 'completed', 'all_orders'] as const));
  useNotificationCategoryRead('PRODUCTION_TEAM', getNotificationCategoryForTab('PRODUCTION_TEAM', activeNavTab));
  useNotificationTargetListener(['production-manager'], target => {
    const category = getNotificationCategory({ ...target, role: 'PRODUCTION_TEAM' });
    const tab = category === 'production_material' ? 'ready_stock' : category === 'production_qc' ? 'qc_queue' : 'new_orders';
    setActiveNavTab(tab);
    setActiveStage('all');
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
  const [searchQuery, setSearchQuery] = useState('');
  const [orderSortOption, setOrderSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');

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

  // Modal 1: Ready Stock Check & Manufacturing Qty Request
  const [stockCheckOrder, setStockCheckOrder] = useState<OrderRecord | null>(null);
  const [itemSplits, setItemSplits] = useState<Array<{
    id?: string;
    modelNumber: string;
    productName: string;
    variant?: string;
    orderedQty: number;
    readyStockQty: number;
    toManufactureQty: number;
    isRejected?: boolean;
    rejected?: boolean;
    status?: string;
    originalQty?: number;
  }>>([]);
  const [readyStockInput, setReadyStockInput] = useState<string>('0');
  const [manufacturingInput, setManufacturingInput] = useState<string>('');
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
  const [transporterName, setTransporterName] = useState<string>('');
  const [lrNumber, setLrNumber] = useState<string>('');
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

  // Fullscreen Alert Overlay state
  const [activeAlerts, setActiveAlerts] = useDashboardSnapshotState<any[]>('production-manager:alerts', []);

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
      const res = await fetch('/api/admin/alerts?role=PRODUCTION_TEAM', {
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
        body: JSON.stringify({ role: 'PRODUCTION_TEAM' })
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
        const incomingCount = list.filter(o => o.factoryDivision === 'PRODUCTION_LINE' && o.factoryStage === 'order_confirmed').length;
        if (hasInitializedRef.current && prevIncomingCountRef.current !== null && incomingCount > prevIncomingCountRef.current) {
          playIncomingChime();
          setIncomingBanner('⚙️ New Production Order Incoming!');
          setTimeout(() => setIncomingBanner(null), 6000);
        }
        prevIncomingCountRef.current = incomingCount;
        hasInitializedRef.current = true;
        setOrders(prev => {
          if (JSON.stringify(prev) === JSON.stringify(mergedList)) {
            return prev;
          }
          return mergedList;
        });
      }
    } catch (e) {
      console.warn('Error fetching production orders:', e);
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
    fetchOrders(false);
    fetchActiveAlerts();
    const stopAlertRefresh = registerBackgroundRefresh(() => {
      if (inspectingOrderRef.current || packingOrderRef.current || dispatchOrderRef.current) return;
      return fetchActiveAlerts();
    }, 15000);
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

  // CORE RULE: Production Manager receives ONLY Production Line orders from Factory Manager
  const productionOrders = monthFilteredOrders.filter(o => 
    o.factoryDivision === 'PRODUCTION_LINE' || o.orderSource === 'PRODUCTION'
  );

  // Sub-stages for Production Line
  const newQueue = productionOrders.filter(o => 
    !isOrderCancelled(o) && (o.factoryStage === 'order_confirmed' || !o.factoryStage || o.factoryStage === 'new_order')
  );
  const stockCheckQueue = productionOrders.filter(o => 
    !isOrderCancelled(o) && (o.factoryStage === 'order_confirmed' || !o.factoryStage || o.factoryStage === 'new_order') && !o.readyStockQty && !o.materialRequestedQty
  );
  const materialReqQueue = productionOrders.filter(o => 
    !isOrderCancelled(o) && o.factoryStage === 'material_requested'
  );
  const materialIssuedQueue = productionOrders.filter(o => 
    !isOrderCancelled(o) && (o.factoryStage === 'material_issued' || o.productionStatus === 'MATERIAL_ISSUED')
  );
  const inProductionQueue = productionOrders.filter(o => 
    !isOrderCancelled(o) && (o.factoryStage === 'in_production' || o.productionStatus === 'STARTED')
  );
  const qcQueue = productionOrders.filter(o => 
    !isOrderCancelled(o) && o.factoryStage === 'qc_inspection'
  );
  const packingQueue = productionOrders.filter(o => 
    !isOrderCancelled(o) && o.factoryStage === 'packing'
  );
  const dispatchQueue = productionOrders.filter(o => 
    !isOrderCancelled(o) && o.factoryStage === 'dispatch'
  );
  const completedQueue = productionOrders.filter(o => 
    isOrderCancelled(o) || o.factoryStage === 'completed' || o.orderStatus === 'completed'
  );

  // Pipeline Distribution Cards (Exact Sales Rep CRM aesthetic)
  const distributionCards: DistributionCardItem[] = [
    { id: 'stock_check', label: '1. New / Stock Check', count: dashboardStageCounts.production_stock_check ?? stockCheckQueue.length, colorClass: 'text-amber-600' },
    { id: 'mat_req', label: '2. Awaiting Material', count: dashboardStageCounts.production_material_requested ?? materialReqQueue.length, colorClass: 'text-orange-600' },
    { id: 'mat_issued', label: '3. Material Received', count: dashboardStageCounts.production_material_issued ?? materialIssuedQueue.length, colorClass: 'text-cyan-600' },
    { id: 'in_prod', label: '4. In Production', count: dashboardStageCounts.production_in_production ?? inProductionQueue.length, colorClass: 'text-blue-600' },
    { id: 'qc', label: '5. QC Inspection', count: dashboardStageCounts.production_qc_inspection ?? qcQueue.length, colorClass: 'text-indigo-600' },
    { id: 'packing', label: '6. Packaging', count: dashboardStageCounts.production_packing ?? packingQueue.length, colorClass: 'text-pink-600' },
    { id: 'dispatch', label: '7. Dispatch Ready', count: dashboardStageCounts.production_dispatch ?? dispatchQueue.length, colorClass: 'text-rose-600' },
    { id: 'completed', label: '8. Completed ✓', count: dashboardStageCounts.production_completed ?? completedQueue.length, colorClass: 'text-emerald-600' },
    { id: 'total_prod', label: '9. Production Total', count: totalOrderCount, colorClass: 'text-slate-800' }
  ];

  // Pipeline Stage Tabs (First is 1. New / Stock Check, All Orders is LAST)
  const stageTabs: PipelineStageTabItem[] = [
    { id: 'stock_check', label: '1. New / Stock Check', count: dashboardStageCounts.production_stock_check ?? stockCheckQueue.length },
    { id: 'material_requested', label: '2. Material Requested', count: dashboardStageCounts.production_material_requested ?? materialReqQueue.length },
    { id: 'material_issued', label: '3. Material Issued', count: dashboardStageCounts.production_material_issued ?? materialIssuedQueue.length },
    { id: 'in_production', label: '4. In Production', count: dashboardStageCounts.production_in_production ?? inProductionQueue.length },
    { id: 'qc_inspection', label: '5. QC Check', count: dashboardStageCounts.production_qc_inspection ?? qcQueue.length },
    { id: 'packing', label: '6. Packing', count: dashboardStageCounts.production_packing ?? packingQueue.length },
    { id: 'dispatch', label: '7. Delivery / Dispatch', count: dashboardStageCounts.production_dispatch ?? dispatchQueue.length },
    { id: 'completed', label: '8. Completed / Cancelled', count: dashboardStageCounts.production_completed ?? completedQueue.length },
    { id: 'all', label: 'All Orders', count: dashboardStageCounts.production_total ?? productionOrders.length }
  ];

  const navItems: NavItem[] = [
    { id: 'order_search', label: 'Universal Order Search', icon: Search },
    { id: 'new_orders', label: '1. New / Stock Check', icon: Clock, badge: (dashboardStageCounts.production_stock_check ?? stockCheckQueue.length) || undefined },
    { id: 'production_line', label: '2. Active Production Line', icon: Factory, badge: dashboardStageCounts.production_in_production ?? inProductionQueue.length },
    { id: 'ready_stock', label: '3. Material Requests & Issues', icon: Boxes, badge: ((dashboardStageCounts.production_material_requested ?? materialReqQueue.length) + (dashboardStageCounts.production_material_issued ?? materialIssuedQueue.length)) || undefined },
    { id: 'qc_queue', label: '4. QC Inspection', icon: ShieldCheck, badge: (dashboardStageCounts.production_qc_inspection ?? qcQueue.length) || undefined },
    { id: 'packing_dispatch', label: '5. Packing & Dispatch', icon: Truck, badge: ((dashboardStageCounts.production_packing ?? packingQueue.length) + (dashboardStageCounts.production_dispatch ?? dispatchQueue.length)) || undefined },
    { id: 'completed', label: '6. Completed / Cancelled', icon: CheckCircle2, badge: dashboardStageCounts.production_completed ?? completedQueue.length },
    { id: 'all_orders', label: '7. All Production Orders', icon: Layers, badge: dashboardStageCounts.production_total ?? productionOrders.length }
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
      return !isOrderCancelled(order) && (order.factoryStage === 'order_confirmed' || !order.factoryStage || order.factoryStage === 'new_order') && !order.readyStockQty && !order.materialRequestedQty;
    }
    if (activeNavTab === 'ready_stock') {
      return !isOrderCancelled(order) && (order.factoryStage === 'material_requested' || order.factoryStage === 'material_issued');
    }
    if (activeNavTab === 'qc_queue') {
      return !isOrderCancelled(order) && order.factoryStage === 'qc_inspection';
    }
    if (activeNavTab === 'packing_dispatch') {
      return !isOrderCancelled(order) && (order.factoryStage === 'packing' || order.factoryStage === 'dispatch');
    }
    if (activeNavTab === 'completed') {
      return isOrderCancelled(order) || order.factoryStage === 'completed' || order.orderStatus === 'completed';
    }
    if (activeNavTab === 'all_orders') {
      return true;
    }

    // Default: 'production_line' view with stage tabs
    if (activeStage === 'all') return true;
    if (activeStage === 'completed') return isOrderCancelled(order) || order.factoryStage === 'completed' || order.orderStatus === 'completed';
    if (isOrderCancelled(order)) return false;
    if (activeStage === 'stock_check') return (order.factoryStage === 'order_confirmed' || !order.factoryStage || order.factoryStage === 'new_order') && !order.readyStockQty && !order.materialRequestedQty;
    return order.factoryStage === activeStage;
  });

  // Action 1: Open Stock Check Modal
  const handleOpenStockCheck = (order: OrderRecord) => {
    setStockCheckOrder(order);
    const initialSplits = (order.items || []).map((it, idx) => {
      const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
      const qty = isRej ? 0 : (Number(it.quantity) || 1);
      const ready = isRej ? 0 : (it.readyStockQty ?? 0);
      const make = isRej ? 0 : (it.toManufactureQty ?? Math.max(0, qty - ready));
      return {
        id: it.id || `item-${order.masterOrderId || order.id}-${idx + 1}`,
        itemIndex: idx,
        modelNumber: it.modelNumber,
        productName: it.productName,
        variant: it.variant,
        orderedQty: isRej ? 0 : qty,
        originalQty: Number(it.quantity) || 0,
        isRejected: isRej,
        readyStockQty: ready,
        toManufactureQty: make
      };
    });
    setItemSplits(initialSplits);
    const totalReady = initialSplits.reduce((acc, it) => acc + it.readyStockQty, 0);
    const totalMake = initialSplits.reduce((acc, it) => acc + it.toManufactureQty, 0);
    setReadyStockInput(totalReady.toString());
    setManufacturingInput(totalMake.toString());
    setStockCheckNotes('');
    setRequestFinishedStockChange(false);
    setFinishedStockChangeNotes('');
  };

  // Action 1 Submit: Submit Material Request for Manufacturing Qty ONLY
  const handleConfirmStockCheck = async () => {
    if (!stockCheckOrder) return;
    const totalReady = itemSplits.reduce((acc, it) => acc + it.readyStockQty, 0);
    const totalMake = itemSplits.reduce((acc, it) => acc + it.toManufactureQty, 0);

    if (requestFinishedStockChange && totalReady > 0 && !finishedStockChangeNotes.trim()) {
      alert('Describe the finished-stock color/specification change before submitting.');
      return;
    }

    if (totalReady + totalMake <= 0) {
      alert('Total Deliverable Quantity (Ready Stock + Manufacturing Qty) must be greater than zero.');
      return;
    }

    setSubmittingStockCheck(true);
    try {
      const res = await fetch(`/api/orders/${stockCheckOrder.id}/production-stock-check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          readyStockQty: totalReady,
          manufacturingQty: totalMake,
          itemStockSplits: itemSplits.map((it, idx) => ({
            id: it.id,
            itemIndex: idx,
            modelNumber: it.modelNumber,
            productName: it.productName,
            orderedQty: it.orderedQty,
            readyStockQty: it.readyStockQty,
            toManufactureQty: it.toManufactureQty,
            isRejected: it.isRejected
          })),
          notes: stockCheckNotes,
          finishedStockChangeRequested: requestFinishedStockChange && totalReady > 0,
          finishedStockChangeNotes: requestFinishedStockChange && totalReady > 0 ? finishedStockChangeNotes.trim() : '',
          updatedBy: memberUser?.name || 'Gopal Verma (Production Supervisor)'
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save ready stock check.');
      }
      if (totalMake === 0) {
        alert(requestFinishedStockChange && totalReady > 0
          ? `100% Ready stock available (${totalReady} units). A separate Finished Stock Change JV was sent to Accounting; the order is routed directly to QC.`
          : `100% Ready stock available (${totalReady} units, 0 to manufacture)! Order automatically routed directly to QC inspection.`);
        setActiveStage('qc_inspection');
      } else {
        alert(requestFinishedStockChange && totalReady > 0
          ? `Ready stock checked (${totalReady} units). A separate Finished Stock Change JV was sent to Accounting, and the material request for ${totalMake} units was sent to Store Keeper.`
          : `Ready stock checked (${totalReady} units) and Material Request submitted to Store Keeper for ${totalMake} units!`);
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
      const res = await fetch(`/api/orders/${acceptingMaterialOrder.id}/production-accept-material`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: acceptMaterialNotes,
          updatedBy: memberUser?.name || 'Gopal Verma (Production Supervisor)'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to accept materials');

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
      const res = await fetch(`/api/orders/${completingOrder.id}/production-complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          producedQuantity: pQty,
          notes: completeNotes,
          updatedBy: memberUser?.name || 'Gopal Verma (Production Supervisor)'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete production');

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
      const res = await fetch(`/api/orders/${qcOrder.id}/qc-verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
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
      if (!res.ok) throw new Error(data.error || 'Failed to complete QC');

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
      const res = await fetch(`/api/orders/${packingOrder.id}/packing-done`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoUrl: urls[0],
          photoUrls: urls,
          notes: 'Assembly packaging verified and boxed',
          updatedBy: memberUser?.name || 'Gopal Verma (Production Supervisor)'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save packing photo(s)');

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
      const res = await fetch(`/api/orders/${dispatchOrder.id}/dispatch-done`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parcelPhotoUrl: parcelPhotos[0],
          parcelPhotoUrls: parcelPhotos,
          biltyPhotoUrl: biltyPhoto || '',
          transporterName: transporterName.trim(),
          lrNumber: lrNumber.trim(),
          isLocalDelivery,
          noBiltyRequired: isLocalDelivery,
          notes: isLocalDelivery ? 'Local delivery dispatch' : 'Production parcel dispatched to logistics transporter',
          updatedBy: memberUser?.name || 'Gopal Verma (Production Supervisor)'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch order');

      alert(`Order #${dispatchOrder.masterOrderId || dispatchOrder.id} dispatched with ${parcelPhotos.length} parcel photo(s)${biltyPhoto ? ' and bilty photo' : ''}!`);
      setActiveStage('completed');
      setDispatchOrder(null);
      setParcelPhotos([]);
      setBiltyPhoto('');
      setTransporterName('');
      setLrNumber('');
      setIsLocalDelivery(false);
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Error confirming dispatch');
    } finally {
      setSubmittingDispatch(false);
    }
  };

  return (
    <OperationalDashboardLayout
      departmentTitle="Production Manager"
      departmentCode="HOC-PM-101"
      userName={memberUser?.name || 'Production Manager'}
      userEmployeeId={memberUser?.memberId || ''}
      userMobile={memberUser?.mobile || ''}
      navItems={navItems}
      activeNavTab={activeNavTab}
      onSelectNavTab={(tabId) => {
        setActiveNavTab(tabId);
        setActiveStage('all');
      }}
      onSyncData={handleSyncData}
      onLogout={logout}
      syncing={syncing}
      embeddedInAdmin={embeddedInAdmin}
      onScanClick={() => setIsScannerOpen(true)}
    >
      {incomingBanner && (
        <div className="mb-4 bg-blue-600 text-white font-bold px-4 py-3 rounded-xl shadow-lg flex items-center justify-between animate-bounce">
          <span>{incomingBanner}</span>
          <button onClick={() => setIncomingBanner(null)} className="text-white bg-blue-700 px-2 py-1 rounded-lg text-sm">Dismiss</button>
        </div>
      )}
      {activeNavTab === 'order_search' ? (
        <UniversalOrderSearchPage
          setCurrentView={setCurrentView}
          onBack={() => setActiveNavTab('new_orders')}
          staffRole="PRODUCTION_TEAM"
          staffName={memberUser?.name || 'Gopal Verma'}
        />
      ) : activeNavTab === 'profile_settings' ? (
        <div className="p-2 sm:p-4 md:p-6">
          <StaffProfileSettingsSection roleName="Production Manager" />
        </div>
      ) : (
      <div className="space-y-3 sm:space-y-6">
        {/* 1. Colorful Metric Distribution Cards (Screenshot 2 style) */}
        <PipelineDistributionCards
          cards={distributionCards}
          compactDesktop
          activeCardId={
            activeStage === 'stock_check' ? 'stock_check' :
            activeStage === 'material_requested' ? 'mat_req' :
            activeStage === 'material_issued' ? 'mat_issued' :
            activeStage === 'in_production' ? 'in_prod' :
            activeNavTab === 'qc_queue' ? 'qc' :
            activeStage === 'packing' ? 'packing' :
            activeStage === 'dispatch' ? 'dispatch' :
            activeStage === 'completed' || activeNavTab === 'completed' ? 'completed' :
            activeStage === 'all' ? 'total_prod' : undefined
          }
          onSelectCard={(id) => {
            if (id === 'stock_check') {
              setActiveNavTab('production_line');
              setActiveStage('stock_check');
            } else if (id === 'mat_req') {
              setActiveNavTab('production_line');
              setActiveStage('material_requested');
            } else if (id === 'mat_issued') {
              setActiveNavTab('production_line');
              setActiveStage('material_issued');
            } else if (id === 'in_prod') {
              setActiveNavTab('production_line');
              setActiveStage('in_production');
            } else if (id === 'qc') {
              setActiveNavTab('qc_queue');
              setActiveStage('all');
            } else if (id === 'packing') {
              setActiveNavTab('packing_dispatch');
              setActiveStage('packing');
            } else if (id === 'dispatch') {
              setActiveNavTab('packing_dispatch');
              setActiveStage('dispatch');
            } else if (id === 'completed') {
              setActiveNavTab('completed');
              setActiveStage('all');
            } else {
              setActiveNavTab('production_line');
              setActiveStage('all');
            }
          }}
        />

        {/* 2. Main Order Pipeline Card (rounded-2xl sm:rounded-3xl bg-white border) */}
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          {/* Stage Tabs with Live Data Sync */}
          <div className="p-2 sm:p-5 border-b border-slate-100 space-y-3">
            <PipelineStageTabs
              title="Production Line Assembly Pipeline"
              totalCount={productionOrders.length}
              stages={stageTabs}
              compactDesktop
              activeStageId={activeStage}
              onSelectStage={(s) => {
                setActiveStage(s);
                setActiveNavTab('production_line');
              }}
              onSyncData={handleSyncData}
              syncing={syncing}
            />

            {/* Clean Inline Search Bar & Month filter */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search order #, customer, model number, city..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-amber-400 focus:outline-hidden transition-all text-slate-800"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>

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
            </div>

          {/* Section Header */}
          <div className="p-2.5 sm:p-4 md:p-5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-xs sm:text-base text-slate-900">
                {activeNavTab === 'new_orders' && '1. New Incoming Orders (Pending Stock Check)'}
                {activeNavTab === 'ready_stock' && '2. Material Requests & Issues'}
                {activeNavTab === 'qc_queue' && '3. Technical Quality Control (QC) Queue'}
                {activeNavTab === 'packing_dispatch' && '4. Assembly Packaging & Dispatch Oversight'}
                {activeNavTab === 'completed' && '5. Completed Production Deliveries'}
                {activeNavTab === 'production_line' && 'Production Assembly Pipeline Orders'}
                {activeNavTab === 'all_orders' && 'All Production Orders'}
              </h2>
              <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full text-xs font-mono font-bold">
                {filteredOrders.length}
              </span>
            </div>
          </div>

          {/* Orders List */}
          {loading && orders.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm font-medium">
              <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              Loading production line pipeline...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              No production orders found matching the selected filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredOrders.map((order, orderIndex) => {
                const activeItems = (order.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);
                const rejectedItems = (order.items || []).filter(i => Boolean(i.isRejected || i.status === 'rejected' || i.rejected));
                const orderedQty = activeItems.length > 0 
                  ? activeItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)
                  : (order.totalOrderedQty || 100);
                const rQty = order.readyStockQty ?? 0;
                const mQty = order.toManufactureQty ?? Math.max(0, orderedQty - rQty);
                const issuedQty = order.materialIssuedQty ?? 0;
                const producedQty = order.producedQty ?? 0;
                const deliverableQty = calculateOrderDeliverableQty(order);

                const uInfo = getOrderUrgencyInfo(order);
                const perfInfo = getCompletedOrderPerformanceInfo(order);
                const cancelled = isOrderCancelled(order);
                const isOrderCompleted = cancelled || perfInfo.isCompleted;

                return (
                  <div key={order.id} id={`order-card-${order.id}`} data-order-id={order.masterOrderId || order.id} className={`${cancelled ? getAlternatingOrderCardClass(orderIndex, true) : order.isModifiedBySalesRep ? 'bg-green-100 border-2 border-green-700 shadow-md ring-1 ring-green-300' : order.isModifiedByAdmin ? 'bg-sky-100 border-2 border-sky-700 shadow-md ring-1 ring-sky-300' : getAlternatingOrderCardClass(orderIndex)} p-2 sm:p-4 md:p-6 transition-colors relative overflow-hidden rounded-2xl`}>
                    {cancelled && <div className="absolute top-5 right-5 z-20 pointer-events-none rotate-[-12deg] border-4 border-rose-600 bg-rose-50/95 px-4 py-2 text-rose-700 rounded-xl shadow-lg font-black tracking-widest text-lg sm:text-2xl">✕ CANCELLED ORDER</div>}
                    {/* Urgency Overlapping Stamp (Only for active running orders) */}
                    {!isOrderCompleted && (
                      <UrgentStamp isEmergency={uInfo.isEmergency} isTodayUrgent={uInfo.isTodayUrgent} remainingDays={uInfo.remainingDays} />
                    )}

                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Left: Order Info & Customer */}
                      <div className="space-y-2 flex-1">
                        {/* Primary Card Title: Shop Logo + Big Shop Name */}
                        <div className="pb-2 border-b border-slate-100">
                          <ShopCardTitle
                            shopName={order.customerShopName || order.shopName}
                            shopLogoUrl={order.shopLogoUrl || (order as any).customerPhotoUrl}
                            city={order.city || order.customerCity}
                          />
                        </div>

                        {/* Top Bar: Desktop (1 Row) vs Mobile (Single Row) */}
                        <div className="pb-1.5 border-b border-slate-100">
                          {/* MOBILE VIEW (Single Row: Order ID -> SKD/Finish Badge -> Circular Days Badge -> Date/Time) */}
                          <div className="sm:hidden flex items-center justify-between gap-1.5 w-full">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const oid = String(order.id);
                                  navigator.clipboard.writeText(oid);
                                  setCopyToast(`Order ID #${oid} copied!`);
                                  setTimeout(() => setCopyToast(''), 2000);
                                }}
                                title="Tap to copy Order ID"
                                className={`font-mono font-black text-xs text-amber-800 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 px-2 py-0.5 rounded-md border border-amber-300 shrink-0 cursor-pointer transition-colors ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}
                              >
                                #{order.id}
                              </button>
                              {(() => {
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

                          {/* DESKTOP VIEW (1 Single Row: Order ID -> SKD/Finish Logo -> Date/Time -> Delivery Timeline / Performance Tag) */}
                          <div className="hidden sm:flex sm:items-center gap-3 flex-wrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const oid = String(order.id);
                                navigator.clipboard.writeText(oid);
                                setCopyToast(`Order ID #${oid} copied!`);
                                setTimeout(() => setCopyToast(''), 2000);
                              }}
                              title="Tap to copy Order ID"
                              className={`font-mono font-black text-sm text-amber-800 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 px-2.5 py-0.5 rounded-lg border border-amber-300 shrink-0 cursor-pointer transition-colors ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}
                            >
                              #{order.id}
                            </button>
                            {(() => {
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
                              <span className={`text-xs font-black font-sans px-2.5 py-0.5 rounded-md uppercase tracking-wide shrink-0 ${cancelled ? 'bg-rose-100 border border-rose-300 text-rose-800' : perfInfo.badgeColorClass}`}>
                                {cancelled ? 'CANCELLED' : perfInfo.label}
                              </span>
                            ) : (
                              <span className="text-xs font-black font-mono text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md shrink-0">
                                Timeline: {order.deliveryTimeline !== undefined ? order.deliveryTimeline : 4} Days ({uInfo.label})
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Billing Status Badge */}
                        {!cancelled && order.billingStatus === 'BILLING_PENDING' && (
                          <div className="mb-1">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-slate-950">
                              Billing Pending in Accounting
                            </span>
                          </div>
                        )}

                        {order.productionRequisitionNotes && (
                          <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                            <strong className="inline text-[10px] uppercase tracking-wide">{order.productionRequisitionNoteBy || getInstructionAuthor(order, order.productionRequisitionNotes, 'PRODUCTION_STOCK_CHECK') || 'Legacy record'} (Stock): </strong>
                            <span className="whitespace-pre-wrap break-words">{order.productionRequisitionNotes}</span>
                          </div>
                        )}
                        {order.factoryStage === 'qc_inspection' && order.assemblyNotes && (
                          <div className="mt-2 rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs text-indigo-950">
                            <strong className="inline text-[10px] uppercase tracking-wide">{getInstructionAuthor(order, order.assemblyNotes, 'PRODUCTION_TO_QC') || 'Legacy record'} (Production): </strong>
                            <span className="whitespace-pre-wrap break-words">{order.assemblyNotes}</span>
                          </div>
                        )}

                        {/* Multi-Item Specifications Breakdown Matrix Table */}
                        <div className="mt-2">
                          <OrderItemMatrixTable
                            items={order.items || []}
                            isSkdOrder={order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL' || order.orderType === 'SKD'}
                            quantityResolver={(item) => calculatePipelineItemQuantities(item, order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL' || order.orderType === 'SKD', hasRecordedMaterialIssue(order))}
                            hideMatrixTitle={true}
                            headerAction={
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setInspectingOrder(order);
                                }}
                                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-lg flex items-center gap-1.5 cursor-pointer transition-all shadow-2xs active:scale-95 shrink-0"
                                title="View complete specifications and order details"
                              >
                                <Info className="w-3.5 h-3.5 shrink-0" />
                                <span>View Order</span>
                              </button>
                            }
                          />
                        </div>

                        {/* Attached Operations, Packing & Parcel Photos */}
                        <OrderStagePhotosGrid 
                          order={order} 
                          variant="compact" 
                          showTitle={false} 
                          className="pt-2"
                        />
                      </div>

                      {/* Right: Stage-Specific Action Buttons */}
                      <div className="flex flex-wrap lg:flex-col items-stretch justify-end gap-2 shrink-0">
                        {/* 1. If in order_confirmed or needs stock check */}
                        {cancelled ? (
                          <div className="px-3 py-2 text-xs font-black uppercase bg-rose-100 border border-rose-300 text-rose-800 rounded-xl flex items-center gap-2"><X className="w-4 h-4" /><span>Cancelled — material issue and production stopped</span></div>
                        ) : (order.factoryStage === 'order_confirmed' || (!order.readyStockQty && !order.materialRequestedQty)) && (
                          <button
                            onClick={() => handleOpenStockCheck(order)}
                            className="px-3.5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                          >
                            <Boxes className="w-3.5 h-3.5" />
                            <span>Check Ready Stock & Request Material</span>
                          </button>
                        )}

                        {/* 2. If material requested, awaiting store keeper */}
                        {!cancelled && order.factoryStage === 'material_requested' && (
                          <div className="px-3 py-1.5 text-xs font-semibold bg-orange-50 border border-orange-200 text-orange-700 rounded-xl flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 animate-spin" />
                            <span>Awaiting Store Keeper Issue</span>
                          </div>
                        )}

                        {/* 3. If material issued by store keeper -> Accept Material */}
                        {!cancelled && (order.factoryStage === 'material_issued' || order.productionStatus === 'MATERIAL_ISSUED') && (
                          <button
                            onClick={() => {
                              setAcceptingMaterialOrder(order);
                              setAcceptMaterialNotes('');
                            }}
                            className="px-3.5 py-2 text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Accept Material & Start Production</span>
                          </button>
                        )}

                        {/* 4. If In Production -> Complete Production */}
                        {!cancelled && (order.factoryStage === 'in_production' || order.productionStatus === 'STARTED') && (
                          <button
                            onClick={() => {
                              setCompletingOrder(order);
                              setProducedQuantityInput((order.materialIssuedQty || order.toManufactureQty || order.totalOrderedQty || 100).toString());
                              setCompleteNotes('');
                            }}
                            className="px-3.5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>Complete Production → Send to QC</span>
                          </button>
                        )}

                        {/* 5. If QC Inspection */}
                        {!cancelled && order.factoryStage === 'qc_inspection' && (
                          <button
                            onClick={() => {
                              setQcOrder(order);
                              setLedCheck(true);
                              setDriverCheck(true);
                              setThreeInOneCheck(true);
                              setQtyCheck(true);
                              setQcMismatchNotes('');
                            }}
                            className="px-3.5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Conduct 4-Point QC Check</span>
                          </button>
                        )}

                        {/* 6. If Packing */}
                        {!cancelled && order.factoryStage === 'packing' && (
                          <button
                            onClick={() => setPackingOrder(order)}
                            className="px-3.5 py-2 text-xs font-bold bg-pink-600 hover:bg-pink-500 text-white rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Upload Packing Photo</span>
                          </button>
                        )}

                        {/* 7. If Dispatch */}
                        {!cancelled && order.factoryStage === 'dispatch' && (
                          <button
                            onClick={() => {
                              setDispatchOrder(order);
                              setParcelPhotos([]);
                              setBiltyPhoto('');
                              setTransporterName('');
                              setLrNumber('');
                              setIsLocalDelivery(false);
                            }}
                            className="px-3.5 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Dispatch Parcel & Upload Bilty</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ========================================================
          MODAL 1: Ready Stock Check & Manufacturing Qty Submission
          ======================================================== */}
      {stockCheckOrder && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-lg max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] my-auto sm:my-0 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <Boxes className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">Ready Stock Check & Manufacturing Request</h3>
                  <p className="text-[10px] text-amber-400 font-mono">Order #{stockCheckOrder.id}</p>
                </div>
              </div>
              <button
                onClick={() => setStockCheckOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto min-h-0 flex-1 overscroll-contain">
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/60">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Customer & Items</span>
                <p className="text-xs font-bold text-slate-900 mt-0.5">
                  {stockCheckOrder.customerShopName || stockCheckOrder.customerName} ({stockCheckOrder.city || 'Surat'})
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  Ordered Qty:{' '}
                  <strong className="text-slate-900 font-black">
                    {stockCheckOrder.totalOrderedQty || (stockCheckOrder.items || []).reduce((a, b) => a + (Number(b.quantity) || 0), 0) || 100} units
                  </strong>
                </p>
              </div>

              {/* Item-by-Item Stock Check Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800">
                    Item-Wise Ready Stock vs Manufacturing Split
                  </label>
                  <span className="text-[10px] text-slate-500 font-semibold">
                    Deficit auto-calculated per SKU
                  </span>
                </div>

                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                  <MatrixScrollContainer minWidth="min-w-[500px]" maxHeightClass="max-h-60">
                    <table className="w-full text-left text-xs min-w-[500px]">
                    <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-600 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="p-2.5">Model & Product</th>
                        <th className="p-2.5 text-center">Ordered</th>
                        <th className="p-2.5 text-center">Ready Stock</th>
                        <th className="p-2.5 text-center">To Manufacture</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {itemSplits.map((item, idx) => {
                        const isRej = Boolean(item.isRejected);
                        return (
                          <tr key={item.id || idx} className={`transition-colors ${isRej ? 'bg-rose-50/70 text-slate-400 line-through decoration-rose-500 decoration-2 opacity-75' : 'hover:bg-slate-50/70'}`}>
                            <td className="p-2.5">
                              <span className={`font-mono font-bold block ${isRej ? 'text-slate-400 line-through' : 'text-amber-800'}`}>{formatOrderItemLine(item, { includeSupplyType: false })}</span>
                            </td>
                            <td className="p-2.5 text-center font-mono font-bold">
                              {isRej ? (
                                <span className="line-through text-slate-400">{item.originalQty || 0} pcs</span>
                              ) : (
                                <span className="text-slate-800">{item.orderedQty}</span>
                              )}
                            </td>
                            <td className="p-2.5 text-center">
                              {isRej ? (
                                <span className="no-underline px-2 py-0.5 rounded text-[9px] font-black bg-rose-100 text-rose-700 border border-rose-200 uppercase tracking-wider inline-block">
                                  REJECTED
                                </span>
                              ) : (
                                <input
                                  type="number"
                                  min="0"
                                  max={item.orderedQty}
                                  value={item.readyStockQty}
                                  onChange={(e) => {
                                    const val = Math.max(0, Math.min(item.orderedQty, Number(e.target.value) || 0));
                                    setItemSplits(prev => prev.map((p, pIdx) => {
                                      if (pIdx === idx) {
                                        return {
                                          ...p,
                                          readyStockQty: val,
                                          toManufactureQty: Math.max(0, p.orderedQty - val)
                                        };
                                      }
                                      return p;
                                    }));
                                  }}
                                  className="w-16 px-2 py-1 bg-emerald-50 border border-emerald-300 rounded-lg text-center font-bold text-emerald-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-mono text-xs"
                                />
                              )}
                            </td>
                            <td className="p-2.5 text-center">
                              {isRej ? (
                                <span className="text-slate-400 font-mono text-xs line-through">0 pcs</span>
                              ) : (
                                <input
                                  type="number"
                                  min="0"
                                  max={item.orderedQty}
                                  value={item.toManufactureQty}
                                  onChange={(e) => {
                                    const val = Math.max(0, Number(e.target.value) || 0);
                                    setItemSplits(prev => prev.map((p, pIdx) => {
                                      if (pIdx === idx) {
                                        return {
                                          ...p,
                                          toManufactureQty: val
                                        };
                                      }
                                      return p;
                                    }));
                                  }}
                                  className="w-16 px-2 py-1 bg-orange-50 border border-orange-300 rounded-lg text-center font-bold text-orange-900 focus:outline-hidden focus:ring-2 focus:ring-orange-500 font-mono text-xs"
                                />
                              )}
                            </td>
                          </tr>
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
                        <td className="p-2.5 text-center font-mono text-orange-700">
                          {itemSplits.reduce((acc, it) => acc + (it.isRejected || it.status === 'rejected' ? 0 : it.toManufactureQty), 0)} Mfg
                        </td>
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
                    Ready Stock ({itemSplits.reduce((acc, it) => acc + it.readyStockQty, 0)}) + Mfg ({itemSplits.reduce((acc, it) => acc + it.toManufactureQty, 0)})
                  </p>
                </div>
                <span className="text-xl font-black text-amber-950 font-mono">
                  {itemSplits.reduce((acc, it) => acc + it.readyStockQty + it.toManufactureQty, 0)} units
                </span>
              </div>

              {/* If 0 to manufacture -> 100% Ready Stock -> Direct to QC notice */}
              {itemSplits.reduce((acc, it) => acc + (it.isRejected || it.status === 'rejected' ? 0 : it.toManufactureQty), 0) === 0 && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-950 font-bold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <span className="block">100% Ready Stock Available (0 to manufacture)!</span>
                    <span className="text-[11px] text-emerald-800 font-medium">
                      Bypasses SKD / Store Keeper division completely and automatically routes directly to <strong>5. QC Inspection</strong>.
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
                  placeholder="e.g. Standard housing components and cool white drivers requested"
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
                      <strong className="block text-xs text-violet-950">Finished Stock Change — separate Accounting Stock JV</strong>
                      <span className="block text-[11px] text-violet-800">
                        Select this when ready finished pieces need a colour/specification change. It creates a separate JV for the ready quantity; it is unchecked by default.
                      </span>
                    </span>
                  </label>
                  {requestFinishedStockChange && (
                    <div>
                      <label className="block text-xs font-bold text-violet-950 mb-1">
                        What change is required in finished stock? *
                      </label>
                      <textarea
                        rows={3}
                        required
                        maxLength={1000}
                        value={finishedStockChangeNotes}
                        onChange={(e) => setFinishedStockChangeNotes(e.target.value)}
                        placeholder="e.g. Convert 20 ready pieces from 6K colour to 4K for this order."
                        className="w-full px-3 py-2 text-xs bg-white border border-violet-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-violet-500 text-slate-800"
                      />
                      <p className="mt-1 text-[10px] text-violet-700">
                        Ready quantity in this request: <strong>{itemSplits.reduce((sum, item) => sum + (item.isRejected || item.status === 'rejected' ? 0 : item.readyStockQty), 0)} pcs</strong>
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setStockCheckOrder(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmStockCheck}
                disabled={submittingStockCheck}
                className={`px-5 py-2.5 text-xs font-black rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5 transition-all ${
                  itemSplits.reduce((acc, it) => acc + (it.isRejected || it.status === 'rejected' ? 0 : it.toManufactureQty), 0) === 0
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-200 ring-2 ring-emerald-300'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                {submittingStockCheck
                  ? 'Processing...'
                  : itemSplits.reduce((acc, it) => acc + (it.isRejected || it.status === 'rejected' ? 0 : it.toManufactureQty), 0) === 0
                  ? '✓ 100% Ready Stock → Send Directly to QC (Skip SKD)'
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
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-lg max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] my-auto sm:my-0 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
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
              <OrderStagePhotosGrid 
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

            <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAcceptingMaterialOrder(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-lg max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] my-auto sm:my-0 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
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
              <div className="bg-blue-50 p-3 rounded-2xl border border-blue-200/80 text-xs space-y-1">
                <div className="flex justify-between font-bold text-blue-900">
                  <span>Ready Stock:</span>
                  <span>{completingOrder.readyStockQty || 0} units</span>
                </div>
                <div className="flex justify-between font-bold text-blue-900">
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
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-bold text-blue-900"
                />
                <p className="text-[11px] text-blue-900 mt-2">Issued: {completingOrder.materialIssuedQty ?? 'N/A'} · Reported: {producedQuantityInput || '0'} · Variance: {Number(producedQuantityInput || 0) - Number(completingOrder.materialIssuedQty || 0)} units. QC will review differences. Existing billing / Stock JV calculations remain unchanged.</p>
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
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-slate-800"
                />
              </div>
            </div>

            <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCompletingOrder(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCompleteProduction}
                disabled={submittingComplete}
                className="px-5 py-2.5 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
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
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-lg max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] my-auto sm:my-0 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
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
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-xl my-auto rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col">
            <div className="bg-slate-950 text-white p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-rose-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">Delivery & Transport Dispatch</h3>
                  <p className="text-[10px] text-rose-400 font-mono">Order #{dispatchOrder.masterOrderId || dispatchOrder.id}</p>
                </div>
              </div>
              <button
                onClick={() => { setDispatchOrder(null); setTransporterName(''); setLrNumber(''); setIsLocalDelivery(false); }}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto min-h-0 flex-1 touch-pan-y text-xs">
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900">
                <strong>Delivery Verification:</strong> Upload <strong>Multiple Parcel Photos</strong> showing all packed boxes/labels. If standard transport, also upload <strong>1 Transporter Bilty / LR receipt photo</strong>.
              </div>

              {/* Local Delivery Toggle Option */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-800 cursor-pointer flex items-center gap-2 select-none">
                    <input
                      type="checkbox"
                      checked={isLocalDelivery}
                      onChange={(e) => setIsLocalDelivery(e.target.checked)}
                      className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                    />
                    <span>No Bilty Required — Local Delivery</span>
                  </label>
                  <p className="text-[11px] text-slate-500 mt-0.5 ml-6">
                    {isLocalDelivery
                      ? 'Local delivery active: Bilty / LR photo is optional. At least 1 Parcel Box photo is strictly required.'
                      : 'Standard delivery: Both Parcel Box photo and Bilty / LR receipt photo are compulsory.'}
                  </p>
                </div>
                {isLocalDelivery && (
                  <span className="shrink-0 text-[10px] font-black bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full uppercase tracking-wider">
                    Local Delivery
                  </span>
                )}
              </div>

              {/* Photo Section 1: Multiple Parcel Box Photos */}
              <div className="space-y-2 border-b border-slate-100 pb-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <span>1. Delivery Parcel Box Photos *</span>
                    <span className="bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full text-[10px] font-black">
                      {parcelPhotos.length} Attached
                    </span>
                  </label>
                  <span className="text-[10px] text-slate-500 font-semibold">Mandatory (Multiple Allowed)</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {parcelPhotos.map((url, pIdx) => (
                    <div key={pIdx} className="relative h-28 bg-slate-900 rounded-xl overflow-hidden border border-slate-200 group">
                      <img 
                        src={getThumbnailMediaUrl(url) || url} loading="lazy" decoding="async" 
                        alt={`Parcel #${pIdx + 1}`} 
                        onClick={() => openDocumentViewer({
                          url,
                          images: parcelPhotos,
                          initialIndex: pIdx,
                          title: `Parcel Box Photo #${pIdx + 1} (${pIdx + 1}/${parcelPhotos.length})`,
                          orderNumber: dispatchOrder.masterOrderId || dispatchOrder.id,
                          customerName: dispatchOrder.customerShopName || dispatchOrder.customerName,
                          documentType: 'PARCEL'
                        })}
                        className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform" 
                      />
                      <span className="absolute bottom-1 left-1 bg-slate-900/85 text-emerald-300 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs">
                        #{pIdx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => setParcelPhotos(prev => prev.filter((_, idx) => idx !== pIdx))}
                        className="absolute top-1 right-1 bg-slate-900/90 text-white p-1 rounded-md text-xs hover:bg-rose-600 cursor-pointer shadow-xs"
                        title="Remove photo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}

                  <div className="h-28 border-2 border-dashed border-rose-300 rounded-xl flex flex-col items-center justify-center p-2 text-center bg-rose-50/40 gap-1.5">
                    <span className="text-[10px] font-bold text-rose-900">+ Add Parcel Photo</span>
                    <div className="flex gap-1 w-full">
                      <label className="flex-1 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                        <Camera className="w-3 h-3 text-amber-400" />
                        <span>Camera</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          capture="environment"
                          className="hidden"
                          onChange={async (e) => {
                            const files = Array.from(e.target.files || []);
                            if (files.length === 0) return;
                            const uploaded: string[] = [];
                            for (const file of files) {
                              try {
                                const compressed = await compressImageFile(file);
                                const thumbnail = await compressImageFile(file, { maxDimension: 320, quality: 0.72, targetMaxBytes: 80 * 1024 });
                                const res = await fetch('/api/upload', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ dataUrl: compressed.dataUrl, thumbnailDataUrl: thumbnail.dataUrl, name: `parcel_${Date.now()}_${Math.random().toString(36).substring(2,6)}` })
                                });
                                const d = await res.json();
                                if (d.url) uploaded.push(d.url);
                              } catch (uploadErr) {
                                console.error('Error uploading parcel photo:', uploadErr);
                              }
                            }
                            if (uploaded.length > 0) {
                              setParcelPhotos(prev => [...prev, ...uploaded]);
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <label className="flex-1 py-1.5 bg-white border border-rose-300 hover:bg-rose-100 text-rose-900 rounded-lg text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                        <FileText className="w-3 h-3 text-rose-600" />
                        <span>Gallery</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={async (e) => {
                            const files = Array.from(e.target.files || []);
                            if (files.length === 0) return;
                            const uploaded: string[] = [];
                            for (const file of files) {
                              try {
                                const compressed = await compressImageFile(file);
                                const thumbnail = await compressImageFile(file, { maxDimension: 320, quality: 0.72, targetMaxBytes: 80 * 1024 });
const res = await fetch('/api/upload', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ dataUrl: compressed.dataUrl, thumbnailDataUrl: thumbnail.dataUrl, name: `parcel_${Date.now()}_${Math.random().toString(36).substring(2,6)}` })
                                });
                                const d = await res.json();
                                if (d.url) uploaded.push(d.url);
                              } catch (uploadErr) {
                                console.error('Error uploading parcel photo:', uploadErr);
                              }
                            }
                            if (uploaded.length > 0) {
                              setParcelPhotos(prev => [...prev, ...uploaded]);
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Photo Section 2: Single Bilty Receipt Photo */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                    <span>2. Transporter Bilty / LR Receipt Photo {isLocalDelivery ? '(Optional)' : '*'}</span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${isLocalDelivery ? 'text-slate-600 bg-slate-100' : 'text-amber-700 bg-amber-100 font-black'}`}>
                      {isLocalDelivery ? 'Optional (Local Delivery)' : 'Single Photo Compulsory *'}
                    </span>
                  </label>
                </div>

                {biltyPhoto ? (
                  <div className="relative w-full h-32 bg-slate-900 rounded-xl overflow-hidden border border-slate-200 group">
                    <AuthenticatedMediaImage
                      url={biltyPhoto}
                      alt="Bilty Receipt"
                      onClick={(displayUrl) => openDocumentViewer({
                        url: displayUrl,
                        title: 'Transport Bilty / LR Slip Photo',
                        documentType: 'BILTY'
                      })}
                      className="w-full h-full object-contain cursor-pointer group-hover:scale-105 transition-transform"
                    />
                    <button
                      type="button"
                      onClick={() => setBiltyPhoto('')}
                      className="absolute top-2 right-2 bg-slate-900/90 text-white p-1.5 rounded-lg text-xs hover:bg-rose-600 cursor-pointer flex items-center gap-1 font-bold"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Change Bilty</span>
                    </button>
                  </div>
                ) : (
                  <div className="w-full h-28 border-2 border-dashed border-amber-300 rounded-xl flex flex-col items-center justify-center p-2 text-center bg-amber-50/30 gap-1.5">
                    <span className="text-[10px] font-bold text-amber-900">
                      {isLocalDelivery ? 'Upload Bilty / Local Delivery Memo (Optional)' : 'Upload Bilty / LR Photo (Compulsory)'}
                    </span>
                    <div className="flex gap-2 w-full max-w-xs">
                      <label className="flex-1 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                        <Camera className="w-3.5 h-3.5 text-amber-400" />
                        <span>Camera</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              const compressed = await compressImageFile(f);
                              const thumbnail = await compressImageFile(f, { maxDimension: 320, quality: 0.72, targetMaxBytes: 80 * 1024 });
                              const res = await fetch('/api/upload', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', ...getStaffAuthHeaders() },
                                body: JSON.stringify({ dataUrl: compressed.dataUrl, thumbnailDataUrl: thumbnail.dataUrl, name: `bilty_${Date.now()}` })
                              });
                              const d = await res.json();
                              if (!res.ok || typeof d.url !== 'string' || !d.url.trim()) throw new Error(d.error || 'Bilty photo upload failed.');
                              setBiltyPhoto(d.url);
                            } catch (err) {
                              console.error('Error compressing/uploading bilty:', err);
                                alert(err instanceof Error ? err.message : 'Bilty photo upload failed. Please try again.');
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <label className="flex-1 py-2 bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 rounded-xl text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                        <FileText className="w-3.5 h-3.5 text-amber-600" />
                        <span>From Gallery</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              const compressed = await compressImageFile(f);
                              const thumbnail = await compressImageFile(f, { maxDimension: 320, quality: 0.72, targetMaxBytes: 80 * 1024 });
const res = await fetch('/api/upload', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ dataUrl: compressed.dataUrl, thumbnailDataUrl: thumbnail.dataUrl, name: `bilty_${Date.now()}` })
                              });
                              const d = await res.json();
                              if (!res.ok || typeof d.url !== 'string' || !d.url.trim()) throw new Error(d.error || 'Bilty photo upload failed.');
                              setBiltyPhoto(d.url);
                            } catch (err) {
                              console.error('Error compressing/uploading bilty:', err);
                                alert(err instanceof Error ? err.message : 'Bilty photo upload failed. Please try again.');
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* Transporter Details */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Transporter Name</label>
                  <input
                    type="text"
                    value={transporterName}
                    onChange={(e) => setTransporterName(e.target.value)}
                    placeholder="Enter Transporter Name"
                    autoComplete="off"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-rose-500 text-slate-900 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">LR / Bilty Number (Optional)</label>
                  <input
                    type="text"
                    value={lrNumber}
                    onChange={(e) => setLrNumber(e.target.value)}
                    placeholder="Enter LR / Bilty Number"
                    autoComplete="off"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-rose-500 text-slate-900 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDispatchOrder(null);
                  setTransporterName('');
                  setLrNumber('');
                  setIsLocalDelivery(false);
                }}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDispatch}
                disabled={submittingDispatch || parcelPhotos.length === 0 || (!isLocalDelivery && !biltyPhoto)}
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
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 my-auto sm:my-0 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
                  <h3 className="font-bold text-sm text-white">Production Order Specifications</h3>
                  <span className="font-mono text-amber-400 text-xs bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                    #{inspectingOrder.masterOrderId || inspectingOrder.id}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                  Client: {inspectingOrder.customerShopName || inspectingOrder.customerName} ({inspectingOrder.city || 'Surat'})
                </p>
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
                  onClick={() => setInspectingOrder(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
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

                {(() => {
                  const isDirectSkd = inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL' || inspectingOrder.orderType === 'SKD';
                  const processedItems = (inspectingOrder.items || []).map(it => calculateItemQuantities(it, isDirectSkd));
                  const sumOrdQty = processedItems.reduce((s, q) => s + (q.isRej ? 0 : q.ordQty), 0);
                  const sumReadyStock = processedItems.reduce((s, q) => s + (q.isRej ? 0 : q.readyQty), 0);
                  const sumIssuedQty = processedItems.reduce((s, q) => s + (q.isRej ? 0 : q.issuedQty), 0);
                  const sumDeliverable = processedItems.reduce((s, q) => s + (q.isRej ? 0 : q.deliverableQty), 0);

                  return (
                    <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                      <MatrixScrollContainer minWidth="min-w-[800px]" maxHeightClass="max-h-96">
                        <table className="w-full min-w-[800px] text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-200/90 text-slate-950 font-black uppercase tracking-wider text-[10px] border-b-2 border-slate-300 sticky top-0 z-10 shadow-2xs">
                              <th className="p-2.5 w-10 text-center text-slate-950 font-black">#</th>
                              <th className="p-2.5 min-w-[120px] text-slate-950 font-black">Supply Type</th>
                              <th className="p-2.5 min-w-[180px] text-slate-950 font-black">Product Description & Specs</th>
                              <th className="p-2.5 text-right min-w-[80px] text-slate-950 font-black">Ordered Qty</th>
                              <th className="p-2.5 text-right min-w-[80px] text-slate-950 font-black">Ready Stock</th>
                              <th className="p-2.5 text-right min-w-[80px] text-slate-950 font-black">To Make / Issued</th>
                              <th className="p-2.5 text-right min-w-[90px] text-slate-950 font-black bg-slate-300/40">Deliverable Qty</th>
                              <th className="p-2.5 text-right min-w-[90px] text-slate-950 font-black">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {(inspectingOrder.items || []).map((it, idx) => {
                              const q = calculateItemQuantities(it, isDirectSkd);
                              const isRej = q.isRej;

                              const modelStr = (it.modelNumber || '').trim();

                              const isSkdItem = isDirectSkd || it.itemType === 'SKD' || (it as any).supplyMode === 'skd' || (modelStr && modelStr.toLowerCase().includes('skd'));
                              const rawSupplyTag = String(it.supplyType || it.supply_type || it.supplyPrefix || it.itemType || '');
                              const finishSkdBadge = /housing/i.test(rawSupplyTag) ? 'Housing' : isSkdItem ? 'SKD' : 'Finish';

                              return (
                                <tr
                                  key={idx}
                                  className={`transition-colors ${
                                    isRej ? 'bg-rose-50/70 text-slate-400 line-through opacity-70' : 'hover:bg-slate-50 text-slate-800'
                                  }`}
                                >
                                  <td className="p-2.5 text-center font-mono font-bold text-slate-400">{idx + 1}</td>
                                  <td className="p-2.5 font-mono font-bold break-words">
                                    <div className="flex items-center gap-1 flex-wrap">
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase inline-block ${
                                        isRej
                                          ? 'text-slate-400 line-through bg-slate-100'
                                          : finishSkdBadge === 'SKD'
                                          ? 'bg-blue-100 text-blue-900 border border-blue-300'
                                          : 'bg-red-100 text-red-900 border border-red-300'
                                      }`}>
                                        {finishSkdBadge}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="p-2.5 break-words whitespace-normal">
                                    <span className={`font-bold block ${isRej ? 'line-through text-slate-400' : 'text-slate-900'}`}>{formatOrderItemLine(it, { includeSupplyType: false })}</span>
                                  </td>
                                  <td className="p-2.5 text-right font-bold font-mono">
                                    {isRej ? (
                                      <span className="line-through text-slate-400">{q.ordQty}</span>
                                    ) : (
                                      <span className="text-slate-900 font-bold">{q.ordQty} pcs</span>
                                    )}
                                  </td>
                                  <td className="p-2.5 text-right font-mono text-slate-900 font-bold bg-slate-50/50">
                                    {isRej ? '0 pcs' : `${q.readyQty} pcs`}
                                  </td>
                                  <td className="p-2.5 text-right font-mono text-slate-900 font-bold bg-slate-50/50">
                                    {isRej ? '0 pcs' : `${q.issuedQty} pcs`}
                                  </td>
                                  <td className="p-2.5 text-right font-mono text-slate-950 font-black bg-slate-200/40">
                                    {isRej ? '0 pcs' : `${q.deliverableQty} pcs`}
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
                            <tr className="bg-slate-200/95 text-slate-950 font-bold border-t-2 border-slate-300 sticky bottom-0 z-10 shadow-2xs">
                              <td colSpan={3} className="p-3 uppercase tracking-wider text-[11px] text-slate-950 font-black">
                                Total Quantities Summary:
                              </td>
                              <td className="p-3 text-right font-mono text-xs text-slate-950 font-black">
                                {sumOrdQty} pcs
                              </td>
                              <td className="p-3 text-right font-mono text-xs text-slate-950 font-black bg-slate-300/30">
                                {sumReadyStock} pcs
                              </td>
                              <td className="p-3 text-right font-mono text-xs text-slate-950 font-black bg-slate-300/30">
                                {sumIssuedQty} pcs
                              </td>
                              <td className="p-3 text-right font-mono text-sm text-slate-950 font-black bg-slate-300/60 border-l border-slate-300">
                                {sumDeliverable} pcs
                              </td>
                              <td className="p-3 font-mono text-center font-bold text-xs text-slate-400">-</td>
                            </tr>
                          </tfoot>
                        </table>
                      </MatrixScrollContainer>
                    </div>
                  );
                })()}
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
                  <div className="p-3 bg-amber-500/10 rounded-2xl border border-amber-500/30 text-xs">
                    <span className="font-bold text-amber-950 block mb-1">Production Tracking Summary</span>
                    <div className="grid grid-cols-3 gap-2 text-center pt-1 font-mono">
                      <div className="bg-white p-2 rounded-xl border border-amber-200">
                        <span className="block text-[9px] text-slate-400 font-sans">Ready Stock</span>
                        <strong className="text-blue-700 text-sm">{readyQty}</strong>
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-amber-200">
                        <span className="block text-[9px] text-slate-400 font-sans">Manufacturing</span>
                        <strong className="text-orange-700 text-sm">{mfgQty}</strong>
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-amber-200">
                        <span className="block text-[9px] text-slate-400 font-sans">Total Deliverable</span>
                        <strong className="text-amber-950 text-sm">{deliverableTotal}</strong>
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
              <OrderStagePhotosGrid 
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
                className="px-5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl cursor-pointer"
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
      {!['order_search', 'mounting_pcb', 'profile_settings'].includes(activeNavTab) && <InlineLoadMoreButton hasMore={hasOlderOrders} loading={loadingOlderOrders} onClick={() => { void loadOlderOrders(); }} label="Load more orders" loadingLabel="Loading orders…" />}
    </OperationalDashboardLayout>
  );
};

