import React, { useState, useEffect } from 'react';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useCatalogue } from '../context/CatalogueContext';
import { useDocumentViewer } from '../context/DocumentViewerContext';
import { OrderRecord, OrderAuditTrailItem, OrderApprovalRequest } from '../types';
import { calculateItemQuantities, calculateOrderDeliverableQty, calculateOrderAcceptedQty } from '../utils/orderQuantityUtils';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { getOrderUrgencyInfo, getCompletedOrderPerformanceInfo } from '../utils/urgencyUtils';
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
  Copy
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


  const isMainAdmin = memberRole === 'MAIN_ADMIN' || isAdminAuthenticated || Boolean(localStorage.getItem('hoc_admin_token'));
  const currentActorName = memberUser?.name || salesRepUser?.name || (isMainAdmin ? 'Main Admin' : 'Staff');
  const currentActorRole = memberRole || (isMainAdmin ? 'MAIN_ADMIN' : 'SALES_REPRESENTATIVE');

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
  const isOrderCompleted = perfInfo.isCompleted;

  // Pipeline milestone steps (10 Progression Stages in exact sequence)
  const milestones = [
    { key: 'placed', label: '1. Order Placed', done: true, date: `${order.date} ${order.time}` },
    { 
      key: 'pi', 
      label: '2. PI Commercial', 
      done: order.piStatus === 'PI_APPROVED' || order.piStatus === 'PI_NOT_REQUIRED',
      active: order.piRequired && (order.piStatus === 'PI_PENDING' || order.piStatus === 'PI_VERIFICATION_PENDING' || order.piStatus === 'PI_REVISION_REQUIRED'),
      date: order.currentApprovedPi ? new Date(order.currentApprovedPi.createdAt).toLocaleDateString() : undefined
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950">
      {/* Top Sticky Navigation Bar */}
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-3 py-2.5 sm:px-6">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          {/* Top row on mobile: back button and Order ID badge */}
          <div className="flex items-center justify-between w-full sm:w-auto gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={onBack}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer flex items-center gap-1 text-[11px] font-bold"
                title="Go back"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <div className="h-4 w-px bg-slate-700" />
              
              {/* Copy button with only copy icon ahead of large Order ID */}
              <button
                type="button"
                onClick={() => {
                  const orderIdStr = String(order.masterOrderId || order.id);
                  navigator.clipboard.writeText(orderIdStr);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="p-1.5 hover:bg-slate-800 text-amber-400 hover:text-white rounded-lg transition-colors cursor-pointer shrink-0"
                title="Copy Order ID"
              >
                {copied ? (
                  <Check className="w-4.5 h-4.5 text-emerald-400 animate-bounce" />
                ) : (
                  <Copy className="w-4.5 h-4.5 text-amber-400" />
                )}
              </button>
              <span className="font-mono font-black text-lg sm:text-xl md:text-2xl text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded border border-amber-500/30">
                #{order.masterOrderId || order.id}
              </span>

              {/* Performance Badge for Completed Orders OR Delivery Timeline for Running Orders */}
              {isOrderCompleted ? (
                <span className={`text-xs font-black font-sans px-2.5 py-1 rounded-lg shrink-0 uppercase tracking-wide ${perfInfo.badgeColorClass}`}>
                  {perfInfo.label}
                </span>
              ) : (
                <span className="text-xs font-black font-mono text-indigo-300 bg-indigo-500/20 border border-indigo-500/30 px-2.5 py-1 rounded-lg shrink-0">
                  Timeline: {order.deliveryTimeline !== undefined ? order.deliveryTimeline : 4} Days ({uInfo.label})
                </span>
              )}
            </div>
            
            {/* Print button for mobile */}
            <div className="flex items-center gap-1.5 sm:hidden">
              <button
                onClick={handlePrint}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition-all cursor-pointer"
                title="Print Order Summary"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Badges and Actions Row */}
          <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end w-full sm:w-auto">
            <div className="flex items-center gap-1.5 flex-wrap">
              {order.isHold ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white animate-pulse flex items-center gap-1">
                  <PauseCircle className="w-3 h-3" />
                  HOLD
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  ACTIVE
                </span>
              )}

              {order.approvalPendingStatus && order.approvalPendingStatus !== 'NONE' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-slate-950 flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3" />
                  PENDING
                </span>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-1.5">
              {order.isHold ? (
                <button
                  onClick={() => setIsResumeModalOpen(true)}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold rounded-lg flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                >
                  <PlayCircle className="w-3 h-3" />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  onClick={() => setIsHoldModalOpen(true)}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold rounded-lg flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                >
                  <PauseCircle className="w-3 h-3" />
                  <span>Hold</span>
                </button>
              )}

              {order.orderStatus !== 'cancelled' && (
                <button
                  onClick={() => setIsCancelModalOpen(true)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-rose-950 hover:text-rose-300 text-slate-300 text-[10px] font-bold rounded-lg border border-slate-700 transition-all cursor-pointer flex items-center gap-1"
                >
                  <span>Cancel</span>
                </button>
              )}

              {/* Print Button for Desktop */}
              <button
                onClick={handlePrint}
                className="hidden sm:p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition-all cursor-pointer"
                title="Print Order Summary"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-1.5 py-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6">
        
        {/* HOLD ALERT BANNER */}
        {order.isHold && (
          <div className="bg-rose-950/80 border-2 border-rose-600 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-rose-900 text-rose-300 rounded-xl shrink-0 mt-0.5">
                <AlertTriangle className="w-6 h-6 text-rose-400" />
              </div>
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  ORDER ON HOLD (OPERATIONS SUSPENDED)
                </h3>
                <p className="text-sm text-rose-200 mt-1">
                  <strong>Hold Reason:</strong> "{order.holdReason}"
                </p>
                <p className="text-xs text-rose-300/80 mt-1">
                  Placed on hold by <strong>{order.holdBy || 'Operator'}</strong> • {order.holdAt ? new Date(order.holdAt).toLocaleString('en-IN') : 'Recently'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                onClick={() => setIsResumeModalOpen(true)}
                className="flex-1 sm:flex-initial px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <PlayCircle className="w-4 h-4" />
                <span>Resume Order</span>
              </button>
              <button
                onClick={() => setIsCancelModalOpen(true)}
                className="flex-1 sm:flex-initial px-4 py-2 bg-rose-900 hover:bg-rose-800 text-rose-100 font-bold text-xs rounded-xl border border-rose-700 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <span>Request Cancel</span>
              </button>
            </div>
          </div>
        )}

        {/* PENDING ADMIN APPROVAL BANNER & DECISION PANEL */}
        {order.approvalPendingStatus && order.approvalPendingStatus !== 'NONE' && (
          <div className="bg-amber-950/80 border-2 border-amber-500 p-4 sm:p-5 rounded-2xl space-y-4 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-6 h-6 text-amber-400" />
                <div>
                  <h3 className="text-sm sm:text-base font-black text-amber-200 uppercase tracking-wide">
                    Main Admin Approval Required: {order.pendingApproval?.type?.replace('_', ' ') || order.approvalPendingStatus}
                  </h3>
                  <p className="text-xs text-amber-300/80 mt-0.5">
                    Requested by <strong>{order.pendingApproval?.requestedBy}</strong> ({order.pendingApproval?.requestedByRole}) on {order.pendingApproval?.requestedAt ? new Date(order.pendingApproval.requestedAt).toLocaleString('en-IN') : 'Recent'}
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 bg-amber-500 text-slate-950 font-black text-xs rounded-full uppercase self-start sm:self-auto">
                PENDING MAIN ADMIN REVIEW
              </span>
            </div>

            <div className="bg-amber-900/40 p-3.5 rounded-xl border border-amber-500/30 text-xs sm:text-sm text-amber-100 space-y-1">
              <p>
                <strong>Reason:</strong> "{order.pendingApproval?.reason}"
              </p>
              {order.pendingApproval?.type === 'PARTIAL_ACCEPT' && (
                <p className="text-amber-300 font-semibold">
                  Requested Partial Acceptance: {order.pendingApproval.requestedQuantity} / {order.pendingApproval.totalQuantity || totalOrderedQty} units (Division: {order.pendingApproval.division || 'Warehouse'})
                </p>
              )}
            </div>

            {/* If Main Admin, show Inline Decision Controls */}
            {isMainAdmin && (
              <div className="pt-2 border-t border-amber-500/20 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-amber-300 mb-1">
                    Main Admin Remarks / Audit Note (Optional):
                  </label>
                  <input
                    type="text"
                    value={adminDecisionNotes}
                    onChange={(e) => setAdminDecisionNotes(e.target.value)}
                    placeholder="Enter approval or decline notes for the audit trail..."
                    className="w-full bg-slate-900 border border-amber-500/40 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400"
                  />
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    disabled={submittingAdminDecision}
                    onClick={() => handleAdminDecision('DECLINE')}
                    className="px-4 py-2 bg-rose-950 hover:bg-rose-900 text-rose-300 border border-rose-800 font-bold text-xs rounded-xl transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Decline Request</span>
                  </button>
                  <button
                    disabled={submittingAdminDecision}
                    onClick={() => handleAdminDecision('APPROVE')}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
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
        <div className="bg-slate-900 border border-slate-800 p-4 sm:p-5 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5">
          {/* Customer & Location */}
          <div className="space-y-2 sm:border-r sm:border-slate-800 sm:pr-4">
            <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1">
              <Store className="w-3.5 h-3.5" /> Customer Details
            </span>
            <h2 className="text-base sm:text-lg font-black text-white leading-tight">
              {order.customerShopName || order.shopName || order.customerName}
            </h2>
            <p className="text-xs text-slate-300">
              {order.customerName}
            </p>
            <div className="flex items-center gap-3 text-xs text-slate-400 pt-0.5">
              <a
                href={`tel:${order.customerMobile}`}
                className="text-amber-400 hover:underline flex items-center gap-1"
              >
                <Phone className="w-3 h-3" />
                <span>+91 {order.customerMobile}</span>
              </a>
              <a
                href={`https://wa.me/91${order.customerMobile.replace(/[^0-9]/g, '').slice(-10)}`}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-400 hover:underline flex items-center gap-1"
              >
                <MessageCircle className="w-3 h-3" />
                <span>WhatsApp</span>
              </a>
            </div>
            {order.customerCity && (
              <p className="text-xs text-slate-400">
                City: <strong className="text-slate-200">{order.customerCity}</strong>
              </p>
            )}
          </div>

          {/* Sales Representative */}
          <div className="space-y-2 lg:border-r lg:border-slate-800 lg:pr-4">
            <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1">
              <User className="w-3.5 h-3.5" /> Assigned Sales Executive
            </span>
            <h3 className="text-sm sm:text-base font-bold text-white">
              {order.salesRepName || 'Sales Department'}
            </h3>
            {order.salesRepMobile && (
              <p className="text-xs text-slate-400">
                Contact: <span className="font-mono text-slate-200">+91 {order.salesRepMobile}</span>
              </p>
            )}
            <p className="text-xs text-slate-400">
              Order Type: <strong className="text-amber-400 font-mono">{orderTypeLabel}</strong>
            </p>
            <p className="text-xs text-slate-400">
              Placed On: <strong className="text-slate-200">{order.date} at {order.time}</strong>
            </p>
          </div>

          {/* Production & Quantities */}
          <div className="space-y-2 lg:border-r lg:border-slate-800 lg:pr-4">
            <span className="text-[10px] font-bold text-purple-400 uppercase tracking-wider flex items-center gap-1">
              <Boxes className="w-3.5 h-3.5" /> Quantities & Division
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-slate-800/60 p-2 rounded-xl">
                <span className="text-slate-400 block text-[10px]">Ordered:</span>
                <span className="text-base font-black text-white">{totalOrderedQty}</span>
              </div>
              <div className="bg-slate-800/60 p-2 rounded-xl">
                <span className="text-slate-400 block text-[10px]">Accepted:</span>
                <span className="text-base font-black text-emerald-400">{acceptedQty}</span>
              </div>
            </div>
            {balanceQty > 0 && (
              <p className="text-xs text-rose-400 font-medium">
                Balance Shortage: {balanceQty} units
              </p>
            )}
            <p className="text-xs text-slate-400">
              Division: <strong className="text-slate-200">{order.factoryDivision || 'Warehouse & Line'}</strong>
            </p>
          </div>

          {/* Accountant Tax Billing & Bill Number */}
          <div className="space-y-2 lg:border-r lg:border-slate-800 lg:pr-4">
            <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1">
              <Receipt className="w-3.5 h-3.5 text-emerald-400" /> Accountant Tax Billing
            </span>
            <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/80 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-bold uppercase">Bill Number:</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                  order.billingStatus === 'BILLING_COMPLETED' 
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' 
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse'
                }`}>
                  {order.billingStatus === 'BILLING_COMPLETED' ? 'BILLING COMPLETED ✓' : 'BILLING PENDING'}
                </span>
              </div>
              <p className="text-sm font-mono font-black text-white truncate">
                {order.invoiceNumber ? `#${order.invoiceNumber}` : 'Pending Invoice'}
              </p>
              <div className="pt-1 border-t border-slate-700/50 flex items-center justify-between">
                <span className="text-[10px] text-slate-400">Bill Amount:</span>
                <span className="text-xs font-mono font-black text-emerald-400">
                  {order.invoiceAmount || order.billedAmount || order.finalInvoiceAmount || order.amount
                    ? `₹${Number(order.invoiceAmount || order.billedAmount || order.finalInvoiceAmount || order.amount).toLocaleString('en-IN')}`
                    : 'Pending Billing'}
                </span>
              </div>
            </div>
            {order.invoicePdfUrl && (
              <button
                type="button"
                onClick={() => openDocumentViewer({
                  url: order.invoicePdfUrl!,
                  title: `Tax Invoice #${order.invoiceNumber}`,
                  orderId: order.id,
                  customerName: order.customerShopName || order.customerName,
                  documentType: 'INVOICE'
                })}
                className="w-full py-1 bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-all"
              >
                <FileText className="w-3 h-3" />
                <span>View Tax Invoice PDF</span>
              </button>
            )}
          </div>

          {/* Current Stage Indicator */}
          <div className="space-y-2 flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1">
                <ClipboardCheck className="w-3.5 h-3.5" /> Pipeline Status
              </span>
              <h3 className="text-base font-black text-white uppercase tracking-wide mt-1">
                {order.factoryStage ? order.factoryStage.replace('_', ' ') : order.orderStatus}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Acceptance: <strong className="text-emerald-400">{order.factoryAcceptanceStatus || 'Pending'}</strong>
              </p>
              <p className="text-xs text-slate-400">
                Material: <strong className="text-amber-400">{order.materialStatus || 'Pending'}</strong>
              </p>
              <p className="text-xs text-slate-400">
                Stock JV: <strong className="text-purple-400">{order.stockJournalStatus || 'Pending'}</strong>
              </p>
            </div>

            <button
              onClick={fetchOrderDetails}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Status</span>
            </button>
          </div>
        </div>

        {/* PIPELINE MILESTONE STEPPER */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-3">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Pipeline Progression Stages
          </h3>
          <div className="overflow-x-auto pb-2">
            <div className="flex items-center min-w-[700px] justify-between">
              {milestones.map((m, idx) => (
                <div key={m.key} className="flex items-center flex-1 last:flex-none">
                  <div className="flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                      m.done 
                        ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20' 
                        : m.active 
                        ? 'bg-amber-500 text-slate-950 animate-pulse' 
                        : 'bg-slate-800 text-slate-500 border border-slate-700'
                    }`}>
                      {m.done ? <Check className="w-4 h-4 stroke-[3]" /> : idx + 1}
                    </div>
                    <span className={`text-[11px] font-bold mt-1 text-center whitespace-nowrap ${
                      m.done ? 'text-emerald-400' : m.active ? 'text-amber-400' : 'text-slate-500'
                    }`}>
                      {m.label}
                    </span>
                  </div>
                  {idx < milestones.length - 1 && (
                    <div className={`flex-1 h-0.5 mx-2 ${
                      m.done ? 'bg-emerald-500' : 'bg-slate-800'
                    }`} />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* SPECIAL PRODUCTION, PACKAGING & DISPATCH INSTRUCTIONS */}
        {(order.shareInstructions || order.notes) && (
          <div className="bg-amber-500/10 border border-amber-500/30 p-4 sm:p-5 rounded-2xl flex items-start gap-3 shadow-lg">
            <FileText className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <h3 className="font-extrabold text-sm text-amber-300 uppercase tracking-wide">
                Customer & Sales Rep Special Instructions
              </h3>
              <p className="text-xs sm:text-sm text-slate-200 mt-1 whitespace-pre-line leading-relaxed font-medium">
                {order.shareInstructions || order.notes}
              </p>
            </div>
          </div>
        )}

        {/* ORDER ITEMS & MODELS TABLE */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-400" />
              <span>Model & Item Specifications</span>
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/20 font-bold sm:hidden flex items-center gap-1">
                ↔ Swipe left / right
              </span>
              <span className="text-xs text-slate-400 font-mono">
                {(order.items || []).length} Item Types
              </span>
            </div>
          </div>

          {/* Mobile Swipe Guidance Banner */}
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-3 py-2 text-xs flex items-center justify-between text-amber-300 font-medium sm:hidden">
            <span className="flex items-center gap-1.5 font-bold text-[11px]">
              <span>↔</span>
              <span>Swipe Left / Right inside table below to view all columns & technical descriptions</span>
            </span>
          </div>

          <div className="overflow-x-auto scrollbar-thin touch-pan-x w-full">
            <table className="w-full min-w-[900px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-800/80 text-slate-300 border-b border-slate-800">
                  <th className="p-3 w-10 text-center font-semibold">#</th>
                  <th className="p-3 min-w-[110px] font-semibold">Model No</th>
                  <th className="p-3 min-w-[200px] font-semibold">Product Description</th>
                  <th className="p-3 min-w-[150px] font-semibold">Configuration / CCT</th>
                  <th className="p-3 min-w-[90px] font-semibold text-right">Ordered Qty</th>
                  <th className="p-3 min-w-[120px] font-semibold text-right text-emerald-400">Total Finished Qty / Ready Stock</th>
                  <th className="p-3 min-w-[120px] font-semibold text-right text-blue-400">Material Issued by Storekeeper</th>
                  <th className="p-3 min-w-[120px] font-semibold text-right text-amber-400 font-extrabold">Total Acceptable Quantity</th>
                  <th className="p-3 min-w-[100px] font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {(order.items || []).map((it, idx) => {
                  const { ordQty, readyQty, issuedQty, deliverableQty: itemDeliverableQty, isRej } = calculateItemQuantities(it, isSkd);

                  return (
                    <tr 
                      key={idx} 
                      className={`transition-colors ${
                        isRej ? 'bg-rose-950/20 text-slate-500 line-through opacity-60' : 'hover:bg-slate-800/30 text-slate-200'
                      }`}
                    >
                      <td className="p-3 text-center font-mono font-bold text-slate-500">{idx + 1}</td>
                      <td className={`p-3 font-mono font-bold ${isRej ? 'text-slate-500' : 'text-amber-400'} break-words`}>
                        {it.modelNumber}
                      </td>
                      <td className="p-3 font-medium break-words whitespace-normal leading-snug">
                        <span className="block text-white">{it.productName}</span>
                        {it.notes && <span className="text-[10px] text-slate-400 block mt-0.5 italic">Note: {it.notes}</span>}
                      </td>
                      <td className="p-3 text-slate-300 break-words whitespace-normal">
                        {it.variant || 'Standard SKD Specification'}
                      </td>
                      <td className={`p-3 font-mono font-bold text-right ${isRej ? 'text-slate-500' : 'text-white'}`}>
                        {ordQty}{it.unit ? ` ${it.unit}` : ' pcs'}
                      </td>
                      <td className="p-3 font-mono font-bold text-emerald-400 text-right">
                        {isRej ? '-' : `${readyQty} pcs`}
                      </td>
                      <td className="p-3 font-mono font-bold text-blue-400 text-right">
                        {isRej ? '-' : `${issuedQty} pcs`}
                      </td>
                      <td className="p-3 font-mono font-black text-amber-400 text-right text-xs">
                        {isRej ? '-' : `${itemDeliverableQty} pcs`}
                      </td>
                      <td className="p-3 text-right">
                        {isRej ? (
                          <span className="no-underline px-2 py-0.5 bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded text-[10px] font-black uppercase tracking-wider inline-block">
                            REJECTED
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] font-semibold inline-block">
                            {order.factoryStage ? order.factoryStage.replace('_', ' ') : 'Processing'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-850 font-bold border-t border-slate-700 text-xs text-slate-300">
                {(() => {
                  const nonRejectedItems = (order.items || []).filter(it => !it.isRejected && it.status !== 'rejected' && !it.rejected);
                  const sumOrdered = nonRejectedItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);
                  const sumReady = nonRejectedItems.reduce((acc, it) => acc + calculateItemQuantities(it, isSkd).readyQty, 0);
                  const sumProduced = nonRejectedItems.reduce((acc, it) => acc + calculateItemQuantities(it, isSkd).issuedQty, 0);
                  const sumDeliverable = nonRejectedItems.reduce((acc, it) => acc + calculateItemQuantities(it, isSkd).deliverableQty, 0);

                  return (
                    <tr>
                      <td colSpan={4} className="p-3 text-slate-400 font-extrabold text-left uppercase tracking-wider">
                        Total Sum Compilation (કુલ બિલિંગ સરવાળો):
                      </td>
                      <td className="p-3 font-mono font-bold text-right text-white">
                        {sumOrdered} pcs
                      </td>
                      <td className="p-3 font-mono font-bold text-emerald-400 text-right">
                        {sumReady} pcs
                      </td>
                      <td className="p-3 font-mono font-bold text-blue-400 text-right">
                        {sumProduced} pcs
                      </td>
                      <td className="p-3 font-mono font-black text-amber-400 text-right text-xs">
                        {sumDeliverable} pcs
                      </td>
                      <td className="p-3 text-right text-slate-400">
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
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <Camera className="w-4 h-4 text-blue-400" />
            <span>Document & Media Vault (Audited Attachments)</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Proforma Invoice (PI) Documents */}
            <div className="bg-slate-800/60 p-4 rounded-xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-400 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  Proforma Invoices (PI)
                </span>
                <span className="text-[10px] font-mono bg-slate-700 px-1.5 py-0.5 rounded text-slate-300">
                  {order.piRevisions?.length || 0} Revisions
                </span>
              </div>

              {order.piRevisions && order.piRevisions.length > 0 ? (
                <div className="space-y-2">
                  {order.piRevisions.map((rev) => (
                    <div key={rev.id} className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-700/60 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-200">Rev #{rev.revisionNumber}</span>
                        {rev.isCurrentApproved ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-400 font-bold">
                            Approved ✓
                          </span>
                        ) : rev.verified ? (
                          <span className="text-[10px] text-slate-400">Verified</span>
                        ) : (
                          <span className="text-[10px] text-amber-400">Pending</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 italic">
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
                        className="text-blue-400 hover:underline flex items-center gap-1 pt-1 font-semibold text-[11px] cursor-pointer"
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
            <div className="bg-slate-800/60 p-4 rounded-xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <Boxes className="w-3.5 h-3.5" />
                  Store Raw Material Photos
                </span>
              </div>

              {order.materialIssuedPhoto ? (
                <div className="space-y-2">
                  <div 
                    onClick={() => openDocumentViewer({
                      url: order.materialIssuedPhoto!,
                      title: 'Store Raw Material Issue Photo',
                      orderId: order.id,
                      customerName: order.customerShopName || order.customerName,
                      documentType: 'MATERIAL_ISSUE'
                    })}
                    className="relative group cursor-pointer overflow-hidden rounded-lg border border-slate-700 h-32 bg-slate-950 flex items-center justify-center"
                  >
                    <img
                      src={order.materialIssuedPhoto}
                      alt="Raw Material Issue"
                      className="w-full h-full object-cover group-hover:scale-105 transition-all"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-bold transition-all">
                      Click to Enlarge
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Status: <strong className="text-emerald-400">{order.materialStatus}</strong>
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic py-2">
                  No Store Keeper material photos attached yet.
                </p>
              )}
            </div>

            {/* 3. Parcel Box & Transport Bilty Photo */}
            <div className="bg-slate-800/60 p-4 rounded-xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" />
                  Parcel Label & Transport Bilty
                </span>
              </div>

              {order.factoryPhotos && order.factoryPhotos.length > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  {order.factoryPhotos.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => openDocumentViewer({
                        url: p.photoUrl,
                        title: `${p.stage} Photo`,
                        orderId: order.id,
                        customerName: order.customerShopName || order.customerName,
                        documentType: p.stage === 'BILTY' ? 'BILTY' : p.stage === 'PARCEL' ? 'PARCEL' : 'PHOTO'
                      })}
                      className="relative group cursor-pointer overflow-hidden rounded-lg border border-slate-700 h-24 bg-slate-950 flex items-center justify-center"
                    >
                      <img
                        src={p.photoUrl}
                        alt={p.stage}
                        className="w-full h-full object-cover group-hover:scale-105 transition-all"
                      />
                      <span className="absolute bottom-1 left-1 bg-black/70 px-1 py-0.5 rounded text-[9px] font-mono text-white">
                        {p.stage}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic py-2">
                  No parcel or dispatch bilty photos uploaded yet.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* STOCK JOURNAL (JV) SUMMARY (IF POSTED) */}
        {order.stockJvRecords && order.stockJvRecords.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-3">
            <h3 className="font-bold text-sm text-purple-400 flex items-center gap-2">
              <Receipt className="w-4 h-4" />
              <span>Accounting Stock Journal (JV) Records</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {order.stockJvRecords.map((jv) => (
                <div key={jv.id} className="bg-slate-800/60 p-4 rounded-xl border border-slate-700 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-black text-amber-400 text-sm">
                      {jv.jvNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-[10px]">
                      POSTED ✓
                    </span>
                  </div>
                  <p className="text-slate-300">
                    Posted by: <strong>{jv.postedBy}</strong> on {jv.formattedDate}
                  </p>
                  <p className="text-slate-400">
                    Total Quantity Accounted: <strong className="text-white">{jv.totalQuantity} units</strong>
                  </p>
                  {jv.notes && (
                    <p className="text-slate-400 italic">
                      Notes: "{jv.notes}"
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* COMPLETE INTERACTIVE TIMELINE & TIMESTAMP AUDIT TRAIL */}
        <div className="bg-slate-900 border border-slate-800 p-5 sm:p-6 rounded-2xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-400" />
                <span>Audited Timestamp History & Stage Movements</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Every division transfer, acceptance, hold, and approval recorded with permanent date & time stamp.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400 bg-slate-800 px-3 py-1 rounded-lg self-start sm:self-auto">
              {order.orderAuditTrail?.length || 0} Audited Events
            </span>
          </div>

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
                timestamp: order.updatedAt || new Date().toISOString(),
                formattedDate: 'Billing Completed',
                actorName: 'Accounting Department',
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
                  timestamp: order.updatedAt || new Date().toISOString(),
                  formattedDate: 'Billing Pending',
                  actorName: 'Accounting Department',
                  actorRole: 'ACCOUNTING_TEAM'
                });
              }
            }

            // Sort all timeline events strictly chronologically (oldest first) so they flow step-by-step
            displayAuditTrail.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

            if (displayAuditTrail.length === 0) {
              return (
                <div className="py-8 text-center text-slate-500 text-sm italic">
                  Initial order placement recorded on {order.date} {order.time}.
                </div>
              );
            }

            return (
              <div className="relative pl-6 sm:pl-8 space-y-6 before:content-[''] before:absolute before:left-2.5 sm:before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800">
                {displayAuditTrail.map((item, idx) => {
                  const isHoldEvent = item.stage === 'ORDER_ON_HOLD';
                  const isResumeEvent = item.stage === 'ORDER_RESUMED';
                  const isApprovalEvent = item.stage.includes('APPROVAL') || item.stage.includes('ADMIN');
                  const isJvEvent = item.stage === 'STOCK_JV_POSTED';
                  const isBillingEvent = item.stage === 'BILLING_COMPLETED' || item.stage === 'BILLING_PENDING';
                  
                  const dotColor = 
                    isHoldEvent ? 'bg-rose-500 border-rose-950' :
                    isResumeEvent ? 'bg-emerald-500 border-emerald-950' :
                    isApprovalEvent ? 'bg-amber-500 border-amber-950' :
                    isJvEvent ? 'bg-purple-500 border-purple-950' :
                    isBillingEvent ? 'bg-emerald-400 border-slate-950' :
                    'bg-blue-500 border-slate-950';

                  return (
                    <div key={item.id || idx} className="relative group">
                      {/* Circle Node */}
                      <div className={`absolute -left-[27px] sm:-left-[31px] top-1 w-4 h-4 rounded-full border-2 ${dotColor} shadow-md`} />

                      <div className="bg-slate-800/60 hover:bg-slate-800 p-3.5 sm:p-4 rounded-xl border border-slate-800 hover:border-slate-700 transition-all space-y-1.5 overflow-x-auto touch-pan-x">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-bold text-sm text-white break-words">
                              {item.title}
                            </h4>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-700 text-slate-300 shrink-0">
                              {item.actorRole?.replace(/_/g, ' ') || 'SYSTEM'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-amber-400 font-mono shrink-0">
                            <Calendar className="w-3.5 h-3.5 text-slate-500" />
                            <span>{item.formattedDate || new Date(item.timestamp).toLocaleString('en-IN')}</span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed break-words whitespace-pre-wrap">
                          {item.description}
                        </p>

                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-700/40 flex-wrap gap-1">
                          <span>Action Operator: <strong className="text-slate-400">{item.actorName}</strong></span>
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
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 max-w-md w-full p-6 rounded-2xl space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <PauseCircle className="w-5 h-5 text-amber-400" />
                <span>Place Order On Hold</span>
              </h3>
              <button
                onClick={() => setIsHoldModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Placing this order on hold will pause all production and dispatch actions until resumed. A mandatory reason is required for auditing.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Reason for Hold (Mandatory):
              </label>
              <textarea
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="e.g. Customer requested dispatch delay, wattage revision in progress, material shortage..."
                rows={3}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsHoldModalOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingHoldAction || !holdReason.trim()}
                onClick={handleHoldOrder}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl transition-all disabled:opacity-50"
              >
                {submittingHoldAction ? 'Holding...' : 'Confirm Hold'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RESUME ORDER */}
      {isResumeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 max-w-md w-full p-6 rounded-2xl space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <PlayCircle className="w-5 h-5 text-emerald-400" />
                <span>Resume Order from Hold</span>
              </h3>
              <button
                onClick={() => setIsResumeModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              The order will be unlocked at its current stage (<strong>{order.factoryStage || 'Current Stage'}</strong>).
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Resumption Remarks / Resolution Note:
              </label>
              <textarea
                value={resumeNotes}
                onChange={(e) => setResumeNotes(e.target.value)}
                placeholder="e.g. Customer approved revised dispatch date, material shortage resolved..."
                rows={3}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsResumeModalOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingHoldAction}
                onClick={handleResumeOrder}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-all disabled:opacity-50"
              >
                {submittingHoldAction ? 'Resuming...' : 'Confirm Resume'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REQUEST CANCELLATION */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 max-w-md w-full p-6 rounded-2xl space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-500" />
                <span>Request Order Cancellation</span>
              </h3>
              <button
                onClick={() => setIsCancelModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              In accordance with enterprise governance, orders cannot be directly cancelled without Main Admin review. Please provide a formal reason.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Cancellation Reason (Mandatory):
              </label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="State why this order must be cancelled..."
                rows={3}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl"
              >
                Close
              </button>
              <button
                type="button"
                disabled={submittingCancel || !cancelReason.trim()}
                onClick={handleRequestCancellation}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl transition-all disabled:opacity-50"
              >
                {submittingCancel ? 'Submitting...' : 'Submit to Main Admin'}
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  );
};
