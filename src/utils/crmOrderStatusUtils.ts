import type { OrderRecord } from '../types';
import { isOrderCancelled } from './universalOrderItemUtils';

export interface OrderStatusPresentation {
  /** Canonical value used by order-status filters and badges. */
  key: string;
  /** Customer-facing stage shown in the CRM list. */
  label: string;
  /** Tailwind classes for the stage badge. */
  className: string;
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
  cancelled: 'bg-rose-100 text-rose-800',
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
    return { key: 'completed', label: 'COMPLETED', className: STATUS_STYLES.completed };
  }

  if (orderStatus === 'dispatched' || factoryStage === 'dispatch') {
    return { key: 'dispatched', label: 'DISPATCHED', className: STATUS_STYLES.dispatched };
  }

  if (factoryStage === 'billing') {
    const billingComplete = order.billingStatus === 'BILLING_COMPLETED';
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

/** @deprecated Use getOrderStatusPresentation from all order views. */
export const getCrmOrderStatusPresentation = getOrderStatusPresentation;
