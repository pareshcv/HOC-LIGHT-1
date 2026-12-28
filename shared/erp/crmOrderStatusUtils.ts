import { revisionBillingBlocked } from './orderQuantityRevision';
type OrderRecord = Record<string, any>;
import { isOrderCancelled, isOrderRejected } from './universalOrderItemUtils';
import { isDispatchSubmittedOrder } from './mixedOrderWorkflow';
import { getBillingDisplayState } from './accountingBillingQueue';

export interface OrderStatusPresentation {
  /** Canonical value used by order-status filters and badges. */
  key: string;
  /** Customer-facing stage shown in the CRM list. */
  label: string;
  /** Tailwind classes for the stage badge. */
  className: string;
}

export interface OrderStatusDistributionItem {
  name: string;
  value: number;
  color: string;
  statusKey: string;
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-blue-100 text-blue-800',
  new_order: 'bg-sky-100 text-sky-800',
  material_skd: 'bg-amber-100 text-amber-800',
  material_requested: 'bg-orange-100 text-orange-800',
  material_issued: 'bg-cyan-100 text-cyan-800',
  in_production: 'bg-purple-100 text-purple-800',
  qc: 'bg-pink-100 text-pink-800',
  packing: 'bg-emerald-100 text-emerald-800',
  packed: 'bg-emerald-100 text-emerald-800',
  parcel_packed: 'bg-emerald-100 text-emerald-800',
  billing_pending: 'bg-amber-100 text-amber-800',
  billing_completed: 'bg-emerald-100 text-emerald-800',
  dispatched: 'bg-indigo-100 text-indigo-800',
  completed: 'bg-emerald-100 text-emerald-800',
  cancelled: 'cancelled-status-badge',
  HOLD: 'bg-rose-100 text-rose-800'
};

/**
 * Resolve the CRM list/filter status from the active factory stage first.
 * orderStatus remains the commercial lifecycle field and often stays "pending"
 * while an order moves through its factory pipeline.
 */
export function getOrderStatusPresentation(order: OrderRecord): OrderStatusPresentation {
  const orderStatus = String(order.orderStatus || '').toLowerCase();
  const factoryStage = String(order.factoryStage || '').toLowerCase();

  if (isOrderCancelled(order)) {
    return { key: 'cancelled', label: 'CANCELLED', className: STATUS_STYLES.cancelled };
  }

  if (order.isHold || order.holdStatus === 'ON_HOLD' || orderStatus === 'hold') {
    return { key: 'HOLD', label: 'ON HOLD', className: STATUS_STYLES.HOLD };
  }

  if (orderStatus === 'completed' || factoryStage === 'completed') {
    if (isOrderPiAwaitingApproval(order) || hasBlockingOrderTasks(order)) {
      return { key: 'dispatched', label: isOrderPiAwaitingApproval(order) ? 'RUNNING · PI APPROVAL PENDING' : 'RUNNING · TASK PENDING', className: STATUS_STYLES.billing_pending };
    }
    return { key: 'completed', label: 'COMPLETED', className: STATUS_STYLES.completed };
  }

  if ((order as any).dispatchSubmittedAt || (order as any).dispatchCompletedAt) {
    const accountingPending: string[] = [];
    if (order.piRequired && !['PI_APPROVED', 'PI_NOT_REQUIRED'].includes(String(order.piStatus || '').toUpperCase())) accountingPending.push('PI');
    if (String(order.stockJournalStatus || '').toUpperCase() === 'PENDING') accountingPending.push('STOCK JV');
    if (getBillingDisplayState(order) !== 'BILLING_COMPLETED') accountingPending.push('BILLING');
    return {
      key: 'dispatched',
      label: accountingPending.length ? `DISPATCHED · ${accountingPending.join(' / ')} PENDING` : 'DISPATCHED · ACCOUNTING CLEAR',
      className: accountingPending.length ? STATUS_STYLES.billing_pending : STATUS_STYLES.dispatched
    };
  }

  if (orderStatus === 'dispatched' || factoryStage === 'dispatch') {
    return { key: 'dispatched', label: 'DISPATCHED', className: STATUS_STYLES.dispatched };
  }

  if (factoryStage === 'billing') {
    const billingComplete = getBillingDisplayState(order) === 'BILLING_COMPLETED';
    const key = billingComplete ? 'BILLING_COMPLETED' : 'BILLING_PENDING';
    return {
      key,
      label: billingComplete ? 'BILLING CLEARED' : 'BILLING PENDING',
      className: STATUS_STYLES[billingComplete ? 'billing_completed' : 'billing_pending']
    };
  }

  const stageLabels: Record<string, { key: string; label: string }> = {
    new_order: { key: 'new_order', label: 'NEW ORDER' },
    order_confirmed: { key: 'confirmed', label: 'CONFIRMED' },
    material_skd: { key: 'material_skd', label: 'MATERIAL / SKD' },
    material_requested: { key: 'material_requested', label: 'MATERIAL REQUESTED' },
    in_production: { key: 'in_production', label: 'IN PRODUCTION' },
    qc: { key: 'qc', label: 'QC INSPECTION' },
    qc_inspection: { key: 'qc', label: 'QC INSPECTION' },
    packing: { key: 'packing', label: 'PACKING' },
    packed: { key: 'packing', label: 'PACKED' },
    parcel_packed: { key: 'packing', label: 'PACKED' },
    dispatch: { key: 'dispatched', label: 'DISPATCHED' },
    completed: { key: 'completed', label: 'COMPLETED' }
  };

  if (factoryStage === 'material_issued') {
    const partial = order.materialStatus === 'PARTIAL_ISSUED' || order.materialStatus === 'PARTIALLY_ISSUED';
    return {
      key: 'material_issued',
      label: partial ? 'MATERIAL ISSUED · PARTIAL' : 'MATERIAL ISSUED',
      className: STATUS_STYLES.material_issued
    };
  }

  const stage = stageLabels[factoryStage];
  if (stage) {
    return {
      ...stage,
      className: STATUS_STYLES[stage.key] || STATUS_STYLES.pending
    };
  }

  const fallback = orderStatus || 'pending';
  const labels: Record<string, string> = {
    pending: 'PENDING',
    confirmed: 'CONFIRMED',
    dispatched: 'DISPATCHED',
    completed: 'COMPLETED',
    cancelled: 'CANCELLED',
    hold: 'ON HOLD'
  };

  return {
    key: fallback === 'hold' ? 'HOLD' : fallback,
    label: labels[fallback] || fallback.replace(/_/g, ' ').toUpperCase(),
    className: STATUS_STYLES[fallback === 'hold' ? 'HOLD' : fallback] || STATUS_STYLES.pending
  };
}

/** Running orders pipeline status distribution with distinct non-repeating colors */
export function getOrderStatusDistribution(orders: OrderRecord[]): OrderStatusDistributionItem[] {
  const stageMap: Record<string, { label: string; count: number; color: string }> = {
    new_order: { label: 'New Order', count: 0, color: '#3b82f6' },
    order_confirmed: { label: 'Confirmed', count: 0, color: '#6366f1' },
    material_skd: { label: 'Material SKD', count: 0, color: '#0ea5e9' },
    material_requested: { label: 'Material Requested', count: 0, color: '#f59e0b' },
    material_issued: { label: 'Material Issued', count: 0, color: '#06b6d4' },
    in_production: { label: 'In Production', count: 0, color: '#8b5cf6' },
    qc: { label: 'QC Inspection', count: 0, color: '#ec4899' },
    packing: { label: 'Packing', count: 0, color: '#10b981' },
    billing_pending: { label: 'Billing Pending', count: 0, color: '#d97706' },
    billing_completed: { label: 'Billing Completed', count: 0, color: '#059669' },
    dispatch: { label: 'Dispatch', count: 0, color: '#14b8a6' },
    HOLD: { label: 'On Hold', count: 0, color: '#f43f5e' }
  };

  orders.forEach(order => {
    // Exclude terminal completed, cancelled, or rejected orders
    if (classifyFactoryOrderTab(order) !== 'running') return;

    if (order.isHold || order.orderStatus === 'HOLD' || order.holdStatus === 'ON_HOLD') {
      stageMap.HOLD.count += 1;
      return;
    }

    const stage = order.factoryStage || order.orderStatus || 'new_order';
    if (stage === 'qc' || stage === 'qc_inspection') {
      stageMap.qc.count += 1;
    } else if (stage === 'packing' || stage === 'packed' || stage === 'parcel_packed') {
      stageMap.packing.count += 1;
    } else if (stage === 'dispatch' || stage === 'dispatched') {
      stageMap.dispatch.count += 1;
    } else if (stage === 'billing' || getBillingDisplayState(order) === 'BILLING_PENDING' || getBillingDisplayState(order) === 'BILLING_IN_PROGRESS') {
      if (getBillingDisplayState(order) === 'BILLING_COMPLETED') stageMap.billing_completed.count += 1;
      else stageMap.billing_pending.count += 1;
    } else if (stageMap[stage]) {
      stageMap[stage].count += 1;
    } else {
      stageMap.new_order.count += 1;
    }
  });

  return Object.entries(stageMap)
    .filter(([, item]) => item.count > 0)
    .map(([statusKey, item]) => ({
      name: item.label,
      value: item.count,
      color: item.color,
      statusKey
    }));
}

/** @deprecated Use getOrderStatusPresentation from all order views. */
export const getCrmOrderStatusPresentation = getOrderStatusPresentation;

export type FactoryOrderTabType = 'running' | 'completed' | 'cancelled_rejected';

/** Generated order PI must be approved before an otherwise completed order can leave Running. */
export function isOrderPiAwaitingApproval(order: OrderRecord | any): boolean {
  if (!order) return false;
  const status = String(order.piStatus || '').trim().toUpperCase();
  if (status === 'PI_NOT_REQUIRED') return false;

  const revisions = Array.isArray(order.piRevisions) ? order.piRevisions : [];
  const hasPiRecord = Boolean(order.piRequired || order.piFileUrl || order.currentApprovedPi ||
    order.hasPiRevisions || Number(order.piRevisionCount) > 0 || revisions.length);
  if (!hasPiRecord) return false;

  // The latest issued revision is authoritative. A stale top-level PI_APPROVED
  // flag must never approve a newer revision that has not been verified.
  const latestRevision = revisions.length ? revisions[revisions.length - 1] : undefined;
  if (latestRevision) {
    return !Boolean(latestRevision.verified && latestRevision.verifiedAt && latestRevision.isCurrentApproved);
  }

  if (status === 'PI_APPROVED') return false;
  return ['PI_CREATED', 'PI_VERIFICATION_PENDING', 'GENERATED', 'ISSUED', 'UPLOADED',
    'VERIFICATION_PENDING', 'PI_REVISION_REQUIRED', 'PI_REJECTED'].includes(status);
}

/** Known unresolved order-level work that must keep an otherwise completed order Running. */
export function hasBlockingOrderTasks(order: OrderRecord | any): boolean {
  if (!order) return false;
  const pending = (value: unknown) => {
    const code = String(value || '').trim().toUpperCase();
    return code.startsWith('PENDING') || code.endsWith('_PENDING') || code.includes('_IN_PROGRESS') ||
      ['IN_PROGRESS', 'OPEN', 'REQUESTED', 'REVISION_REQUIRED'].includes(code);
  };
  const taskRows = [order.tasks, order.pendingTasks, order.workflowTasks]
    .filter(Array.isArray).flat() as any[];
  const hasPendingTaskRow = taskRows.some(task => pending(typeof task === 'string' ? task : task?.status || task?.state));
  const hasPendingApproval = pending(order.approvalPendingStatus) ||
    pending(order.pendingApproval?.status) ||
    (Array.isArray(order.modificationRequests) && order.modificationRequests.some((request: any) => pending(request?.status)));
  const billingStatus = order.accountingQueue?.billingStatus ?? order.billingStatus;
  const billingDisplayState = getBillingDisplayState({ ...order, billingStatus });
  const hasPendingBilling = billingDisplayState !== 'BILLING_COMPLETED' &&
    (pending(billingStatus) || billingDisplayState === 'BILLING_PENDING' || billingDisplayState === 'BILLING_IN_PROGRESS');
  const hasPendingAccounting = pending(order.stockJournalStatus) || hasPendingBilling ||
    Boolean(order.billingReviewRequired || order.stockJournalReviewRequired);
  const hasPendingOperational = pending(order.factoryAcceptanceStatus) ||
    pending(order.productionStatus) || pending(order.qcStatus) ||
    String(order.finishedStockChangeRequest?.status || '').toUpperCase() === 'PENDING';
  return hasPendingTaskRow || hasPendingApproval || hasPendingAccounting || hasPendingOperational ||
    revisionBillingBlocked(order.quantityRevision);
}

export function classifyFactoryOrderTab(ord: OrderRecord | any): FactoryOrderTabType {
  if (!ord) return 'running';
  const cancelled = isOrderCancelled(ord);
  const statusStr = String(ord.orderStatus || ord.status || '').toLowerCase();
  const fullyRejected = isOrderRejected(ord);
  if (cancelled || fullyRejected) {
    return 'cancelled_rejected';
  }
  if (hasBlockingOrderTasks(ord) || ord.quantityRevisionParts?.length || isOrderPiAwaitingApproval(ord)) return 'running';
  const completed = Boolean(ord.factoryStage === 'completed' || statusStr === 'completed');
  if (completed) {
    return 'completed';
  }
  if (isDispatchSubmittedOrder(ord)) return 'completed';
  return 'running';
}

