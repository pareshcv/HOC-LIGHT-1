import { isAccountingBillingCompletedOrder } from './accountingBillingQueue';
import { projectMixedItemSpecifications } from './mixedOrderEdits';
import { revisionBillingBlocked, isQuantityRevisionBillable } from './orderQuantityRevision';

export type MixedOrderRecord = Record<string, any> & {
  id?: string;
  mixedParentOrderId?: string;
  mixedPartCode?: 'A' | 'B';
  quantityRevisionParts?: any[];
  mixedPartOrderIds?: { A?: string; B?: string };
  mixedPackingReady?: boolean;
  mixedPartStatus?: string;
  mixedPartBilling?: { A?: boolean; B?: boolean };
  mixedPartStatuses?: Partial<Record<'A' | 'B', {
    factoryDivision?: string; factoryStage?: string; orderStatus?: string; status?: string;
    productionStatus?: string; qcStatus?: string; completedAt?: string; deliveredAt?: string;
    dispatchSubmittedAt?: string; dispatchCompletedAt?: string; isCompleted?: boolean;
    isDelivered?: boolean; isDispatched?: boolean; responsibleMemberName?: string;
  }>>;
  mixedBillingReady?: boolean;
  mixedBillingGateMessage?: string;
  mixedBothPacked?: boolean;
  mixedCounterpartPackingReady?: boolean;
  mixedCounterpartReadyForPacking?: boolean;
  mixedParentBillingReady?: boolean;
  mixedParentBillingStatus?: string;
  mixedParentStockJournalStatus?: string;
  readyStockQty?: number;
  producedQty?: number;
  totalDeliverableQty?: number;
  factoryDivision?: string;
  factoryAcceptanceStatus?: string;
  factoryStage?: string;
  productionStatus?: string;
  qcStatus?: string;
  billingStatus?: string;
  stockJournalStatus?: string;
  stockJournalQuantity?: number;
  materialIssuedQty?: number;
  materialStatus?: string;
  piRequired?: boolean;
  piStatus?: string;
  orderStatus?: string;
  invoiceNumber?: string;
};

const normalized = (value: unknown) => String(value || '').trim().toUpperCase();
const stage = (order: MixedOrderRecord | undefined) => String(order?.factoryStage || '').trim().toLowerCase();

/**
 * Part completion is derived from the operational terminal state, not stale
 * productionStatus/qcStatus flags. Part A may be complete at shared dispatch;
 * Part B must reach completed/delivered because it owns Production and QC.
 */
export function isMixedPartCompleted(part: MixedOrderRecord | null | undefined, partCode?: 'A' | 'B'): boolean {
  if (!part) return false;
  const stageValue = normalized(part.factoryStage);
  const orderValue = normalized(part.orderStatus);
  const statusValue = normalized(part.status);
  const qcValue = normalized(part.qcStatus);
  if (part.isHold === true || normalized(part.holdStatus) === 'ON_HOLD' ||
      (partCode === 'B' && ['REJECTED', 'FAILED', 'MISMATCH'].includes(qcValue))) return false;
  if (stageValue === 'COMPLETED' || orderValue === 'COMPLETED' || statusValue === 'COMPLETED' ||
      part.isCompleted === true || part.isDelivered === true || Boolean(part.completedAt || part.deliveredAt)) return true;
  return partCode === 'A' && (
    ['DISPATCHED', 'DELIVERED'].includes(stageValue) ||
    ['DISPATCHED', 'DELIVERED'].includes(orderValue) ||
    part.isDispatched === true || Boolean(part.dispatchSubmittedAt || part.dispatchCompletedAt)
  );
}

export const isMixedLinePart = (order: MixedOrderRecord | null | undefined): boolean =>
  Boolean(getMixedLinePartCode(order));

export const getMixedLinePartCode = (order: MixedOrderRecord | null | undefined): 'A' | 'B' | undefined => {
  const explicit = String(order?.mixedPartCode || '').trim().toUpperCase();
  if (explicit === 'A' || explicit === 'B') return explicit;
  const match = String(order?.id || '').match(/__PART_([AB])$/i);
  return match ? match[1].toUpperCase() as 'A' | 'B' : undefined;
};

export const getMixedLineParentId = (order: MixedOrderRecord | null | undefined): string | undefined => {
  const explicit = String(order?.mixedParentOrderId || '').trim();
  if (explicit) return explicit;
  const match = String(order?.id || '').match(/^(.*)__PART_[AB]$/i);
  return match?.[1] || undefined;
};

export const isMixedLineParent = (order: MixedOrderRecord | null | undefined): boolean =>
  Boolean(order?.mixedPartOrderIds?.A && order?.mixedPartOrderIds?.B) ||
  String(order?.factoryDivision || '').trim().toUpperCase() === 'MIXED';

/** Operational views include the relevant split task instead of the mixed master. */
export function isMixedPipelineScopeOrder(order: MixedOrderRecord, scope: 'store' | 'production'): boolean {
  if (!getMixedLinePartCode(order) && isMixedLineParent(order)) return false;
  const production = normalized(order.factoryDivision) === 'PRODUCTION_LINE' || normalized(order.orderSource) === 'PRODUCTION';
  if (scope === 'production') return production;
  const currentStage = stage(order);
  return normalized(order.factoryDivision) === 'RAW_MATERIAL' || normalized(order.orderSource) === 'DIRECT_SKD' ||
    (production && (['material_requested', 'material_issued'].includes(currentStage) ||
      ['REQUESTED', 'PARTIAL_ISSUED', 'FULL_ISSUED'].includes(normalized(order.materialStatus)) ||
      Boolean(order.materialAcceptedByFactory || order.storeCompleted)));
}

/** A dispatched order is operationally archived while accounting may remain open. */
export const isDispatchSubmittedOrder = (order: MixedOrderRecord | null | undefined): boolean =>
  Boolean(order?.dispatchCompletedAt || order?.dispatchSubmittedAt);

/** Terminal cancellation is inherited by every operational part. */
export const isMixedOrderCancelled = (order: MixedOrderRecord | undefined): boolean => {
  if (!order) return false;
  const terminal = (value: unknown) => ['cancelled', 'canceled', 'cancel', 'cancelled_order', 'canceled_order']
    .includes(String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_'));
  return terminal(order.orderStatus) || terminal(order.factoryStage) ||
    ['APPROVED', 'CANCELLED', 'CANCELED'].includes(normalized(order.cancellationStatus)) ||
    Boolean(order.isCancelled || order.cancelled || order.canceled);
};

export const isReadyForMixedPacking = (order: MixedOrderRecord | undefined): boolean =>
  Boolean(order && !isMixedOrderCancelled(order) && (order.mixedPackingReady || order.mixedPartStatus === 'MERGED' ||
    isDispatchSubmittedOrder(order) || ['packing', 'packed', 'parcel_packed', 'dispatch', 'delivery_dispatch', 'dispatched', 'completed'].includes(stage(order)) ||
    ['DISPATCHED', 'COMPLETED'].includes(normalized(order.orderStatus))));

export const isMixedPartPacked = (order: MixedOrderRecord | undefined): boolean =>
  Boolean(order && !isMixedOrderCancelled(order) && (order.mixedPackingReady ||
    order.mixedPartStatus === 'MERGED' || isDispatchSubmittedOrder(order) ||
    ['dispatch', 'delivery_dispatch', 'dispatched', 'completed'].includes(stage(order)) ||
    ['DISPATCHED', 'COMPLETED'].includes(normalized(order.orderStatus))));

export const getMixedBillingReadiness = (partA?: MixedOrderRecord, partB?: MixedOrderRecord) => {
  const A = isMixedPartPacked(partA) && !revisionBillingBlocked(partA?.quantityRevision) && isQuantityRevisionBillable(partA);
  const B = isMixedPartPacked(partB) && !revisionBillingBlocked(partB?.quantityRevision) && isQuantityRevisionBillable(partB);
  return { A, B, ready: A && B, message: A && B
    ? 'Part A and Part B are ready. Create one final invoice for the complete order.'
    : `Part ${A ? 'B' : B ? 'A' : 'A and B'} is still required before final billing.` };
};

/** Apply the same terminal state to a split task without changing its ledger. */
export function cancelMixedPart(part: MixedOrderRecord, parent: MixedOrderRecord): void {
  if (!isMixedOrderCancelled(part)) part.cancelledFromStage = part.factoryStage;
  part.orderStatus = 'cancelled';
  part.factoryStage = 'cancelled';
  part.cancellationStatus = 'APPROVED';
  part.isCancelled = true;
  part.cancellationReason = parent.cancellationReason;
  part.cancelledAt = parent.cancelledAt;
  part.approvalPendingStatus = 'NONE';
  part.pendingApproval = undefined;
}

/**
 * Derive the read model shared by the master order and its two operational
 * tasks. This is intentionally a projection: callers should persist changes
 * only through the workflow mutation that caused them.
 */
export function projectMixedOrderWorkflow<T extends MixedOrderRecord>(orders: T[]): T[] {
  const byId = new Map(orders.map(order => [String(order.id || ''), order]));
  const byMasterId = new Map(orders.filter(order => order.masterOrderId && !getMixedLineParentId(order)).map(order => [String(order.masterOrderId), order]));
  const byParent = new Map<string, Partial<Record<'A' | 'B', T>>>();
  for (const part of orders) {
    const partCode = getMixedLinePartCode(part);
    const parentId = getMixedLineParentId(part);
    if (!partCode || !parentId) continue;
    part.mixedPartCode = partCode;
    part.mixedParentOrderId = parentId;
    // Legacy child rows may retain the master's MIXED division or source.
    // The part code identifies the operational queue for each linked task.
    part.factoryDivision = partCode === 'A' ? 'RAW_MATERIAL' : 'PRODUCTION_LINE';
    (part as MixedOrderRecord).orderSource = partCode === 'A' ? 'DIRECT_SKD' : 'PRODUCTION';
    if (!part.factoryStage || part.factoryStage === 'mixed_line') {
      part.factoryStage = partCode === 'A' ? 'material_skd' : 'order_confirmed';
    }
    const parent = byId.get(parentId) || byMasterId.get(parentId);
    if (!parent) continue;
    if (isMixedOrderCancelled(parent)) cancelMixedPart(part, parent);
    parent.factoryDivision = 'MIXED';
    parent.mixedPartOrderIds = {
      ...(parent.mixedPartOrderIds || {}),
      [partCode]: String(part.id || '')
    };
    const parts = byParent.get(String(parent.id || parentId)) || {};
    parts[partCode] = part;
    byParent.set(String(parent.id || parentId), parts);
  }
  for (const parent of orders) {
    const linkedParts = byParent.get(String(parent.id || ''));
    if (linkedParts?.A && linkedParts?.B) {
      parent.factoryDivision = 'MIXED';
      parent.mixedPartOrderIds = {
        ...(parent.mixedPartOrderIds || {}),
        A: String(linkedParts.A.id || ''),
        B: String(linkedParts.B.id || '')
      };
    }
    if (!isMixedLineParent(parent)) continue;
    const partA = byId.get(String(parent.mixedPartOrderIds?.A || '')) || linkedParts?.A;
    const partB = byId.get(String(parent.mixedPartOrderIds?.B || '')) || linkedParts?.B;
    if (!partA || !partB) continue;

    parent.quantityRevisionParts = [partA, partB]
      .filter(part => revisionBillingBlocked(part.quantityRevision))
      .map(part => ({ id: part.id, version: part.version, factoryDivision: part.factoryDivision,
        orderSource: part.orderSource, mixedPartCode: part.mixedPartCode, quantityRevision: part.quantityRevision }));
    projectMixedItemSpecifications(parent, [partA, partB]);

    // The parent is the single accounting/billing record, so project the
    // operational facts back onto its original item lines. A and B retain
    // their own material/ready-stock quantities and are matched by the stable
    // source item ID created when the split was made.
    const operationalFacts = new Map<string, { part: 'A' | 'B'; item: any }>();
    for (const [partCode, part] of [['A', partA], ['B', partB]] as const) {
      for (const item of Array.isArray(part.items) ? part.items : []) {
        const sourceId = String(item.mixedSourceItemId || '');
        if (sourceId) operationalFacts.set(sourceId, { part: partCode, item });
      }
    }
    for (const item of Array.isArray(parent.items) ? parent.items : []) {
      const facts = operationalFacts.get(String(item.id || ''));
      if (!facts) continue;
      const rejected = Boolean(item.isRejected || item.rejected || item.status === 'rejected' ||
        facts.item.isRejected || facts.item.rejected || facts.item.status === 'rejected');
      const ready = facts.part === 'B' && !rejected ? Math.max(0, Number(facts.item.readyStockQty) || 0) : 0;
      const issued = rejected ? 0 : Math.max(0, Number(facts.item.issuedQuantity ?? facts.item.actualIssuedQty ?? facts.item.producedQuantity) || 0);
      item.readyStockQty = ready;
      item.issuedQuantity = issued;
      item.actualIssuedQty = issued;
      item.producedQuantity = Number(facts.item.producedQuantity ?? issued);
      if (facts.item.customerAllocatedQuantity != null) item.customerAllocatedQuantity = facts.item.customerAllocatedQuantity;
      item.mixedPartCode = facts.part;
    }
    const activeParentItems = (parent.items || []).filter((item: any) => !(item.isRejected || item.rejected || item.status === 'rejected'));
    parent.readyStockQty = activeParentItems.reduce((sum: number, item: any) => sum + (Number(item.readyStockQty) || 0), 0);
    parent.materialIssuedQty = activeParentItems.reduce((sum: number, item: any) => sum + (Number(item.issuedQuantity) || 0), 0);
    parent.producedQty = parent.materialIssuedQty;
    parent.totalDeliverableQty = activeParentItems.reduce((sum: number, item: any) => {
      const ready = Number(item.readyStockQty) || 0;
      const issued = Number(item.issuedQuantity) || 0;
      const physical = item.mixedPartCode === 'A' ? issued : ready + issued;
      return sum + (item.customerAllocatedQuantity == null ? physical : Math.min(physical, Number(item.customerAllocatedQuantity) || 0));
    }, 0);

    parent.mixedPartStatuses = {
      A: {
        factoryDivision: partA.factoryDivision, factoryStage: partA.factoryStage,
        orderStatus: partA.orderStatus, status: partA.status, completedAt: partA.completedAt,
        deliveredAt: partA.deliveredAt, dispatchSubmittedAt: partA.dispatchSubmittedAt,
        dispatchCompletedAt: partA.dispatchCompletedAt, isCompleted: partA.isCompleted,
        isDelivered: partA.isDelivered, isDispatched: partA.isDispatched,
        responsibleMemberName: partA.responsibleMemberName
      },
      B: {
        factoryDivision: partB.factoryDivision, factoryStage: partB.factoryStage,
        orderStatus: partB.orderStatus, status: partB.status,
        productionStatus: partB.productionStatus, qcStatus: partB.qcStatus,
        completedAt: partB.completedAt, deliveredAt: partB.deliveredAt,
        isCompleted: partB.isCompleted, isDelivered: partB.isDelivered,
        responsibleMemberName: partB.responsibleMemberName
      }
    };
    const partBCompleted = isMixedPartCompleted(partB, 'B');
    // Normalize stale child/master flags in the read projection only. The
    // persisted order and historical production data are never rewritten here.
    if (partBCompleted) {
      parent.productionStatus = 'COMPLETED';
      if (normalized(partB.qcStatus).startsWith('PENDING') || normalized(partB.qcStatus).endsWith('_PENDING') ||
          normalized(parent.qcStatus).startsWith('PENDING') || normalized(parent.qcStatus).endsWith('_PENDING')) {
        parent.qcStatus = 'COMPLETED';
      } else {
        parent.qcStatus = partB.qcStatus || parent.qcStatus;
      }
    } else {
      parent.productionStatus = partB.productionStatus || parent.productionStatus;
      parent.qcStatus = partB.qcStatus || parent.qcStatus;
    }
    const readiness = getMixedBillingReadiness(partA, partB);
    const readyA = readiness.A;
    const readyB = readiness.B;
    const bothPacked = isMixedPartPacked(partA) && isMixedPartPacked(partB);
    parent.factoryAcceptanceStatus = parent.factoryAcceptanceStatus === 'REJECTED' ? parent.factoryAcceptanceStatus : 'FULL_ACCEPTED';
    for (const part of [partA, partB]) {
      if (part.factoryAcceptanceStatus !== 'REJECTED') part.factoryAcceptanceStatus = 'FULL_ACCEPTED';
    }
    parent.mixedPartBilling = { A: readyA, B: readyB };
    parent.mixedBillingReady = readiness.ready;
    parent.mixedBillingGateMessage = readiness.message;
    parent.mixedPackingReady = bothPacked;

    // Part A is raw SKD material and never creates a finished Stock Journal.
    // Part B does: backfill the part row's status/quantity from the saved
    // Store Keeper issue when legacy/split rows did not persist the JV fields.
    const partBItemIssuedQty = (Array.isArray(partB.items) ? partB.items : []).reduce((sum: number, item: any) => {
      if (item.isRejected || item.rejected || item.status === 'rejected') return sum;
      return sum + Math.max(0, Number(item.issuedQuantity ?? item.actualIssuedQty ?? item.producedQuantity) || 0);
    }, 0);
    const partBIssuedQty = Math.max(0,
      Number(partB.materialIssuedQty) || partBItemIssuedQty || Number(partB.stockJournalQuantity) || 0
    );
    const storedPartBStockStatus = normalized(partB.stockJournalStatus);
    partA.stockJournalStatus = 'NOT_APPLICABLE';
    partA.stockJournalQuantity = 0;
    partB.stockJournalQuantity = partBIssuedQty;
    partB.stockJournalStatus = storedPartBStockStatus === 'POSTED'
      ? 'POSTED'
      : storedPartBStockStatus === 'PENDING' || partBIssuedQty > 0
        ? 'PENDING'
        : 'NOT_APPLICABLE';
    parent.stockJournalStatus = partB.stockJournalStatus;
    parent.stockJournalQuantity = partBIssuedQty;

    const hasAnyBillablePart = readyA || readyB;
    if (hasAnyBillablePart && !['BILLING_COMPLETED', 'BILLING_IN_PROGRESS'].includes(normalized(parent.billingStatus)) && !parent.invoiceNumber) {
      parent.billingStatus = 'BILLING_PENDING';
    }
    const bothOperationalPartsCompleted = isMixedPartCompleted(partA, 'A') && isMixedPartCompleted(partB, 'B');
    if (bothOperationalPartsCompleted) {
      parent.factoryStage = 'completed';
    } else if (bothPacked && !['completed', 'cancelled'].includes(stage(parent)) && String(parent.orderStatus || '').toLowerCase() !== 'completed') {
      parent.factoryStage = 'dispatch';
    }

    for (const [part, other] of [[partA, partB], [partB, partA]] as const) {
      part.mixedCounterpartReadyForPacking = isReadyForMixedPacking(other);
      part.mixedBothPacked = bothPacked;
      part.mixedCounterpartPackingReady = isMixedPartPacked(other);
      part.mixedParentBillingReady = Boolean(parent.mixedBillingReady);
      part.mixedParentBillingStatus = isAccountingBillingCompletedOrder(parent)
        ? 'BILLING_COMPLETED' : String(parent.billingStatus || 'NOT_TRIGGERED');
      part.mixedParentStockJournalStatus = String(parent.stockJournalStatus || 'NOT_APPLICABLE');
    }
  }
  return orders;
}

export function canDispatchMixedOrder(parent: MixedOrderRecord | undefined, partA: MixedOrderRecord | undefined, partB: MixedOrderRecord | undefined): boolean {
  // Accounting clearance is tracked independently. It must not block the
  // operational handoff once both line owners have confirmed packing.
  return Boolean(parent && !isMixedOrderCancelled(parent) && !revisionBillingBlocked(partA?.quantityRevision) && !revisionBillingBlocked(partB?.quantityRevision) && isMixedPartPacked(partA) && isMixedPartPacked(partB));
}

/** Customer-facing planning counts each mixed master once. Keep orphan tasks visible
 * until their master can be recovered rather than silently dropping demand. */
export function selectMixedOrderMasters<T extends MixedOrderRecord>(orders: T[]): T[] {
  const ids = new Set(orders.map(order => String(order.id || '')).filter(Boolean));
  const seen = new Set<string>();
  return orders.filter(order => {
    const parentId = getMixedLineParentId(order);
    if (parentId && ids.has(parentId)) return false;
    const id = String(order.id || '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Match stored assignment IDs to the authenticated member's canonical identifiers. */
export function matchesOrderAssignee(assignment: unknown, member: Record<string, any> | undefined, user?: Record<string, any>): boolean {
  const assigned = String(assignment || '').trim().toLowerCase().replace(/^member-/, '');
  if (!assigned) return true;
  const identities = [member?.id, member?.memberId, member?.employeeId, user?.userId, user?.id, user?.memberId, user?.identifier]
    .map(value => String(value || '').trim().toLowerCase().replace(/^member-/, '')).filter(Boolean);
  return identities.includes(assigned);
}
