import { InlineLoadMoreButton } from '../components/common/InlineLoadMoreButton';
import { onAppDataRefresh, registerBackgroundRefresh } from '../utils/appDataRefresh';
import React, { useState, useEffect, useRef } from 'react';
import { useDashboardSnapshotState } from '../utils/dashboardSnapshotState';
import { getAppNavigationSnapshotValue, replaceAppNavigationSnapshot } from '../utils/appNavigationHistory';
import { playSirenAlarm } from '../utils/sirenAlarm';
import { playIncomingChime } from '../utils/incomingChime';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { OrderRecord } from '../types';
import { calculatePipelineItemQuantities, hasRecordedMaterialIssue } from '../utils/orderQuantityUtils';
import { formatOrderItemLine, getAlternatingOrderCardClass, getCleanOrderInstructionEntries, isOrderCancelled } from '../utils/universalOrderItemUtils';
import { getInstructionAuthor } from '../utils/instructionHistoryUtils';
import { 
  usePipelineMonthFilter, 
  isItemInSelectedMonth, 
  sortByOldestFirst 
} from '../utils/pipelineDateUtils';
import { 
  Boxes, 
  Package, 
  Truck, 
  Camera, 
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
  Split,
  ChevronRight,
  AlertTriangle,
  XCircle,
  Plus,
  User,
  Key,
  ExternalLink,
  Info,
  RefreshCw,
  ArrowUpDown
} from 'lucide-react';
import { UniversalOrderSortOption, sortOrdersUniversally, UNIVERSAL_SORT_OPTIONS } from '../utils/orderSortingUtils';
import { StaffProfileSettingsSection } from '../components/dashboard/StaffProfileSettingsSection';
import { OperationalDashboardLayout, NavItem } from '../components/dashboard/OperationalDashboardLayout';
import { PipelineStageTabs, PipelineStageTabItem } from '../components/dashboard/PipelineStageTabs';
import { PipelineDistributionCards, DistributionCardItem } from '../components/dashboard/PipelineDistributionCards';
import { PhotoUploadModal } from '../components/dashboard/PhotoUploadModal';
import { OrderItemMatrixTable } from '../components/dashboard/OrderItemMatrixTable';
import { MatrixScrollContainer } from '../components/common/MatrixScrollContainer';
import { compressImageFile } from '../utils/imageCompression';
import { ShopCardTitle } from '../components/dashboard/ShopCardTitle';
import { useDocumentViewer } from '../context/DocumentViewerContext';
import { calculateItemQuantities } from '../utils/orderQuantityUtils';
import { sortOrdersByUrgency, getOrderUrgencyInfo, getCompletedOrderPerformanceInfo, getMobileCircleDaysBadge, DUE_DAYS_OPTIONS, filterOrdersByDueDays } from '../utils/urgencyUtils';
import { UrgentStamp } from '../components/dashboard/UrgentStamp';
import { UniversalOrderSearchPage } from './UniversalOrderSearchPage';
import { OrderStagePhotosGrid } from '../components/dashboard/OrderStagePhotosGrid';
import { AuthenticatedMediaImage } from '../components/common/AuthenticatedMediaImage';
import { getStaffAuthHeaders, getThumbnailMediaUrl } from '../utils/privateMedia';
import { QrCodeScannerModal } from '../components/common/QrCodeScannerModal';
import { getNotificationCategory, getNotificationCategoryForTab, highlightNotificationTarget, useNotificationCategoryRead, useNotificationTargetListener } from '../utils/notificationNavigation';

export interface ItemIssueRow {
  id: string;
  itemIndex: number;
  modelNumber: string;
  productName: string;
  variant?: string;
  orderedQty: number;
  readyStockQty: number;
  toManufactureQty: number;
  issuedQty: number;
  isRejected: boolean;
}

export interface StoreKeeperDashboardPageProps {
  setCurrentView?: (view: string, slug?: string) => void;
  embeddedInAdmin?: boolean;
}

export const StoreKeeperDashboardPage: React.FC<StoreKeeperDashboardPageProps> = ({ 
  setCurrentView,
  embeddedInAdmin = false
}) => {
  const { memberUser, logout } = useCustomerAuth();
  const { openDocumentViewer } = useDocumentViewer();

  const [activeNavTab, setActiveNavTab] = useState<string>(() => getAppNavigationSnapshotValue('hocDashboardTab', 'new', ['order_search', 'new', 'issued', 'packing', 'dispatch', 'completed', 'all'] as const));
  useNotificationCategoryRead('STORE_KEEPER_WAREHOUSE', getNotificationCategoryForTab('STORE_KEEPER_WAREHOUSE', activeNavTab));
  useNotificationTargetListener(['store-keeper'], target => {
    const category = getNotificationCategory({ ...target, role: 'STORE_KEEPER_WAREHOUSE' });
    const tab = category === 'store_issued' ? 'issued' : 'new';
    setActiveNavTab(tab);
    setActiveStage(tab);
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
      if (typeof isStoreNew === 'function' && isStoreNew(matched)) {
        setActiveNavTab('new_requests');
      } else if (typeof isStoreIssued === 'function' && isStoreIssued(matched)) {
        setActiveNavTab('issued_requests');
      } else if (typeof isStorePacking === 'function' && isStorePacking(matched)) {
        setActiveNavTab('packing');
      } else if (typeof isStoreDispatch === 'function' && isStoreDispatch(matched)) {
        setActiveNavTab('dispatch');
      } else if (typeof isStoreCompleted === 'function' && isStoreCompleted(matched)) {
        setActiveNavTab('completed');
      } else {
        setActiveNavTab('all_orders');
      }

      setActiveStage('all');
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
      setCopyToast(`Order "${scannedText}" is not in your store keeper queue`);
      setTimeout(() => setCopyToast(''), 4000);
    }
  };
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

  // Active stage filter (default to 'new' requests)
  const [activeStage, setActiveStage] = useState<string>(() => getAppNavigationSnapshotValue('hocStoreStage', 'new', ['new', 'issued', 'packing', 'dispatch', 'completed', 'all'] as const));
  useEffect(() => { replaceAppNavigationSnapshot({ hocStoreStage: activeStage }); }, [activeStage]);

  // Modal 1: Material Issue Modal ([FULL FORWARD] vs [PARTIAL FORWARD])
  const [issuingOrder, setIssuingOrder] = useState<OrderRecord | null>(null);
  const [issueType, setIssueType] = useState<'FULL' | 'PARTIAL'>('FULL');
  const [issuedQuantity, setIssuedQuantity] = useState<string>('');
  const [itemIssueSplits, setItemIssueSplits] = useState<ItemIssueRow[]>([]);
  const [issuePhotos, setIssuePhotos] = useState<string[]>([]);
  const [issueNotes, setIssueNotes] = useState<string>('');
  const [submittingIssue, setSubmittingIssue] = useState<boolean>(false);
  const [inspectingOrder, setInspectingOrder] = useState<OrderRecord | null>(null);

  // Cancellation Request State (Requires Admin Approval)
  const [cancellingOrder, setCancellingOrder] = useState<OrderRecord | null>(null);
  const [cancellationReason, setCancellationReason] = useState<string>('');
  const [submittingCancellation, setSubmittingCancellation] = useState<boolean>(false);

  // Modal 2: Packing Photo Modal
  const [packingOrder, setPackingOrder] = useState<OrderRecord | null>(null);
  const [submittingPacking, setSubmittingPacking] = useState<boolean>(false);

  // Modal 3: Dispatch Dual Photo Modal (Multiple Parcel Labels + Single Bilty)
  const [dispatchOrder, setDispatchOrder] = useState<OrderRecord | null>(null);
  const [parcelPhotos, setParcelPhotos] = useState<string[]>([]);
  const [biltyPhoto, setBiltyPhoto] = useState<string>('');
  const [transporterName, setTransporterName] = useState<string>('');
  const [lrNumber, setLrNumber] = useState<string>('');
  const [isLocalDelivery, setIsLocalDelivery] = useState<boolean>(false);
  const [submittingDispatch, setSubmittingDispatch] = useState<boolean>(false);

  // Sub-modal photo selector
  const [photoModalConfig, setPhotoModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    allowMultiple?: boolean;
    onConfirm?: (url: string) => void;
    onConfirmPhotos?: (urls: string[]) => void;
  }>({
    isOpen: false,
    title: '',
    description: '',
    allowMultiple: true,
    onConfirm: () => {},
    onConfirmPhotos: () => {}
  });

  // Fullscreen Alert Overlay state
  const [activeAlerts, setActiveAlerts] = useDashboardSnapshotState<any[]>('store-keeper:alerts', []);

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
      const res = await fetch('/api/admin/alerts?role=STORE_KEEPER_WAREHOUSE', {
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
      console.warn('Error fetching store keeper alerts:', e);
    }
  };

  const handleAcknowledgeAlert = async (alertId: string, orderId: string) => {
    try {
      const res = await fetch(`/api/admin/alerts/${alertId}/acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'same-origin',
        body: JSON.stringify({ role: 'STORE_KEEPER_WAREHOUSE' })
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
        const incomingCount = list.filter(o => o.factoryDivision === 'RAW_MATERIAL' && (o.factoryStage === 'material_skd' || o.materialStatus === 'PENDING')).length;
        if (hasInitializedRef.current && prevIncomingCountRef.current !== null && incomingCount > prevIncomingCountRef.current) {
          playIncomingChime();
          setIncomingBanner('📦 New Store Material Request / Return Incoming!');
          setTimeout(() => setIncomingBanner(null), 6000);
        }
        prevIncomingCountRef.current = incomingCount;
        hasInitializedRef.current = true;
        setOrders(prev => {
          if (JSON.stringify(prev) === JSON.stringify(mergedList)) return prev;
          return mergedList;
        });
      }
    } catch (e) {
      console.warn('Error fetching store keeper orders:', e);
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

  // Segregation of Orders for Store Keeper:
  // Helper to determine if an order is completed for Store Keeper
  const isStoreCompleted = (o: OrderRecord) => {
    if (isOrderCancelled(o)) return true;
    const isDirectSkd = o.orderSource === 'DIRECT_SKD' || o.factoryDivision === 'RAW_MATERIAL';
    if (isDirectSkd) {
      return o.factoryStage === 'completed' || o.orderStatus === 'completed' || o.orderStatus === 'dispatched';
    } else {
      // Production order: once factory accepts material, store keeper's work is finished & completed!
      return Boolean(
        (o as any).materialAcceptedByFactory ||
        (o as any).storeCompleted ||
        o.productionStatus === 'STARTED' ||
        o.productionStatus === 'COMPLETED' ||
        o.factoryStage === 'in_production' ||
        o.factoryStage === 'qc_inspection' ||
        o.factoryStage === 'qc' ||
        o.factoryStage === 'packing' ||
        o.factoryStage === 'dispatch' ||
        o.factoryStage === 'completed' ||
        o.orderStatus === 'completed'
      );
    }
  };

  // Helper to determine if an order is in New Orders for Store Keeper
  const isStoreNew = (o: OrderRecord) => {
    if (o.factoryDivision === 'PRODUCTION_LINE' && o.toManufactureQty === 0 && (o.readyStockQty || 0) > 0) {
      return false; // 100% ready stock bypassed directly to QC
    }
    if (isStoreCompleted(o)) return false;
    if (o.factoryStage === 'packing' || o.factoryStage === 'dispatch') return false;
    return (o.materialStatus === 'PENDING' || o.materialStatus === 'REQUESTED' || !o.materialStatus);
  };

  // Helper to determine if an order is in Material Issued (awaiting factory acceptance)
  const isStoreIssued = (o: OrderRecord) => {
    if (isStoreCompleted(o)) return false;
    if (o.factoryStage === 'packing' || o.factoryStage === 'dispatch') return false;
    return (o.materialStatus === 'FULL_ISSUED' || o.materialStatus === 'PARTIAL_ISSUED' || o.factoryStage === 'material_issued');
  };

  // Packing (Only Direct SKD)
  const isStorePacking = (o: OrderRecord) => {
    if (isOrderCancelled(o)) return false;
    const isDirectSkd = o.orderSource === 'DIRECT_SKD' || o.factoryDivision === 'RAW_MATERIAL';
    return isDirectSkd && o.factoryStage === 'packing';
  };

  // Delivery / Dispatch (Only Direct SKD)
  const isStoreDispatch = (o: OrderRecord) => {
    if (isOrderCancelled(o)) return false;
    const isDirectSkd = o.orderSource === 'DIRECT_SKD' || o.factoryDivision === 'RAW_MATERIAL';
    return isDirectSkd && o.factoryStage === 'dispatch';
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

  // Direct SKD Orders
  const directSkdOrders = monthFilteredOrders.filter(o => 
    o.factoryDivision === 'RAW_MATERIAL' || o.orderSource === 'DIRECT_SKD'
  );

  // All store requests relevant to warehouse (excluding 0-make bypassed orders)
  const allStoreOrders = monthFilteredOrders.filter(o => {
    if (o.factoryDivision === 'PRODUCTION_LINE' && o.toManufactureQty === 0 && (o.readyStockQty || 0) > 0) {
      return false;
    }
    return (
      o.factoryDivision === 'RAW_MATERIAL' || 
      o.orderSource === 'DIRECT_SKD' || 
      o.factoryStage === 'material_requested' ||
      o.factoryStage === 'material_issued' ||
      o.materialStatus === 'REQUESTED' ||
      o.materialStatus === 'PARTIAL_ISSUED' ||
      o.materialStatus === 'FULL_ISSUED' ||
      (o as any).materialAcceptedByFactory ||
      (o as any).storeCompleted
    );
  });

  // Pipeline Stages Definition (6 Clean Steps)
  const storeStages: PipelineStageTabItem[] = [
    { id: 'new', label: '1. New Orders', count: dashboardStageCounts.store_new ?? allStoreOrders.filter(isStoreNew).length },
    { id: 'issued', label: '2. Material Issued', count: dashboardStageCounts.store_issued ?? allStoreOrders.filter(isStoreIssued).length },
    { id: 'packing', label: '3. Packing (SKD)', count: dashboardStageCounts.store_packing ?? allStoreOrders.filter(isStorePacking).length },
    { id: 'dispatch', label: '4. Delivery / Dispatch', count: dashboardStageCounts.store_dispatch ?? allStoreOrders.filter(isStoreDispatch).length },
    { id: 'completed', label: '5. Completed / Cancelled', count: dashboardStageCounts.store_completed ?? allStoreOrders.filter(isStoreCompleted).length },
    { id: 'all', label: '6. All Orders', count: dashboardStageCounts.store_total ?? totalOrderCount }
  ];

  // Pipeline Distribution Cards (6 Unified Steps)
  const distributionCards: DistributionCardItem[] = [
    { id: 'new', label: '1. New Orders', count: dashboardStageCounts.store_new ?? allStoreOrders.filter(isStoreNew).length, colorClass: 'text-amber-600' },
    { id: 'issued', label: '2. Material Issued', count: dashboardStageCounts.store_issued ?? allStoreOrders.filter(isStoreIssued).length, colorClass: 'text-blue-600' },
    { id: 'packing', label: '3. Packing (SKD)', count: dashboardStageCounts.store_packing ?? allStoreOrders.filter(isStorePacking).length, colorClass: 'text-pink-600' },
    { id: 'dispatch', label: '4. Delivery / Dispatch', count: dashboardStageCounts.store_dispatch ?? allStoreOrders.filter(isStoreDispatch).length, colorClass: 'text-rose-600' },
    { id: 'completed', label: '5. Completed / Cancelled', count: dashboardStageCounts.store_completed ?? allStoreOrders.filter(isStoreCompleted).length, colorClass: 'text-emerald-600' },
    { id: 'all', label: '6. All Orders', count: allStoreOrders.length, colorClass: 'text-slate-800' }
  ];

  const navItems: NavItem[] = [
    { id: 'order_search', label: 'Universal Order Search', icon: Search },
    { id: 'new', label: '1. New Orders', icon: Clock, badge: (dashboardStageCounts.store_new ?? allStoreOrders.filter(isStoreNew).length) || undefined },
    { id: 'issued', label: '2. Material Issued', icon: Layers, badge: (dashboardStageCounts.store_issued ?? allStoreOrders.filter(isStoreIssued).length) || undefined },
    { id: 'packing', label: '3. Packing (SKD)', icon: Package, badge: (dashboardStageCounts.store_packing ?? allStoreOrders.filter(isStorePacking).length) || undefined },
    { id: 'dispatch', label: '4. Delivery / Dispatch', icon: Truck, badge: (dashboardStageCounts.store_dispatch ?? allStoreOrders.filter(isStoreDispatch).length) || undefined },
    { id: 'completed', label: '5. Completed / Cancelled', icon: CheckCircle2, badge: (dashboardStageCounts.store_completed ?? allStoreOrders.filter(isStoreCompleted).length) || undefined },
    { id: 'all', label: '6. All Orders', icon: Boxes, badge: dashboardStageCounts.store_total ?? totalOrderCount }
  ];

  // Helper to open Material Issue modal with row-wise initial splits
  const handleOpenMaterialIssue = (order: OrderRecord) => {
    setIssuingOrder(order);
    setIssueType('FULL');
    const isDirectSkd = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL';
    const splits: ItemIssueRow[] = (order.items || []).map((it, idx) => {
      const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
      const ord = Number(it.quantity) || 0;
      const ready = it.readyStockQty !== undefined ? Number(it.readyStockQty) : 0;
      const toMfg = isRej ? 0 : (isDirectSkd ? ord : (it.toManufactureQty !== undefined ? Number(it.toManufactureQty) : Math.max(0, ord - ready)));
      return {
        id: it.id || `item-${order.masterOrderId || order.id}-${idx + 1}`,
        itemIndex: idx,
        modelNumber: it.modelNumber,
        productName: it.productName,
        variant: it.variant,
        orderedQty: ord,
        readyStockQty: ready,
        toManufactureQty: toMfg,
        issuedQty: toMfg,
        isRejected: isRej
      };
    });
    setItemIssueSplits(splits);
    const totalToIssue = splits.reduce((acc, s) => acc + (s.isRejected ? 0 : s.issuedQty), 0);
    setIssuedQuantity(String(totalToIssue));
    setIssuePhotos([]);
    setIssueNotes('');
  };

  // Helper to change row-wise issued quantity when in PARTIAL mode
  const handleItemIssuedQtyChange = (idx: number, newQtyVal: number) => {
    setItemIssueSplits(prev => {
      const next = [...prev];
      if (next[idx]) {
        const cleanVal = Math.max(0, Math.min(next[idx].toManufactureQty, newQtyVal || 0));
        next[idx] = { ...next[idx], issuedQty: cleanVal };
      }
      const newTotal = next.reduce((acc, s) => acc + (s.isRejected ? 0 : s.issuedQty), 0);
      setIssuedQuantity(String(newTotal));
      return next;
    });
  };

  // Material Issue Handler: [FULL FORWARD] or [PARTIAL FORWARD] with item-wise splits
  const handleConfirmMaterialIssue = async () => {
    if (!issuingOrder) return;
    setSubmittingIssue(true);

    try {
      const isDirectSkd = issuingOrder.orderSource === 'DIRECT_SKD' || issuingOrder.factoryDivision === 'RAW_MATERIAL';
      const activeItems = (issuingOrder.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);
      const targetQty = isDirectSkd
        ? (activeItems.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0) || issuingOrder.totalOrderedQty || 100)
        : (issuingOrder.toManufactureQty !== undefined ? issuingOrder.toManufactureQty : (issuingOrder.materialRequestedQty !== undefined ? issuingOrder.materialRequestedQty : activeItems.reduce((sum, it) => sum + (it.toManufactureQty !== undefined ? it.toManufactureQty : (Number(it.quantity) || 0)), 0)));
      
      const sumSplits = itemIssueSplits.reduce((acc, s) => acc + (s.isRejected ? 0 : s.issuedQty), 0);
      const actualQty = issueType === 'PARTIAL' ? (sumSplits > 0 ? sumSplits : Math.max(1, Number(issuedQuantity) || 1)) : targetQty;

      const res = await fetch(`/api/orders/${issuingOrder.id}/store-issue-material`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueType,
          issuedQuantity: actualQty,
          itemIssuedSplits: itemIssueSplits.map(s => ({
            id: s.id,
            itemIndex: s.itemIndex,
            modelNumber: s.modelNumber,
            productName: s.productName,
            issuedQty: s.isRejected ? 0 : (issueType === 'FULL' ? s.toManufactureQty : s.issuedQty)
          })),
          photoUrl: issuePhotos[0] || '',
          photoUrls: issuePhotos,
          notes: issueNotes,
          updatedBy: memberUser?.name || 'Store Keeper'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to issue material');

      alert(`Materials successfully issued (${actualQty} units) with ${issuePhotos.length} photo(s)! ${
        issuingOrder.orderSource === 'DIRECT_SKD' || issuingOrder.factoryDivision === 'RAW_MATERIAL'
          ? 'Moved to Packing stage (Billing Pending in Accounting).'
          : 'Returned to Production Manager and Stock Journal pending in Accounting.'
      }`);

      if (issuingOrder.orderSource === 'DIRECT_SKD' || issuingOrder.factoryDivision === 'RAW_MATERIAL') {
        setActiveStage('packing');
      } else {
        setActiveStage('issued');
      }

      setIssuingOrder(null);
      setIssuePhotos([]);
      setIssuedQuantity('');
      setIssueNotes('');
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Error processing material issue');
    } finally {
      setSubmittingIssue(false);
    }
  };

  // Submit Order Cancellation / Rejection Request to Admin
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
          requestedBy: memberUser?.name || 'Store Keeper',
          requestedByRole: 'STORE_KEEPER_WAREHOUSE'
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

  // Direct SKD Packing Done Handler (Multiple Photos Allowed)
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
          notes: 'SKD Packaging verified and boxed',
          updatedBy: memberUser?.name || 'Store Keeper'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete packing');

      alert(`Packing complete with ${urls.length} photo(s)! Order moved to Delivery/Dispatch queue (Billing Pending in Accounting).`);
      setActiveStage('dispatch');
      setPackingOrder(null);
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Error saving packing photo');
    } finally {
      setSubmittingPacking(false);
    }
  };

  // Direct SKD Dispatch Done Handler (Multiple Parcel Photos + Optional/Compulsory Bilty Photo)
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
          notes: isLocalDelivery ? 'Local delivery dispatch' : 'Handed to logistics transporter',
          updatedBy: memberUser?.name || 'Store Keeper'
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
      alert(err.message || 'Error completing dispatch');
    } finally {
      setSubmittingDispatch(false);
    }
  };

  // Determine active dataset according to activeStage / activeNavTab
  const currentStage = activeStage !== 'all' ? activeStage : activeNavTab;
  let displayedOrders: OrderRecord[] = allStoreOrders;

  if (currentStage === 'new') {
    displayedOrders = allStoreOrders.filter(isStoreNew);
  } else if (currentStage === 'issued') {
    displayedOrders = allStoreOrders.filter(isStoreIssued);
  } else if (currentStage === 'packing') {
    displayedOrders = allStoreOrders.filter(isStorePacking);
  } else if (currentStage === 'dispatch') {
    displayedOrders = allStoreOrders.filter(isStoreDispatch);
  } else if (currentStage === 'completed') {
    displayedOrders = allStoreOrders.filter(isStoreCompleted);
  } else {
    displayedOrders = allStoreOrders;
  }

  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    displayedOrders = displayedOrders.filter(o => 
      (o.masterOrderId && o.masterOrderId.toLowerCase().includes(q)) ||
      (o.customerShopName && o.customerShopName.toLowerCase().includes(q)) ||
      (o.customerCity && o.customerCity.toLowerCase().includes(q)) ||
      (o.items && o.items.some(i => i.modelNumber.toLowerCase().includes(q) || i.productName.toLowerCase().includes(q)))
    );
  }

  return (
    <OperationalDashboardLayout
      departmentTitle="Store Keeper & SKD Warehouse"
      departmentCode="HOC-SK-101"
      userName={memberUser?.name || 'Store Keeper'}
      userEmployeeId={memberUser?.memberId || ''}
      userMobile={memberUser?.mobile || ''}
      navItems={navItems}
      activeNavTab={activeNavTab}
      onSelectNavTab={(tab) => {
        setActiveNavTab(tab);
        setActiveStage(tab);
      }}
      onSyncData={handleSyncData}
      onLogout={logout}
      syncing={syncing}
      embeddedInAdmin={embeddedInAdmin}
      onScanClick={() => setIsScannerOpen(true)}
    >
      {incomingBanner && (
        <div className="mb-4 bg-purple-600 text-white font-bold px-4 py-3 rounded-xl shadow-lg flex items-center justify-between animate-bounce">
          <span>{incomingBanner}</span>
          <button onClick={() => setIncomingBanner(null)} className="text-white bg-purple-700 px-2 py-1 rounded-lg text-sm">Dismiss</button>
        </div>
      )}
      {activeNavTab === 'order_search' ? (
        <UniversalOrderSearchPage
          setCurrentView={setCurrentView}
          onBack={() => setActiveNavTab('new')}
          staffRole="STORE_KEEPER_WAREHOUSE"
          staffName={memberUser?.name || 'Store Keeper'}
        />
      ) : activeNavTab === 'profile_settings' ? (
        <div className="p-2 sm:p-4 md:p-6">
          <StaffProfileSettingsSection roleName="Storekeeper / Warehouse Manager" />
        </div>
      ) : (
      <>
      {/* Distribution Cards (6 Unified Steps) */}
      <PipelineDistributionCards
        title="Store & Warehouse Distribution"
        cards={distributionCards}
        onSelectCard={(id) => {
          setActiveNavTab(id);
          setActiveStage(id);
        }}
      />

      {/* Main Action Card (Optimized for 1-2mm mobile screen margins) */}
      <div className="bg-white p-1.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-xs space-y-3 sm:space-y-4">
        {/* Pipeline Tabs - Single Unified Pipeline with Sync Live Data */}
        <PipelineStageTabs
          title="Warehouse Orders & SKD Pipeline"
          totalCount={displayedOrders.length}
          stages={storeStages}
          activeStageId={activeStage}
          onSelectStage={(s) => {
            setActiveStage(s);
            setActiveNavTab(s);
          }}
          onSyncData={handleSyncData}
          syncing={syncing}
        />

        {/* Search & Month Filter Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Order #, Client, City, or Product SKU..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-amber-400 focus:outline-hidden transition-all"
            />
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

        {/* Orders List */}
        {displayedOrders.length === 0 ? (
          <div className="border-2 border-dashed border-slate-200 rounded-2xl p-10 text-center space-y-2 bg-slate-50/50">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
              <Boxes className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-700">No warehouse requests found in this view</p>
            <p className="text-xs text-slate-400">
              Store requests arrive from Factory Manager (Direct SKD) or Production Manager (Manufacturing materials).
            </p>
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            {displayedOrders.map((order, orderIndex) => {
              const isDirectSkd = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL';
              const canIssue = !isOrderCancelled(order) && (order.materialStatus === 'PENDING' || order.materialStatus === 'REQUESTED' || !order.materialStatus) && order.factoryStage !== 'packing' && order.factoryStage !== 'dispatch' && order.factoryStage !== 'completed';
              const canPack = !isOrderCancelled(order) && isDirectSkd && order.factoryStage === 'packing';
              const canDispatch = !isOrderCancelled(order) && isDirectSkd && order.factoryStage === 'dispatch';
              const uInfo = getOrderUrgencyInfo(order);
              const perfInfo = getCompletedOrderPerformanceInfo(order);
              const isOrderCompleted = isOrderCancelled(order) || perfInfo.isCompleted;

              return (
                <div
                  key={order.id}
                  id={`order-card-${order.id}`}
                  data-order-id={order.masterOrderId || order.id}
                  className={`${isOrderCancelled(order) ? getAlternatingOrderCardClass(orderIndex, true) : order.isModifiedBySalesRep ? 'bg-green-100 border-2 border-green-700 shadow-md ring-1 ring-green-300' : order.isModifiedByAdmin ? 'bg-sky-100 border-2 border-sky-700 shadow-md ring-1 ring-sky-300' : getAlternatingOrderCardClass(orderIndex)} rounded-xl sm:rounded-2xl p-2 sm:p-4 hover:border-amber-400 hover:shadow-xs transition-all space-y-2.5 sm:space-y-3 relative overflow-hidden`}
                >
                  {/* Urgency Overlapping Stamp (Only for active running orders) */}
                  {!isOrderCompleted && (
                    <UrgentStamp isEmergency={uInfo.isEmergency} isTodayUrgent={uInfo.isTodayUrgent} remainingDays={uInfo.remainingDays} />
                  )}
                  {/* Big CANCELED stamp watermark if order is cancelled */}
                  {isOrderCancelled(order) && (
                    <div className="absolute top-6 right-6 z-20 pointer-events-none select-none rotate-[-12deg] border-4 border-rose-600/95 bg-rose-50/95 text-rose-700 px-5 py-2 rounded-xl shadow-xl font-black font-mono tracking-widest text-lg sm:text-2xl uppercase">
                      ❌ CANCELLED ORDER
                    </div>
                  )}

                  {/* Pending Cancellation Warning Banner */}
                  {order.approvalPendingStatus === 'PENDING_CANCELLATION' && (
                    <div className="bg-amber-50 border border-amber-300 p-2 sm:p-2.5 rounded-xl text-xs flex items-center gap-2 text-amber-900 font-bold mb-2">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 animate-spin" />
                      <span>⏳ Cancellation Request Pending Admin Approval: "{order.cancellationReason || (order.pendingApproval as any)?.reason}"</span>
                    </div>
                  )}

                  {/* Primary Card Title: Shop Logo + Big Shop Name */}
                  <div className="pb-2 border-b border-slate-100">
                    <ShopCardTitle
                      shopName={order.customerShopName || order.shopName}
                      shopLogoUrl={order.shopLogoUrl || (order as any).customerPhotoUrl}
                      city={order.city || order.customerCity}
                    />
                  </div>

                  {/* Top Bar: Desktop (1 Row) vs Mobile (Single Row) */}
                  <div className="pb-2 border-b border-slate-100">
                    {/* MOBILE VIEW (Single Row: Order ID -> SKD/Finish Tag -> Circular Days Badge -> Date/Time) */}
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
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider shrink-0 ${
                          isDirectSkd
                            ? 'bg-blue-600 text-white'
                            : 'bg-red-600 text-white'
                        }`}>
                          {isDirectSkd ? 'SKD' : 'Finish'}
                        </span>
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
                      <span className={`text-xs font-black uppercase px-2.5 py-0.5 rounded-full tracking-wider shrink-0 ${
                        isDirectSkd
                          ? 'bg-blue-600 text-white'
                          : 'bg-red-600 text-white'
                      }`}>
                        {isDirectSkd ? 'SKD' : 'Finish'}
                      </span>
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



                  {/* Multi-Item Specifications Breakdown Matrix */}
                  <div className="mt-2">
                    <OrderItemMatrixTable
                      items={order.items || []}
                      isSkdOrder={isDirectSkd}
                      quantityResolver={(item) => calculatePipelineItemQuantities(item, isDirectSkd, hasRecordedMaterialIssue(order))}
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

                  {!isDirectSkd && order.productionRequisitionNotes && (
                    <div className="mt-2 rounded-xl border-2 border-amber-400 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 shadow-2xs">
                      <strong className="inline text-[10px] uppercase tracking-wide">{order.productionRequisitionNoteBy || getInstructionAuthor(order, order.productionRequisitionNotes, 'PRODUCTION_STOCK_CHECK') || 'Legacy record'} (Stock): </strong>
                      <span className="whitespace-pre-wrap break-words">{order.productionRequisitionNotes}</span>
                    </div>
                  )}

                  {/* Attached Packaging, Parcel & Bilty Photos Thumbnails */}
                  <OrderStagePhotosGrid 
                    order={order} 
                    variant="compact" 
                    showTitle={false} 
                    className="pt-1"
                  />

                  {/* Interactive Store Keeper Actions Bottom Row */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 flex-wrap">

                    <div className="flex items-center gap-2">
                      {/* Action 1: Material Issue Button */}
                      {canIssue && (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleOpenMaterialIssue(order)}
                            className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 active:scale-95 transition-all"
                          >
                            <Boxes className="w-3.5 h-3.5" />
                            <span>Issue Material (Full / Partial)</span>
                          </button>

                          <button
                            onClick={() => {
                              setCancellingOrder(order);
                              setCancellationReason('');
                            }}
                            className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-xs rounded-xl cursor-pointer flex items-center gap-1.5 active:scale-95 transition-all"
                            title="Reject/Cancel order with Admin approval"
                          >
                            <XCircle className="w-3.5 h-3.5 text-rose-600" />
                            <span>Cancel / Reject Order</span>
                          </button>
                        </div>
                      )}

                      {/* Completed Badge for Production Orders */}
                      {isOrderCancelled(order) ? (
                        <span className="text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs">
                          <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          <span>Order Cancelled — Material Issue Blocked</span>
                        </span>
                      ) : !isDirectSkd && isStoreCompleted(order) && (
                        <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>✓ Material Accepted by Factory (Store Completed)</span>
                        </span>
                      )}

                      {/* Production Material Forwarded / Awaiting Factory Acceptance */}
                      {!isDirectSkd && !isStoreCompleted(order) && (order.materialStatus === 'FULL_ISSUED' || order.materialStatus === 'PARTIAL_ISSUED' || order.factoryStage === 'material_issued') && (
                        <span className="text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs">
                          <Clock className="w-3.5 h-3.5 text-blue-600" />
                          <span>Material Issued • Awaiting Factory Acceptance</span>
                        </span>
                      )}

                      {/* Action 2: Packing Photo Button (Direct SKD only) */}
                      {isDirectSkd && canPack && order.factoryStage !== 'completed' && (
                        <button
                          onClick={() => setPackingOrder(order)}
                          className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Upload Packing Photo</span>
                        </button>
                      )}

                      {/* Action 3: Dispatch & Bilty Photo (Direct SKD only) */}
                      {isDirectSkd && canDispatch && order.factoryStage !== 'completed' && (
                        <button
                          onClick={() => {
                            setDispatchOrder(order);
                            setParcelPhotos([]);
                            setBiltyPhoto('');
                            setTransporterName('');
                            setLrNumber('');
                            setIsLocalDelivery(false);
                          }}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Dispatch & Bilty Photos</span>
                        </button>
                      )}

                      {isDirectSkd && (order.factoryStage === 'completed' || order.orderStatus === 'completed' || order.orderStatus === 'dispatched') && (
                        <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1 shadow-2xs">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>✓ Dispatched & Completed</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL 1: Material Issue Modal */}
      {issuingOrder && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-xl my-auto sm:my-0 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between shrink-0 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Boxes className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Material Issue: #{issuingOrder.masterOrderId || issuingOrder.id}</h3>
              </div>
              <button onClick={() => setIssuingOrder(null)} className="text-slate-400 hover:text-white p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const isDirectSkd = issuingOrder.orderSource === 'DIRECT_SKD' || issuingOrder.factoryDivision === 'RAW_MATERIAL';
              const activeItems = (issuingOrder.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);
              const activeIssueQty = isDirectSkd
                ? (activeItems.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0) || issuingOrder.totalOrderedQty || 100)
                : (issuingOrder.toManufactureQty !== undefined 
                    ? issuingOrder.toManufactureQty 
                    : (issuingOrder.materialRequestedQty !== undefined 
                      ? issuingOrder.materialRequestedQty 
                      : activeItems.reduce((sum, it) => sum + (it.toManufactureQty !== undefined ? it.toManufactureQty : (Number(it.quantity) || 0)), 0)));

              return (
                <div className="p-3.5 sm:p-5 space-y-3.5 overflow-y-auto min-h-0 flex-1 text-xs touch-pan-y">
                  {!isDirectSkd && issuingOrder.productionRequisitionNotes && (
                    <div className="rounded-xl border-2 border-amber-400 bg-amber-50 px-3 py-2.5 text-amber-950">
                      <strong className="inline text-[10px] uppercase tracking-wide">{issuingOrder.productionRequisitionNoteBy || getInstructionAuthor(issuingOrder, issuingOrder.productionRequisitionNotes, 'PRODUCTION_STOCK_CHECK') || 'Legacy record'} (Stock): </strong>
                      <span className="whitespace-pre-wrap break-words">{issuingOrder.productionRequisitionNotes}</span>
                    </div>
                  )}
                  {/* Single Line Header Banner */}
                  <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-300 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-amber-950">
                      {isDirectSkd ? 'Requested SKD Component Quantity:' : 'Production Material to Issue (Mfg Qty):'}
                    </span>
                    <strong className="text-sm font-black text-slate-950 font-mono bg-amber-400 px-3 py-0.5 rounded-lg border border-amber-500 shadow-2xs">
                      {activeIssueQty} Units
                    </strong>
                  </div>

                  {/* Item-Wise Material Issuance Requirements Table */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-slate-700">
                      <span className="font-bold text-xs">Item-Wise Material Issuance Requirements:</span>
                      <span className="text-[10px] text-slate-500 font-semibold">Row-wise allocation per SKU</span>
                    </div>
                    <div className="border border-slate-200/90 rounded-2xl overflow-hidden bg-white shadow-2xs">
                      <MatrixScrollContainer minWidth="min-w-[500px]" maxHeightClass="max-h-64">
                        <table className="w-full text-left text-xs border-collapse min-w-[500px]">
                        <thead className="bg-slate-200/90 text-slate-950 font-black text-[10px] uppercase border-b-2 border-slate-300 sticky top-0 z-10 shadow-2xs">
                          <tr>
                            <th className="p-2.5 text-slate-950 font-black">Supply Type & Order Line</th>
                            <th className="p-2.5 text-center text-slate-950 font-black">Ordered</th>
                            <th className="p-2.5 text-center text-slate-950 font-black">Ready Stock</th>
                            <th className="p-2.5 text-center text-amber-950 font-black bg-amber-200/80 border-l border-amber-300">To Issue</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                          {(issuingOrder.items || []).map((it, idx) => {
                            const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
                            const ord = Number(it.quantity) || 0;
                            const rdy = it.readyStockQty !== undefined ? Number(it.readyStockQty) : 0;
                            const mk = isRej ? 0 : (it.toManufactureQty !== undefined ? Number(it.toManufactureQty) : Math.max(0, ord - rdy));

                            const modelStr = (it.modelNumber || '').trim();
                            const isSkdItem = isDirectSkd || it.itemType === 'SKD' || (it as any).supplyMode === 'skd' || (modelStr && modelStr.toLowerCase().includes('skd'));
                            const rawSupplyTag = String(it.supplyType || it.supply_type || it.supplyPrefix || it.itemType || '');
                            const finishSkdBadge = /housing/i.test(rawSupplyTag) ? 'Housing' : isSkdItem ? 'SKD' : 'Finish';

                            return (
                              <tr key={it.id || idx} className={isRej ? 'bg-rose-50/60 line-through text-slate-400' : 'hover:bg-slate-50'}>
                                <td className="p-2.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className={`font-mono font-black px-1.5 py-0.5 rounded text-[10px] uppercase ${
                                      isRej
                                        ? 'text-slate-400 line-through bg-slate-100'
                                        : finishSkdBadge === 'SKD'
                                        ? 'text-blue-900 bg-blue-100 border border-blue-300'
                                        : 'text-red-900 bg-red-100 border border-red-300'
                                    }`}>
                                      {finishSkdBadge}
                                    </span>
                                    <span className={`font-bold text-xs ${isRej ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                                      {formatOrderItemLine(it, { includeSupplyType: false })}
                                    </span>
                                  </div>
                                </td>
                                <td className="p-2.5 text-center font-mono font-bold text-slate-800">
                                  {isRej ? <span className="text-slate-400 line-through">{it.quantity}</span> : `${it.quantity} pcs`}
                                </td>
                                <td className="p-2.5 text-center font-mono font-bold text-emerald-800 bg-emerald-50/30">
                                  {isRej ? '-' : `${rdy} pcs`}
                                </td>
                                <td className="p-2.5 text-center bg-amber-100/60 border-l border-amber-200">
                                  {isRej ? (
                                    <span className="no-underline px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-100 text-rose-700 uppercase">REJECTED</span>
                                  ) : mk === 0 ? (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">0 pcs (Ready)</span>
                                  ) : issueType === 'PARTIAL' ? (
                                    <div className="flex items-center justify-center gap-1">
                                      <input
                                        type="number"
                                        min="0"
                                        max={mk}
                                        value={itemIssueSplits[idx]?.issuedQty ?? 0}
                                        onChange={(e) => handleItemIssuedQtyChange(idx, Number(e.target.value))}
                                        className="w-16 p-1 bg-amber-50 border border-amber-300 rounded text-center text-xs font-black font-mono text-slate-900 focus:bg-white focus:outline-none"
                                      />
                                      <span className="text-[10px] text-slate-400">/ {mk}</span>
                                    </div>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded text-xs font-black bg-amber-400 text-slate-950 border border-amber-500 shadow-2xs">{mk} pcs</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot className="bg-slate-200/95 text-slate-950 font-black border-t-2 border-slate-300 text-xs sticky bottom-0 z-10 shadow-2xs">
                          <tr>
                            <td className="p-2.5 text-slate-950 font-black">Total Summary:</td>
                            <td className="p-2.5 text-center font-mono text-slate-950 font-black">
                              {(issuingOrder.items || []).filter(i => !i.isRejected && i.status !== 'rejected').reduce((s, i) => s + (Number(i.quantity) || 0), 0)} pcs
                            </td>
                            <td className="p-2.5 text-center font-mono text-slate-950 font-black bg-slate-300/30">
                              {(issuingOrder.items || []).filter(i => !i.isRejected && i.status !== 'rejected').reduce((s, i) => s + (Number(i.readyStockQty) || 0), 0)} Ready
                            </td>
                            <td className="p-2.5 text-center font-mono text-amber-950 font-black bg-amber-300/80 border-l border-amber-300">
                              {issueType === 'PARTIAL' ? issuedQuantity : activeIssueQty} To Issue
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </MatrixScrollContainer>
                  </div>
                  </div>

                  {/* Compact Single-Line Action Buttons */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIssueType('FULL');
                        const fullTotal = itemIssueSplits.reduce((acc, s) => acc + (s.isRejected ? 0 : s.toManufactureQty), 0);
                        setIssuedQuantity(String(fullTotal));
                      }}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        issueType === 'FULL'
                          ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      <span>FULL FORWARD ({activeIssueQty} Pcs)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIssueType('PARTIAL')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        issueType === 'PARTIAL'
                          ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-xs'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <Split className="w-4 h-4" />
                      <span>PARTIAL FORWARD</span>
                    </button>
                  </div>

                  {issueType === 'PARTIAL' && (
                    <div className="bg-amber-50/50 p-3 rounded-xl border border-amber-200 text-slate-800 space-y-1">
                      <span className="text-xs font-black text-slate-700 block">Total Issued Quantity (Calculated from rows):</span>
                      <strong className="text-sm font-black font-mono text-amber-950 bg-white border border-amber-300 px-2.5 py-1 rounded-lg inline-block">
                        {issuedQuantity} pcs / {activeIssueQty} pcs
                      </strong>
                      <span className="text-[11px] text-slate-500 block">Enter material available item-wise in the table rows above.</span>
                    </div>
                  )}

              {/* Multi-Photo Material Verification Upload */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <span>Material Verification Photos (Optional)</span>
                    {issuePhotos.length > 0 && (
                      <span className="bg-purple-100 text-purple-900 px-2 py-0.5 rounded-full text-[10px] font-black border border-purple-300">
                        {issuePhotos.length} Attached
                      </span>
                    )}
                  </label>
                  {issuePhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoModalConfig({
                          isOpen: true,
                          title: 'Add More Material Issue Photos',
                          description: 'Additional raw material photos.',
                          allowMultiple: true,
                          onConfirmPhotos: (urls) => {
                            setIssuePhotos(prev => [...prev, ...urls]);
                            setPhotoModalConfig(prev => ({ ...prev, isOpen: false }));
                          }
                        });
                      }}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add More</span>
                    </button>
                  )}
                </div>

                {issuePhotos.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {issuePhotos.map((url, pIdx) => (
                      <div key={pIdx} className="relative rounded-xl overflow-hidden border border-purple-400 h-24 bg-slate-900 group">
                        <img 
                          src={getThumbnailMediaUrl(url) || url} loading="lazy" decoding="async" 
                          alt={`Material Issue #${pIdx + 1}`} 
                          onClick={() => openDocumentViewer({
                            url,
                            images: issuePhotos,
                            initialIndex: pIdx,
                            title: `Material Verification Photo #${pIdx + 1}`,
                            documentType: 'MATERIAL_ISSUE'
                          })}
                          className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform" 
                          title="Click to view full photo in gallery"
                        />
                        <span className="absolute bottom-1 left-1 bg-slate-950/80 text-purple-300 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded">
                          MAT #{pIdx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIssuePhotos(prev => prev.filter((_, idx) => idx !== pIdx))}
                          className="absolute top-1 right-1 p-1 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-[10px] cursor-pointer shadow-xs"
                          title="Remove Photo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoModalConfig({
                        isOpen: true,
                        title: 'Capture Material Issue Photos',
                        description: 'Take photos or select images of raw material components and SKD parts being issued. Multiple photos supported.',
                        allowMultiple: true,
                        onConfirmPhotos: (urls) => {
                          setIssuePhotos(urls);
                          setPhotoModalConfig(prev => ({ ...prev, isOpen: false }));
                        },
                        onConfirm: (url) => {
                          if (url) setIssuePhotos(prev => [...prev, url]);
                          setPhotoModalConfig(prev => ({ ...prev, isOpen: false }));
                        }
                      });
                    }}
                    className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl border border-dashed border-slate-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Camera className="w-4 h-4 text-purple-600" />
                    <span>Attach Material Verification Photos (Multiple Supported)</span>
                  </button>
                )}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 block mb-1">
                  Store Notes (Optional)
                </label>
                <textarea
                  value={issueNotes}
                  onChange={(e) => setIssueNotes(e.target.value)}
                  placeholder="e.g. Housing and diffusers issued, drivers dispatched from shelf 4..."
                  rows={2}
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </div>
            );
            })()}

            <div className="bg-slate-50 p-3.5 sm:p-4 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIssuingOrder(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmMaterialIssue}
                disabled={submittingIssue}
                className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl shadow-xs cursor-pointer"
              >
                {submittingIssue ? 'Issuing...' : `Forward Material (${issueType === 'FULL' ? '100%' : issuedQuantity + ' Units'})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Packing Photo Modal for Direct SKD (Multiple Photos Allowed) */}
      {packingOrder && (
        <PhotoUploadModal
          isOpen={true}
          onClose={() => setPackingOrder(null)}
          title="Direct SKD Packaging Photos"
          description="Packed SKD boxes and packaging photos."
          orderNumber={packingOrder.masterOrderId || packingOrder.id}
          allowMultiple={true}
          onConfirmPhotos={handleConfirmPacking}
          submitting={submittingPacking}
        />
      )}

      {/* MODAL 3: Direct SKD Dispatch Dual Photo Modal (Multiple Parcel Photos + Single Bilty) */}
      {dispatchOrder && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-xl my-auto sm:my-0 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between shrink-0 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Dispatch & Bilty: #{dispatchOrder.masterOrderId || dispatchOrder.id}</h3>
              </div>
              <button onClick={() => { setDispatchOrder(null); setTransporterName(''); setLrNumber(''); setIsLocalDelivery(false); }} className="text-slate-400 hover:text-white p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 sm:p-5 space-y-4 text-xs overflow-y-auto min-h-0 flex-1 touch-pan-y">
              <div className={`rounded-lg border p-3 font-semibold ${dispatchOrder.billingStatus === 'BILLING_COMPLETED' || dispatchOrder.invoiceNumber ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-300 text-amber-950'}`}>
                {dispatchOrder.billingStatus === 'BILLING_COMPLETED' || dispatchOrder.invoiceNumber
                  ? 'Billing completed. Dispatch photos are required.'
                  : 'Billing Pending — Accounting will be notified after dispatch. Under current business rules, dispatch is still allowed with mandatory Parcel photos.'}
                {(dispatchOrder.deliveryParts || []).length > 0 && <span className="block mt-1">Recorded invoice parts: {dispatchOrder.deliveryParts?.length}</span>}
              </div>

              {/* Local Delivery Toggle Option */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-800 cursor-pointer flex items-center gap-2 select-none">
                    <input
                      type="checkbox"
                      checked={isLocalDelivery}
                      onChange={(e) => setIsLocalDelivery(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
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
                  <span className="shrink-0 text-[10px] font-black bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full uppercase tracking-wider">
                    Local Delivery
                  </span>
                )}
              </div>

              {/* Transporter Details */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Transporter Name</label>
                  <input
                    type="text"
                    value={transporterName}
                    onChange={(e) => setTransporterName(e.target.value)}
                    placeholder="Enter Transporter Name"
                    autoComplete="off"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Bilty / LR Number</label>
                  <input
                    type="text"
                    value={lrNumber}
                    onChange={(e) => setLrNumber(e.target.value)}
                    placeholder="Enter Bilty / LR Number"
                    autoComplete="off"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {/* Dual Photo Uploads */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                {/* Photo 1: Multiple Delivery Parcel Photos */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                      <span>1. Delivery Parcel Box Photos *</span>
                      <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full text-[10px] font-black">
                        {parcelPhotos.length} Attached
                      </span>
                    </span>
                    <span className="text-[10px] text-slate-500 font-medium">Mandatory (Multiple Allowed)</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {parcelPhotos.map((url, pIdx) => (
                      <div key={pIdx} className="relative h-28 bg-slate-900 rounded-xl overflow-hidden border border-emerald-500 group">
                        <img 
                          src={getThumbnailMediaUrl(url) || url} loading="lazy" decoding="async" 
                          alt={`Parcel #${pIdx + 1}`} 
                          onClick={() => openDocumentViewer({
                            url,
                            images: parcelPhotos,
                            initialIndex: pIdx,
                            title: `Dispatch Parcel Box Photo #${pIdx + 1} (${pIdx + 1}/${parcelPhotos.length})`,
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
                          className="absolute top-1 right-1 p-1 bg-rose-600 text-white rounded-md text-[10px] cursor-pointer shadow-xs"
                          title="Remove Photo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}

                    <div className="h-28 border-2 border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center p-2 text-center bg-slate-50 gap-1.5">
                      <span className="text-[10px] font-bold text-slate-800">+ Add Parcel Box Photo</span>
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
                        <label className="flex-1 py-1.5 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-900 rounded-lg text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                          <FileText className="w-3 h-3 text-blue-600" />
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

                {/* Photo 2: Single Bilty Receipt */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-800">
                      2. Bilty LR Receipt {isLocalDelivery ? '(Optional)' : '*'}
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${isLocalDelivery ? 'text-slate-600 bg-slate-100' : 'text-blue-700 bg-blue-50 font-black'}`}>
                      {isLocalDelivery ? 'Optional (Local Delivery)' : 'Compulsory *'}
                    </span>
                  </div>

                  {biltyPhoto ? (
                    <div className="relative rounded-xl overflow-hidden border border-emerald-500 h-28 bg-slate-900 group">
                      <AuthenticatedMediaImage
                        url={biltyPhoto}
                        alt="Bilty Receipt"
                        onClick={(displayUrl) => openDocumentViewer({
                          url: displayUrl,
                          title: 'Transport Bilty / LR Receipt Photo',
                          documentType: 'BILTY'
                        })}
                        className="w-full h-full object-contain cursor-pointer group-hover:scale-105 transition-transform"
                      />
                      <button
                        type="button"
                        onClick={() => setBiltyPhoto('')}
                        className="absolute top-1 right-1 p-1 bg-rose-600 text-white rounded-md text-[10px] cursor-pointer flex items-center gap-1"
                      >
                        <X className="w-3 h-3" />
                        <span>Change Bilty</span>
                      </button>
                    </div>
                  ) : (
                    <div className="w-full h-28 border-2 border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center p-2 text-center bg-slate-50 gap-1.5">
                      <span className="text-[10px] font-bold text-blue-900">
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
                        <label className="flex-1 py-2 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-900 rounded-xl text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                          <FileText className="w-3.5 h-3.5 text-blue-600" />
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
              </div>
            </div>

            <div className="bg-slate-50 p-3.5 sm:p-4 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDispatchOrder(null);
                  setTransporterName('');
                  setLrNumber('');
                  setIsLocalDelivery(false);
                }}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDispatch}
                disabled={parcelPhotos.length === 0 || (!isLocalDelivery && !biltyPhoto) || submittingDispatch}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer"
              >
                {submittingDispatch ? 'Saving Dispatch...' : 'DONE - Mark Completed ✓'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Full Order Details Inspection Modal (Internally Scrollable & Mobile Optimized) */}
      {inspectingOrder && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 my-auto sm:my-0 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between shrink-0 border-b border-slate-800">
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm text-white">Full Order Details: #{inspectingOrder.id}</h3>
                  <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full shadow-xs tracking-wider ${
                    inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL'
                      ? 'bg-blue-600 text-white'
                      : 'bg-red-600 text-white'
                  }`}>
                    {inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL' ? 'SKD Line' : 'Production Finish'}
                  </span>
                </div>
                <p className="text-[11px] text-amber-400 font-mono mt-0.5 truncate">
                  Client: {inspectingOrder.customerShopName || inspectingOrder.customerName} ({inspectingOrder.customerCity || 'Surat'})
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
              const activeTotalQty = activeItems.length > 0 
                ? activeItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)
                : (inspectingOrder.totalOrderedQty || 100);

              const isDirectSkd = inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL';
              const rQty = inspectingOrder.readyStockQty ?? 0;
              const sumToManufacture = activeItems.reduce((acc, it) => acc + (it.toManufactureQty ?? Math.max(0, (Number(it.quantity) || 0) - (it.readyStockQty ?? 0))), 0);
              const producedQtyForCalc = inspectingOrder.materialIssuedQty !== undefined 
                ? inspectingOrder.materialIssuedQty 
                : (inspectingOrder.producedQty !== undefined 
                  ? inspectingOrder.producedQty 
                  : (inspectingOrder.toManufactureQty !== undefined ? inspectingOrder.toManufactureQty : sumToManufacture));
              const deliverableQty = isDirectSkd 
                ? (inspectingOrder.materialIssuedQty !== undefined ? inspectingOrder.materialIssuedQty : activeTotalQty)
                : (rQty + producedQtyForCalc);

              return (
                <div className="p-3 sm:p-5 space-y-4 overflow-y-auto overflow-x-auto min-h-0 flex-1 text-xs">
                  {/* Summary Metric Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-2.5 sm:p-3 rounded-2xl border border-slate-200">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase">Deliverable Qty</span>
                      <strong className="text-base text-slate-900">{deliverableQty} Units</strong>
                      {rejectedItems.length > 0 && (
                        <span className="text-[10px] text-rose-600 block">({rejectedItems.length} rejected excluded)</span>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase">Ready Stock</span>
                      <strong className="text-base text-emerald-600">{inspectingOrder.readyStockQty ?? '-'}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase">Manufacturing</span>
                      <strong className="text-base text-blue-600">{inspectingOrder.toManufactureQty ?? '-'}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase">Pipeline Route</span>
                      <strong className="text-base text-purple-700 font-mono">
                        {inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL' ? 'SKD' : 'Finish'}
                      </strong>
                    </div>
                  </div>



                  {/* Order Items Table with full specs & Internal Horizontal Scroll */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <h4 className="font-bold text-slate-800 text-xs sm:text-sm">Line Items & Technical Specifications</h4>
                      <span className="text-slate-500 font-medium text-[11px]">
                        {activeItems.length} Active / {(inspectingOrder.items || []).length} Total Lines
                      </span>
                    </div>

                    {/* Table View (Internally Scrollable) */}
                    {(() => {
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
                                  <th className="p-2.5 min-w-[120px] text-slate-950">Model</th>
                                  <th className="p-2.5 min-w-[180px] text-slate-950">Product Description & Specs</th>
                                  <th className="p-2.5 text-right min-w-[80px] text-slate-950">Ordered Qty</th>
                                  <th className="p-2.5 text-right min-w-[80px] text-emerald-900">Ready Stock</th>
                                  <th className="p-2.5 text-right min-w-[80px] text-blue-900">Store Issued</th>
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
                                  const displayModelTag = /housing/i.test(rawSupplyTag) ? 'Housing' : (isDirectSkd || /skd/i.test(rawSupplyTag) ? 'SKD' : 'Finish');

                                  return (
                                    <tr 
                                      key={idx} 
                                      className={`transition-colors ${
                                        isRej ? 'bg-rose-50/70 text-slate-400 line-through decoration-rose-500 decoration-2 opacity-75' : 'hover:bg-amber-50/30 text-slate-800'
                                      }`}
                                    >
                                      <td className="p-2.5 text-center font-mono font-bold text-slate-400">{idx + 1}</td>
                                      <td className="p-2.5 font-mono font-bold break-words">
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase inline-block ${
                                          isRej
                                            ? 'text-slate-400 line-through bg-slate-100'
                                            : displayModelTag === 'SKD' || isDirectSkd
                                            ? 'bg-blue-100 text-blue-900 border border-blue-300'
                                            : displayModelTag === 'Finish'
                                            ? 'bg-red-100 text-red-900 border border-red-300'
                                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                                        }`}>
                                          {displayModelTag}
                                        </span>
                                      </td>
                                      <td className="p-2.5 break-words whitespace-normal">
                                        <div className={`font-bold text-slate-900 ${isRej ? 'line-through text-slate-400' : ''}`}>{formatOrderItemLine(it, { includeSupplyType: false })}</div>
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

                  {/* Order creation and Factory Head routing instructions */}
                  {(() => {
                    const instructionEntries = getCleanOrderInstructionEntries(inspectingOrder);
                    if (!instructionEntries.length) return null;
                    return (
                      <div className="p-3 bg-amber-50/90 border border-amber-200/90 rounded-2xl">
                        <span className="text-[10px] uppercase font-bold text-amber-900 block mb-1">
                          Special Factory & Store Instructions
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

                  {/* Attached Stage Photos & Documents Grid */}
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

      {/* Sub-modal Photo Helper */}
      <PhotoUploadModal
        isOpen={photoModalConfig.isOpen}
        onClose={() => setPhotoModalConfig(prev => ({ ...prev, isOpen: false }))}
        title={photoModalConfig.title}
        description={photoModalConfig.description}
        allowMultiple={photoModalConfig.allowMultiple ?? true}
        onConfirmPhoto={photoModalConfig.onConfirm}
        onConfirmPhotos={photoModalConfig.onConfirmPhotos}
      />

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
      {/* MODAL 4: Store Keeper Cancellation / Rejection Request Modal */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-xl my-auto sm:my-0 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between shrink-0 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-500" />
                <h3 className="font-bold text-sm">Cancel / Reject Order #{cancellingOrder.masterOrderId || cancellingOrder.id}</h3>
              </div>
              <button onClick={() => setCancellingOrder(null)} className="text-slate-400 hover:text-white p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 sm:p-6 space-y-4 text-xs overflow-y-auto min-h-0 flex-1 touch-pan-y">
              <div className="bg-rose-50 border border-rose-200 p-2.5 rounded-xl text-xs text-rose-800 font-bold">
                ⚠️ Store Keeper Cancellation Request (Requires Admin Approval)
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
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="bg-slate-50 p-3.5 sm:p-4 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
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
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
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

      {/* Tap-to-Copy Feedback Toast */}
      {copyToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] bg-slate-900/95 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 border border-slate-700">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{copyToast}</span>
        </div>
      )}
      </>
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

