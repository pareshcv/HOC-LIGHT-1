import { getMixedHistoryRows } from '../utils/mixedOrderEdits';
import { deduplicateTimelineEvents } from '../utils/orderTimeline';
import { isAccountingBillingPendingOrder } from '../utils/accountingBillingQueue';
import { isAccountingStockJvPendingOrder } from '../utils/accountingStockJvQueue';
import { auditDepartment, formatAuditTimestamp } from '../utils/orderAuditUtils';
import React, { useState, useEffect, useRef } from 'react';
import { fetchOrderWrite } from '../utils/orderWriteIdempotency';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useCatalogue } from '../context/CatalogueContext';
import { useDocumentViewer } from '../context/DocumentViewerContext';
import { getApprovedPi, getApprovedPiLinePrice } from '../utils/accountingProvenance';
import { formatPiSplitShareMessage } from '../utils/piShareMessage';
import { OrderRecord, OrderAuditTrailItem, OrderApprovalRequest } from '../types';
import { calculateItemQuantities, calculateOrderDeliverableQty, calculateOrderAcceptedQty } from '../utils/orderQuantityUtils';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { getOrderUrgencyInfo, getOrderTimelineLabel, getCompletedOrderPerformanceInfo, getMobileCircleDaysBadge } from '../utils/urgencyUtils';
import { formatOrderItemLine, getSupplyTypeBadgeKey, isOrderCancelled, parseToUniversalItem, stripMatchingSupplyTypePrefix } from '../utils/universalOrderItemUtils';
import { formatInstructionByline, getOrderInstructionHistory } from '../utils/instructionHistoryUtils';
import { getOrderStatusPresentation } from '../utils/crmOrderStatusUtils';
import { ShopCardTitle } from '../components/dashboard/ShopCardTitle';
import { MatrixScrollContainer } from '../components/common/MatrixScrollContainer';
import { ITEM_MATRIX_LABELS } from '../utils/itemMatrixLabels';
import { OrderRouteBadge } from '../components/dashboard/OrderRouteBadge';
import { ReplaceDispatchPhotosModal } from '../components/dashboard/ReplaceDispatchPhotosModal';
import { OrderStagePhotosGrid } from '../components/dashboard/OrderStagePhotosGrid';
import { onAppDataRefresh } from '../utils/appDataRefresh';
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

const isSharedPlacementEvent = (event: { stage?: string; title?: string }) =>
  ['ORDER_PLACED', 'ORDER_ENTRY_CONTEXT'].includes(String(event.stage || '').toUpperCase()) ||
  /^(direct factory order placed|order entry source recorded)$/i.test(String(event.title || '').trim());

const collectOrderAuditEvents = (order: OrderRecord): OrderAuditTrailItem[] => {
  const result: OrderAuditTrailItem[] = [];
  const ids = new Set<string>();
  const fingerprints = new Set<string>();
  const placement = new Set<string>();
  const add = (event: OrderAuditTrailItem, part?: string) => {
    const stage = String(event.stage || '').toUpperCase();
    if (part && stage === 'FACTORY_ACCEPTED') return;
    if (event.id && ids.has(event.id)) return;
    const shared = isSharedPlacementEvent(event);
    const sharedKey = /entry source recorded/i.test(event.title) ? 'ORDER_ENTRY_CONTEXT' : stage;
    if (shared && placement.has(sharedKey)) return;
    const fingerprint = [stage, event.timestamp, event.title, event.description, event.actorName]
      .map(value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase()).join('|');
    if (fingerprints.has(fingerprint)) return;
    if (event.id) ids.add(event.id);
    fingerprints.add(fingerprint);
    if (shared) placement.add(sharedKey);
    result.push(part && !shared ? { ...event, id: `mixed-${part}-${event.id}`, title: `Part ${part} · ${event.title}` } : event);
  };
  (order.orderAuditTrail || []).forEach(event => add(event));
  (order.mixedChildren || []).forEach(part => (part.orderAuditTrail || []).forEach(event => add(event, part.mixedPartCode || '?')));
  return deduplicateTimelineEvents(result);
};

const countRecordedOrderEvents = (order: OrderRecord) =>
  collectOrderAuditEvents(order).length + (order.sourceInquiryTimeline?.length || 0);

export const OrderDetailHistoryPage: React.FC<OrderDetailHistoryPageProps> = ({
  orderId,
  onBack,
  setCurrentView
}) => {
  const { memberUser, memberRole, salesRepUser } = useCustomerAuth();
  const { isAdminAuthenticated } = useCatalogue();
  const { openDocumentViewer } = useDocumentViewer();

  const returnClickHandledRef = useRef(false);
  const handleReturn = () => {
    if (returnClickHandledRef.current) return;
    returnClickHandledRef.current = true;
    onBack();
  };
  useEffect(() => { returnClickHandledRef.current = false; }, [orderId]);

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isBillingExpanded, setIsBillingExpanded] = useState(false);
  const [isPiHistoryModalOpen, setIsPiHistoryModalOpen] = useState(false);
  const [isOlderPiExpanded, setIsOlderPiExpanded] = useState(false);
  const [isInstructionsExpanded, setIsInstructionsExpanded] = useState(false);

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

  // Full order history and financial details require the explicit Admin-granted member permission.
  const hasExplicitTimelineRight = memberUser?.canViewOrderHistoryTimeline ?? salesRepUser?.canViewOrderHistoryTimeline;
  const canViewFullHistoryAndFinancials = Boolean(isMainAdmin || hasExplicitTimelineRight);
  const canViewQuotedPrice = ['MAIN_ADMIN', 'ADMIN', 'SALES_HEAD', 'SALES_REPRESENTATIVE', 'ACCOUNTING'].includes(
    String(memberRole || (isMainAdmin ? 'MAIN_ADMIN' : salesRepUser ? 'SALES_REPRESENTATIVE' : '')).toUpperCase()
  );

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

  const fetchOrderDetails = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetchOrderWrite(`/api/orders/${orderId}`);
      if (!res.ok) {
        throw new Error('Order not found or failed to load.');
      }
      const data = await res.json();
      setOrder(data);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Error loading order details');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (orderId) {
      void fetchOrderDetails();
    }
  }, [orderId]);

  useEffect(() => onAppDataRefresh(() => { void fetchOrderDetails(true); }), [orderId]);

  // Handle Hold Submission
  const handleHoldOrder = async () => {
    if (!order) return;
    if (!holdReason.trim()) {
      alert('Hold reason is mandatory.');
      return;
    }
    setSubmittingHoldAction(true);
    try {
      const res = await fetchOrderWrite(`/api/orders/${order.id}/hold`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: holdReason.trim(),
          version: Number(order.version) || 1,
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
      const res = await fetchOrderWrite(`/api/orders/${order.id}/resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumedBy: currentActorName,
          version: Number(order.version) || 1,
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
      const res = await fetchOrderWrite(`/api/orders/${order.id}/request-approval`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'CANCEL',
          version: Number(order.version) || 1,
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
      const res = await fetchOrderWrite(`/api/orders/${order.id}/admin-approval-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          version: Number(order.version) || 1,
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
      <div data-theme-history-page className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-body)] flex flex-col items-center justify-center space-y-4">
        <RefreshCw className="w-10 h-10 text-[var(--theme-accent)] animate-spin" />
        <p className="text-sm font-semibold text-[var(--theme-muted)]">Loading Order History & Timeline...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div data-theme-history-page className="min-h-screen bg-[var(--theme-canvas)] flex flex-col items-center justify-center p-4">
        <div data-theme-surface-level="2" className="p-6 rounded-2xl max-w-md w-full text-center space-y-4 border shadow-xl">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold">Order Not Found</h2>
          <p className="text-sm text-[var(--theme-muted)]">{error || `Could not find order ID #${orderId}`}</p>
          <button
            onClick={handleReturn}
            className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-sm transition-all"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  // Calculate items summary (Active non-rejected items only)
  const activeItems = (order.items || []).filter(it => !it.isRejected && it.status !== 'rejected' && !(it as any).rejected);
  const mixedParts = (order.mixedChildren || [])
    .filter(part => part.mixedPartCode === 'A' || part.mixedPartCode === 'B')
    .slice()
    .sort((a, b) => String(a.mixedPartCode).localeCompare(String(b.mixedPartCode)));
  const isMixedLineOrder = Boolean(order.factoryDivision === 'MIXED' || order.mixedPartOrderIds?.A || order.mixedPartOrderIds?.B || mixedParts.length);
  const divisionLabel = isMixedLineOrder
    ? 'MIXED LINE'
    : String(order.factoryDivision || 'Warehouse & Line').replace(/_/g, ' ');
  const matrixRows: { item: OrderRecord['items'][number]; part?: OrderRecord }[] = isMixedLineOrder && mixedParts.length
    ? getMixedHistoryRows(order, mixedParts)
    : (order.items || []).map(item => ({
        item,
        part: isMixedLineOrder ? mixedParts.find(candidate => candidate.factoryDivision === (item as any).workflowDivision) : undefined
      }));
  // Determine if SKD / Housing or Finished
  const isSkd = order.factoryDivision === 'RAW_MATERIAL' || order.orderSource === 'DIRECT_SKD' || order.orderType === 'SKD' || (order.items && order.items.some(i => i.itemType === 'SKD' || i.modelNumber === 'SKD'));
  const hasOnlySkdOrHousingItems = activeItems.length > 0 && activeItems.every(it => {
    const parsed = parseToUniversalItem(it);
    return parsed.supplyType === 'SKD' || parsed.supplyType === 'Housing';
  });
  const isSkdOrHousing =
    isSkd ||
    String((order as any).orderType || '').toUpperCase() === 'HOUSING' ||
    hasOnlySkdOrHousingItems;
  const orderTypeLabel = isMixedLineOrder ? 'MIXED LINE ORDER' : isSkd ? 'SKD ORDER' : 'FINISHED ORDER';

  const totalOrderedQty = activeItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);
  
  const deliverableQty = calculateOrderDeliverableQty(order);
  const acceptedQty = calculateOrderAcceptedQty(order);
  const balanceQty = order.balanceQuantity !== undefined ? order.balanceQuantity : 0;

  const uInfo = getOrderUrgencyInfo(order);
  const perfInfo = getCompletedOrderPerformanceInfo(order);
  const isCancelled = isOrderCancelled(order);
  const isOrderCompleted = isCancelled || perfInfo.isCompleted;

  const buildMilestones = (record: OrderRecord) => {
  const recordIsSkd = record.factoryDivision === 'RAW_MATERIAL' || record.orderSource === 'DIRECT_SKD' || record.orderType === 'SKD' || (!isMixedLineOrder && isSkdOrHousing);
  const billingPending = isAccountingBillingPendingOrder(record);
  const billingDone = !billingPending && (record.billingStatus === 'BILLING_COMPLETED' || Boolean(String(record.invoiceNumber || '').trim()));
  const stockJvPending = isAccountingStockJvPendingOrder(record);
  const piApplicable = record.piStatus !== 'PI_NOT_REQUIRED' && Boolean(record.piRequired || record.piFileUrl || record.piRevisions?.length);
  const piPending = piApplicable && record.piStatus !== 'PI_APPROVED';
  const factoryAcceptanceValue = String(record.factoryAcceptanceStatus || '').toUpperCase();
  const factoryStageValue = String(record.factoryStage || '').toLowerCase();
  const factoryAcceptanceDone = ['FULL_ACCEPTED', 'PARTIAL_ACCEPTED'].includes(factoryAcceptanceValue) ||
    (!['REJECTED', 'NOT_APPLICABLE'].includes(factoryAcceptanceValue) && (
      ['material_requested', 'material_issued', 'in_production', 'qc_inspection', 'qc', 'packing', 'packed', 'parcel_packed', 'dispatch', 'dispatched', 'bilty', 'bilty_generated', 'completed'].includes(factoryStageValue) ||
      ['FULL_ISSUED', 'PARTIAL_ISSUED'].includes(String(record.materialStatus || '').toUpperCase()) ||
      record.productionStatus === 'STARTED' || record.productionStatus === 'COMPLETED' || record.qcStatus === 'PASSED'
    ));

  // Pipeline milestone steps (10 Progression Stages in exact sequence)
  // Note: For SKD & Housing orders, stages 5 (Stock JV), 6 (Production Line), and 7 (QC Inspection)
  // are not required and jump directly from 4 (Store Materials) to 8 (Billing).
  const milestones = [
    { key: 'placed', label: '1. Order Placed', done: true, active: false, notApplicable: false, date: `${record.date} ${record.time}` },
    { 
      key: 'pi', 
      label: '2. PI Commercial', 
      done: record.piStatus === 'PI_APPROVED',
      active: piPending,
      accountingPending: piPending,
      notApplicable: !piApplicable,
      date: record.currentApprovedPi ? formatAuditTimestamp(record.currentApprovedPi.createdAt) : undefined
    },
    { 
      key: 'accepted', 
      label: '3. Factory Acceptance', 
      done: factoryAcceptanceDone,
      active: !factoryAcceptanceDone && (!factoryAcceptanceValue || factoryAcceptanceValue === 'PENDING'),
      notApplicable: factoryAcceptanceValue === 'NOT_APPLICABLE'
    },
    { 
      key: 'material', 
      label: '4. Store Materials', 
      done: record.materialStatus === 'FULL_ISSUED' || record.materialStatus === 'PARTIAL_ISSUED',
      active: record.materialStatus === 'REQUESTED' || record.materialStatus === 'PENDING',
      notApplicable: record.materialStatus === 'NOT_APPLICABLE'
    },
    { 
      key: 'jv', 
      label: '5. Stock JV', 
      done: record.stockJournalStatus === 'POSTED',
      active: stockJvPending,
      accountingPending: stockJvPending,
      notApplicable: !stockJvPending && (recordIsSkd || record.stockJournalStatus === 'NOT_APPLICABLE')
    },
    { 
      key: 'production', 
      label: '6. Production Line', 
      done: !recordIsSkd && (record.productionStatus === 'COMPLETED' || record.factoryStage === 'qc_inspection' || record.factoryStage === 'billing' || record.factoryStage === 'packing' || record.factoryStage === 'dispatch' || record.factoryStage === 'completed'),
      active: !recordIsSkd && (record.productionStatus === 'STARTED' || record.factoryStage === 'in_production'),
      notApplicable: recordIsSkd
    },
    { 
      key: 'qc', 
      label: '7. QC Inspection', 
      done: !recordIsSkd && (record.qcStatus === 'PASSED' || record.factoryStage === 'billing' || record.factoryStage === 'packing' || record.factoryStage === 'dispatch' || record.factoryStage === 'completed'),
      active: !recordIsSkd && (record.qcStatus === 'PENDING' || record.factoryStage === 'qc_inspection'),
      notApplicable: recordIsSkd
    },
    {
      key: 'billing',
      label: billingDone ? '8. Billing Done' : '8. Billing Pending',
      done: billingDone,
      active: billingPending,
      accountingPending: billingPending,
      notApplicable: false
    },
    { 
      key: 'packing', 
      label: '9. Packing', 
      done: record.factoryStage === 'dispatch' || record.factoryStage === 'completed' || record.orderStatus === 'dispatched' || record.orderStatus === 'completed',
      active: record.factoryStage === 'packing' || record.factoryStage === 'packed',
      notApplicable: false
    },
    { 
      key: 'dispatch', 
      label: '10. Dispatch and Bilty', 
      done: Boolean((record as any).dispatchSubmittedAt || (record as any).dispatchCompletedAt) || record.orderStatus === 'completed' || record.factoryStage === 'completed',
      active: record.factoryStage === 'dispatch' && !(record as any).dispatchSubmittedAt && !(record as any).dispatchCompletedAt,
      notApplicable: false
    }
  ];
  return milestones;
  };
  const milestones = buildMilestones(order);
  const billingDone = !isAccountingBillingPendingOrder(order) && (order.billingStatus === 'BILLING_COMPLETED' || Boolean(String(order.invoiceNumber || '').trim()));
  const lastDoneMilestoneIndex = milestones.reduce((lastIdx, milestone, index) => (milestone.done ? index : lastIdx), 0);
  const firstApplicableAfterDoneIdx = milestones.findIndex(
    (item, idx) => idx > lastDoneMilestoneIndex && !item.done && !item.notApplicable
  );
  const cancelledStageIndex = isCancelled
    ? (firstApplicableAfterDoneIdx !== -1
        ? firstApplicableAfterDoneIdx
        : Math.min(lastDoneMilestoneIndex + 1, milestones.length - 1))
    : -1;
  if (isCancelled && cancelledStageIndex >= 0) {
    milestones[cancelledStageIndex].label = milestones[cancelledStageIndex].label.replace(/^(\d+\.)\s*/, '$1 CANCELLED · ');
  }

  const renderMixedPipeline = () => {
    const partA = mixedParts.find(part => part.mixedPartCode === 'A');
    const partB = mixedParts.find(part => part.mixedPartCode === 'B');
    const a = partA ? buildMilestones(partA) : [];
    const b = partB ? buildMilestones(partB) : [];
    const node = (m: ReturnType<typeof buildMilestones>[number], column: number, row: string, shared = false, caption?: string) => {
      const track = shared ? milestones : row === '1' ? a : b;
      const lastDone = track.reduce((last, step, index) => step.done ? index : last, -1);
      const explicit = track.findIndex((step, index) => index > lastDone && !step.done && !step.notApplicable && step.active);
      const next = explicit >= 0 ? explicit : track.findIndex((step, index) => index > lastDone && !step.done && !step.notApplicable);
      const active = !isCancelled && !isOrderCompleted && track[next]?.key === m.key;
      const state = isCancelled ? 'cancelled' : m.done ? 'completed' : m.notApplicable ? 'bounced' : active ? 'active' : 'pending';
      const color = state === 'cancelled' ? 'bg-rose-600 text-white' : state === 'completed' ? 'bg-[#2fb36c] text-white shadow-sm' : state === 'bounced' ? 'bg-[#14532d] text-white shadow-sm' : state === 'active' ? 'bg-[#f59e0b] text-white motion-safe:animate-pulse' : 'bg-[#7a7a7a] text-white';
      return <div key={column + '-' + row} style={{ gridColumn: column, gridRow: row }} className={`relative z-10 flex flex-col items-center px-1 text-center ${shared ? 'pt-[70px]' : 'pt-1'}`}>
        <span data-timeline-stage={state} data-timeline-part="circle" className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-black ${color}`}>
          {state === 'pending' ? <span className="h-2 w-2 rounded-full bg-white/70" /> : state === 'bounced' || state === 'cancelled' ? <X className="h-4 w-4" /> : <Check className="h-5 w-5 stroke-[3]" />}
        </span>
        <span data-timeline-stage={state} data-timeline-part="label" className={`mt-2 text-[11px] font-bold leading-tight ${state === 'cancelled' ? 'text-rose-700' : state === 'completed' || state === 'active' ? 'text-emerald-700' : state === 'bounced' ? 'text-emerald-900' : 'text-slate-500'}`}>{m.label.replace(/^\d+\.\s*/, '')}</span>
        {caption && <span className="mt-0.5 text-[10px] font-black text-rose-600 dark:text-rose-300">{caption}</span>}
      </div>;
    };
    return <div className="relative grid min-w-[850px] grid-cols-10 grid-rows-[120px_120px]">
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1000 240" preserveAspectRatio="none">
        <path d="M50 90 H250 L350 24 H650 L750 90 H950 M250 90 L350 144 H650 L750 90" fill="none" stroke="currentColor" strokeOpacity=".45" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
      {milestones.slice(0, 3).map((m, i) => node(m, i + 1, '1 / span 2', true))}
      {a.filter(m => m.key === 'material').map(m => node(m, 4, '1', false, 'Part A · SKD'))}
      {b.filter(m => ['material', 'jv', 'production', 'qc'].includes(m.key)).map(m => node(m, milestones.findIndex(x => x.key === m.key) + 1, '2', false, m.key === 'material' ? 'Part B · Production' : undefined))}
      {milestones.slice(7).map((m, i) => node(m, i + 8, '1 / span 2', true))}
    </div>;
  };

  const renderMilestoneTrack = (track: ReturnType<typeof buildMilestones>) => {
    const trackLastDone = track.reduce((last, item, index) => item.done ? index : last, -1);
              const explicitActiveIdx = track.findIndex(
                (item, idx) => idx > trackLastDone && !item.done && !item.notApplicable && item.active
              );
              const nextApplicableIncompleteIdx = track.findIndex(
                (item, idx) => idx > trackLastDone && !item.done && !item.notApplicable
              );
              const activeMilestoneIndex = !isCancelled && !isOrderCompleted
                ? (explicitActiveIdx !== -1 ? explicitActiveIdx : nextApplicableIncompleteIdx)
                : -1;
              const furthestReachedIndex = Math.max(trackLastDone, activeMilestoneIndex);
              return (
                <div className="mx-auto grid w-max min-w-full grid-flow-col auto-cols-[112px] sm:auto-cols-[120px] px-3 sm:px-4 lg:w-full lg:min-w-0 lg:flex lg:px-1">
                  {track.map((m, idx) => {
                    const stageState = isCancelled
                      ? (milestones.findIndex(x => x.key === m.key) < cancelledStageIndex ? (m.done ? 'completed' : m.notApplicable ? 'bounced' : 'cancelled') : 'cancelled')
                      : m.done
                      ? 'completed'
                      : m.notApplicable
                      ? 'bounced'
                      : m.accountingPending || idx === activeMilestoneIndex
                      ? 'active'
                      : 'pending';
                    const nextIsCancelled = isCancelled && milestones.findIndex(x => x.key === track[idx + 1]?.key) >= cancelledStageIndex;
                    const nextStageReached = (idx + 1) <= furthestReachedIndex && !nextIsCancelled;
                    const lineState = nextIsCancelled || stageState === 'cancelled'
                      ? 'cancelled'
                      : !nextStageReached
                      ? 'pending'
                      : stageState === 'bounced'
                      ? 'bounced'
                      : stageState === 'completed'
                      ? 'completed'
                      : 'pending';
                    return (
                      <div key={m.key} className="relative flex min-w-[112px] flex-1 flex-col items-center px-1">
                        {idx < track.length - 1 && (
                          <div
                            data-timeline-stage={lineState}
                            data-timeline-part="line"
                            className={`${
                              lineState === 'cancelled'
                                ? 'bg-rose-600'
                                : lineState === 'completed'
                                ? 'bg-[#2fb36c]'
                                : lineState === 'bounced'
                                ? 'bg-[#14532d]'
                                : 'bg-[#7a7a7a]'
                            } absolute top-5 left-[calc(50%+20px)] w-[calc(100%-40px)] h-[3px] -translate-y-1/2 z-0 transition-colors`}
                          />
                        )}
                        <div
                          data-timeline-stage={stageState}
                          data-timeline-part="circle"
                          title={stageState === 'bounced' ? 'Not required' : stageState === 'active' ? 'Pending action' : undefined}
                          className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                            stageState === 'cancelled'
                              ? 'bg-rose-600 text-white shadow-md'
                              : stageState === 'completed'
                              ? 'bg-[#2fb36c] text-white shadow-sm'
                              : stageState === 'active'
                              ? 'bg-[#f59e0b] text-white motion-safe:animate-pulse'
                              : stageState === 'bounced'
                              ? 'bg-[#14532d] text-white shadow-sm'
                              : 'bg-[#7a7a7a] text-white'
                          }`}
                        >
                          {stageState === 'pending' ? (
                            <span className="h-2 w-2 rounded-full bg-white/70" />
                          ) : stageState === 'completed' || stageState === 'active' ? (
                            <Check className="w-5 h-5 stroke-[3] text-white" />
                          ) : (
                            <X className="w-4 h-4 stroke-[3] text-white" />
                          )}
                        </div>
                        <span
                          data-timeline-stage={stageState}
                          data-timeline-part="label"
                          className={`text-[11px] font-bold mt-2 text-center whitespace-normal break-words leading-tight max-w-[84px] sm:max-w-[96px] lg:max-w-full lg:px-0.5 lg:text-[10px] ${
                            stageState === 'cancelled'
                              ? 'text-rose-700'
                              : stageState === 'completed' || stageState === 'active'
                              ? 'text-emerald-700'
                              : stageState === 'bounced'
                              ? 'text-emerald-900'
                              : 'text-slate-500'
                          }`}
                        >
                          {m.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
  };

  return (
    <div id="order-detail-history-page" data-theme-history-page className="h-dvh min-h-0 overflow-hidden flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950">
      {/* Top Sticky Navigation Bar - Strictly 3 Structured Rows */}
      <header data-theme-surface-level="2" className="relative z-[60] w-full shrink-0 backdrop-blur-md border-b px-3 py-2 sm:px-6 shadow-2xs">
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

              {/* Keep customer phone on the existing title row without adding another row. */}
              {order.customerMobile && (
                <a href={`tel:${order.customerMobile}`} className="hidden min-[400px]:inline-flex shrink-0 max-w-[76px] truncate text-[9px] font-medium text-slate-500" aria-label={`Call customer ${order.customerMobile}`}>
                  {order.customerMobile}
                </a>
              )}
              {/* 4. Close Button */}
              <button
                onClick={handleReturn}
                className="p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer shrink-0 shadow-2xs ml-1"
                data-order-detail-action="close"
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
                <OrderRouteBadge order={order} className="text-[10px] sm:text-xs" />

                {/* 3. Timeline Tag */}
                {(() => {
                  const mBadge = getMobileCircleDaysBadge(order);
                  return (
                    <span title={getOrderTimelineLabel(order)} data-order-timeline-badge data-theme-foreground="fixed" className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-black tracking-tight shrink-0 whitespace-nowrap shadow-2xs ${mBadge.badgeColorClass}`}>
                      {mBadge.label}
                    </span>
                  );
                })()}
              </div>

              {/* 4. Date and Time */}
              <div className="flex flex-col text-right font-mono text-[7.5px] sm:text-[9px] leading-tight text-slate-600 shrink-0 whitespace-nowrap pl-1">
                <span className="font-extrabold text-slate-800">{order.date || 'Today'}</span>
                {order.time && <span className="text-slate-500 font-medium">{order.time}</span>}
              </div>
            </div>

            {/* ROW 3: Print Button, Active Tag, Hold Order, and Cancel Order */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5 w-full pt-1">
              {/* 1. Print Button */}
              <button
                type="button"
                onClick={handlePrint}
                data-order-detail-action="print"
                className="w-full px-1.5 sm:px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-all cursor-pointer border border-slate-200 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap"
                title="Print Order Summary"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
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
                <span data-order-detail-action="active" className="w-full px-1.5 sm:px-3 py-1.5 rounded-lg text-[10px] sm:text-xs font-bold flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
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
                  data-order-detail-action="hold"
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
                  data-order-detail-action="hold"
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
                data-order-detail-action="cancel"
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
                <OrderRouteBadge order={order} className="text-[10px] sm:text-xs" />

                {(() => {
                  const mBadge = getMobileCircleDaysBadge(order);
                  return (
                    <span title={getOrderTimelineLabel(order)} data-order-timeline-badge data-theme-foreground="fixed" className={`px-3 py-1.5 rounded-full text-[11px] lg:text-xs font-black tracking-tight shrink-0 whitespace-nowrap shadow-2xs ${mBadge.badgeColorClass}`}>
                      {mBadge.label}
                    </span>
                  );
                })()}
              </div>

              {/* 6. Four Buttons in a beautiful, uniform compact line */}
              <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
                {/* Print Button */}
                <button
                  type="button"
                  onClick={handlePrint}
                  data-order-detail-action="print"
                  className="px-3 py-1.5 h-8 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-2xs whitespace-nowrap"
                  title="Print Order Summary"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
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
                  <span data-order-detail-action="active" className="px-3 py-1.5 h-8 rounded-lg text-[11px] font-black flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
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
                  data-order-detail-action="cancel"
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
                onClick={handleReturn}
                className="p-2 rounded-xl transition-all cursor-pointer shrink-0 shadow-2xs flex items-center justify-center h-9 w-9"
                data-order-detail-action="close"
                title="Close and return"
              >
                <X className="w-5 h-5" />
              </button>

            </div>

          </div>

        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain max-w-7xl w-full mx-auto px-1 py-2.5 sm:p-6 lg:p-8 space-y-2.5 sm:space-y-6">
        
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
        <div data-theme-surface-level="2" className="hidden sm:grid bg-white border border-slate-200 p-4 sm:p-5 rounded-2xl grid-cols-1 lg:grid-cols-[1fr_1.15fr_1fr] gap-4 sm:gap-5 shadow-xs">
          {/* Customer & Location */}
          <div className="space-y-2 sm:border-r sm:border-slate-200 sm:pr-4 lg:col-start-1 lg:row-start-1">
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
          <div className="space-y-2 lg:col-start-1 lg:row-start-2">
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
          <div className="space-y-2 lg:col-start-3 lg:row-start-1">
            <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1">
              <Boxes className="w-3.5 h-3.5" /> Quantities & Division
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div data-theme-surface-level="3" className="bg-slate-50 p-2 rounded-xl border border-slate-200">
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
              Division: <strong className="text-slate-800">{divisionLabel}</strong>
            </p>
          </div>

          {/* Accountant Tax Billing & Bill Number */}
          <div className="space-y-2 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:border-x lg:border-slate-200 lg:px-4">
            <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1">
              <Receipt className="w-3.5 h-3.5 text-emerald-700" /> Accountant Tax Billing
            </span>
            <div data-theme-surface-level="3" className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-1">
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
                  <details className="rounded-lg border border-slate-200 bg-white/80 px-2 py-1.5">
                    <summary className="cursor-pointer text-[11px] font-black text-slate-800">
                      Billing details · {order.invoiceNumber ? `#${order.invoiceNumber}` : 'Invoice pending'}
                    </summary>
                    <div className="mt-2 space-y-1">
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
                    </div>
                  </details>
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
              {/* Proforma Invoice revisions are grouped with billing. */}
              <div data-theme-surface-level="3" className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-700 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    Proforma Invoices (PI)
                  </span>
                  <div className="flex items-center gap-2">
                    {order.piRevisions?.some((revision) => !revision.isCurrentApproved && !revision.verified) && (
                      <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        Revision for approval
                      </span>
                    )}
                    <span className="text-[10px] font-mono bg-slate-200 px-1.5 py-0.5 rounded text-slate-700">
                      {order.piRevisions?.length || 0} Revisions
                    </span>
                  </div>
                </div>

                {order.piRevisions && order.piRevisions.length > 0 ? (
                  (() => {
                    const approvedRevision = order.piRevisions.find((revision) => revision.isCurrentApproved);
                    const approvedFileUrl = approvedRevision?.piFileUrl || order.currentApprovedPi?.piFileUrl;
                    const payment = approvedRevision?.paymentBreakdown || order.currentApprovedPi?.paymentBreakdown || (order.piRevisions?.length ? null : order.piPaymentBreakdown);
                    const mode = String(payment?.paymentMode || '').toLowerCase();
                    const bankPercent = Number(payment?.bankPercent ?? (mode === 'bank' ? 100 : mode === 'cash' ? 0 : 50));
                    const cashPercent = Number(payment?.cashPercent ?? (mode === 'cash' ? 100 : mode === 'bank' ? 0 : 100 - bankPercent));
                    const paymentLabel = mode === 'split'
                      ? 'Cash / Bank Split'
                      : mode ? mode.charAt(0).toUpperCase() + mode.slice(1) : 'Not recorded';
                    const money = (value: unknown) => `₹${(Number(value) || 0).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
                    const olderRevisions = order.piRevisions.filter((revision) => !revision.isCurrentApproved);
                    return (
                      <>
                        <div data-theme-surface-level="4" className="rounded-lg border border-slate-200 bg-white p-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">Rev #{approvedRevision?.revisionNumber ?? order.currentApprovedPi?.revisionNumber ?? '—'}</span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">Approved ✓</span>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1.5 text-[10px] font-bold leading-tight text-slate-900 sm:grid-cols-3">
                            <span className="col-span-2 sm:col-span-3">Payment mode: {paymentLabel}</span>
                            <span>Cash: {cashPercent}% · {money(payment?.cashAmount)}</span>
                            <span>Bank: {bankPercent}% · {money(payment?.bankAmount)}</span>
                            <span>Total: {money(payment?.totalAmount)}</span>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            {olderRevisions.length > 0 ? (
                              <button
                                type="button"
                                aria-expanded={isOlderPiExpanded}
                                onClick={() => setIsOlderPiExpanded((value) => !value)}
                                className="inline-flex min-h-9 items-center justify-center rounded-md border border-slate-300 bg-slate-100 px-2 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-200"
                              >
                                {isOlderPiExpanded ? 'Hide' : 'Old PI Versions'} ({olderRevisions.length})
                              </button>
                            ) : <span />}
                            {approvedFileUrl ? (
                              <button
                                type="button"
                                onClick={() => openDocumentViewer({
                                  url: approvedFileUrl,
                                  title: `Approved Proforma Invoice Rev #${approvedRevision?.revisionNumber ?? order.currentApprovedPi?.revisionNumber}`,
                                  orderId: order.id,
                                  customerName: order.customerShopName || order.customerName,
                                  shareMessage: formatPiSplitShareMessage(payment),
                                  documentType: 'PI'
                                })}
                                className="inline-flex min-h-9 items-center justify-center gap-1 rounded-md bg-emerald-700 px-2 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-600"
                              >
                                <FileText className="w-3 h-3" />
                                <span>View Approved PI</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </button>
                            ) : <span className="col-span-2 text-[10px] italic text-slate-500">Approved PI document is not available.</span>}
                          </div>
                        </div>
                        {isOlderPiExpanded && olderRevisions.length > 0 && (
                          <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                            {olderRevisions.map((revision) => (
                              <div key={revision.id} className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 last:border-b-0 text-[11px]">
                                <span className="font-semibold text-slate-700">Rev #{revision.revisionNumber} · {revision.verified ? 'Verified' : 'Pending'}</span>
                                {revision.piFileUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => openDocumentViewer({url: revision.piFileUrl, title: `Proforma Invoice Rev #${revision.revisionNumber}`, orderId: order.id, customerName: order.customerShopName || order.customerName, shareMessage: formatPiSplitShareMessage(revision.paymentBreakdown), documentType: 'PI'})}
                                    className="font-semibold text-blue-700 hover:underline"
                                  >View PI</button>
                                ) : <span className="text-slate-400">Document unavailable</span>}
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()
                ) : (
                  <p className="text-xs text-slate-500 italic py-2">No PI generated or required for this order.</p>
                )}
              </div>

          </div>

          {/* Current Stage Indicator */}
          <div className="hidden sm:flex space-y-2 flex-col justify-between lg:col-start-3 lg:row-start-2">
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
              onClick={() => { void fetchOrderDetails(); }}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Status</span>
            </button>}
          </div>
        </div>

        {/* Compact mobile overview. Shop, city, order type, and date already appear in the sticky title. */}
        <section data-theme-surface-level="2" className="sm:hidden rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs space-y-2">
          <div className="flex min-w-0 items-center gap-1 border-b border-slate-100 pb-1.5 text-[10px]">
            <span className="shrink-0 font-black uppercase text-blue-700">Sales Rep:</span>
            <span className="min-w-0 truncate font-bold text-slate-800">{order.salesRepName || 'Sales Department'}</span>
            {order.salesRepMobile && (
              <a href={`tel:${order.salesRepMobile}`} className="shrink-0 whitespace-nowrap font-mono text-blue-700">
                — {order.salesRepMobile}
              </a>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <button type="button" onClick={() => setIsBillingExpanded(value => !value)} aria-expanded={isBillingExpanded} className="flex w-full items-center justify-between gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-left">
                <span className="min-w-0 truncate text-[10px] font-bold text-slate-700">Bill · {isCancelled ? 'Cancelled' : order.billingStatus === 'BILLING_COMPLETED' ? 'Completed' : 'Pending'}</span>
                <ChevronRight className={`h-3.5 w-3.5 shrink-0 transition-transform ${isBillingExpanded ? 'rotate-90' : ''}`} />
              </button>
              {isBillingExpanded && (
                <div className="mt-1 rounded-lg border border-slate-200 bg-white p-2 text-[10px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Bill Status</span>
                    <strong className={order.billingStatus === 'BILLING_COMPLETED' ? 'text-emerald-700' : 'text-amber-700'}>{isCancelled ? 'Cancelled' : order.billingStatus === 'BILLING_COMPLETED' ? 'Completed' : 'Pending'}</strong>
                  </div>
                  {canViewFullHistoryAndFinancials && (
                    <div className="mt-1 flex items-center justify-between gap-2 border-t border-slate-100 pt-1">
                      <span className="min-w-0 truncate font-mono text-slate-700">{order.invoiceNumber ? `#${order.invoiceNumber}` : 'No bill number yet'}</span>
                      <strong className="shrink-0 font-mono text-emerald-700">
                        {order.invoiceAmount || order.billedAmount || order.finalInvoiceAmount || order.amount ? `₹${Number(order.invoiceAmount || order.billedAmount || order.finalInvoiceAmount || order.amount).toLocaleString('en-IN')}` : '—'}
                      </strong>
                    </div>
                  )}
                  {canViewFullHistoryAndFinancials && order.invoicePdfUrl && (
                    <button type="button" onClick={() => openDocumentViewer({ url: order.invoicePdfUrl!, title: `Tax Invoice #${order.invoiceNumber}`, orderId: order.id, customerName: order.customerShopName || order.customerName, documentType: 'INVOICE' })} className="mt-1 text-[10px] font-bold text-emerald-700">View Invoice</button>
                  )}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => setIsPiHistoryModalOpen(true)}
                aria-haspopup="dialog"
                className="flex w-full items-center justify-between gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-left"
              >
                <span className="min-w-0 truncate text-[10px] font-bold text-slate-700">PI · {order.piRequired || (order.piStatus && order.piStatus !== 'PI_NOT_REQUIRED') || (order.piRevisions?.length || 0) > 0 ? 'Required' : 'Not Required'}</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          </div>
          <div data-theme-surface-level="3" className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
            <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wide text-amber-700">
              <ClipboardCheck className="h-3.5 w-3.5" /> Pipeline Status
              <span className={`ml-auto truncate text-[11px] ${isCancelled ? 'text-rose-700' : 'text-slate-900'}`}>{isCancelled ? 'CANCELLED' : getOrderStatusPresentation(order).label}</span>
            </div>
            <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
              <span className="text-slate-500">Acceptance</span><strong className="truncate text-right text-emerald-700">{isCancelled ? 'Cancelled' : order.factoryAcceptanceStatus || 'Pending'}</strong>
              <span className="text-slate-500">Material</span><strong className="truncate text-right text-amber-700">{isCancelled ? 'Cancelled' : order.materialStatus || 'Pending'}</strong>
              <span className="text-slate-500">Stock JV</span><strong className="truncate text-right text-indigo-700">{isCancelled ? 'Cancelled' : order.stockJournalStatus || 'Pending'}</strong>
            </div>
          </div>
        </section>

        {/* PIPELINE MILESTONE STEPPER */}
        <div data-theme-surface-level="2" className="bg-white border border-slate-200 p-2.5 sm:p-5 rounded-2xl space-y-2 sm:space-y-3 shadow-xs">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Pipeline Progression Stages
          </h3>
          <div data-scroll-container className="overflow-x-auto pb-2 pt-1.5 scrollbar-thin lg:overflow-x-hidden lg:pb-0">
            {isMixedLineOrder && mixedParts.length ? (
              renderMixedPipeline()
            ) : renderMilestoneTrack(milestones)}
          </div>
        </div>

        {/* ORDER ITEMS & MODELS TABLE */}
        <div data-theme-surface-level="2" className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-600" />
              <span>Model & Item Specifications</span>
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-mono">
                {matrixRows.length} Item Types{mixedParts.length ? ' · Part A / Part B' : ''}
              </span>
            </div>
          </div>

          <MatrixScrollContainer itemMatrix label="Scrollable order history item matrix">
            <table data-theme-order-matrix className="text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <th className="p-2.5 w-10 text-center font-semibold">#</th>
                  <th className="p-2.5 pr-3 min-w-[180px] sm:min-w-[220px] font-semibold">Configuration / CCT</th>
                  <th className="p-2.5 min-w-[96px] font-semibold text-center">Status</th>
                  <th data-theme-metric="order" data-theme-foreground="fixed" className="px-2 py-2 font-semibold text-right" title={ITEM_MATRIX_LABELS.order.full}>{ITEM_MATRIX_LABELS.order.short}</th>
                  {canViewQuotedPrice && <th className="p-2.5 min-w-[90px] text-right font-semibold">Quoted Price</th>}
                  <th data-theme-metric="physical" data-theme-foreground="fixed" className="px-2 py-2 font-semibold text-right text-emerald-700" title={ITEM_MATRIX_LABELS.ready.full}>{ITEM_MATRIX_LABELS.ready.short}</th>
                  <th data-theme-metric="produced" data-theme-foreground="fixed" className="px-2 py-2 font-semibold text-right text-blue-700" title={ITEM_MATRIX_LABELS.issued.full}>{ITEM_MATRIX_LABELS.issued.short}</th>
                  <th data-theme-metric="billed" data-theme-foreground="fixed" className="px-2 py-2 font-semibold text-right text-amber-800 font-extrabold" title={ITEM_MATRIX_LABELS.total.full}>{ITEM_MATRIX_LABELS.total.short}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {matrixRows.map(({ item: it, part }, idx) => {
                  const partIsSkd = part
                    ? part.factoryDivision === 'RAW_MATERIAL' || part.orderSource === 'DIRECT_SKD' || part.orderType === 'SKD'
                    : isSkd;
                  const { ordQty, readyQty, issuedQty, deliverableQty: itemDeliverableQty, isRej } = calculateItemQuantities(it, partIsSkd);
                  const parsedItem = parseToUniversalItem(it);
                  const parentItem = (order.items || []).find(item => item.id === ((it as any).mixedSourceItemId || it.id));
                  const approvedLine = getApprovedPiLinePrice(getApprovedPi(order), parentItem || it);
                  const quotedPrice = it.quotedPrice ?? parentItem?.quotedPrice ?? approvedLine?.unitPrice;
                  const supplyTypeTag = parsedItem.supplyType === 'SKD' ? 'Strip' : parsedItem.supplyType || 'Finish';

                  return (
                    <tr 
                      key={idx} 
                      className={`transition-colors ${
                        isRej ? 'bg-rose-50/50 text-slate-400 line-through opacity-60' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <td className="p-2.5 text-center font-mono font-bold text-slate-400">{idx + 1}</td>
                      <td className="p-2.5 pr-3 min-w-[180px] sm:min-w-[220px] text-slate-700 whitespace-nowrap">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span data-order-supply-type={getSupplyTypeBadgeKey(supplyTypeTag)} data-theme-foreground="fixed" className="order-supply-badge inline-flex shrink-0 items-center rounded-full align-middle text-[9px] font-black uppercase tracking-wide">{supplyTypeTag}</span>
                          <span className="min-w-0">
                            {part && <span data-theme-foreground="fixed" className="mr-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-black text-slate-900">Part {part.mixedPartCode}</span>}
                            <span data-order-specification>{stripMatchingSupplyTypePrefix(formatOrderItemLine(it, { includeSupplyType: false }), parsedItem.supplyType)}</span>
                          </span>
                        </div>
                        {it.notes && <span className="text-[10px] text-slate-500 block mt-0.5 italic">Note: {it.notes}</span>}
                      </td>
                      <td className="p-2.5 text-center whitespace-nowrap">
                        {isRej ? (
                          <span className="no-underline px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-200 rounded text-[10px] font-black uppercase tracking-wider inline-block">
                            REJECTED
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded text-[10px] font-semibold inline-block">
                            {part?.factoryStage ? part.factoryStage.replace(/_/g, ' ') : order.factoryStage ? order.factoryStage.replace('_', ' ') : 'Processing'}
                          </span>
                        )}
                      </td>
                      <td data-theme-metric="order" data-theme-foreground="fixed" className={`p-3 font-mono font-bold text-right ${isRej ? 'text-slate-400' : 'text-slate-900'}`}>
                        {ordQty}{it.unit ? ` ${it.unit}` : ' pcs'}
                      </td>
                      {canViewQuotedPrice && <td className="p-3 text-right font-mono font-bold">{quotedPrice !== undefined && quotedPrice !== null && quotedPrice !== '' ? `₹${quotedPrice}` : '—'}</td>}
                      {canViewQuotedPrice && <td aria-label="Quoted Price has no quantity total" className="p-3 text-right text-slate-500">—</td>}
                      <td data-theme-metric="physical" data-theme-foreground="fixed" className="p-3 font-mono font-bold text-emerald-700 text-right">
                        {isRej ? '-' : `${readyQty} pcs`}
                      </td>
                      <td data-theme-metric="produced" data-theme-foreground="fixed" className="p-3 font-mono font-bold text-blue-700 text-right">
                        {isRej ? '-' : `${issuedQty} pcs`}
                      </td>
                      <td data-theme-metric="billed" data-theme-foreground="fixed" className="p-3 font-mono font-black text-amber-800 text-right text-xs">
                        {isRej ? '-' : `${itemDeliverableQty} pcs`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-xs text-slate-800">
                {(() => {
                  const nonRejectedRows = matrixRows.filter(({ item: it }) => !it.isRejected && it.status !== 'rejected' && !it.rejected);
                  const rowIsSkd = (part?: OrderRecord) => part
                    ? part.factoryDivision === 'RAW_MATERIAL' || part.orderSource === 'DIRECT_SKD' || part.orderType === 'SKD'
                    : isSkd;
                  const sumOrdered = nonRejectedRows.reduce((acc, { item: it }) => acc + (Number(it.quantity) || 0), 0);
                  const sumReady = nonRejectedRows.reduce((acc, { item: it, part }) => acc + calculateItemQuantities(it, rowIsSkd(part)).readyQty, 0);
                  const sumProduced = nonRejectedRows.reduce((acc, { item: it, part }) => acc + calculateItemQuantities(it, rowIsSkd(part)).issuedQty, 0);
                  const sumDeliverable = nonRejectedRows.reduce((acc, { item: it, part }) => acc + calculateItemQuantities(it, rowIsSkd(part)).deliverableQty, 0);

                  return (
                    <tr data-theme-order-total-row data-theme-foreground="fixed">
                      <td data-theme-order-total-label data-theme-foreground="fixed" colSpan={2} className="p-3 text-slate-700 font-extrabold text-left uppercase tracking-wider">
                        Total Sum Compilation:
                      </td>
                      <td className="p-3 text-center text-slate-600 whitespace-nowrap">
                        {order.factoryStage ? order.factoryStage.toUpperCase().replace('_', ' ') : 'ACTIVE'}
                      </td>
                      <td data-theme-metric="order" data-theme-foreground="fixed" className="p-3 font-mono font-bold text-right text-slate-900">
                        {sumOrdered} pcs
                      </td>
                      {canViewQuotedPrice && <td aria-label="Quoted Price has no quantity total" className="p-3 text-right text-slate-500">—</td>}
                      <td data-theme-metric="physical" data-theme-foreground="fixed" className="p-3 font-mono font-bold text-emerald-700 text-right">
                        {sumReady} pcs
                      </td>
                      <td data-theme-metric="produced" data-theme-foreground="fixed" className="p-3 font-mono font-bold text-blue-700 text-right">
                        {sumProduced} pcs
                      </td>
                      <td data-theme-metric="billed" data-theme-foreground="fixed" className="p-3 font-mono font-black text-amber-800 text-right text-xs">
                        {sumDeliverable} pcs
                      </td>
                    </tr>
                  );
                })()}
              </tfoot>
            </table>
          </MatrixScrollContainer>
        </div>

        {/* DOCUMENTS & MEDIA VAULT */}
        {canViewFullHistoryAndFinancials && (
          <div data-theme-surface-level="2" className="bg-white border border-slate-200 p-5 rounded-2xl space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 min-w-0">
                <Camera className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Document & Media Vault (Audited Attachments)</span>
              </h3>
              {(isMainAdmin || memberRole === 'FACTORY_MANAGER' || String(memberRole) === 'FACTORY_HEAD') && (
                <button
                  type="button"
                  onClick={() => setIsReplacePhotosModalOpen(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Replace Photos
                </button>
              )}
            </div>

            {/* Unified Stage Photos Grid Overview with Badges & Swipeable Multi-Photo Viewer */}
            {mixedParts.length ? (
              <div className="space-y-4">
                <section className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <h4 className="mb-2 text-xs font-black uppercase tracking-wide text-slate-700">Shared dispatch documents · Order {order.masterOrderId || order.id}</h4>
                  <OrderStagePhotosGrid order={order} showTitle={false} className="rounded-xl" emptyMessage="No shared parcel or bilty photos recorded." />
                </section>
                {mixedParts.map(part => (
                  <section key={`photos-${part.id}`} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <h4 className="mb-2 text-xs font-black uppercase tracking-wide text-slate-700">Part {part.mixedPartCode} · {part.factoryDivision === 'RAW_MATERIAL' ? 'SKD line' : 'Production line'} photos</h4>
                    <OrderStagePhotosGrid order={part} showTitle={false} className="rounded-xl" emptyMessage={`No photos recorded for Part ${part.mixedPartCode}.`} />
                  </section>
                ))}
              </div>
            ) : (
              <OrderStagePhotosGrid
                order={order}
                showTitle={true}
                className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl"
              />
            )}


          </div>
        )}
        {/* STOCK JOURNAL (JV) SUMMARY (IF POSTED) */}
        {canViewFullHistoryAndFinancials && order.stockJvRecords && order.stockJvRecords.length > 0 && (
          <div data-theme-surface-level="2" className="bg-white border border-slate-200 p-5 rounded-2xl space-y-3 shadow-xs">
            <h3 className="font-bold text-sm text-purple-800 flex items-center gap-2">
              <Receipt className="w-4 h-4" />
              <span>Accounting Stock Journal (JV) Records</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {order.stockJvRecords.map((jv) => (
                <div key={jv.id} data-theme-surface-level="3" className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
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
        <div data-theme-surface-level="2" className="bg-white border border-slate-200 p-2.5 sm:p-6 rounded-2xl space-y-3 sm:space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-600" />
                <span>Audited Timestamp History & Stage Movements</span>
              </h3>
              <p className="line-clamp-2 text-[10px] sm:text-xs text-slate-600 mt-0.5">
                Every division transfer, acceptance, hold, and approval recorded with permanent date & time stamp.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-700 bg-slate-100 px-3 py-1 rounded-lg border border-slate-200 self-start sm:self-auto">
              {countRecordedOrderEvents(order)} Audited Events
            </span>
          </div>

          {!!order.mixedChildren?.length && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-950">
              Shared dispatch: {order.mixedPackingReady ? 'Both packing confirmations received; the Store Keeper completes one dispatch.' : 'Waiting for Part A and Part B packing confirmations.'} · Final billing: {order.mixedBillingReady ? 'Both parts are ready for one parent invoice.' : order.mixedBillingGateMessage || 'Waiting for both parts.'}
            </div>
          )}

          {/* Central order instruction history */}
          {(() => {
            const instructions = getOrderInstructionHistory(order);
            if (instructions.length === 0) return null;
            return (
              <section data-theme-surface-level="3" className="mb-4 rounded-2xl border border-slate-300 bg-white overflow-hidden shadow-sm">
                <button
                  type="button"
                  onClick={() => setIsInstructionsExpanded(prev => !prev)}
                  aria-expanded={isInstructionsExpanded}
                  className="w-full flex items-center justify-between gap-3 p-3.5 sm:p-4 text-left hover:bg-slate-50/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <h2 className="text-sm sm:text-base font-black text-slate-900 truncate">All Order Instructions</h2>
                    <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700 shrink-0">
                      {instructions.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-xs font-bold text-slate-500">
                    <span className="hidden sm:inline">{isInstructionsExpanded ? 'Hide' : 'Show'}</span>
                    <ChevronRight
                      className={`w-4 h-4 sm:w-5 sm:h-5 text-slate-600 transition-transform duration-200 ${
                        isInstructionsExpanded ? 'rotate-90' : ''
                      }`}
                    />
                  </div>
                </button>
                {isInstructionsExpanded && (
                  <div className="border-t border-slate-200 p-3.5 sm:p-4 max-h-[28rem] space-y-3 overflow-y-auto">
                    {instructions.map((entry) => (
                      <article key={entry.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <strong className="text-sm text-slate-900">{formatInstructionByline(entry)}</strong>
                          <time className="text-xs text-slate-500">{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : 'Time not recorded'}</time>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{entry.instruction}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })()}

          {!!order.inquiryId && (
            <section className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-black text-slate-900">Source Inquiry #{order.inquiryId}</h2>
                <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-800">{order.sourceInquiryPiHistory?.length || 0} Estimate PI versions</span>
              </div>
              {order.sourceInquiryPiHistory?.length ? (
                <div className="flex flex-wrap gap-2">
                  {order.sourceInquiryPiHistory.map((pi, index) => pi.fileUrl ? (
                    <button key={pi.id} type="button" onClick={() => openDocumentViewer({
                      url: pi.fileUrl,
                      title: `Inquiry Estimate PI ${index + 1}`,
                      subtitle: `Source Inquiry #${order.inquiryId} • Issued: ${pi.issuedAt || 'Date not recorded'}`,
                      customerName: order.customerShopName || order.customerName,
                      shareMessage: formatPiSplitShareMessage(pi.paymentBreakdown),
                      documentType: 'PI'
                    })} className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-800">
                      View Inquiry PI {index + 1} · {pi.status}
                    </button>
                  ) : (
                    <span key={pi.id} className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs text-slate-600">PI {index + 1} · {pi.status} (file unavailable)</span>
                  ))}
                </div>
              ) : <p className="text-sm text-slate-600">No Inquiry Estimate PI revision history is available for this record.</p>}
            </section>
          )}

          {/* Timeline Events List */}
          {(() => {
            const displayAuditTrail = collectOrderAuditEvents(order);
            (order.sourceInquiryTimeline || []).forEach((event) => displayAuditTrail.push({
              id: `source-${event.id}`,
              stage: `INQUIRY_${event.stage}`,
              title: `Inquiry #${order.inquiryId || 'linked'}: ${event.title}`,
              description: event.description,
              timestamp: event.timestamp,
              formattedDate: '',
              actorName: event.actorName || 'Not recorded',
              actorRole: event.actorRole || 'INQUIRY',
              metadata: event.metadata
            }));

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
            const uniqueAuditTrail = deduplicateTimelineEvents(displayAuditTrail);
            uniqueAuditTrail.sort((a, b) => eventTime(a.timestamp) - eventTime(b.timestamp));

            if (uniqueAuditTrail.length === 0) {
              return (
                <div className="py-8 text-center text-slate-500 text-sm italic">
                  Initial order placement: {formatAuditTimestamp(order.createdAt, order.date && order.time ? `${order.date} ${order.time}` : undefined)}.
                </div>
              );
            }

            return (
              <div className="relative pl-6 sm:pl-8 space-y-2 sm:space-y-6 before:content-[''] before:absolute before:left-2.5 sm:before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                {uniqueAuditTrail.map((item, idx) => {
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

                      <div className="bg-slate-50 hover:bg-slate-100/80 p-2 sm:p-4 rounded-xl border border-slate-200 transition-all space-y-1.5 sm:space-y-2">
                        
                        {/* Member Photo + Name + Designation Header at Top of Card */}
                        <div className="flex items-center gap-3 pb-2 border-b border-slate-200/80">
                          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full overflow-hidden bg-amber-100 border border-amber-300 shrink-0 flex items-center justify-center font-extrabold text-amber-900 text-[10px] sm:text-xs shadow-2xs">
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
                            <span className="font-extrabold text-xs sm:text-sm text-slate-900 leading-tight break-words whitespace-normal">
                              {item.actorName || 'Name not recorded (legacy)'}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 leading-tight">
                              Department: <span className="text-amber-800 font-bold">{item.actorDepartment || auditDepartment(item.actorRole)}</span>
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pt-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-bold text-xs sm:text-sm text-slate-900 break-words">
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

                        <p className="text-[10px] sm:text-xs text-slate-700 leading-snug sm:leading-relaxed break-words whitespace-pre-wrap">
                          {canViewQuotedPrice
                            ? item.description
                            : item.description
                                .replace(/Tax Invoice No\.?\s*[\w-]+\s*/gi, '')
                                .replace(/issued for ₹\s*[\d,]+/gi, 'issued.')
                                .replace(/for ₹\s*[\d,]+/gi, '')
                                .replace(/₹\s*[\d,]+/gi, '')}
                        </p>

                        <div className="flex items-center justify-between text-[9px] sm:text-[11px] text-slate-500 pt-1 border-t border-slate-200/80 flex-wrap gap-1">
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
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div data-theme-surface-level="2" className="bg-white border border-slate-200 max-w-md w-full my-auto sm:my-0 p-6 rounded-2xl space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <PauseCircle className="w-5 h-5 text-amber-600" />
                <span>Place Order On Hold</span>
              </h3>
              <button
                onClick={() => setIsHoldModalOpen(false)}
                data-theme-button="close"
                aria-label="Close hold order dialog"
                className="p-1.5 rounded-lg"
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
                data-theme-button="cancel"
                onClick={() => setIsHoldModalOpen(false)}
                className="px-4 py-2 font-semibold text-xs rounded-xl"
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
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div data-theme-surface-level="2" className="bg-white border border-slate-200 max-w-md w-full my-auto sm:my-0 p-6 rounded-2xl space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <PlayCircle className="w-5 h-5 text-emerald-600" />
                <span>Resume Order from Hold</span>
              </h3>
              <button
                onClick={() => setIsResumeModalOpen(false)}
                data-theme-button="close"
                aria-label="Close resume order dialog"
                className="p-1.5 rounded-lg"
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
                data-theme-button="cancel"
                onClick={() => setIsResumeModalOpen(false)}
                className="px-4 py-2 font-semibold text-xs rounded-xl"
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
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div data-theme-surface-level="2" className="bg-white border border-slate-200 max-w-md w-full my-auto sm:my-0 p-6 rounded-2xl space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <span>Request Order Cancellation</span>
              </h3>
              <button
                onClick={() => setIsCancelModalOpen(false)}
                data-theme-button="close"
                aria-label="Close cancellation dialog"
                className="p-1.5 rounded-lg"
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
                data-theme-button="cancel"
                onClick={() => setIsCancelModalOpen(false)}
                className="px-4 py-2 font-semibold text-xs rounded-xl"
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


      {/* Approved PI and revision history modal */}
      {isPiHistoryModalOpen && (() => {
        const revisions = order.piRevisions || [];
        const approvedRevision = revisions.find((revision) => revision.isCurrentApproved);
        const approvedFileUrl = approvedRevision?.piFileUrl || order.currentApprovedPi?.piFileUrl;
        const payment = approvedRevision?.paymentBreakdown || order.currentApprovedPi?.paymentBreakdown || (revisions.length ? null : order.piPaymentBreakdown);
        const mode = String(payment?.paymentMode || '').toLowerCase();
        const bankPercent = Number(payment?.bankPercent ?? (mode === 'bank' ? 100 : mode === 'cash' ? 0 : 50));
        const cashPercent = Number(payment?.cashPercent ?? (mode === 'cash' ? 100 : mode === 'bank' ? 0 : 100 - bankPercent));
        const paymentLabel = mode === 'split'
          ? `Cash / Bank Split · Cash ${cashPercent}% / Bank ${bankPercent}%`
          : mode ? `${mode.charAt(0).toUpperCase() + mode.slice(1)} · ${mode === 'cash' ? 100 : 0}%` : 'Not recorded';
        const money = (value: unknown) => `₹${(Number(value) || 0).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="approved-pi-history-title"
            onClick={() => setIsPiHistoryModalOpen(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-5"
          >
            <div data-theme-surface-level="2" onClick={(event) => event.stopPropagation()} className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-2xl">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <h2 id="approved-pi-history-title" className="text-sm font-black text-slate-900">Approved PI & Revision History</h2>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-600">{order.customerShopName || order.customerName} · {revisions.length} revisions</p>
                </div>
                <button type="button" onClick={() => setIsPiHistoryModalOpen(false)} aria-label="Close PI history" data-theme-button="close" className="rounded-lg p-1.5"><X className="h-5 w-5" /></button>
              </div>
              <div className="space-y-3 overflow-y-auto p-3 sm:p-4">
                {approvedRevision || order.currentApprovedPi ? (
                  <section className="rounded-xl border border-emerald-300 bg-emerald-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-black text-slate-900">Approved PI · Rev #{approvedRevision?.revisionNumber ?? order.currentApprovedPi?.revisionNumber ?? '—'}</h3>
                      <span className="rounded-full border border-emerald-300 bg-white px-2 py-1 text-[10px] font-bold text-emerald-800">Approved ✓</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                      <div className="col-span-2 rounded-lg border border-blue-200 bg-blue-50 p-2 font-bold text-slate-900">Payment mode: {paymentLabel}</div>
                      <div className="rounded-lg bg-white p-2 font-semibold text-slate-800">Cash · {cashPercent}%<strong className="mt-0.5 block">{money(payment?.cashAmount)}</strong></div>
                      <div className="rounded-lg bg-white p-2 font-semibold text-slate-800">Bank · {bankPercent}%<strong className="mt-0.5 block">{money(payment?.bankAmount)}</strong></div>
                      <div className="col-span-2 rounded-lg bg-white p-2 font-semibold text-slate-800">Total amount<strong className="mt-0.5 block text-sm">{money(payment?.totalAmount)}</strong></div>
                    </div>
                    {approvedFileUrl ? (
                      <button type="button" onClick={() => openDocumentViewer({url: approvedFileUrl, title: `Approved Proforma Invoice Rev #${approvedRevision?.revisionNumber ?? order.currentApprovedPi?.revisionNumber}`, orderId: order.id, customerName: order.customerShopName || order.customerName, shareMessage: formatPiSplitShareMessage(payment), documentType: 'PI'})} className="mt-2 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
                        <FileText className="h-4 w-4" /> View Approved PI <ExternalLink className="h-3 w-3" />
                      </button>
                    ) : <p className="mt-2 text-[11px] text-slate-600">Approved PI document is not available.</p>}
                  </section>
                ) : <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">No approved PI is available.</p>}
                <section className="rounded-xl border border-slate-200 bg-white p-3">
                  <h3 className="text-xs font-black text-slate-800">All PI revisions</h3>
                  <div className="mt-2 space-y-2">
                    {revisions.length ? revisions.map((revision) => (
                      <div key={revision.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900">Rev #{revision.revisionNumber}{revision.isCurrentApproved ? ' · Approved' : ''}</div>
                          <div className="mt-0.5 text-[10px] text-slate-600">{revision.isCurrentApproved ? 'Current approved PI' : revision.verified ? 'Verified historical revision' : 'Pending revision'}</div>
                        </div>
                        {revision.piFileUrl ? (
                          <button type="button" onClick={() => openDocumentViewer({url: revision.piFileUrl, title: `Proforma Invoice Rev #${revision.revisionNumber}`, orderId: order.id, customerName: order.customerShopName || order.customerName, shareMessage: formatPiSplitShareMessage(revision.paymentBreakdown), documentType: 'PI'})} className="shrink-0 rounded-md border border-blue-200 bg-white px-3 py-1.5 text-[11px] font-bold text-blue-700">View PI</button>
                        ) : <span className="shrink-0 text-[10px] text-slate-400">No document</span>}
                      </div>
                    )) : <p className="text-[11px] text-slate-500">No PI revisions are recorded.</p>}
                  </div>
                </section>
              </div>
              <div className="border-t border-slate-200 bg-slate-50 p-3 text-right">
                <button type="button" onClick={() => setIsPiHistoryModalOpen(false)} data-theme-button="cancel" className="rounded-lg px-4 py-2 text-xs font-bold">Close</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Toast Notification Banner for Tap-to-Copy */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] bg-slate-900/95 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 border border-slate-700">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Replace Dispatch Photos Modal */}
      <ReplaceDispatchPhotosModal
        stageCamera={memberRole === 'FACTORY_MANAGER' || String(memberRole) === 'FACTORY_HEAD'}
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
