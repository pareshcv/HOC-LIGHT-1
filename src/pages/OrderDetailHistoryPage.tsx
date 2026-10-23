import { auditDepartment, formatAuditTimestamp } from '../utils/orderAuditUtils';
import React, { useState, useEffect } from 'react';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useCatalogue } from '../context/CatalogueContext';
import { useDocumentViewer } from '../context/DocumentViewerContext';
import { OrderRecord, OrderAuditTrailItem, OrderApprovalRequest } from '../types';
import { calculateItemQuantities, calculateOrderDeliverableQty, calculateOrderAcceptedQty } from '../utils/orderQuantityUtils';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { getOrderUrgencyInfo, getCompletedOrderPerformanceInfo, getMobileCircleDaysBadge } from '../utils/urgencyUtils';
import { getCleanOrderInstructions, formatOrderItemLine } from '../utils/universalOrderItemUtils';
import { getOrderInstructionHistory } from '../utils/instructionHistoryUtils';
import { isOrderCancelled } from '../utils/universalOrderItemUtils';
import { getOrderStatusPresentation } from '../utils/crmOrderStatusUtils';
import { ShopCardTitle } from '../components/dashboard/ShopCardTitle';
import { ReplaceDispatchPhotosModal } from '../components/dashboard/ReplaceDispatchPhotosModal';
import { OrderStagePhotosGrid } from '../components/dashboard/OrderStagePhotosGrid';
import { 
  ArrowLeft, 
  Printer, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldCheck, 
  PauseCircle, 
  PlayCircle, 
  FileText, 
  Package, 
  Truck, 
  User, 
  Phone, 
  Store, 
  Calendar, 
  ExternalLink, 
  RefreshCw, 
  MessageCircle, 
  AlertCircle, 
  X, 
  Check, 
  Layers, 
  Boxes, 
  Camera, 
  ShieldAlert,
  ChevronRight,
  ClipboardCheck,
  Receipt,
  Copy,
  MapPin,
  Lock
} from 'lucide-react';

interface OrderDetailHistoryPageProps {
  orderId: string;
  onBack: () => void;
  setCurrentView?: (view: string, slug?: string) => void;
}

export const OrderDetailHistoryPage: React.FC<OrderDetailHistoryPageProps> = ({
  orderId,
  onBack,
  setCurrentView
}) => {
  const { memberUser, memberRole, salesRepUser } = useCustomerAuth();
  const { isAdminAuthenticated } = useCatalogue();
  const { openDocumentViewer } = useDocumentViewer();

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Hold / Resume Modal
  const [isHoldModalOpen, setIsHoldModalOpen] = useState(false);
  const [holdReason, setHoldReason] = useState('');
  const [isResumeModalOpen, setIsResumeModalOpen] = useState(false);
  const [resumeNotes, setResumeNotes] = useState('');
  const [submittingHoldAction, setSubmittingHoldAction] = useState(false);

  // Cancellation Request Modal
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const [adminDecisionNotes, setAdminDecisionNotes] = useState('');
  const [submittingAdminDecision, setSubmittingAdminDecision] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isReplacePhotosModalOpen, setIsReplacePhotosModalOpen] = useState(false);


  const isMainAdmin = memberRole === 'MAIN_ADMIN' || isAdminAuthenticated || Boolean(localStorage.getItem('hoc_admin_token'));
  const isSalesRep = memberRole === 'SALES_REPRESENTATIVE' || Boolean(salesRepUser);
  const canHoldOrCancel = Boolean(isMainAdmin || isSalesRep);

  // Order History & Timeline Access Permission:
  // Enabled by default for Admin, Sales Representatives, and Accounting;
  // Disabled by default for Factory Head, Production Manager, and Storekeeper.
  const hasExplicitTimelineRight = memberUser?.canViewOrderHistoryTimeline;
  let canViewFullHistoryAndFinancials = false;
  if (isMainAdmin) {
    canViewFullHistoryAndFinancials = true;
  } else if (hasExplicitTimelineRight !== undefined) {
    canViewFullHistoryAndFinancials = Boolean(hasExplicitTimelineRight);
  } else if (memberRole === 'SALES_REPRESENTATIVE' || memberRole === 'ACCOUNTING' || Boolean(salesRepUser)) {
    canViewFullHistoryAndFinancials = true;
  } else {
    canViewFullHistoryAndFinancials = false;
  }

  const currentActorName = memberUser?.name || salesRepUser?.name || (isMainAdmin ? 'Main Admin' : 'Staff');
  const currentActorRole = memberRole || (isMainAdmin ? 'MAIN_ADMIN' : 'SALES_REPRESENTATIVE');

  // Disable Hold and Cancel Order buttons when order is in Packing or Dispatch & Bilty stages
  const isPackingOrDispatchStage = React.useMemo(() => {
    if (!order) return false;
    const fStage = (order.factoryStage || '').toLowerCase();
    const oStatus = (order.orderStatus || '').toLowerCase();
    const status = ((order as unknown as Record<string, unknown>).status as string || '').toLowerCase();

    const lockedValues = [
      'packing',
      'packed',
      'parcel_packed',
      'dispatch',
      'dispatched',
      'bilty',
      'bilty_generated',
      'completed'
    ];

    return lockedValues.some(val =>
      fStage.includes(val) || oStatus.includes(val) || status.includes(val)
    );
  }, [order]);

  const fetchOrderDetails = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/orders/${orderId}`);
      if (!res.ok) {
        throw new Error('Order not found or failed to load.');
      }
      const data = await res.json();
      setOrder(data);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Error loading order details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderId) {
      fetchOrderDetails();
    }
  }, [orderId]);

  // Handle Hold Submission
  const handleHoldOrder = async () => {
    if (!order) return;
    if (!holdReason.trim()) {
      alert('Hold reason is mandatory.');
      return;
    }
    setSubmittingHoldAction(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/hold`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: holdReason.trim(),
          heldBy: currentActorName,
          heldByRole: currentActorRole
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsHoldModalOpen(false);
        setHoldReason('');
        fetchOrderDetails();
      } else {
        alert(data.error || 'Failed to place order on hold.');
      }
    } catch {
      alert('Network error placing order on hold.');
    } finally {
      setSubmittingHoldAction(false);
    }
  };

  // Handle Resume Submission
  const handleResumeOrder = async () => {
    if (!order) return;
    setSubmittingHoldAction(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumedBy: currentActorName,
          resumedByRole: currentActorRole,
          resumeNotes: resumeNotes.trim() || 'Operations resumed from hold'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsResumeModalOpen(false);
        setResumeNotes('');
        fetchOrderDetails();
      } else {
        alert(data.error || 'Failed to resume order.');
      }
    } catch {
      alert('Network error resuming order.');
    } finally {
      setSubmittingHoldAction(false);
    }
  };

  // Handle Request Cancellation Submission
  const handleRequestCancellation = async () => {
    if (!order) return;
    if (!cancelReason.trim()) {
      alert('Cancellation reason is mandatory.');
      return;
    }
    setSubmittingCancel(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/request-approval`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'CANCEL',
          reason: cancelReason.trim(),
          requestedBy: currentActorName,
          requestedByRole: currentActorRole
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsCancelModalOpen(false);
        setCancelReason('');
        fetchOrderDetails();
      } else {
        alert(data.error || 'Failed to request cancellation.');
      }
    } catch {
      alert('Network error requesting cancellation.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  // Handle Admin Approval Decision (Approve / Decline)
  const handleAdminDecision = async (decision: 'APPROVE' | 'DECLINE') => {
    if (!order) return;
    setSubmittingAdminDecision(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/admin-approval-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          adminName: currentActorName,
          adminNotes: adminDecisionNotes.trim() || undefined
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAdminDecisionNotes('');
        fetchOrderDetails();
      } else {
        alert(data.error || 'Failed to record admin decision.');
      }
    } catch {
      alert('Network error recording admin decision.');
    } finally {
      setSubmittingAdminDecision(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white space-y-4">
        <RefreshCw className="w-10 h-10 text-amber-500 animate-spin" />
        <p className="text-sm font-semibold text-slate-300">Loading Order History & Timeline...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
        <div className="bg-slate-800 p-6 rounded-2xl max-w-md w-full text-center space-y-4 border border-slate-700">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold text-white">Order Not Found</h2>
          <p className="text-sm text-slate-400">{error || `Could not find order ID #${orderId}`}</p>
          <button
            onClick={onBack}
            className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-sm transition-all"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  // Determine if SKD or Finished
  const isSkd = order.factoryDivision === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD' || order.orderType === 'SKD' || (order.items && order.items.some(i => i.itemType === 'SKD' || i.modelNumber === 'SKD'));
  const orderTypeLabel = isSkd ? 'SKD ORDER' : 'FINISHED ORDER';

  // Calculate items summary (Active non-rejected items only)
  const activeItems = (order.items || []).filter(it => !it.isRejected && it.status !== 'rejected');
  const totalOrderedQty = activeItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);
  
  const deliverableQty = calculateOrderDeliverableQty(order);
  const acceptedQty = calculateOrderAcceptedQty(order);
  const balanceQty = order.balanceQuantity !== undefined ? order.balanceQuantity : 0;

  const uInfo = getOrderUrgencyInfo(order);
  const perfInfo = getCompletedOrderPerformanceInfo(order);
  const isCancelled = isOrderCancelled(order);
  const isOrderCompleted = isCancelled || perfInfo.isCompleted;

  // Pipeline milestone steps (10 Progression Stages in exact sequence)
  const milestones = [
    { key: 'placed', label: '1. Order Placed', done: true, date: `${order.date} ${order.time}` },
    { 
      key: 'pi', 
      label: '2. PI Commercial', 
      done: order.piStatus === 'PI_APPROVED' || order.piStatus === 'PI_NOT_REQUIRED',
      active: order.piRequired && (order.piStatus === 'PI_PENDING' || order.piStatus === 'PI_VERIFICATION_PENDING' || order.piStatus === 'PI_REVISION_REQUIRED'),
      date: order.currentApprovedPi ? formatAuditTimestamp(order.currentApprovedPi.createdAt) : undefined
    },
    { 
      key: 'accepted', 
      label: '3. Factory Acceptance', 
      done: isSkd || order.factoryAcceptanceStatus === 'FULL_ACCEPTED' || order.factoryAcceptanceStatus === 'PARTIAL_ACCEPTED',
      active: !isSkd && (!order.factoryAcceptanceStatus || order.factoryAcceptanceStatus === 'PENDING')
    },
    { 
      key: 'material', 
      label: '4. Store Materials', 
      done: order.materialStatus === 'FULL_ISSUED' || order.materialStatus === 'PARTIAL_ISSUED',
      active: order.materialStatus === 'REQUESTED' || order.materialStatus === 'PENDING'
    },
    { 
      key: 'jv', 
      label: '5. Stock JV', 
      done: isSkd || order.stockJournalStatus === 'POSTED',
      active: !isSkd && order.stockJournalStatus === 'PENDING'
    },
    { 
      key: 'production', 
      label: '6. Production Line', 
      done: isSkd || order.productionStatus === 'COMPLETED' || order.factoryStage === 'qc_inspection' || order.factoryStage === 'billing' || order.factoryStage === 'packing' || order.factoryStage === 'dispatch' || order.factoryStage === 'completed',
      active: !isSkd && (order.productionStatus === 'STARTED' || order.factoryStage === 'in_production')
    },
    { 
      key: 'qc', 
      label: '7. QC Inspection', 
      done: isSkd || order.qcStatus === 'PASSED' || order.factoryStage === 'billing' || order.factoryStage === 'packing' || order.factoryStage === 'dispatch' || order.factoryStage === 'completed',
      active: !isSkd && (order.qcStatus === 'PENDING' || order.factoryStage === 'qc_inspection')
    },
    {
      key: 'billing',
      label: order.billingStatus === 'BILLING_COMPLETED' ? '8. Billing Done' : '8. Billing Pending',
      done: order.billingStatus === 'BILLING_COMPLETED',
      active: order.billingStatus === 'BILLING_PENDING' || order.factoryStage === 'billing'
    },
    { 
      key: 'packing', 
      label: '9. Packing', 
      done: order.factoryStage === 'dispatch' || order.factoryStage === 'completed' || order.orderStatus === 'dispatched' || order.orderStatus === 'completed',
      active: order.factoryStage === 'packing' || order.factoryStage === 'packed'
    },
    { 
      key: 'dispatch', 
      label: '10. Dispatch and Bilty', 
      done: order.orderStatus === 'dispatched' || order.orderStatus === 'completed' || order.factoryStage === 'completed',
      active: order.factoryStage === 'dispatch'
    }
  ];
  if (isCancelled) {
    milestones.forEach(milestone => {
      milestone.done = false;
      milestone.active = false;
    });
    milestones[milestones.length - 1].label = '10. CANCELLED';
  }

  return (
    <div className="h-dvh min-h-0 overflow-hidden bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950">
      {/* Top Sticky Navigation Bar - Strictly 3 Structured Rows */}
      <header className="relative z-[60] w-full shrink-0 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 py-2 sm:px-6 shadow-2xs">
        <div className="flex flex-col gap-2 w-full">
          
          {/* MOBILE ONLY NAVIGATION (Strictly 3 Structured Rows - Unchanged) */}
          <div className="flex flex-col gap-2 w-full md:hidden">
            {/* ROW 1: Strictly 4 items in one row: 1. Shop Logo, 2. Shop Name, 3. City, 4. Close Button */}
            <div className="flex items-center justify-between gap-2 sm:gap-3 w-full pb-2 border-b border-slate-100 flex-nowrap">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 overflow-hidden">
                {/* 1. Shop Logo / Photo */}
                {(() => {
                  const logoUrl = (order.shopLogoUrl || (order as any).customerPhotoUrl || '').trim();
                  if (!logoUrl) {
                    return (
                      <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center font-black text-sm shadow-2xs border border-amber-300 shrink-0">
                        {(order.customerShopName || order.shopName || 'S').charAt(0).toUpperCase()}
                      </div>
                    );
                  }
                  return (
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 shadow-2xs flex items-center justify-center">
                      <img
                        src={logoUrl}
                        alt={order.customerShopName || order.shopName || 'Shop'}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          if (e.currentTarget.parentElement) {
                            e.currentTarget.parentElement.classList.add('bg-amber-500', 'text-slate-950');
                          }
                        }}
                      />
                    </div>
                  );
                })()}

                {/* 2. Shop Name */}
                <h2 className="text-lg sm:text-2xl font-black text-slate-950 tracking-tight leading-tight truncate shrink min-w-0">
                  {order.customerShopName || order.shopName || 'Trade Buyer Shop'}
                </h2>

                {/* 3. City Name */}
                {(order.city || order.customerCity) && (
                  <span className="inline-flex items-center gap-1 font-bold text-slate-700 bg-slate-100 border border-slate-200 text-xs sm:text-sm px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full shrink-0 whitespace-nowrap">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{order.city || order.customerCity}</span>
                  </span>
                )}
              </div>

              {/* 4. Close Button */}
              <button
                onClick={onBack}
                className="p-2 sm:p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 transition-all cursor-pointer shrink-0 border border-slate-200 shadow-2xs ml-1"
                title="Close and return"
              >
                <X className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>
            </div>

            {/* ROW 2: Strictly 4 items in one row: 1. Order ID, 2. Finish/SKD Tag, 3. Timeline Tag, 4. Date & Time (Date Upper, Time Downside) */}
            <div className="flex items-center justify-between gap-1.5 sm:gap-2 w-full py-1.5 border-b border-slate-100 flex-nowrap">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-nowrap">
                {/* 1. Clickable / Tap-to-Copy Order ID Tag */}
                <button
                  type="button"
                  onClick={() => {
                    const orderIdStr = String(order.masterOrderId || order.id);
                    navigator.clipboard.writeText(orderIdStr);
                    setToastMessage(`Order ID #${orderIdStr} copied to clipboard!`);
                    setTimeout(() => setToastMessage(null), 2000);
                  }}
                  title="Tap to copy Order ID"
                  className={`font-mono font-black text-xs sm:text-sm text-amber-900 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg border border-amber-300 shrink-0 transition-all cursor-pointer whitespace-nowrap shadow-2xs ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}
                >
                  #{order.masterOrderId || order.id}
                </button>

                {/* 2. Order Type Tag: Finish (Red) vs SKD (Blue) */}
                {(() => {
                  const isSkd = order.factoryDivision === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD' || order.orderType === 'SKD';
                  return (
                    <span className={`text-[10px] sm:text-[11px] font-black uppercase px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full tracking-wider shrink-0 whitespace-nowrap ${
                      isSkd ? 'bg-blue-600 text-white' : 'bg-red-600 text-white'
                    }`}>
                      {isSkd ? 'SKD' : 'Finish'}
                    </span>
                  );
                })()}

                {/* 3. Timeline Tag */}
                {(() => {
                  const mBadge = getMobileCircleDaysBadge(order);
                  return (
                    <span className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-black tracking-tight shrink-0 whitespace-nowrap shadow-2xs ${mBadge.badgeColorClass}`}>
                      {mBadge.label}
                    </span>
                  );
                })()}
              </div>

              {/* 4. Date and Time */}
              <div className="flex flex-col text-right font-mono text-[9px] sm:text-[11px] leading-tight text-slate-600 shrink-0 whitespace-nowrap pl-1">
                <span className="font-extrabold text-slate-800">{order.date || 'Today'}</span>
                {order.time && <span className="text-slate-500 font-medium">{order.time}</span>}
              </div>
            </div>

            {/* ROW 3: Print Button, Active Tag, Hold Order, and Cancel Order */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5 w-full pt-1">
              {/* 1. Print Button */}
              <button
                onClick={handlePrint}
                className="w-full px-1.5 sm:px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-all cursor-pointer border border-slate-200 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap"
                title="Print Order Summary"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                <span>Print</span>
              </button>

              {/* 2. Active / Hold Status Tag */}
              {isCancelled ? (
                <span className="w-full px-1.5 sm:px-3 py-1.5 rounded-lg text-[10px] sm:text-xs font-black bg-rose-700 text-white border border-rose-800 flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap"><X className="w-3.5 h-3.5"/><span>CANCELLED</span></span>
              ) : order.isHold ? (
                <span className="w-full px-1.5 sm:px-3 py-1.5 rounded-lg text-[10px] sm:text-xs font-black bg-rose-600 text-white animate-pulse flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap">
                  <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>HOLD</span>
                </span>
              ) : (
                <span className="w-full px-1.5 sm:px-3 py-1.5 rounded-lg text-[10px] sm:text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>ACTIVE</span>
                </span>
              )}

              {/* 3. Hold Order / Resume Order Button */}
              {isCancelled ? (
                <span className="w-full px-1.5 py-1.5 rounded-lg text-[10px] font-black bg-slate-200 text-slate-500 border border-slate-300 flex items-center justify-center text-center">ACTIONS DISABLED</span>
              ) : order.isHold ? (
                <button
                  type="button"
                  onClick={() => setIsResumeModalOpen(true)}
                  disabled={!canHoldOrCancel || isPackingOrDispatchStage || isCancelled}
                  className={`w-full px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold rounded-lg flex items-center justify-center gap-1 shadow-2xs transition-all whitespace-nowrap ${
                    !canHoldOrCancel || isPackingOrDispatchStage || isCancelled
                      ? 'bg-slate-200 border border-slate-300 text-slate-400 cursor-not-allowed opacity-75'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                  }`}
                  title={
                    !canHoldOrCancel
                      ? 'Hold/Resume rights reserved for Admin and Sales Representative'
                      : isPackingOrDispatchStage
                      ? 'Hold/Resume disabled during Packing and Dispatch stages'
                      : 'Resume Order'
                  }
                >
                  {!canHoldOrCancel || isPackingOrDispatchStage ? <Lock className="w-3.5 h-3.5 shrink-0" /> : <PlayCircle className="w-3.5 h-3.5 shrink-0" />}
                  <span>Resume<span className="hidden md:inline"> Order</span></span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsHoldModalOpen(true)}
                  disabled={!canHoldOrCancel || isPackingOrDispatchStage || isCancelled}
                  className={`w-full px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold rounded-lg flex items-center justify-center gap-1 shadow-2xs transition-all whitespace-nowrap ${
                    !canHoldOrCancel || isPackingOrDispatchStage || isCancelled
                      ? 'bg-slate-200 border border-slate-300 text-slate-400 cursor-not-allowed opacity-75'
                      : 'bg-amber-500 hover:bg-amber-600 text-slate-950 cursor-pointer'
                  }`}
                  title={
                    !canHoldOrCancel
                      ? 'Hold/Resume rights reserved for Admin and Sales Representative'
                      : isPackingOrDispatchStage
                      ? 'Hold Order disabled during Packing and Dispatch stages'
                      : 'Hold Order'
                  }
                >
                  {!canHoldOrCancel || isPackingOrDispatchStage ? <Lock className="w-3.5 h-3.5 shrink-0" /> : <PauseCircle className="w-3.5 h-3.5 shrink-0" />}
                  <span>Hold<span className="hidden md:inline"> Order</span></span>
                </button>
              )}

              {/* 4. Cancel Order Button */}
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(true)}
                disabled={!canHoldOrCancel || isCancelled || isPackingOrDispatchStage}
                className={`w-full px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold rounded-lg shadow-2xs transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                  !canHoldOrCancel || isPackingOrDispatchStage || isCancelled
                    ? 'bg-slate-200 border border-slate-300 text-slate-400 cursor-not-allowed opacity-75'
                    : isCancelled
                    ? 'bg-rose-300 border-rose-300 cursor-not-allowed opacity-60 text-white'
                    : 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white cursor-pointer'
                }`}
                title={
                  !canHoldOrCancel
                    ? 'Cancel rights reserved for Admin and Sales Representative'
                    : isPackingOrDispatchStage
                    ? 'Cancel Order disabled during Packing and Dispatch stages'
                    : isCancelled
                    ? 'Order is already cancelled'
                    : 'Cancel Order'
                }
              >
                {!canHoldOrCancel || isPackingOrDispatchStage ? <Lock className="w-3.5 h-3.5 shrink-0" /> : <X className="w-3.5 h-3.5 shrink-0" />}
                <span>Cancel<span className="hidden md:inline"> Order</span></span>
              </button>
            </div>
          </div>

          {/* DESKTOP ONLY NAVIGATION (Strictly 1 Unified Row - Optimized) */}
          <div className="hidden md:flex md:items-center md:justify-between md:gap-4 lg:gap-6 w-full flex-nowrap border-b border-slate-100 pb-2.5">
            
            {/* Left Side: Logo + Shop Name + City (Beautifully aligned with compact gap) */}
            <div className="flex items-center gap-3 lg:gap-4 min-w-0 shrink-0">
              {/* 1. Shop Logo / Photo */}
              <div className="shrink-0">
                {(() => {
                  const logoUrl = (order.shopLogoUrl || (order as any).customerPhotoUrl || '').trim();
                  if (!logoUrl) {
                    return (
                      <div className="w-12 h-12 lg:w-14 lg:h-14 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center font-black text-lg shadow-2xs border border-amber-300">
                        <Store className="w-6 h-6 lg:w-7 lg:h-7 text-slate-950 shrink-0" />
                      </div>
                    );
                  }
                  return (
                    <div className="w-12 h-12 lg:w-14 lg:h-14 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shadow-2xs flex items-center justify-center">
                      <img
                        src={logoUrl}
                        alt={order.customerShopName || order.shopName || 'Shop'}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          if (e.currentTarget.parentElement) {
                            e.currentTarget.parentElement.classList.add('bg-amber-500', 'text-slate-950');
                          }
                        }}
                      />
                    </div>
                  );
                })()}
              </div>

              {/* 2. Shop Name (Sufficient Space) */}
              <div className="min-w-0 max-w-[280px] lg:max-w-[360px]">
                <h2 className="text-base lg:text-lg xl:text-xl font-black text-slate-950 truncate leading-tight" title={order.customerShopName || order.shopName}>
                  {order.customerShopName || order.shopName || 'Trade Buyer Shop'}
                </h2>
              </div>

              {/* 3. City Name */}
              {(order.city || order.customerCity) && (
                <span className="inline-flex items-center gap-1 font-bold text-slate-700 bg-slate-100 border border-slate-200 text-xs px-2.5 py-1 rounded-full shrink-0 whitespace-nowrap shadow-2xs">
                  <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>{order.city || order.customerCity}</span>
                </span>
              )}
            </div>

            {/* Right Side: Order Number + Badges + Action Buttons + Date/Time + Close */}
            <div className="flex items-center gap-3 lg:gap-4 shrink-0">
              
              {/* 4. Clickable / Tap-to-Copy Order ID Tag (Larger) */}
              <button
                type="button"
                onClick={() => {
                  const orderIdStr = String(order.masterOrderId || order.id);
                  navigator.clipboard.writeText(orderIdStr);
                  setToastMessage(`Order ID #${orderIdStr} copied to clipboard!`);
                  setTimeout(() => setToastMessage(null), 2000);
                }}
                title="Tap to copy Order ID"
                className={`font-mono font-black text-xs lg:text-sm text-amber-900 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 px-3 py-1.5 rounded-lg border border-amber-300 shrink-0 transition-all cursor-pointer whitespace-nowrap shadow-2xs ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}
              >
                #{order.masterOrderId || order.id}
              </button>

              {/* 5. Finish / SKD Tag & Days Left status tag (Larger) */}
              <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                {(() => {
                  const isSkd = order.factoryDivision === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD' || order.orderType === 'SKD';
                  return (
                    <span className={`text-[11px] lg:text-xs font-black uppercase px-3 py-1.5 rounded-full tracking-wider shrink-0 whitespace-nowrap shadow-2xs ${
                      isSkd ? 'bg-blue-600 text-white' : 'bg-red-600 text-white'
                    }`}>
                      {isSkd ? 'SKD' : 'Finish'}
                    </span>
                  );
                })()}

                {(() => {
                  const mBadge = getMobileCircleDaysBadge(order);
                  return (
                    <span className={`px-3 py-1.5 rounded-full text-[11px] lg:text-xs font-black tracking-tight shrink-0 whitespace-nowrap shadow-2xs ${mBadge.badgeColorClass}`}>
                      {mBadge.label}
                    </span>
                  );
                })()}
              </div>

              {/* 6. Four Buttons in a beautiful, uniform compact line */}
              <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
                {/* Print Button */}
                <button
                  onClick={handlePrint}
                  className="px-3 py-1.5 h-8 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-2xs whitespace-nowrap"
                  title="Print Order Summary"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Print</span>
                </button>

                {/* Active / Hold Status Tag */}
                {isCancelled ? (
                  <span className="px-3 py-1.5 h-8 rounded-lg text-[11px] font-black bg-rose-700 text-white border border-rose-800 flex items-center justify-center gap-1.5 whitespace-nowrap"><X className="w-3.5 h-3.5"/><span>CANCELLED</span></span>
                ) : order.isHold ? (
                  <span className="px-3 py-1.5 h-8 rounded-lg text-[11px] font-black bg-rose-600 text-white border border-rose-700 animate-pulse flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap">
                    <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>HOLD</span>
                  </span>
                ) : (
                  <span className="px-3 py-1.5 h-8 rounded-lg text-[11px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>ACTIVE</span>
                  </span>
                )}

                {isCancelled ? (
                  <span className="px-3 py-1.5 h-8 text-[11px] font-black rounded-lg bg-slate-200 text-slate-500 border border-slate-300 flex items-center justify-center gap-1.5 whitespace-nowrap"><Lock className="w-3.5 h-3.5"/>ACTIONS DISABLED</span>
                ) : order.isHold ? (
                  <button
                    onClick={() => setIsResumeModalOpen(true)}
                    disabled={!canHoldOrCancel || isPackingOrDispatchStage || isCancelled}
                    className={`px-3 py-1.5 h-8 text-[11px] font-black rounded-lg flex items-center justify-center gap-1.5 border transition-all whitespace-nowrap ${
                      !canHoldOrCancel || isPackingOrDispatchStage || isCancelled
                        ? 'bg-slate-200 border-slate-300 text-slate-400 cursor-not-allowed opacity-75'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 cursor-pointer shadow-2xs'
                    }`}
                    title={
                      !canHoldOrCancel
                        ? 'Hold/Resume rights reserved for Admin and Sales Representative'
                        : isPackingOrDispatchStage
                        ? 'Hold/Resume disabled during Packing and Dispatch stages'
                        : 'Resume Order'
                    }
                  >
                    {!canHoldOrCancel || isPackingOrDispatchStage ? <Lock className="w-3.5 h-3.5 shrink-0" /> : <PlayCircle className="w-3.5 h-3.5 shrink-0" />}
                    <span>Resume</span>
                  </button>
                ) : (
                  <button
                    onClick={() => setIsHoldModalOpen(true)}
                    disabled={!canHoldOrCancel || isPackingOrDispatchStage || isCancelled}
                    className={`px-3 py-1.5 h-8 text-[11px] font-black rounded-lg flex items-center justify-center gap-1.5 border transition-all whitespace-nowrap ${
                      !canHoldOrCancel || isPackingOrDispatchStage || isCancelled
                        ? 'bg-slate-200 border-slate-300 text-slate-400 cursor-not-allowed opacity-75'
                        : 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-600 cursor-pointer shadow-2xs'
                    }`}
                    title={
                      !canHoldOrCancel
                        ? 'Hold/Resume rights reserved for Admin and Sales Representative'
                        : isPackingOrDispatchStage
                        ? 'Hold Order disabled during Packing and Dispatch stages'
                        : 'Hold Order'
                    }
                  >
                    {!canHoldOrCancel || isPackingOrDispatchStage ? <Lock className="w-3.5 h-3.5 shrink-0" /> : <PauseCircle className="w-3.5 h-3.5 shrink-0" />}
                    <span>Hold</span>
                  </button>
                )}

                {/* Cancel Order Button */}
                <button
                  onClick={() => setIsCancelModalOpen(true)}
                  disabled={!canHoldOrCancel || isCancelled || isPackingOrDispatchStage}
                  className={`px-3 py-1.5 h-8 text-[11px] font-black rounded-lg shadow-2xs border transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    !canHoldOrCancel || isPackingOrDispatchStage || isCancelled
                      ? 'bg-slate-200 border-slate-300 text-slate-400 cursor-not-allowed opacity-75'
                      : isCancelled
                      ? 'bg-rose-300 border-rose-300 cursor-not-allowed opacity-60 text-white'
                      : 'bg-rose-600 border-rose-700 hover:bg-rose-700 active:bg-rose-800 text-white cursor-pointer'
                  }`}
                  title={
                    !canHoldOrCancel
                      ? 'Cancel rights reserved for Admin and Sales Representative'
                      : isPackingOrDispatchStage
                      ? 'Cancel Order disabled during Packing and Dispatch stages'
                      : isCancelled
                      ? 'Order is already cancelled'
                      : 'Cancel Order'
                  }
                >
                  {!canHoldOrCancel || isPackingOrDispatchStage ? <Lock className="w-3.5 h-3.5 shrink-0" /> : <X className="w-3.5 h-3.5 shrink-0" />}
                  <span>Cancel</span>
                </button>
              </div>

              {/* 7. Date and Time */}
              <div className="flex flex-col text-right font-mono text-[10px] lg:text-xs leading-tight text-slate-600 shrink-0 whitespace-nowrap px-1">
                <span className="font-extrabold text-slate-800">{order.date || 'Today'}</span>
                {order.time && <span className="text-slate-500 font-medium">{order.time}</span>}
              </div>

              {/* 8. Close Button (Last right corner) */}
              <button
                onClick={onBack}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 transition-all cursor-pointer shrink-0 border border-slate-200 shadow-2xs flex items-center justify-center h-9 w-9"
                title="Close and return"
              >
                <X className="w-5 h-5" />
              </button>

            </div>

          </div>

        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain max-w-7xl w-full mx-auto px-1.5 py-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6">
        
        {/* HOLD ALERT BANNER */}
        {order.isHold && !isCancelled && (
          <div className="bg-rose-50 border-2 border-rose-300 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-rose-100 text-rose-700 rounded-xl shrink-0 mt-0.5">
                <AlertTriangle className="w-6 h-6 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-black text-rose-900 flex items-center gap-2">
                  ORDER ON HOLD (OPERATIONS SUSPENDED)
                </h3>
                <p className="text-sm text-rose-800 mt-1">
                  <strong>Hold Reason:</strong> "{order.holdReason}"
                </p>
                <p className="text-xs text-rose-700 mt-1">
                  Placed on hold by <strong>{order.holdBy || 'Operator'}</strong> • {formatAuditTimestamp(order.holdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                onClick={() => setIsResumeModalOpen(true)}
                disabled={!canHoldOrCancel || isPackingOrDispatchStage || isCancelled}
                className={`flex-1 sm:flex-initial px-4 py-2 font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition-all ${
                  !canHoldOrCancel || isPackingOrDispatchStage || isCancelled
                    ? 'bg-slate-200 border border-slate-300 text-slate-400 cursor-not-allowed opacity-75'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                }`}
                title={
                  !canHoldOrCancel
                    ? 'Hold/Resume rights reserved for Admin and Sales Representative'
                    : isPackingOrDispatchStage
                    ? 'Hold/Resume disabled during Packing and Dispatch stages'
                    : 'Resume Order'
                }
              >
                {!canHoldOrCancel || isPackingOrDispatchStage ? <Lock className="w-4 h-4 shrink-0" /> : <PlayCircle className="w-4 h-4 shrink-0" />}
                <span>Resume Order</span>
              </button>
              <button
                onClick={() => setIsCancelModalOpen(true)}
                disabled={!canHoldOrCancel || isPackingOrDispatchStage || isCancelled}
                className={`flex-1 sm:flex-initial px-4 py-2 font-bold text-xs rounded-xl border flex items-center justify-center gap-1.5 transition-all ${
                  !canHoldOrCancel || isPackingOrDispatchStage || isCancelled
                    ? 'bg-slate-200 border border-slate-300 text-slate-400 cursor-not-allowed opacity-75'
                    : 'bg-rose-100 hover:bg-rose-200 text-rose-800 border-rose-300 cursor-pointer'
                }`}
                title={
                  !canHoldOrCancel
                    ? 'Cancel rights reserved for Admin and Sales Representative'
                    : isPackingOrDispatchStage
                    ? 'Cancel Order disabled during Packing and Dispatch stages'
                    : 'Cancel Order'
                }
              >
                {!canHoldOrCancel || isPackingOrDispatchStage ? <Lock className="w-4 h-4 shrink-0" /> : null}
                <span>Request Cancel</span>
              </button>
            </div>
          </div>
        )}

        {/* PENDING ADMIN APPROVAL BANNER & DECISION PANEL */}
        {order.approvalPendingStatus && order.approvalPendingStatus !== 'NONE' && (
          <div className="bg-amber-50 border-2 border-amber-300 p-4 sm:p-5 rounded-2xl space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-6 h-6 text-amber-600" />
                <div>
                  <h3 className="text-sm sm:text-base font-black text-amber-900 uppercase tracking-wide">
                    Main Admin Approval Required: {order.pendingApproval?.type?.replace('_', ' ') || order.approvalPendingStatus}
                  </h3>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Requested by <strong>{order.pendingApproval?.requestedBy}</strong> ({order.pendingApproval?.requestedByRole}) on {formatAuditTimestamp(order.pendingApproval?.requestedAt)}
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 bg-amber-500 text-slate-950 font-black text-xs rounded-full uppercase self-start sm:self-auto">
                PENDING MAIN ADMIN REVIEW
              </span>
            </div>

            <div className="bg-amber-100/60 p-3.5 rounded-xl border border-amber-200 text-xs sm:text-sm text-amber-900 space-y-1">
              <p>
                <strong>Reason:</strong> "{order.pendingApproval?.reason}"
              </p>
              {order.pendingApproval?.type === 'PARTIAL_ACCEPT' && (
                <p className="text-amber-800 font-semibold">
                  Requested Partial Acceptance: {order.pendingApproval.requestedQuantity} / {order.pendingApproval.totalQuantity || totalOrderedQty} units (Division: {order.pendingApproval.division || 'Warehouse'})
                </p>
              )}
            </div>

            {/* If Main Admin, show Inline Decision Controls */}
            {isMainAdmin && (
              <div className="pt-2 border-t border-amber-200 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-amber-900 mb-1">
                    Main Admin Remarks / Audit Note (Optional):
                  </label>
                  <input
                    type="text"
                    value={adminDecisionNotes}
                    onChange={(e) => setAdminDecisionNotes(e.target.value)}
                    placeholder="Enter approval or decline notes for the audit trail..."
                    className="w-full bg-white border border-amber-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    disabled={submittingAdminDecision}
                    onClick={() => handleAdminDecision('DECLINE')}
                    className="px-4 py-2 bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 font-bold text-xs rounded-xl transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Decline Request</span>
                  </button>
                  <button
                    disabled={submittingAdminDecision}
                    onClick={() => handleAdminDecision('APPROVE')}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Approve & Execute</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TOP OVERVIEW CARD */}
        <div className="bg-white border border-slate-200 p-4 sm:p-5 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5 shadow-xs">
          {/* Customer & Location */}
          <div className="space-y-2 sm:border-r sm:border-slate-200 sm:pr-4">
            <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1">
              <Store className="w-3.5 h-3.5" /> Customer Details
            </span>
            <h2 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
              {order.customerShopName || order.shopName}
            </h2>
            <div className="flex items-center gap-3 text-xs text-slate-600 pt-0.5">
              <a
                href={`tel:${order.customerMobile}`}
                className="text-amber-700 font-bold hover:underline flex items-center gap-1"
              >
                <Phone className="w-3 h-3" />
                <span>+91 {order.customerMobile}</span>
              </a>
              <a
                href={`https://wa.me/91${order.customerMobile.replace(/[^0-9]/g, '').slice(-10)}`}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-700 font-bold hover:underline flex items-center gap-1"
              >
                <MessageCircle className="w-3 h-3" />
                <span>WhatsApp</span>
              </a>
            </div>
            {order.customerCity && (
              <p className="text-xs text-slate-500">
                City: <strong className="text-slate-800">{order.customerCity}</strong>
              </p>
            )}
          </div>

          {/* Sales Representative */}
          <div className="space-y-2 lg:border-r lg:border-slate-200 lg:pr-4">
            <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider flex items-center gap-1">
              <User className="w-3.5 h-3.5" /> Assigned Sales Executive
            </span>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              {order.salesRepName || 'Sales Department'}
            </h3>
            {order.salesRepMobile && (
              <p className="text-xs text-slate-500">
                Contact: <span className="font-mono text-slate-800">+91 {order.salesRepMobile}</span>
              </p>
            )}
            <p className="text-xs text-slate-500">
              Order Type: <strong className="text-amber-700 font-mono">{orderTypeLabel}</strong>
            </p>
            <p className="text-xs text-slate-500">
              Placed On: <strong className="text-slate-800">{order.date} at {order.time}</strong>
            </p>
          </div>

          {/* Production & Quantities */}
          <div className="space-y-2 lg:border-r lg:border-slate-200 lg:pr-4">
            <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1">
              <Boxes className="w-3.5 h-3.5" /> Quantities & Division
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-slate-50 p-2 rounded-xl border border-slate-200">
                <span className="text-slate-500 block text-[10px]">Ordered:</span>
                <span className="text-base font-black text-slate-900">{totalOrderedQty}</span>
              </div>
              <div className="bg-emerald-50 p-2 rounded-xl border border-emerald-200">
                <span className="text-emerald-700 block text-[10px]">Accepted:</span>
                <span className="text-base font-black text-emerald-800">{acceptedQty}</span>
              </div>
            </div>
            {balanceQty > 0 && (
              <p className="text-xs text-rose-600 font-bold">
                Balance Shortage: {balanceQty} units
              </p>
            )}
            <p className="text-xs text-slate-500">
              Division: <strong className="text-slate-800">{order.factoryDivision || 'Warehouse & Line'}</strong>
            </p>
          </div>

          {/* Accountant Tax Billing & Bill Number */}
          <div className="space-y-2 lg:border-r lg:border-slate-200 lg:pr-4">
            <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1">
              <Receipt className="w-3.5 h-3.5 text-emerald-700" /> Accountant Tax Billing
            </span>
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-500 font-bold uppercase">Bill Status:</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                  isCancelled ? 'bg-rose-100 text-rose-800 border border-rose-300' : order.billingStatus === 'BILLING_COMPLETED' 
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                    : 'bg-amber-100 text-amber-900 border border-amber-300 animate-pulse'
                }`}>
                  {isCancelled ? 'CANCELLED' : order.billingStatus === 'BILLING_COMPLETED' ? 'COMPLETED ✓' : 'PENDING'}
                </span>
              </div>
              {canViewFullHistoryAndFinancials ? (
                <>
                  <p className="text-sm font-mono font-black text-slate-900 truncate">
                    {order.invoiceNumber ? `#${order.invoiceNumber}` : isCancelled ? 'Cancelled — no further billing' : 'Pending Invoice'}
                  </p>
                  <div className="pt-1 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-[10px] text-slate-500">Bill Amount:</span>
                    <span className="text-xs font-mono font-black text-emerald-700">
                      {order.invoiceAmount || order.billedAmount || order.finalInvoiceAmount || order.amount
                        ? `₹${Number(order.invoiceAmount || order.billedAmount || order.finalInvoiceAmount || order.amount).toLocaleString('en-IN')}`
                        : 'Pending Billing'}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs font-medium text-slate-500 pt-1 border-t border-slate-200">
                  Processing in Accounting
                </p>
              )}
            </div>
            {canViewFullHistoryAndFinancials && order.invoicePdfUrl && (
              <button
                type="button"
                onClick={() => openDocumentViewer({
                  url: order.invoicePdfUrl!,
                  title: `Tax Invoice #${order.invoiceNumber}`,
                  orderId: order.id,
                  customerName: order.customerShopName || order.customerName,
                  documentType: 'INVOICE'
                })}
                className="w-full py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-all"
              >
                <FileText className="w-3 h-3" />
                <span>View Tax Invoice PDF</span>
              </button>
            )}
          </div>

          {/* Current Stage Indicator */}
          <div className="space-y-2 flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1">
                <ClipboardCheck className="w-3.5 h-3.5" /> Pipeline Status
              </span>
              <h3 className={`text-base font-black uppercase tracking-wide mt-1 ${isCancelled ? 'text-rose-700' : 'text-slate-900'}`}>
                {isCancelled ? 'CANCELLED' : getOrderStatusPresentation(order).label}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Acceptance: <strong className={isCancelled ? 'text-rose-700' : 'text-emerald-700'}>{isCancelled ? 'CANCELLED' : order.factoryAcceptanceStatus || 'Pending'}</strong>
              </p>
              <p className="text-xs text-slate-500">
                Material: <strong className={isCancelled ? 'text-rose-700' : 'text-amber-700'}>{isCancelled ? 'CANCELLED — NOT TO BE ISSUED' : order.materialStatus || 'Pending'}</strong>
              </p>
              <p className="text-xs text-slate-500">
                Stock JV: <strong className={isCancelled ? 'text-rose-700' : 'text-indigo-700'}>{isCancelled ? 'CANCELLED — NO ACTION' : order.stockJournalStatus || 'Pending'}</strong>
              </p>
            </div>

            {!isCancelled && <button
              onClick={fetchOrderDetails}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Status</span>
            </button>}
          </div>
        </div>

        {/* PIPELINE MILESTONE STEPPER */}
        <div className="bg-white border border-slate-200 p-5 rounded-2xl space-y-3 shadow-xs">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Pipeline Progression Stages
          </h3>
          <div className="overflow-x-auto pb-2 scrollbar-thin">
            <div className="flex items-center min-w-[700px] justify-between">
              {milestones.map((m, idx) => (
                <div key={m.key} className="flex items-center flex-1 last:flex-none">
                  <div className="flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                      isCancelled ? 'bg-rose-600 text-white shadow-md' : m.done 
                        ? 'bg-emerald-600 text-white shadow-md' 
                        : m.active 
                        ? 'bg-amber-500 text-slate-950 animate-pulse' 
                        : 'bg-slate-100 text-slate-400 border border-slate-200'
                    }`}>
                      {isCancelled && idx === milestones.length - 1 ? <X className="w-4 h-4 stroke-[3]" /> : m.done ? <Check className="w-4 h-4 stroke-[3]" /> : idx + 1}
                    </div>
                    <span className={`text-[11px] font-bold mt-1 text-center whitespace-nowrap ${
                      isCancelled ? 'text-rose-700' : m.done ? 'text-emerald-700' : m.active ? 'text-amber-700' : 'text-slate-400'
                    }`}>
                      {m.label}
                    </span>
                  </div>
                  {idx < milestones.length - 1 && (
                    <div className={`flex-1 h-0.5 mx-2 ${
                      isCancelled ? 'bg-rose-400' : m.done ? 'bg-emerald-500' : 'bg-slate-200'
                    }`} />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* SPECIAL PRODUCTION, PACKAGING & DISPATCH INSTRUCTIONS */}
        {(() => {
          const cleanInst = getCleanOrderInstructions(order);
          if (!cleanInst) return null;
          return (
            <div className="bg-amber-50 border border-amber-200 p-4 sm:p-5 rounded-2xl flex items-start gap-3 shadow-xs">
              <FileText className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <h3 className="font-extrabold text-sm text-amber-900 uppercase tracking-wide">
                  Customer & Sales Rep Special Instructions
                </h3>
                <p className="text-xs sm:text-sm text-slate-800 mt-1 whitespace-pre-line leading-relaxed font-medium">
                  {cleanInst}
                </p>
              </div>
            </div>
          );
        })()}

        {/* ORDER ITEMS & MODELS TABLE */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-600" />
              <span>Model & Item Specifications</span>
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-mono">
                {(order.items || []).length} Item Types
              </span>
            </div>
          </div>

          <div className="overflow-x-auto scrollbar-thin w-full">
            <table className="w-full min-w-[900px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <th className="p-3 w-10 text-center font-semibold">#</th>
                  <th className="p-3 pr-12 min-w-[440px] font-semibold">Configuration / CCT</th>
                  <th className="p-3 min-w-[90px] font-semibold text-right">Ordered Qty</th>
                  <th className="p-3 min-w-[120px] font-semibold text-right text-emerald-700">Total Finished Qty / Ready Stock</th>
                  <th className="p-3 min-w-[120px] font-semibold text-right text-blue-700">Material Issued by Storekeeper</th>
                  <th className="p-3 min-w-[120px] font-semibold text-right text-amber-800 font-extrabold">Total Acceptable Quantity</th>
                  <th className="p-3 min-w-[100px] font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(order.items || []).map((it, idx) => {
                  const { ordQty, readyQty, issuedQty, deliverableQty: itemDeliverableQty, isRej } = calculateItemQuantities(it, isSkd);

                  return (
                    <tr 
                      key={idx} 
                      className={`transition-colors ${
                        isRej ? 'bg-rose-50/50 text-slate-400 line-through opacity-60' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <td className="p-3 text-center font-mono font-bold text-slate-400">{idx + 1}</td>
                      <td className="p-3 pr-12 min-w-[440px] text-slate-700 whitespace-nowrap">
                        <span data-order-specification>{formatOrderItemLine(it)}</span>
                        {it.notes && <span className="text-[10px] text-slate-500 block mt-0.5 italic">Note: {it.notes}</span>}
                      </td>
                      <td className={`p-3 font-mono font-bold text-right ${isRej ? 'text-slate-400' : 'text-slate-900'}`}>
                        {ordQty}{it.unit ? ` ${it.unit}` : ' pcs'}
                      </td>
                      <td className="p-3 font-mono font-bold text-emerald-700 text-right">
                        {isRej ? '-' : `${readyQty} pcs`}
                      </td>
                      <td className="p-3 font-mono font-bold text-blue-700 text-right">
                        {isRej ? '-' : `${issuedQty} pcs`}
                      </td>
                      <td className="p-3 font-mono font-black text-amber-800 text-right text-xs">
                        {isRej ? '-' : `${itemDeliverableQty} pcs`}
                      </td>
                      <td className="p-3 text-right">
                        {isRej ? (
                          <span className="no-underline px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-200 rounded text-[10px] font-black uppercase tracking-wider inline-block">
                            REJECTED
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded text-[10px] font-semibold inline-block">
                            {order.factoryStage ? order.factoryStage.replace('_', ' ') : 'Processing'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-xs text-slate-800">
                {(() => {
                  const nonRejectedItems = (order.items || []).filter(it => !it.isRejected && it.status !== 'rejected' && !it.rejected);
                  const sumOrdered = nonRejectedItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);
                  const sumReady = nonRejectedItems.reduce((acc, it) => acc + calculateItemQuantities(it, isSkd).readyQty, 0);
                  const sumProduced = nonRejectedItems.reduce((acc, it) => acc + calculateItemQuantities(it, isSkd).issuedQty, 0);
                  const sumDeliverable = nonRejectedItems.reduce((acc, it) => acc + calculateItemQuantities(it, isSkd).deliverableQty, 0);

                  return (
                    <tr>
                      <td colSpan={2} className="p-3 text-slate-700 font-extrabold text-left uppercase tracking-wider">
                        Total Sum Compilation:
                      </td>
                      <td className="p-3 font-mono font-bold text-right text-slate-900">
                        {sumOrdered} pcs
                      </td>
                      <td className="p-3 font-mono font-bold text-emerald-700 text-right">
                        {sumReady} pcs
                      </td>
                      <td className="p-3 font-mono font-bold text-blue-700 text-right">
                        {sumProduced} pcs
                      </td>
                      <td className="p-3 font-mono font-black text-amber-800 text-right text-xs">
                        {sumDeliverable} pcs
                      </td>
                      <td className="p-3 text-right text-slate-600">
                        {order.factoryStage ? order.factoryStage.toUpperCase().replace('_', ' ') : 'ACTIVE'}
                      </td>
                    </tr>
                  );
                })()}
              </tfoot>
            </table>
          </div>
        </div>

        {/* DOCUMENTS & MEDIA VAULT */}
        {canViewFullHistoryAndFinancials && (
          <div className="bg-white border border-slate-200 p-5 rounded-2xl space-y-4 shadow-xs">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-blue-600" />
              <span>Document & Media Vault (Audited Attachments)</span>
            </h3>

            {/* Unified Stage Photos Grid Overview with Badges & Swipeable Multi-Photo Viewer */}
            <OrderStagePhotosGrid 
              order={order} 
              showTitle={true} 
              className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl"
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* 1. Proforma Invoice (PI) Documents */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-700 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    Proforma Invoices (PI)
                  </span>
                  <span className="text-[10px] font-mono bg-slate-200 px-1.5 py-0.5 rounded text-slate-700">
                    {order.piRevisions?.length || 0} Revisions
                  </span>
                </div>

                {order.piRevisions && order.piRevisions.length > 0 ? (
                  <div className="space-y-2">
                    {order.piRevisions.map((rev) => (
                      <div key={rev.id} className="bg-white p-2.5 rounded-lg border border-slate-200 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900">Rev #{rev.revisionNumber}</span>
                          {rev.isCurrentApproved ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
                              Approved ✓
                            </span>
                          ) : rev.verified ? (
                            <span className="text-[10px] text-slate-500">Verified</span>
                          ) : (
                            <span className="text-[10px] text-amber-700">Pending</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 italic">
                          "{rev.accountingMessage}"
                        </p>
                        <button
                          type="button"
                          onClick={() => openDocumentViewer({
                            url: rev.piFileUrl,
                            title: `Proforma Invoice Rev #${rev.revisionNumber}`,
                            orderId: order.id,
                            customerName: order.customerShopName || order.customerName,
                            documentType: 'PI'
                          })}
                          className="text-blue-600 hover:underline flex items-center gap-1 pt-1 font-semibold text-[11px] cursor-pointer"
                        >
                          <FileText className="w-3 h-3" />
                          <span>View PI Document</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic py-2">
                    No PI generated or required for this order.
                  </p>
                )}
              </div>

              {/* 2. Raw Material & Verification Photos */}
              {(() => {
                const materialPhotos: string[] = [
                  ...(order.materialIssuedPhotos || []),
                  ...(order.materialPhotoUrls || []),
                  order.materialIssuedPhoto,
                  ...(order.factoryPhotos?.filter(p => (p.stage as string) === 'MATERIAL' || (p.stage as string) === 'MATERIAL_ISSUE' || (p.stage as string) === 'SKD_HOUSING').map(p => p.photoUrl) || [])
                ].filter((u): u is string => Boolean(u));
                const uniqueMaterialPhotos = Array.from(new Set(materialPhotos));

                return (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                        <Boxes className="w-3.5 h-3.5" />
                        Store Raw Material Photos
                      </span>
                      {uniqueMaterialPhotos.length > 0 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                          {uniqueMaterialPhotos.length} Photo{uniqueMaterialPhotos.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    {uniqueMaterialPhotos.length > 0 ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          {uniqueMaterialPhotos.map((photoUrl, pIdx) => (
                            <div 
                              key={pIdx}
                              onClick={() => openDocumentViewer({
                                url: photoUrl,
                                images: uniqueMaterialPhotos,
                                initialIndex: pIdx,
                                title: `Raw Material Issue Photo #${pIdx + 1}`,
                                orderId: order.id,
                                customerName: order.customerShopName || order.customerName,
                                documentType: 'MATERIAL_ISSUE'
                              })}
                              className="relative group cursor-pointer overflow-hidden rounded-lg border border-slate-200 h-28 bg-slate-100 flex items-center justify-center shadow-2xs"
                            >
                              <img
                                src={photoUrl}
                                alt={`Raw Material #${pIdx + 1}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition-all"
                              />
                              <span className="absolute bottom-1 left-1 bg-slate-900/80 px-1.5 py-0.5 rounded text-[9px] font-mono text-white">
                                MATERIAL #{pIdx + 1}
                              </span>
                              <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-bold transition-all">
                                View Full ({pIdx + 1}/{uniqueMaterialPhotos.length})
                              </div>
                            </div>
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Status: <strong className="text-emerald-700">{order.materialStatus || 'ISSUED'}</strong>
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 italic py-2">
                        No Store Keeper material photos attached yet.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* 3. Assembly & Packaging Photos (Multiple Photos Support) */}
              {(() => {
                const packingPhotos: string[] = [
                  ...(order.packingPhotoUrls || []),
                  order.packingPhotoUrl,
                  ...(order.factoryPhotos?.filter(p => p.stage === 'PACKING').map(p => p.photoUrl) || [])
                ].filter((u): u is string => Boolean(u));
                const uniquePackingPhotos = Array.from(new Set(packingPhotos));

                return (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-amber-600" />
                        Assembly & Packaging Photos
                      </span>
                      {uniquePackingPhotos.length > 0 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                          {uniquePackingPhotos.length} Photo{uniquePackingPhotos.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    {uniquePackingPhotos.length > 0 ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          {uniquePackingPhotos.map((photoUrl, pIdx) => (
                            <div 
                              key={pIdx}
                              onClick={() => openDocumentViewer({
                                url: photoUrl,
                                images: uniquePackingPhotos,
                                initialIndex: pIdx,
                                title: `Assembly Packaging Photo #${pIdx + 1}`,
                                orderId: order.id,
                                customerName: order.customerShopName || order.customerName,
                                documentType: 'PHOTO'
                              })}
                              className="relative group cursor-pointer overflow-hidden rounded-lg border border-slate-200 h-28 bg-slate-100 flex items-center justify-center shadow-2xs"
                            >
                              <img
                                src={photoUrl}
                                alt={`Packing Photo #${pIdx + 1}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition-all"
                              />
                              <span className="absolute bottom-1 left-1 bg-amber-950/80 px-1.5 py-0.5 rounded text-[9px] font-mono text-amber-200 font-bold">
                                PACKING #{pIdx + 1}
                              </span>
                              <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-bold transition-all">
                                View Full ({pIdx + 1}/{uniquePackingPhotos.length})
                              </div>
                            </div>
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Packaging Verified • Ready for Dispatch
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 italic py-2">
                        No assembly packing photos uploaded yet.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* 4. Parcel Boxes & Transport Bilty Photos (All Multiple Photos Supported) */}
              {(() => {
                const parcelList: string[] = [
                  ...(order.parcelPhotoUrls || []),
                  order.parcelPhotoUrl,
                  order.parcelLabelPhoto,
                  ...(order.factoryPhotos?.filter(p => p.stage === 'FINAL_PARCEL' || p.stage === 'PARCEL').map(p => p.photoUrl) || [])
                ].filter((u): u is string => Boolean(u));
                const uniqueParcelPhotos = Array.from(new Set(parcelList));

                const biltyList: string[] = [
                  order.biltyPhotoUrl,
                  order.biltyPhoto,
                  ...(order.factoryPhotos?.filter(p => p.stage === 'BILTY_RECEIPT' || p.stage === 'BILTY').map(p => p.photoUrl) || [])
                ].filter((u): u is string => Boolean(u));
                const uniqueBiltyPhotos = Array.from(new Set(biltyList));

                const allDispatchPhotos = [...uniqueParcelPhotos, ...uniqueBiltyPhotos];

                return (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-emerald-600" />
                        Parcel Label & Transport Bilty
                      </span>
                      <div className="flex items-center gap-2">
                        {allDispatchPhotos.length > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
                            {allDispatchPhotos.length} Photo{allDispatchPhotos.length > 1 ? 's' : ''}
                          </span>
                        )}
                        {(isMainAdmin || memberRole === 'FACTORY_MANAGER' || memberRole === 'STORE_KEEPER_WAREHOUSE') && (
                          <button
                            type="button"
                            onClick={() => setIsReplacePhotosModalOpen(true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] rounded-lg shadow-2xs cursor-pointer transition-colors"
                            title="Replace Bilty or Parcel Photos for this Completed Order"
                          >
                            <Camera className="w-3 h-3" />
                            <span>Replace Photos</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {allDispatchPhotos.length > 0 ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          {uniqueParcelPhotos.map((photoUrl, pIdx) => (
                            <div
                              key={`par-${pIdx}`}
                              onClick={() => openDocumentViewer({
                                url: photoUrl,
                                images: allDispatchPhotos,
                                initialIndex: pIdx,
                                title: `Parcel Box Photo #${pIdx + 1} (${order.transporterName || 'Logistics'})`,
                                orderId: order.id,
                                customerName: order.customerShopName || order.customerName,
                                documentType: 'PARCEL'
                              })}
                              className="relative group cursor-pointer overflow-hidden rounded-lg border border-slate-200 h-28 bg-slate-100 flex items-center justify-center shadow-2xs"
                            >
                              <img
                                src={photoUrl}
                                alt={`Parcel #${pIdx + 1}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition-all"
                              />
                              <span className="absolute bottom-1 left-1 bg-emerald-950/80 px-1.5 py-0.5 rounded text-[9px] font-mono text-emerald-200 font-bold">
                                PARCEL #{pIdx + 1}
                              </span>
                              <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-bold transition-all">
                                View ({pIdx + 1}/{allDispatchPhotos.length})
                              </div>
                            </div>
                          ))}

                          {uniqueBiltyPhotos.map((photoUrl, bIdx) => (
                            <div
                              key={`bil-${bIdx}`}
                              onClick={() => openDocumentViewer({
                                url: photoUrl,
                                images: allDispatchPhotos,
                                initialIndex: uniqueParcelPhotos.length + bIdx,
                                title: `Transport Bilty / LR #${order.lrNumber || order.biltyNumber || ''}`,
                                orderId: order.id,
                                customerName: order.customerShopName || order.customerName,
                                documentType: 'BILTY'
                              })}
                              className="relative group cursor-pointer overflow-hidden rounded-lg border border-blue-300 h-28 bg-blue-50 flex items-center justify-center shadow-2xs"
                            >
                              <img
                                src={photoUrl}
                                alt="Bilty LR Receipt"
                                className="w-full h-full object-cover group-hover:scale-105 transition-all"
                              />
                              <span className="absolute bottom-1 left-1 bg-blue-950/85 px-1.5 py-0.5 rounded text-[9px] font-mono text-blue-200 font-bold">
                                BILTY / LR
                              </span>
                              <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-bold transition-all">
                                View LR ({uniqueParcelPhotos.length + bIdx + 1}/{allDispatchPhotos.length})
                              </div>
                            </div>
                          ))}
                        </div>

                        {(order.transporterName || order.lrNumber || order.isLocalDelivery) && (
                          <div className="p-2 bg-emerald-50/80 border border-emerald-200 rounded-lg text-[11px] text-emerald-950 space-y-0.5">
                            {order.isLocalDelivery && (
                              <div className="text-emerald-800 font-bold flex items-center gap-1.5 mb-1">
                                <span>Delivery Mode:</span>
                                <span className="bg-emerald-200/80 text-emerald-950 px-2 py-0.5 rounded-full font-black text-[10px]">
                                  Local Delivery (No Bilty Required)
                                </span>
                              </div>
                            )}
                            {order.transporterName && (
                              <div>Transporter: <strong>{order.transporterName}</strong></div>
                            )}
                            {order.lrNumber && (
                              <div>LR / Bilty No: <strong className="font-mono">{order.lrNumber}</strong></div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 italic py-2">
                        No parcel or dispatch bilty photos uploaded yet.
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        )}
        {/* STOCK JOURNAL (JV) SUMMARY (IF POSTED) */}
        {canViewFullHistoryAndFinancials && order.stockJvRecords && order.stockJvRecords.length > 0 && (
          <div className="bg-white border border-slate-200 p-5 rounded-2xl space-y-3 shadow-xs">
            <h3 className="font-bold text-sm text-purple-800 flex items-center gap-2">
              <Receipt className="w-4 h-4" />
              <span>Accounting Stock Journal (JV) Records</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {order.stockJvRecords.map((jv) => (
                <div key={jv.id} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-black text-amber-800 text-sm">
                      {jv.jvNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] border border-emerald-200">
                      POSTED ✓
                    </span>
                  </div>
                  <p className="text-slate-700">
                    Posted by: <strong>{jv.postedBy}</strong> on {formatAuditTimestamp(jv.timestamp, jv.formattedDate)}
                  </p>
                  <p className="text-slate-600">
                    Total Quantity Accounted: <strong className="text-slate-900">{jv.totalQuantity} units</strong>
                  </p>
                  {jv.notes && (
                    <p className="text-slate-500 italic">
                      Notes: "{jv.notes}"
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* COMPLETE INTERACTIVE TIMELINE & TIMESTAMP AUDIT TRAIL */}
        <div className="bg-white border border-slate-200 p-5 sm:p-6 rounded-2xl space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-600" />
                <span>Audited Timestamp History & Stage Movements</span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Every division transfer, acceptance, hold, and approval recorded with permanent date & time stamp.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-700 bg-slate-100 px-3 py-1 rounded-lg border border-slate-200 self-start sm:self-auto">
              {order.orderAuditTrail?.length || 0} Audited Events
            </span>
          </div>

          {/* Central order instruction history */}
          {(() => {
            const instructions = getOrderInstructionHistory(order);
            if (instructions.length === 0) return null;
            return (
              <section className="mb-6 rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="text-base font-black text-slate-900">All Order Instructions</h2>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">{instructions.length}</span>
                </div>
                <div className="max-h-[28rem] space-y-3 overflow-y-auto pr-1">
                  {instructions.map((entry) => (
                    <article key={entry.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <strong className="text-sm text-slate-900">{entry.stageLabel || entry.stage}</strong>
                        <time className="text-xs text-slate-500">{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : 'Time not recorded'}</time>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{entry.instruction}</p>
                      <p className="mt-2 text-xs font-semibold text-slate-500">{entry.createdBy || 'Unknown'}{entry.createdRole ? ` · ${entry.createdRole}` : ''}</p>
                    </article>
                  ))}
                </div>
              </section>
            );
          })()}

          {/* Timeline Events List */}
          {(() => {
            const displayAuditTrail = [...(order.orderAuditTrail || [])];

            const hasBillingCompletedEvent = displayAuditTrail.some(
              e => e.stage === 'BILLING_COMPLETED' || e.stage === 'BILLING' || e.title?.toLowerCase().includes('billing completed')
            );

            if (order.billingStatus === 'BILLING_COMPLETED' && !hasBillingCompletedEvent) {
              displayAuditTrail.push({
                id: `synth-billing-${order.id}`,
                stage: 'BILLING_COMPLETED',
                title: `Commercial Tax Billing Completed (Bill #${order.invoiceNumber || 'INV'})`,
                description: `Tax Invoice No. ${order.invoiceNumber || 'INV'} issued for ₹${Number(order.invoiceAmount || order.billedAmount || order.finalInvoiceAmount || order.amount || 0).toLocaleString('en-IN')}. Commercial Tax billing marked completed.`,
                timestamp: order.invoiceDate || '',
                formattedDate: '',
                actorName: 'Name not recorded (legacy)',
                actorRole: 'ACCOUNTING_TEAM'
              });
            } else if (order.billingStatus === 'BILLING_PENDING') {
              const hasBillingPendingEvent = displayAuditTrail.some(
                e => e.stage === 'BILLING_PENDING' || e.title?.toLowerCase().includes('billing pending')
              );
              if (!hasBillingPendingEvent) {
                displayAuditTrail.push({
                  id: `synth-billing-pend-${order.id}`,
                  stage: 'BILLING_PENDING',
                  title: 'Commercial Tax Billing Pending',
                  description: 'Order is queued in Accounting department awaiting Tax Invoice & Bill Number entry by accountant team.',
                  timestamp: '',
                  formattedDate: '',
                  actorName: 'Name not recorded (legacy)',
                  actorRole: 'ACCOUNTING_TEAM'
                });
              }
            }

            // Sort all timeline events strictly chronologically (oldest first) so they flow step-by-step
            const eventTime = (value: string) => Number.isFinite(Date.parse(value)) ? Date.parse(value) : Number.MAX_SAFE_INTEGER;
            displayAuditTrail.sort((a, b) => eventTime(a.timestamp) - eventTime(b.timestamp));

            if (displayAuditTrail.length === 0) {
              return (
                <div className="py-8 text-center text-slate-500 text-sm italic">
                  Initial order placement: {formatAuditTimestamp(order.createdAt, order.date && order.time ? `${order.date} ${order.time}` : undefined)}.
                </div>
              );
            }

            return (
              <div className="relative pl-6 sm:pl-8 space-y-6 before:content-[''] before:absolute before:left-2.5 sm:before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                {displayAuditTrail.map((item, idx) => {
                  const isHoldEvent = item.stage === 'ORDER_ON_HOLD';
                  const isResumeEvent = item.stage === 'ORDER_RESUMED';
                  const isApprovalEvent = item.stage.includes('APPROVAL') || item.stage.includes('ADMIN');
                  const isJvEvent = item.stage === 'STOCK_JV_POSTED';
                  const isBillingEvent = item.stage === 'BILLING_COMPLETED' || item.stage === 'BILLING_PENDING';
                  
                  const dotColor = 
                    isHoldEvent ? 'bg-rose-500 border-white' :
                    isResumeEvent ? 'bg-emerald-500 border-white' :
                    isApprovalEvent ? 'bg-amber-500 border-white' :
                    isJvEvent ? 'bg-purple-500 border-white' :
                    isBillingEvent ? 'bg-emerald-600 border-white' :
                    'bg-blue-600 border-white';

                  return (
                    <div key={item.id || idx} className="relative group">
                      {/* Circle Node */}
                      <div className={`absolute -left-[27px] sm:-left-[31px] top-1 w-4 h-4 rounded-full border-2 ${dotColor} shadow-xs`} />

                      <div className="bg-slate-50 hover:bg-slate-100/80 p-3.5 sm:p-4 rounded-xl border border-slate-200 transition-all space-y-2">
                        
                        {/* Member Photo + Name + Designation Header at Top of Card */}
                        <div className="flex items-center gap-3 pb-2 border-b border-slate-200/80">
                          <div className="w-9 h-9 rounded-full overflow-hidden bg-amber-100 border border-amber-300 shrink-0 flex items-center justify-center font-extrabold text-amber-900 text-xs shadow-2xs">
                            {item.actorPhotoUrl ? (
                              <img
                                src={item.actorPhotoUrl}
                                alt={item.actorName || 'Operator'}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span>
                                {(item.actorName || 'Staff')
                                  .split(' ')
                                  .map((n) => n[0])
                                  .join('')
                                  .toUpperCase()
                                  .slice(0, 2)}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-col min-w-0">
                            <span className="font-extrabold text-sm text-slate-900 leading-tight break-words whitespace-normal">
                              {item.actorName || 'Name not recorded (legacy)'}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 leading-tight">
                              Department: <span className="text-amber-800 font-bold">{item.actorDepartment || auditDepartment(item.actorRole)}</span>
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pt-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-bold text-sm text-slate-900 break-words">
                              {item.title}
                            </h4>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-200 text-slate-700 shrink-0">
                              {item.actorRole?.replace(/_/g, ' ') || 'SYSTEM'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-amber-800 font-mono shrink-0">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>{formatAuditTimestamp(item.timestamp, item.formattedDate)}</span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed break-words whitespace-pre-wrap">
                          {canViewFullHistoryAndFinancials
                            ? item.description
                            : item.description
                                .replace(/Tax Invoice No\.?\s*[\w-]+\s*/gi, '')
                                .replace(/issued for ₹\s*[\d,]+/gi, 'issued.')
                                .replace(/for ₹\s*[\d,]+/gi, '')
                                .replace(/₹\s*[\d,]+/gi, '')}
                        </p>

                        {/* Audit Step Attached Photos Preview */}
                        {(() => {
                          if (!canViewFullHistoryAndFinancials) return null;
                          const itemAny = item as any;
                          const auditPhotos: string[] = [
                            ...(Array.isArray(itemAny.details?.photoUrls) ? itemAny.details.photoUrls : []),
                            ...(Array.isArray(itemAny.details?.parcelPhotoUrls) ? itemAny.details.parcelPhotoUrls : []),
                            itemAny.details?.photoUrl,
                            itemAny.details?.parcelPhotoUrl,
                            itemAny.details?.biltyPhotoUrl
                          ].filter((u): u is string => Boolean(u));
                          const uniqueAuditPhotos = Array.from(new Set(auditPhotos));

                          if (uniqueAuditPhotos.length === 0) return null;

                          return (
                            <div className="pt-1.5 space-y-1.5">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                                Attached Stage Photos ({uniqueAuditPhotos.length})
                              </span>
                              <div className="flex flex-wrap gap-2">
                                {uniqueAuditPhotos.map((pUrl, aIdx) => (
                                  <button
                                    key={aIdx}
                                    type="button"
                                    onClick={() => openDocumentViewer({
                                      url: pUrl,
                                      images: uniqueAuditPhotos,
                                      initialIndex: aIdx,
                                      title: `${item.title} Photo #${aIdx + 1}`,
                                      orderId: order.id,
                                      customerName: order.customerShopName || order.customerName,
                                      documentType: 'PHOTO'
                                    })}
                                    className="relative w-14 h-14 rounded-xl overflow-hidden border border-slate-300 hover:border-amber-500 bg-slate-100 group shadow-2xs cursor-pointer transition-all hover:scale-105 shrink-0"
                                    title="Click to view in Gallery"
                                  >
                                    <img
                                      src={pUrl}
                                      alt={`Stage Photo #${aIdx + 1}`}
                                      className="w-full h-full object-cover"
                                    />
                                    <span className="absolute bottom-0 inset-x-0 bg-slate-950/80 text-[8px] font-mono text-white text-center py-0.5">
                                      #{aIdx + 1}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })()}

                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200/80 flex-wrap gap-1">
                          <span>Action Operator: <strong className="text-slate-800">{item.actorName}</strong></span>
                          <span className="font-mono text-[10px]">Stage: {item.stage}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </main>

      {/* MODAL: PLACE ON HOLD */}
      {isHoldModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 max-w-md w-full my-auto sm:my-0 p-6 rounded-2xl space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <PauseCircle className="w-5 h-5 text-amber-600" />
                <span>Place Order On Hold</span>
              </h3>
              <button
                onClick={() => setIsHoldModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Placing this order on hold will pause all production and dispatch actions until resumed. A mandatory reason is required for auditing.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Hold (Mandatory):
              </label>
              <textarea
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="e.g. Customer requested dispatch delay, wattage revision in progress, material shortage..."
                rows={3}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-amber-500 focus:bg-white"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsHoldModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingHoldAction || !holdReason.trim()}
                onClick={handleHoldOrder}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition-all disabled:opacity-50"
              >
                {submittingHoldAction ? 'Holding...' : 'Confirm Hold'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RESUME ORDER */}
      {isResumeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 max-w-md w-full my-auto sm:my-0 p-6 rounded-2xl space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <PlayCircle className="w-5 h-5 text-emerald-600" />
                <span>Resume Order from Hold</span>
              </h3>
              <button
                onClick={() => setIsResumeModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              The order will be unlocked at its current stage (<strong>{order.factoryStage || 'Current Stage'}</strong>).
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Resumption Remarks / Resolution Note:
              </label>
              <textarea
                value={resumeNotes}
                onChange={(e) => setResumeNotes(e.target.value)}
                placeholder="e.g. Customer approved revised dispatch date, material shortage resolved..."
                rows={3}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsResumeModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingHoldAction}
                onClick={handleResumeOrder}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-all disabled:opacity-50"
              >
                {submittingHoldAction ? 'Resuming...' : 'Confirm Resume'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REQUEST CANCELLATION */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 max-w-md w-full my-auto sm:my-0 p-6 rounded-2xl space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <span>Request Order Cancellation</span>
              </h3>
              <button
                onClick={() => setIsCancelModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>



            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cancellation Reason (Mandatory):
              </label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="State why this order must be cancelled..."
                rows={3}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-rose-500 focus:bg-white"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl"
              >
                Close
              </button>
              <button
                type="button"
                disabled={submittingCancel || !cancelReason.trim()}
                onClick={handleRequestCancellation}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition-all disabled:opacity-50"
              >
                {submittingCancel ? 'Submitting...' : 'Submit to Main Admin'}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Toast Notification Banner for Tap-to-Copy */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] bg-slate-900/95 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 border border-slate-700">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Replace Dispatch Photos Modal */}
      <ReplaceDispatchPhotosModal
        isOpen={isReplacePhotosModalOpen}
        onClose={() => setIsReplacePhotosModalOpen(false)}
        order={order}
        currentUserRole={memberRole || 'FACTORY_MANAGER'}
        currentUserName={memberUser?.name || 'Factory Head'}
        onPhotosReplaced={(updated) => setOrder(updated)}
      />

    </div>
  );
};
