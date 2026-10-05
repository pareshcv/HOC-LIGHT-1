import React, { useState, useEffect } from 'react';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { OrderRecord } from '../types';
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
  ExternalLink,
  AlertTriangle,
  XCircle,
  RefreshCw
} from 'lucide-react';
import { OperationalDashboardLayout, NavItem } from '../components/dashboard/OperationalDashboardLayout';
import { PipelineStageTabs, PipelineStageTabItem } from '../components/dashboard/PipelineStageTabs';
import { PipelineDistributionCards, DistributionCardItem } from '../components/dashboard/PipelineDistributionCards';
import { PhotoUploadModal } from '../components/dashboard/PhotoUploadModal';
import { useDocumentViewer } from '../context/DocumentViewerContext';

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

  const [activeNavTab, setActiveNavTab] = useState<string>('new_requests');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const { selectedMonth, setSelectedMonth, monthOptions } = usePipelineMonthFilter();
  const [searchQuery, setSearchQuery] = useState('');
  const [syncing, setSyncing] = useState(false);

  // Active stage filter (default to 'new' requests)
  const [activeStage, setActiveStage] = useState<string>('new');

  // Modal 1: Material Issue Modal ([FULL FORWARD] vs [PARTIAL FORWARD])
  const [issuingOrder, setIssuingOrder] = useState<OrderRecord | null>(null);
  const [issueType, setIssueType] = useState<'FULL' | 'PARTIAL'>('FULL');
  const [issuedQuantity, setIssuedQuantity] = useState<string>('');
  const [itemIssueSplits, setItemIssueSplits] = useState<ItemIssueRow[]>([]);
  const [issuePhotoUrl, setIssuePhotoUrl] = useState<string>('');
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

  // Modal 3: Dispatch Dual Photo Modal (Parcel Label + Bilty)
  const [dispatchOrder, setDispatchOrder] = useState<OrderRecord | null>(null);
  const [parcelPhoto, setParcelPhoto] = useState<string>('');
  const [biltyPhoto, setBiltyPhoto] = useState<string>('');
  const [transporterName, setTransporterName] = useState<string>('Express Transport');
  const [lrNumber, setLrNumber] = useState<string>('');
  const [submittingDispatch, setSubmittingDispatch] = useState<boolean>(false);

  // Sub-modal photo selector
  const [photoModalConfig, setPhotoModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: (url: string) => void;
  }>({
    isOpen: false,
    title: '',
    description: '',
    onConfirm: () => {}
  });

  // Fullscreen Alert Overlay state
  const [activeAlerts, setActiveAlerts] = useState<any[]>([]);

  const fetchActiveAlerts = async () => {
    try {
      const res = await fetch('/api/admin/alerts?role=STORE_KEEPER_WAREHOUSE');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setActiveAlerts(data);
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'STORE_KEEPER_WAREHOUSE' })
      });
      if (res.ok) {
        fetchActiveAlerts();
        window.location.hash = `order-detail/${orderId}`;
      }
    } catch {
      alert('Error acknowledging alert.');
    }
  };

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/orders');
      if (res.ok) {
        const data = await res.json();
        setOrders(data || []);
      }
    } catch (e) {
      console.error('Error fetching store keeper orders:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    fetchActiveAlerts();
    const interval = setInterval(fetchActiveAlerts, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleSyncData = async () => {
    setSyncing(true);
    await fetchOrders();
    setSyncing(false);
  };

  // Segregation of Orders for Store Keeper:
  // Helper to determine if an order is completed for Store Keeper
  const isStoreCompleted = (o: OrderRecord) => {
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
    const isDirectSkd = o.orderSource === 'DIRECT_SKD' || o.factoryDivision === 'RAW_MATERIAL';
    return isDirectSkd && o.factoryStage === 'packing';
  };

  // Delivery / Dispatch (Only Direct SKD)
  const isStoreDispatch = (o: OrderRecord) => {
    const isDirectSkd = o.orderSource === 'DIRECT_SKD' || o.factoryDivision === 'RAW_MATERIAL';
    return isDirectSkd && o.factoryStage === 'dispatch';
  };

  // Filter datasets by selectedMonth and sort default OLDEST FIRST (FIFO)
  const monthFilteredOrders = (selectedMonth === 'ALL' 
    ? orders 
    : orders.filter(o => isItemInSelectedMonth(o, selectedMonth))
  ).slice().sort(sortByOldestFirst);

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
    { id: 'new', label: '1. New Orders', count: allStoreOrders.filter(isStoreNew).length },
    { id: 'issued', label: '2. Material Issued', count: allStoreOrders.filter(isStoreIssued).length },
    { id: 'packing', label: '3. Packing (SKD)', count: allStoreOrders.filter(isStorePacking).length },
    { id: 'dispatch', label: '4. Delivery / Dispatch', count: allStoreOrders.filter(isStoreDispatch).length },
    { id: 'completed', label: '5. Completed ✓', count: allStoreOrders.filter(isStoreCompleted).length },
    { id: 'all', label: '6. All Orders', count: allStoreOrders.length }
  ];

  // Pipeline Distribution Cards (6 Unified Steps)
  const distributionCards: DistributionCardItem[] = [
    { id: 'new', label: '1. New Orders', count: allStoreOrders.filter(isStoreNew).length, colorClass: 'text-amber-600' },
    { id: 'issued', label: '2. Material Issued', count: allStoreOrders.filter(isStoreIssued).length, colorClass: 'text-blue-600' },
    { id: 'packing', label: '3. Packing (SKD)', count: allStoreOrders.filter(isStorePacking).length, colorClass: 'text-pink-600' },
    { id: 'dispatch', label: '4. Delivery / Dispatch', count: allStoreOrders.filter(isStoreDispatch).length, colorClass: 'text-rose-600' },
    { id: 'completed', label: '5. Completed Orders', count: allStoreOrders.filter(isStoreCompleted).length, colorClass: 'text-emerald-600' },
    { id: 'all', label: '6. All Orders', count: allStoreOrders.length, colorClass: 'text-slate-800' }
  ];

  // Sidebar Nav Items (6 Unified Steps)
  const navItems: NavItem[] = [
    { id: 'new', label: '1. New Orders', icon: Clock, badge: allStoreOrders.filter(isStoreNew).length || undefined },
    { id: 'issued', label: '2. Material Issued', icon: Layers, badge: allStoreOrders.filter(isStoreIssued).length || undefined },
    { id: 'packing', label: '3. Packing (SKD)', icon: Package, badge: allStoreOrders.filter(isStorePacking).length || undefined },
    { id: 'dispatch', label: '4. Delivery / Dispatch', icon: Truck, badge: allStoreOrders.filter(isStoreDispatch).length || undefined },
    { id: 'completed', label: '5. Completed Orders', icon: CheckCircle2, badge: allStoreOrders.filter(isStoreCompleted).length || undefined },
    { id: 'all', label: '6. All Orders', icon: Boxes, badge: allStoreOrders.length }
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
    setIssuePhotoUrl('');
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
          photoUrl: issuePhotoUrl,
          notes: issueNotes,
          updatedBy: memberUser?.name || 'Bhavin Shah (Store In-Charge)'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to issue material');

      alert(`Materials successfully issued (${actualQty} units)! ${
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
      setIssuePhotoUrl('');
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
          requestedBy: memberUser?.name || 'Kishore Parmar (Store Keeper)',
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

  // Direct SKD Packing Done Handler
  const handleConfirmPacking = async (photoUrl: string) => {
    if (!packingOrder) return;
    setSubmittingPacking(true);

    try {
      const res = await fetch(`/api/orders/${packingOrder.id}/packing-done`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoUrl,
          notes: 'SKD Packaging verified and boxed',
          updatedBy: memberUser?.name || 'Bhavin Shah (Store In-Charge)'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete packing');

      alert('Packing complete! Order moved to Delivery/Dispatch queue (Billing Pending in Accounting).');
      setActiveStage('dispatch');
      setPackingOrder(null);
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Error saving packing photo');
    } finally {
      setSubmittingPacking(false);
    }
  };

  // Direct SKD Dispatch Done Handler (Mandatory Parcel + Bilty Photos)
  const handleConfirmDispatch = async () => {
    if (!dispatchOrder) return;
    if (!parcelPhoto || !biltyPhoto) {
      alert('Mandatory Photos Missing: Both (1) Parcel Box with Label Photo AND (2) Bilty / LR Transport Receipt Photo are required.');
      return;
    }
    setSubmittingDispatch(true);

    try {
      const res = await fetch(`/api/orders/${dispatchOrder.id}/dispatch-done`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parcelPhotoUrl: parcelPhoto,
          biltyPhotoUrl: biltyPhoto,
          transporterName,
          lrNumber,
          notes: 'Handed to logistics transporter',
          updatedBy: memberUser?.name || 'Bhavin Shah (Store In-Charge)'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch order');

      alert(`Order #${dispatchOrder.masterOrderId || dispatchOrder.id} dispatched and marked Completed!`);
      setActiveStage('completed');
      setDispatchOrder(null);
      setParcelPhoto('');
      setBiltyPhoto('');
      setLrNumber('');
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
      userName={memberUser?.name || 'Bhavin Shah (Store In-Charge)'}
      userEmployeeId="HOC-SK-101"
      userMobile="9909922053"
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
    >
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

          {/* Month Dropdown Filter */}
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-3xs shrink-0">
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
        </div>

        {/* Storekeeper Business Logic & Calculations Reference Card */}
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-700 space-y-2">
          <div className="flex items-center gap-2 font-black text-slate-900">
            <Boxes className="w-4 h-4 text-amber-600 shrink-0" />
            <span>💡 Storekeeper & Accounting Billing Rules Reference</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="p-2.5 bg-white border border-slate-200/80 rounded-xl space-y-1">
              <span className="font-bold text-amber-800 text-[11px] block">1. Production Line Orders (Finish)</span>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Calculated separately row-by-row. Ready stock is combined with actual issued materials for billing.
              </p>
              <p className="text-[11px] text-slate-500 italic mt-1 pt-1 border-t border-slate-100">
                <strong>Example:</strong> Order of 40 pcs. 10 pcs ready stock, so 30 pcs requested. Storekeeper issues 25 pcs (partial issue). Only 25 pcs go to Stock Journal (JV), and 35 pcs (10 ready + 25 issued) go to billing.
              </p>
            </div>
            <div className="p-2.5 bg-white border border-slate-200/80 rounded-xl space-y-1">
              <span className="font-bold text-blue-800 text-[11px] block">2. Direct Storekeeper Orders (SKD)</span>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Directly issued by Factory Head. No Stock Journal (JV) is created. The actual issued quantity becomes the billing quantity.
              </p>
              <p className="text-[11px] text-slate-500 italic mt-1 pt-1 border-t border-slate-100">
                <strong>Example:</strong> Order of 50 pcs. Storekeeper issues 35 pcs (partial issue). 35 pcs becomes the main quantity for billing. No Stock Journal is generated.
              </p>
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
            {displayedOrders.map((order) => {
              const isDirectSkd = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL';
              const canIssue = (order.materialStatus === 'PENDING' || order.materialStatus === 'REQUESTED' || !order.materialStatus) && order.factoryStage !== 'packing' && order.factoryStage !== 'dispatch' && order.factoryStage !== 'completed';
              const canPack = isDirectSkd && order.factoryStage === 'packing';
              const canDispatch = isDirectSkd && order.factoryStage === 'dispatch';

              return (
                <div
                  key={order.id}
                  className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl p-2 sm:p-4 hover:border-amber-400 hover:shadow-xs transition-all space-y-2.5 sm:space-y-3 relative overflow-hidden"
                >
                  {/* Big CANCELED stamp watermark if order is cancelled */}
                  {(order.orderStatus === 'cancelled' || order.cancellationStatus === 'APPROVED') && (
                    <div className="absolute top-6 right-6 z-20 pointer-events-none select-none rotate-[-12deg] border-4 border-rose-600/95 bg-rose-50/95 text-rose-700 px-5 py-2 rounded-xl shadow-xl font-black font-mono tracking-widest text-lg sm:text-2xl uppercase">
                      ❌ CANCELED ORDER
                    </div>
                  )}

                  {/* Pending Cancellation Warning Banner */}
                  {order.approvalPendingStatus === 'PENDING_CANCELLATION' && (
                    <div className="bg-amber-50 border border-amber-300 p-2 sm:p-2.5 rounded-xl text-xs flex items-center gap-2 text-amber-900 font-bold mb-2">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 animate-spin" />
                      <span>⏳ Cancellation Request Pending Admin Approval: "{order.cancellationReason || (order.pendingApproval as any)?.reason}"</span>
                    </div>
                  )}

                  {/* Top Bar: Order ID, Source Tag & Status */}
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-sm text-amber-600 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                        #{order.id}
                      </span>
                      {/* Compact Rounded Origin Pills: SKD (Blue) vs Finish (Red) */}
                      <span className={`text-xs font-black uppercase px-3 py-0.5 rounded-full shadow-xs tracking-wider ${
                        isDirectSkd
                          ? 'bg-blue-600 text-white'
                          : 'bg-red-600 text-white'
                      }`}>
                        {isDirectSkd ? 'SKD' : 'Finish'}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 font-mono">
                        {order.date} {order.time}
                      </span>
                    </div>

                    {(() => {
                      const isDirectSkd = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL';
                      const activeItems = (order.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);
                      const rejectedItems = (order.items || []).filter(i => Boolean(i.isRejected || i.status === 'rejected' || i.rejected));
                      const activeQty = activeItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);
                      
                      // For Production orders: Store Keeper needs to know EXACTLY how much to issue (toManufactureQty / materialRequestedQty)
                      const toIssueQty = isDirectSkd 
                        ? activeQty 
                        : (order.toManufactureQty !== undefined 
                            ? order.toManufactureQty 
                            : (order.materialRequestedQty !== undefined 
                                ? order.materialRequestedQty 
                                : activeItems.reduce((acc, it) => acc + (it.toManufactureQty !== undefined ? it.toManufactureQty : (Number(it.quantity) || 0)), 0)));

                      return (
                        <div className="flex items-center gap-2 flex-wrap">
                          {isDirectSkd ? (
                            <span className="text-xs font-black text-slate-900 bg-blue-50 border border-blue-200 px-3 py-1 rounded-lg">
                              SKD Deliverable: {activeQty} pcs
                            </span>
                          ) : (
                            <span className="text-xs font-black text-slate-950 bg-amber-400 border border-amber-500 px-3 py-1 rounded-lg shadow-xs flex items-center gap-1.5">
                              <Boxes className="w-3.5 h-3.5 text-slate-950" />
                              <span>Requested Qty (To Issue): <strong className="font-mono text-sm underline">{toIssueQty} pcs</strong></span>
                            </span>
                          )}

                          {order.readyStockQty !== undefined && order.readyStockQty > 0 && (
                            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-lg">
                              Ready Stock: {order.readyStockQty} pcs
                            </span>
                          )}

                          <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-1 rounded-lg">
                            Total Ordered: {activeQty} pcs
                          </span>

                          {rejectedItems.length > 0 && (
                            <span className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-2 py-1 rounded-lg">
                              {rejectedItems.length} Rejected
                            </span>
                          )}

                          <button
                            onClick={() => setInspectingOrder(order)}
                            className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-lg flex items-center gap-1.5 cursor-pointer transition-all shadow-2xs active:scale-95 ml-auto"
                            title="View complete specifications and order line items"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Full Order Details</span>
                          </button>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Multi-Item Specifications Breakdown */}
                  {(() => {
                    const isDirectSkd = order.orderSource === 'DIRECT_SKD' || order.factoryDivision === 'RAW_MATERIAL';
                    const activeItems = (order.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);
                    const activeTotal = activeItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);
                    const toIssueQty = isDirectSkd 
                      ? activeTotal 
                      : (order.toManufactureQty !== undefined 
                          ? order.toManufactureQty 
                          : (order.materialRequestedQty !== undefined 
                              ? order.materialRequestedQty 
                              : activeItems.reduce((acc, it) => acc + (it.toManufactureQty !== undefined ? it.toManufactureQty : (Number(it.quantity) || 0)), 0)));

                    return (
                      <div className="bg-slate-50/80 rounded-xl p-2 sm:p-2.5 border border-slate-200/70 space-y-1 sm:space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
                          <span>Order Items & Component Specifications ({activeItems.length} active / {(order.items || []).length} lines)</span>
                          <span className="text-amber-900 font-mono font-bold">
                            {!isDirectSkd ? `Requested to Issue: ${toIssueQty} pcs (Total: ${activeTotal})` : `Deliverable: ${activeTotal} units`}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-200/60 max-h-44 overflow-y-auto">
                          {(order.items || []).map((it, itIdx) => {
                            const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
                            const ordered = Number(it.quantity) || 0;
                            const ready = it.readyStockQty !== undefined ? Number(it.readyStockQty) : 0;
                            const makeQty = it.toManufactureQty !== undefined 
                              ? Number(it.toManufactureQty) 
                              : (it.readyStockQty !== undefined 
                                  ? Math.max(0, ordered - ready) 
                                  : (isDirectSkd ? ordered : (order.toManufactureQty !== undefined && (order.items || []).length === 1 ? order.toManufactureQty : ordered)));

                            return (
                              <div 
                                key={it.id || itIdx} 
                                className={`py-1.5 px-2 rounded-lg flex items-center justify-between text-xs gap-2 transition-colors ${
                                  isRej 
                                    ? 'bg-rose-50/70 border border-rose-200 line-through decoration-rose-500 decoration-2 opacity-75 text-slate-400' 
                                    : 'text-slate-800'
                                }`}
                              >
                                <div className="min-w-0">
                                  <span className={`font-mono font-bold ${isRej ? 'text-slate-400 line-through' : 'text-amber-800'}`}>{it.modelNumber}</span>
                                  <span className={`truncate ml-1.5 font-medium ${isRej ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{it.productName}</span>
                                  {it.variant && <span className={`text-[11px] ml-1 ${isRej ? 'text-slate-400 line-through' : 'text-slate-500'}`}>({it.variant})</span>}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                                  {isRej ? (
                                    <div className="flex items-center gap-1.5 no-underline">
                                      <span className="font-mono font-bold text-slate-400 line-through text-xs">
                                        {it.quantity} pcs
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-100 text-rose-700 border border-rose-200 uppercase tracking-wider">
                                        REJECTED (0 PCS)
                                      </span>
                                    </div>
                                  ) : (
                                    <>
                                      {/* For Production Orders: Requested Quantity is the primary quantity */}
                                      {!isDirectSkd ? (
                                        makeQty === 0 ? (
                                          <span className="font-mono font-bold text-emerald-900 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-lg text-xs flex items-center gap-1">
                                            <CheckCircle2 className="w-3 h-3 text-emerald-600 inline" />
                                            <span>To Issue: 0 pcs (100% Ready)</span>
                                          </span>
                                        ) : (
                                          <span className="font-mono font-black text-slate-950 bg-amber-400 px-2.5 py-0.5 rounded-lg border border-amber-500 shadow-2xs text-xs">
                                            Requested to Issue: {makeQty} pcs
                                          </span>
                                        )
                                      ) : (
                                        <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                                          Issue: {it.quantity} pcs
                                        </span>
                                      )}

                                      {it.readyStockQty !== undefined && Number(it.readyStockQty) > 0 && (
                                        <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded font-bold">
                                          Ready Stock: {it.readyStockQty}
                                        </span>
                                      )}

                                      <span className="text-[10px] text-slate-600 font-mono font-semibold bg-slate-100 px-1.5 py-0.5 rounded">
                                        Ordered: {it.quantity}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Customer & Location */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-2 text-xs bg-slate-50 p-2 sm:p-2.5 rounded-xl border border-slate-100">
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">Client / Shop</span>
                      <strong className="text-slate-900">{order.customerShopName || order.customerName || 'Trade Client'}</strong>
                      <span className="text-slate-500 block text-[11px]">{order.customerCity || 'Surat'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">Requested Items</span>
                      {(() => {
                        const activeItems = (order.items || []).filter(i => !i.isRejected && i.status !== 'rejected');
                        const rejectedCount = (order.items || []).length - activeItems.length;
                        return (
                          <>
                            <span className="text-slate-800 font-bold block truncate">
                              {activeItems[0]?.productName || order.items?.[0]?.productName || 'Raw Material BOM'} ({activeItems[0]?.modelNumber || order.items?.[0]?.modelNumber || 'SKD'})
                            </span>
                            <span className="text-slate-500 block text-[11px]">
                              {activeItems.length} Active Item(s) in Order {rejectedCount > 0 && `(${rejectedCount} rejected)`}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">Billing / Accounting Status</span>
                      <span className={`inline-block text-[11px] font-bold ${order.billingStatus === 'BILLING_COMPLETED' ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {order.billingStatus === 'BILLING_COMPLETED' ? '✓ Invoiced' : '⏳ Billing Pending'}
                      </span>
                      {order.stockJournalStatus && (
                        <span className="block text-[10px] text-slate-500">
                          Stock Journal: <strong className="text-slate-700">{order.stockJournalStatus}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Interactive Store Keeper Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 flex-wrap">
                    <div className="text-[11px] text-slate-500">
                      {isDirectSkd ? (
                        <span>SKD Pipeline: Material Issue → Packing (Auto-Billing) → Bilty Dispatch</span>
                      ) : (
                        <span>Production Pipeline: Issue Material → Creates Accounting Stock Journal</span>
                      )}
                    </div>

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
                      {!isDirectSkd && isStoreCompleted(order) && (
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
                            setParcelPhoto('');
                            setBiltyPhoto('');
                            setLrNumber(order.lrNumber || `LR-${Date.now().toString().slice(-6)}`);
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-950 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Boxes className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Material Issue: #{issuingOrder.masterOrderId || issuingOrder.id}</h3>
              </div>
              <button onClick={() => setIssuingOrder(null)} className="text-slate-400 hover:text-white p-1">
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
                <div className="p-5 space-y-4 text-xs">
                  <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <span className="font-bold text-amber-900 block">
                        {isDirectSkd ? 'Requested SKD Component Quantity:' : 'Production Material to Issue (Mfg Qty):'}
                      </span>
                      {!isDirectSkd && (issuingOrder.readyStockQty || 0) > 0 && (
                        <span className="text-[11px] text-slate-500 font-medium">
                          ({issuingOrder.readyStockQty} pcs in ready stock — no warehouse raw materials needed)
                        </span>
                      )}
                    </div>
                    <strong className="text-base font-black text-slate-900 font-mono bg-white px-3 py-1 rounded-lg border border-amber-300">
                      {activeIssueQty} Units
                    </strong>
                  </div>

                  {/* Item-Wise Material Issuance Requirements Table */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-slate-700">
                      <span className="font-bold text-xs">Item-Wise Material Issuance Requirements:</span>
                      <span className="text-[10px] text-slate-500 font-semibold">Row-wise allocation per SKU</span>
                    </div>
                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white max-h-44 overflow-y-auto shadow-2xs">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-600 border-b border-slate-200 sticky top-0">
                          <tr>
                            <th className="p-2">Model & Product</th>
                            <th className="p-2 text-center">Ordered</th>
                            <th className="p-2 text-center">Ready Stock</th>
                            <th className="p-2 text-center">To Issue</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(issuingOrder.items || []).map((it, idx) => {
                            const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
                            const ord = Number(it.quantity) || 0;
                            const rdy = it.readyStockQty !== undefined ? Number(it.readyStockQty) : 0;
                            const mk = isRej ? 0 : (it.toManufactureQty !== undefined ? Number(it.toManufactureQty) : Math.max(0, ord - rdy));
                            return (
                              <tr key={it.id || idx} className={isRej ? 'bg-rose-50/60 line-through text-slate-400' : 'hover:bg-slate-50'}>
                                <td className="p-2">
                                  <span className="font-mono font-bold text-amber-800 block">{it.modelNumber}</span>
                                  <span className="text-[11px] text-slate-700 block truncate max-w-[160px]">{it.productName}</span>
                                  {it.variant && <span className="text-[10px] text-slate-500 block truncate max-w-[160px]">({it.variant})</span>}
                                </td>
                                <td className="p-2 text-center font-mono font-bold text-slate-800">
                                  {isRej ? <span className="text-slate-400 line-through">{it.quantity}</span> : `${it.quantity} pcs`}
                                </td>
                                <td className="p-2 text-center font-mono font-bold text-emerald-700">
                                  {isRej ? '-' : `${rdy} pcs`}
                                </td>
                                <td className="p-2 text-center">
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
                                    <span className="px-2 py-0.5 rounded text-xs font-black bg-amber-400 text-slate-950 border border-amber-500">{mk} pcs</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-xs">
                          <tr>
                            <td className="p-2 text-slate-700">Total:</td>
                            <td className="p-2 text-center font-mono text-slate-900">
                              {(issuingOrder.items || []).filter(i => !i.isRejected && i.status !== 'rejected').reduce((s, i) => s + (Number(i.quantity) || 0), 0)} pcs
                            </td>
                            <td className="p-2 text-center font-mono text-emerald-700">
                              {(issuingOrder.items || []).filter(i => !i.isRejected && i.status !== 'rejected').reduce((s, i) => s + (Number(i.readyStockQty) || 0), 0)} Ready
                            </td>
                            <td className="p-2 text-center font-mono text-amber-900 font-black">
                              {issueType === 'PARTIAL' ? issuedQuantity : activeIssueQty} To Issue
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* Action Buttons: [ FULL FORWARD ] vs [ PARTIAL FORWARD ] */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setIssueType('FULL');
                        const fullTotal = itemIssueSplits.reduce((acc, s) => acc + (s.isRejected ? 0 : s.toManufactureQty), 0);
                        setIssuedQuantity(String(fullTotal));
                      }}
                      className={`p-3.5 rounded-2xl border-2 font-bold cursor-pointer transition-all ${
                        issueType === 'FULL'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs'
                          : 'border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Check className="w-5 h-5 mb-1 text-emerald-600" />
                      <span className="block text-xs font-black">FULL FORWARD</span>
                      <span className="text-[10px] text-slate-500 font-normal">Issue 100% requested material ({activeIssueQty} pcs)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIssueType('PARTIAL')}
                      className={`p-3.5 rounded-2xl border-2 font-bold cursor-pointer transition-all ${
                        issueType === 'PARTIAL'
                          ? 'border-amber-600 bg-amber-50 text-amber-950 shadow-xs'
                          : 'border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Split className="w-5 h-5 mb-1 text-amber-600" />
                      <span className="block text-xs font-black">PARTIAL FORWARD</span>
                      <span className="text-[10px] text-slate-500 font-normal">Specify available batch quantity</span>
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

              {/* Photo Upload Trigger */}
              <div>
                <label className="text-xs font-bold text-slate-800 block mb-1">
                  Material Verification Photo (Optional)
                </label>
                {issuePhotoUrl ? (
                  <div className="relative rounded-xl overflow-hidden border border-emerald-400 h-28 bg-slate-900 group">
                    <img 
                      src={issuePhotoUrl} 
                      alt="Material Issue" 
                      onClick={() => openDocumentViewer({
                        url: issuePhotoUrl,
                        title: 'Material Verification Photo',
                        documentType: 'MATERIAL_ISSUE'
                      })}
                      className="w-full h-full object-contain cursor-pointer group-hover:scale-105 transition-transform" 
                      title="Click to view full photo in gallery"
                    />
                    <button
                      type="button"
                      onClick={() => setIssuePhotoUrl('')}
                      className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-md text-[10px] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoModalConfig({
                        isOpen: true,
                        title: 'Capture Material Issue Photo',
                        description: 'Take a photo of the raw material components or SKD parts being issued.',
                        onConfirm: (url) => {
                          setIssuePhotoUrl(url);
                          setPhotoModalConfig(prev => ({ ...prev, isOpen: false }));
                        }
                      });
                    }}
                    className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl border border-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-amber-600" />
                    <span>Take Material Photo</span>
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
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>
            );
            })()}

            <div className="bg-slate-50 p-4 border-t border-slate-200 flex justify-end gap-2">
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

      {/* MODAL 2: Packing Photo Modal for Direct SKD */}
      {packingOrder && (
        <PhotoUploadModal
          isOpen={true}
          onClose={() => setPackingOrder(null)}
          title="Direct SKD Packaging Photo"
          description="Mandatory Requirement: Please take a camera photo of the packed SKD boxes or packaging. Advancing to Packing will automatically trigger Billing Pending in Accounting."
          orderNumber={packingOrder.masterOrderId || packingOrder.id}
          onConfirmPhoto={handleConfirmPacking}
          submitting={submittingPacking}
        />
      )}

      {/* MODAL 3: Direct SKD Dispatch Dual Photo Modal (Parcel + Bilty) */}
      {dispatchOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-950 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Dispatch & Bilty: #{dispatchOrder.masterOrderId || dispatchOrder.id}</h3>
              </div>
              <button onClick={() => setDispatchOrder(null)} className="text-slate-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-600">
                Mandatory Transport Verification: Both (1) Parcel Box with Label photo AND (2) Bilty / LR receipt photo are strictly required before completing the order.
              </p>

              {/* Transporter Details */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Transporter Name</label>
                  <input
                    type="text"
                    value={transporterName}
                    onChange={(e) => setTransporterName(e.target.value)}
                    placeholder="e.g. V-Trans, ARC, DTDC..."
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Bilty / LR Number</label>
                  <input
                    type="text"
                    value={lrNumber}
                    onChange={(e) => setLrNumber(e.target.value)}
                    placeholder="e.g. LR-998822"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {/* Dual Photo Uploads */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                {/* Photo 1: Parcel Box with Label */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-800 block">1. Parcel Label Photo *</span>
                  {parcelPhoto ? (
                    <div className="relative rounded-xl overflow-hidden border border-emerald-500 h-28 bg-slate-900 group">
                      <img 
                        src={parcelPhoto} 
                        alt="Parcel Label" 
                        onClick={() => openDocumentViewer({
                          url: parcelPhoto,
                          title: 'Dispatch Parcel Box & Label Photo',
                          documentType: 'PARCEL'
                        })}
                        className="w-full h-full object-contain cursor-pointer group-hover:scale-105 transition-transform" 
                      />
                      <button
                        type="button"
                        onClick={() => setParcelPhoto('')}
                        className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-md text-[10px] cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoModalConfig({
                          isOpen: true,
                          title: 'Upload Parcel Box Label Photo',
                          description: 'Capture a clear photo of the shipping carton with customer destination label.',
                          onConfirm: (url) => {
                            setParcelPhoto(url);
                            setPhotoModalConfig(prev => ({ ...prev, isOpen: false }));
                          }
                        });
                      }}
                      className="w-full h-28 border-2 border-dashed border-slate-300 hover:border-amber-400 rounded-xl flex flex-col items-center justify-center gap-1 bg-slate-50 text-slate-600 cursor-pointer"
                    >
                      <Camera className="w-5 h-5 text-amber-500" />
                      <span className="text-[10px] font-bold">+ Parcel Photo</span>
                    </button>
                  )}
                </div>

                {/* Photo 2: Bilty Receipt */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-800 block">2. Bilty LR Receipt *</span>
                  {biltyPhoto ? (
                    <div className="relative rounded-xl overflow-hidden border border-emerald-500 h-28 bg-slate-900 group">
                      <img 
                        src={biltyPhoto} 
                        alt="Bilty Receipt" 
                        onClick={() => openDocumentViewer({
                          url: biltyPhoto,
                          title: 'Transport Bilty / LR Receipt Photo',
                          documentType: 'BILTY'
                        })}
                        className="w-full h-full object-contain cursor-pointer group-hover:scale-105 transition-transform" 
                      />
                      <button
                        type="button"
                        onClick={() => setBiltyPhoto('')}
                        className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-md text-[10px] cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoModalConfig({
                          isOpen: true,
                          title: 'Upload Bilty / LR Transport Receipt Photo',
                          description: 'Capture a legible photo of the transport LR / Bilty receipt with stamp.',
                          onConfirm: (url) => {
                            setBiltyPhoto(url);
                            setPhotoModalConfig(prev => ({ ...prev, isOpen: false }));
                          }
                        });
                      }}
                      className="w-full h-28 border-2 border-dashed border-slate-300 hover:border-amber-400 rounded-xl flex flex-col items-center justify-center gap-1 bg-slate-50 text-slate-600 cursor-pointer"
                    >
                      <FileText className="w-5 h-5 text-blue-500" />
                      <span className="text-[10px] font-bold">+ Bilty Photo</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-slate-50 p-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDispatchOrder(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDispatch}
                disabled={!parcelPhoto || !biltyPhoto || submittingDispatch}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 my-auto max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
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
                    window.location.hash = `order-detail/${inspectingOrder.id}`;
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

              return (
                <div className="p-3 sm:p-5 space-y-4 overflow-y-auto overflow-x-auto min-h-0 flex-1 text-xs touch-pan-x touch-pan-y">
                  {/* Summary Metric Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-2.5 sm:p-3 rounded-2xl border border-slate-200">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase">Deliverable Qty</span>
                      <strong className="text-base text-slate-900">{activeTotalQty} Units</strong>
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

                  {/* Mobile Scroll Hint Banner */}
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2 text-xs flex items-center justify-between text-amber-950 font-medium sm:hidden">
                    <span className="flex items-center gap-1.5 font-bold text-[11px]">
                      <span>↔</span>
                      <span>Swipe Left / Right inside box below to view full specifications & descriptions</span>
                    </span>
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
                    <div className="border border-slate-200 rounded-xl overflow-x-auto scrollbar-thin touch-pan-x w-full bg-white shadow-2xs">
                      <table className="w-full min-w-[620px] text-left border-collapse">
                        <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="p-2.5 w-10 text-center">#</th>
                            <th className="p-2.5 min-w-[130px]">Model</th>
                            <th className="p-2.5 min-w-[220px]">Product Description & Specs</th>
                            <th className="p-2.5 text-right min-w-[80px]">Qty</th>
                            <th className="p-2.5 text-right min-w-[80px]">Ready</th>
                            <th className="p-2.5 text-right min-w-[80px]">Make</th>
                            <th className="p-2.5 text-right min-w-[110px]">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {(inspectingOrder.items || []).map((it, idx) => {
                            const isRej = Boolean(it.isRejected || it.status === 'rejected' || it.rejected);
                            return (
                              <tr 
                                key={idx} 
                                className={`transition-colors ${
                                  isRej ? 'bg-rose-50/70 text-slate-400 line-through decoration-rose-500 decoration-2 opacity-75' : 'hover:bg-slate-50 text-slate-800'
                                }`}
                              >
                                <td className="p-2.5 text-center font-mono font-bold text-slate-400">{idx + 1}</td>
                                <td className={`p-2.5 font-mono font-bold ${isRej ? 'text-slate-400 line-through' : 'text-amber-800'} break-words`}>
                                  {it.modelNumber}
                                </td>
                                <td className="p-2.5 break-words whitespace-normal">
                                  <div className={`font-semibold text-slate-900 ${isRej ? 'line-through text-slate-400' : ''}`}>{it.productName}</div>
                                  {it.variant && <div className={`text-[11px] mt-0.5 ${isRej ? 'line-through text-slate-400' : 'text-slate-500'}`}>{it.variant}</div>}
                                  {it.notes && <div className="text-[10px] text-slate-400 italic mt-0.5">Note: {it.notes}</div>}
                                </td>
                                <td className="p-2.5 text-right font-bold font-mono">
                                  {isRej ? (
                                    <span className="line-through text-slate-400">{it.quantity}</span>
                                  ) : (
                                    <span className="text-slate-900 font-bold">{it.quantity} pcs</span>
                                  )}
                                </td>
                                <td className="p-2.5 text-right font-mono text-emerald-700 font-semibold">
                                  {isRej ? '-' : (it.readyStockQty ?? '-')}
                                </td>
                                <td className="p-2.5 text-right font-mono text-blue-700 font-semibold">
                                  {isRej ? '-' : (it.toManufactureQty ?? '-')}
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
                        <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-xs">
                          <tr>
                            <td colSpan={3} className="p-2.5 text-slate-700">Total Deliverable Deliveries:</td>
                            <td className="p-2.5 text-right font-mono text-slate-900 font-black">{activeTotalQty} pcs</td>
                            <td colSpan={3}></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* Instructions and remarks */}
                  {(inspectingOrder.factoryInstructions || inspectingOrder.shareInstructions || inspectingOrder.notes) && (
                    <div className="p-3 bg-amber-50/90 border border-amber-200/90 rounded-2xl">
                      <span className="text-[10px] uppercase font-bold text-amber-900 block mb-1">
                        Special Factory & Store Instructions
                      </span>
                      <p className="text-xs text-amber-950 font-medium break-words whitespace-pre-wrap leading-relaxed">
                        {inspectingOrder.factoryInstructions || inspectingOrder.shareInstructions || inspectingOrder.notes}
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Modal Footer */}
            <div className="bg-slate-50 p-3 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  window.location.hash = `order-detail/${inspectingOrder.id}`;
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
        onConfirmPhoto={photoModalConfig.onConfirm}
      />

      {/* FULLSCREEN BLOCKING ALERT OVERLAY (Admin Order Modification Alert) */}
      {activeAlerts.length > 0 && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-4 bg-slate-950/95 text-white backdrop-blur-md">
          <div className="w-full max-w-xl bg-slate-900 border-4 border-rose-600 rounded-3xl p-6 sm:p-8 space-y-6 text-center shadow-2xl shadow-rose-900/30">
            <div className="w-20 h-20 bg-rose-900/40 text-rose-500 rounded-full flex items-center justify-center mx-auto border-2 border-rose-500 animate-pulse">
              <AlertTriangle className="w-10 h-10 animate-bounce" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-black text-rose-500 tracking-tight">
                ઓર્ડર ચેન્જીસ / ORDER CHANGES!
              </h2>
              <p className="text-slate-300 font-extrabold text-sm sm:text-base">
                Admin has modified the specifications/quantities of an active order.
              </p>
            </div>

            <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl">
              <span className="text-slate-500 text-xs block font-bold uppercase">Impacted Order ID</span>
              <span className="text-amber-400 font-mono font-black text-xl sm:text-2xl tracking-wider block mt-1">
                #{activeAlerts[0].orderId}
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed font-semibold">
              આ ઓર્ડરની વિગતોમાં ફેરફાર કરવામાં આવ્યો છે. બીજા કામ કરતા પહેલા આ નોટિફિકેશન સ્વીકારીને નવો ઓર્ડર ચેક કરવો ફરજિયાત છે.
              <br />
              <span className="text-rose-400 font-bold block mt-2">
                * You must click OK/Accept to view the modifications and resume work.
              </span>
            </p>

            <button
              onClick={() => handleAcknowledgeAlert(activeAlerts[0].id, activeAlerts[0].orderId)}
              className="w-full py-4 bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-black text-sm rounded-2xl shadow-lg shadow-rose-700/20 cursor-pointer transition-all uppercase tracking-wider flex items-center justify-center gap-2"
            >
              <Check className="w-5 h-5 stroke-[2.5]" />
              <span>OK, Accept & View Changes</span>
            </button>
          </div>
        </div>
      )}
      {/* MODAL 4: Store Keeper Cancellation / Rejection Request Modal */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-950 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-500" />
                <h3 className="font-bold text-sm">Cancel / Reject Order #{cancellingOrder.masterOrderId || cancellingOrder.id}</h3>
              </div>
              <button onClick={() => setCancellingOrder(null)} className="text-slate-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              <div className="bg-rose-50 border border-rose-200 p-3 rounded-xl text-xs text-rose-800 space-y-1 font-medium">
                <p className="font-bold">⚠️ Store Keeper Cancellation Request</p>
                <p>This request requires Admin approval. Enter a valid explanation for cancelling/rejecting this order (e.g. out of raw materials, defective batch, incorrect specs). If approved by Admin, the order will be cancelled. If declined, it continues in active production.</p>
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

            <div className="bg-slate-50 p-4 border-t border-slate-200 flex justify-end gap-2">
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
    </OperationalDashboardLayout>
  );
};
