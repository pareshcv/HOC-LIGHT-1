import { revisionBillingBlocked, pendingFinishedReceipt, unverifiedSurplus } from './orderQuantityRevision';
type OrderRecord = Record<string, any>;
import { isOrderCancelled, isOrderRejected } from './universalOrderItemUtils';
import { isDispatchSubmittedOrder, isMixedPartCompleted } from './mixedOrderWorkflow';
import { getBillingDisplayState } from './accountingBillingQueue';

export interface OrderStatusPresentation {
  /** Canonical value used by order-status filters and badges. */
  key: string;
  /** Customer-facing stage shown in the CRM list. */
  label: string;
  /** Tailwind classes for the stage badge. */
  className: string;
  blockerDetails?: OrderBlockingTaskDetail[];
}

export interface OrderBlockingTaskDetail {
  code: 'PI_APPROVAL_PENDING' | 'PI_REVISION_REQUIRED' | 'TASK_ROW_PENDING' | 'APPROVAL_PENDING' | 'MODIFICATION_REQUEST_PENDING' | 'STOCK_JV_PENDING' | 'STOCK_JV_REVIEW_REQUIRED' | 'BILLING_PENDING' | 'BILLING_REVIEW_REQUIRED' | 'FINISHED_STOCK_CHANGE_PENDING' | 'QTY_REVISION_PENDING' | 'FACTORY_ACCEPTANCE_PENDING' | 'PRODUCTION_PENDING' | 'QC_PENDING';
  label: string;
  ownerRole: 'SALES' | 'ACCOUNTING' | 'FACTORY' | 'PRODUCTION' | 'STOREKEEPER' | 'ADMIN';
  ownerLabel: string;
  actionHint: string;
  isLegacyDiagnostic?: boolean;
  partCode?: 'A' | 'B';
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
    const blockerDetails = getOrderBlockingTaskDetails(order);
    if (blockerDetails.length) {
      const primary = blockerDetails[0];
      const label = `RUNNING · ${primary.label.toUpperCase()} PENDING${blockerDetails.length > 1 ? ` +${blockerDetails.length - 1}` : ''}`;
      return { key: 'dispatched', label, className: STATUS_STYLES.billing_pending, blockerDetails };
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
/** Return safe, structured workflow blockers; deliberately excludes all financial values. */
const ALLOWED_DIAGNOSTIC_TASK_STATUSES = new Set([
  'PENDING', 'OPEN', 'REQUESTED', 'REVISION_REQUIRED', 'IN_PROGRESS',
  'PENDING_APPROVAL', 'APPROVAL_PENDING', 'ACTION_PENDING', 'REVIEW_PENDING',
  'BILLING_PENDING', 'STOCK_JV_PENDING', 'QC_PENDING', 'PRODUCTION_PENDING'
]);

export function getOrderBlockingTaskDetails(order: OrderRecord | any): OrderBlockingTaskDetail[] {
  if (!order) return [];
  const pending = (value: unknown) => {
    const code = String(value || '').trim().toUpperCase();
    return code.startsWith('PENDING') || code.endsWith('_PENDING') || code.includes('_IN_PROGRESS') ||
      /\bPENDING\b/.test(code) ||
      ['IN_PROGRESS', 'OPEN', 'REQUESTED', 'REVISION_REQUIRED'].includes(code);
  };
  const details: OrderBlockingTaskDetail[] = [];
  const division = String(order.factoryDivision || order.supplyType || order.orderType || order.orderSource || '').toUpperCase();
  const isMixed = division.includes('MIXED') || Boolean(order.mixedPartStatuses || order.mixedPartOrderIds);
  const isDirectSkd = !isMixed && /SKD|RAW_MATERIAL|DIRECT_SKD/.test(division);
  // Explicit manufacturing evidence only; unknown legacy divisions and finished-stock JV work
  // must not revive stale Production/QC statuses on completed SKD orders.
  const productionActive = isDirectSkd
    ? Boolean(order.productionWorkflowActive === true || Number(order.producedQty || 0) > 0)
    : Boolean(order.productionWorkflowActive === true || division.includes('PRODUCTION') || Number(order.producedQty || 0) > 0);
  const add = (code: OrderBlockingTaskDetail['code'], label: string, ownerRole: OrderBlockingTaskDetail['ownerRole'],
    ownerLabel: string, actionHint: string, partCode?: 'A' | 'B', isLegacyDiagnostic?: boolean) =>
    details.push({ code, label, ownerRole, ownerLabel, actionHint, ...(partCode ? { partCode } : {}),
      ...(isLegacyDiagnostic ? { isLegacyDiagnostic: true } : {}) });

  if (isOrderPiAwaitingApproval(order)) {
    const revisionRequired = String(order.piStatus || '').toUpperCase() === 'PI_REVISION_REQUIRED';
    add(revisionRequired ? 'PI_REVISION_REQUIRED' : 'PI_APPROVAL_PENDING',
      revisionRequired ? 'PI Revision' : 'PI Approval', revisionRequired ? 'ACCOUNTING' : 'SALES', revisionRequired ? 'Accounting' : 'Sales',
      revisionRequired ? 'Issue a new PI revision for Sales to review.' : 'Review and approve the latest PI revision.');
  }
  const taskRows = [order.tasks, order.pendingTasks, order.workflowTasks].filter(Array.isArray).flat() as any[];
  for (const task of taskRows) {
    const status = typeof task === 'string' ? task : task?.status || task?.state;
    if (pending(status)) {
      const normalizedStatus = String(status || '').trim().toUpperCase();
      const safeStatus = ALLOWED_DIAGNOSTIC_TASK_STATUSES.has(normalizedStatus) ? normalizedStatus : 'LEGACY_PENDING';
      add('TASK_ROW_PENDING', 'Legacy Task', 'ADMIN', 'Admin',
        `Needs Admin review — no automatic clear action (${safeStatus}).`, undefined, true);
    }
  }
  if (pending(order.approvalPendingStatus) || pending(order.pendingApproval?.status))
    add('APPROVAL_PENDING', 'Approval', 'ADMIN', 'Admin', 'Review and decide the pending approval request.');
  if (Array.isArray(order.modificationRequests) && order.modificationRequests.some((request: any) => pending(request?.status)))
    add('MODIFICATION_REQUEST_PENDING', 'Modification Request', 'ADMIN', 'Admin', 'Review and decide the pending modification request.');
  const billingStatus = order.accountingQueue?.billingStatus ?? order.billingStatus;
  const billingDisplayState = getBillingDisplayState({ ...order, billingStatus });
  if (billingDisplayState !== 'BILLING_COMPLETED' &&
      (pending(billingStatus) || billingDisplayState === 'BILLING_PENDING' || billingDisplayState === 'BILLING_IN_PROGRESS'))
    add('BILLING_PENDING', 'Billing', 'ACCOUNTING', 'Accounting', 'Complete and reconcile the final invoice.');
  if (order.billingReviewRequired) add('BILLING_REVIEW_REQUIRED', 'Billing Review', 'ACCOUNTING', 'Accounting', 'Review the billing reconciliation.');
  if (isMixed) {
    if (pending(order.mixedParentStockJournalStatus) || pending(order.stockJournalStatus))
      add('STOCK_JV_PENDING', 'Stock JV', 'ACCOUNTING', 'Accounting', 'Post the pending stock journal for the Production part.', 'B');
  } else if (pending(order.stockJournalStatus)) {
    add('STOCK_JV_PENDING', 'Stock JV', 'ACCOUNTING', 'Accounting', 'Post the pending stock journal.');
  }
  if (order.stockJournalReviewRequired) add('STOCK_JV_REVIEW_REQUIRED', 'Stock JV Review', 'ACCOUNTING', 'Accounting', 'Review the stock journal.');
  if (String(order.finishedStockChangeRequest?.status || '').toUpperCase() === 'PENDING')
    add('FINISHED_STOCK_CHANGE_PENDING', 'Finished Stock Change', 'ACCOUNTING', 'Accounting', 'Post the pending finished-stock change JV.');
  if (revisionBillingBlocked(order.quantityRevision)) {
    const revision = order.quantityRevision || {};
    const pendingJournalCorrection = Array.isArray(revision.journalCorrections) &&
      revision.journalCorrections.some((correction: any) => !correction?.postedAt);
    const hasPendingFinishedReceipt = Array.isArray(revision.lines) &&
      revision.lines.some((line: any) => pendingFinishedReceipt(line) > 0);
    const hasUnverifiedSurplus = Array.isArray(revision.lines) &&
      revision.lines.some((line: any) => unverifiedSurplus(line) > 0);
    const activeBatch = Array.isArray(revision.batches)
      ? [...revision.batches].reverse().find((batch: any) => String(batch?.step || '').toUpperCase() !== 'DONE')
      : undefined;
    const revisionStep = String(revision.activeStep || revision.currentStep || activeBatch?.step || '').trim().toUpperCase();
    let ownerRole: OrderBlockingTaskDetail['ownerRole'] = 'ADMIN';
    let ownerLabel = 'Admin';
    let actionHint = 'Admin review is required to identify the responsible quantity-revision step.';
    if (revision.manualReview || revision.legacyRequestReview) {
      actionHint = 'Admin must review and resolve the legacy or manual quantity-revision hold.';
    } else if (pendingJournalCorrection || (revision.surplusConfirmed && hasPendingFinishedReceipt)) {
      ownerRole = 'ACCOUNTING'; ownerLabel = 'Accounting';
      actionHint = pendingJournalCorrection
        ? 'Post the outstanding quantity-revision journal correction.'
        : 'Post the verified finished-stock receipt for the quantity revision.';
    } else if (revision.returnProposal) {
      ownerRole = 'STOREKEEPER'; ownerLabel = 'Storekeeper';
      actionHint = 'Verify the proposed material return for this quantity revision.';
    } else if (hasPendingFinishedReceipt && !revision.surplusConfirmed && !hasUnverifiedSurplus) {
      ownerRole = 'PRODUCTION'; ownerLabel = 'Production';
      actionHint = 'Verify the produced surplus before Accounting posts the finished-stock receipt.';
    } else if (revisionStep === 'PRODUCTION' || revisionStep === 'QC' ||
      (revisionStep === 'PACKING' && !revision.skd) ||
      (order.mixedPartCode === 'B' && !revisionStep) ||
      (revision.skd === false && !revisionStep)) {
      ownerRole = 'PRODUCTION'; ownerLabel = 'Production';
      actionHint = `Complete the ${revisionStep || (order.mixedPartCode === 'B' ? 'Part B' : 'Production')} quantity-revision step.`;
    } else if (revisionStep === 'ISSUE' || revisionStep === 'RETURN' || revisionStep === 'DISPATCH' ||
      (revisionStep === 'PACKING' && revision.skd) || revision.skd === true || order.mixedPartCode === 'A') {
      ownerRole = 'STOREKEEPER'; ownerLabel = 'Storekeeper';
      actionHint = `Complete the ${revisionStep || 'SKD / Part A'} material quantity-revision step.`;
    } else if (revisionStep) {
      actionHint = 'Admin review is required to identify the responsible step in this mixed or legacy quantity revision.';
    }
    add('QTY_REVISION_PENDING', 'Qty Revision', ownerRole, ownerLabel, actionHint);
  }
  if (pending(order.factoryAcceptanceStatus))
    add('FACTORY_ACCEPTANCE_PENDING', 'Factory Acceptance', 'FACTORY', 'Factory Head', 'Review factory acceptance.');
  if (isMixed) {
    const partB = order.mixedPartStatuses?.B;
    if (partB) {
      // A completed Part B is authoritative over stale master/child PENDING flags.
      // Fall back to the parent only when the projected Part B has no own state.
      const partBCompleted = isMixedPartCompleted(partB, 'B');
      if (!partBCompleted) {
        const ownProductionState = partB.productionStatus ?? partB.status;
        const ownQcState = partB.qcStatus;
        const productionState = ownProductionState != null && String(ownProductionState).trim()
          ? ownProductionState : order.productionStatus;
        const qcState = ownQcState != null && String(ownQcState).trim()
          ? ownQcState : order.qcStatus;
        if (pending(productionState))
          add('PRODUCTION_PENDING', 'Production', 'PRODUCTION', 'Production', 'Complete the Production part workflow.', 'B');
        if (pending(qcState))
          add('QC_PENDING', 'QC', 'PRODUCTION', 'Production', 'Complete quality inspection for the Production part.', 'B');
      }
    } else {
      // Legacy partial mixed records may not have a Part B projection yet.
      if (pending(order.productionStatus))
        add('PRODUCTION_PENDING', 'Production', 'PRODUCTION', 'Production', 'Complete the Production part workflow.', 'B');
      if (pending(order.qcStatus))
        add('QC_PENDING', 'QC', 'PRODUCTION', 'Production', 'Complete quality inspection for the Production part.', 'B');
    }
  } else if (productionActive) {
    if (pending(order.productionStatus)) add('PRODUCTION_PENDING', 'Production', 'PRODUCTION', 'Production', 'Complete the production workflow.');
    if (pending(order.qcStatus)) add('QC_PENDING', 'QC', 'PRODUCTION', 'Production', 'Complete quality inspection.');
  }
  return details;
}

export function hasBlockingOrderTasks(order: OrderRecord | any): boolean {
  return getOrderBlockingTaskDetails(order).length > 0;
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

