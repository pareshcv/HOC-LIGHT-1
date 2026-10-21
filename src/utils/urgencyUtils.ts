import { OrderRecord } from '../types';

export interface UrgencyInfo {
  isUrgent: boolean;
  isVeryUrgent: boolean; // <= 1 day
  isTodayUrgent: boolean; // 0 days remaining
  isEmergency: boolean;   // emergencyProduction true
  remainingDays: number;
  label: string;
}

export function getOrderUrgencyInfo(order: OrderRecord): UrgencyInfo {
  const isEmergency = Boolean(order.emergencyProduction);
  const timeline = order.deliveryTimeline !== undefined ? Number(order.deliveryTimeline) : 4;
  
  // Calculate remaining days based on order.createdAt and timeline, or order.dueDate
  let remainingDays = timeline;
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  if (order.dueDate) {
    const due = new Date(order.dueDate);
    due.setHours(0, 0, 0, 0);
    const diffTime = due.getTime() - now.getTime();
    remainingDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  } else {
    const created = order.createdAt ? new Date(order.createdAt) : new Date(order.date || Date.now());
    created.setHours(0, 0, 0, 0);
    const diffTime = now.getTime() - created.getTime();
    const passedDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    remainingDays = timeline - passedDays;
  }

  // Ensure remainingDays doesn't go below 0 for display logic
  const isTodayUrgent = remainingDays <= 0 || isEmergency;
  const isVeryUrgent = remainingDays <= 1 || isEmergency;
  const isUrgent = remainingDays <= 1 || isEmergency;

  let label = 'Standard';
  if (isEmergency) {
    label = '🚨 EMERGENCY PRIORITY';
  } else if (remainingDays < 0) {
    label = `OVERDUE BY ${Math.abs(remainingDays)} DAYS`;
  } else if (remainingDays === 0) {
    label = '🚨 DELIVER TODAY';
  } else if (remainingDays === 1) {
    label = '⚡ DELIVER TOMORROW';
  } else {
    label = `${remainingDays} Days Remaining`;
  }

  return {
    isUrgent: isUrgent || isEmergency,
    isVeryUrgent: isVeryUrgent || isEmergency,
    isTodayUrgent: isTodayUrgent || isEmergency,
    isEmergency,
    remainingDays,
    label
  };
}

export interface CompletedPerformanceInfo {
  isCompleted: boolean;
  statusKey: 'GREAT_JOB_EARLY' | 'DELIVERED_EARLY' | 'ON_SCHEDULE' | 'SLIGHT_DELAY' | 'SEVERE_DELAY';
  label: string;
  badgeColorClass: string;
  daysSavedOrLate: number;
}

export function getCompletedOrderPerformanceInfo(order: OrderRecord): CompletedPerformanceInfo {
  const isCompleted = order.factoryStage === 'completed' || order.orderStatus === 'completed' || order.orderStatus === 'dispatched';

  if (!isCompleted) {
    return {
      isCompleted: false,
      statusKey: 'ON_SCHEDULE',
      label: 'In Progress',
      badgeColorClass: 'bg-slate-100 text-slate-700 border-slate-300',
      daysSavedOrLate: 0
    };
  }

  const targetSla = order.deliveryTimeline !== undefined ? Number(order.deliveryTimeline) : 4;
  
  // Estimate completion date from order.updatedAt, or last audit trail entry, or currentDate
  let completionDate = new Date();
  if (order.updatedAt) {
    completionDate = new Date(order.updatedAt);
  } else if (order.orderAuditTrail && order.orderAuditTrail.length > 0) {
    const lastAudit = order.orderAuditTrail[order.orderAuditTrail.length - 1];
    if (lastAudit.timestamp) {
      completionDate = new Date(lastAudit.timestamp);
    }
  }

  const createdDate = order.createdAt ? new Date(order.createdAt) : new Date(order.date || Date.now());
  
  // Calculate actual duration in days (floor of difference)
  const durationMs = completionDate.getTime() - createdDate.getTime();
  const actualDays = Math.max(0, Math.floor(durationMs / (1000 * 60 * 60 * 24)));

  const diffDays = targetSla - actualDays; // e.g. 4 SLA - 2 actual = +2 days saved

  if (diffDays >= 2) {
    return {
      isCompleted: true,
      statusKey: 'GREAT_JOB_EARLY',
      label: `Great Job! Delivered Early (${diffDays} Days Ahead)`,
      badgeColorClass: 'bg-emerald-500 text-slate-950 font-black border border-emerald-400 shadow-xs',
      daysSavedOrLate: diffDays
    };
  } else if (diffDays === 1) {
    return {
      isCompleted: true,
      statusKey: 'DELIVERED_EARLY',
      label: 'Great Job! Delivered 1 Day Early',
      badgeColorClass: 'bg-emerald-100 text-emerald-900 font-bold border border-emerald-300',
      daysSavedOrLate: 1
    };
  } else if (diffDays === 0) {
    return {
      isCompleted: true,
      statusKey: 'ON_SCHEDULE',
      label: 'Perfect Timing! Delivered On Schedule',
      badgeColorClass: 'bg-blue-100 text-blue-900 font-bold border border-blue-300',
      daysSavedOrLate: 0
    };
  } else if (diffDays >= -2) {
    const overDays = Math.abs(diffDays);
    return {
      isCompleted: true,
      statusKey: 'SLIGHT_DELAY',
      label: `Delayed Completion (+${overDays} Day${overDays > 1 ? 's' : ''} Over SLA)`,
      badgeColorClass: 'bg-amber-100 text-amber-900 font-bold border border-amber-300',
      daysSavedOrLate: diffDays
    };
  } else {
    const overDays = Math.abs(diffDays);
    return {
      isCompleted: true,
      statusKey: 'SEVERE_DELAY',
      label: `Overdue Completion (+${overDays} Days Over SLA)`,
      badgeColorClass: 'bg-rose-100 text-rose-900 font-bold border border-rose-300',
      daysSavedOrLate: diffDays
    };
  }
}

export function sortOrdersByUrgency(orders: OrderRecord[]): OrderRecord[] {
  if (!Array.isArray(orders)) return [];
  return [...orders].sort((a, b) => {
    const infoA = getOrderUrgencyInfo(a);
    const infoB = getOrderUrgencyInfo(b);

    // 1. Emergency production at the absolute top
    if (infoA.isEmergency && !infoB.isEmergency) return -1;
    if (!infoA.isEmergency && infoB.isEmergency) return 1;

    // 2. Urgent orders (isUrgent === true) above non-urgent
    if (infoA.isUrgent && !infoB.isUrgent) return -1;
    if (!infoA.isUrgent && infoB.isUrgent) return 1;

    // 3. Among urgent or non-urgent, sort by remainingDays ascending (less days remaining = higher priority)
    if (infoA.remainingDays !== infoB.remainingDays) {
      return infoA.remainingDays - infoB.remainingDays;
    }

    // 4. Default fallback: oldest first (by date/time)
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeA - timeB;
  });
}

export interface MobileCircleBadgeInfo {
  label: string;
  badgeColorClass: string;
}

export function getMobileCircleDaysBadge(order: OrderRecord): MobileCircleBadgeInfo {
  const perfInfo = getCompletedOrderPerformanceInfo(order);
  if (perfInfo.isCompleted) {
    const isEarly = perfInfo.statusKey === 'GREAT_JOB_EARLY' || perfInfo.statusKey === 'DELIVERED_EARLY';
    return {
      label: isEarly ? 'Early' : 'Done',
      badgeColorClass: 'bg-emerald-100 text-emerald-800 border border-emerald-300'
    };
  }

  const uInfo = getOrderUrgencyInfo(order);
  const rem = uInfo.remainingDays;

  if (rem >= 4) {
    return {
      label: `${rem}d left`,
      badgeColorClass: 'bg-emerald-100 text-emerald-800 border border-emerald-300'
    };
  } else if (rem === 3) {
    return {
      label: '3d left',
      badgeColorClass: 'bg-lime-100 text-lime-800 border border-lime-300'
    };
  } else if (rem === 2) {
    return {
      label: '2d left',
      badgeColorClass: 'bg-amber-100 text-amber-800 border border-amber-300'
    };
  } else if (rem === 1) {
    return {
      label: '1d left',
      badgeColorClass: 'bg-rose-100 text-rose-800 border border-rose-300'
    };
  } else {
    return {
      label: rem < 0 ? `${Math.abs(rem)}d late` : '0d left',
      badgeColorClass: 'bg-red-100 text-red-900 border border-red-300'
    };
  }
}

export const DUE_DAYS_OPTIONS = [
  { value: 'ALL', label: 'All Due Days' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'TODAY', label: '0 Days — Today' },
  { value: 'DAY_1', label: '1 Day — Tomorrow' },
  { value: 'DAY_2', label: '2 Days' },
  { value: 'DAY_3', label: '3 Days' },
  { value: 'DAY_4', label: '4 Days' },
  { value: 'DAY_5_PLUS', label: '5+ Days' },
  { value: 'EMERGENCY', label: 'Emergency Priority' }
];

export function filterOrdersByDueDays(orders: OrderRecord[], dueDaysFilter: string): OrderRecord[] {
  if (!Array.isArray(orders)) return [];
  if (!dueDaysFilter || dueDaysFilter === 'ALL') return orders;

  return orders.filter(order => {
    const info = getOrderUrgencyInfo(order);
    switch (dueDaysFilter) {
      case 'OVERDUE':
        return info.remainingDays < 0;
      case 'TODAY':
        return info.remainingDays === 0;
      case 'DAY_1':
        return info.remainingDays === 1;
      case 'DAY_2':
        return info.remainingDays === 2;
      case 'DAY_3':
        return info.remainingDays === 3;
      case 'DAY_4':
        return info.remainingDays === 4;
      case 'DAY_5_PLUS':
        return info.remainingDays >= 5;
      case 'EMERGENCY':
        return info.isEmergency;
      default:
        return true;
    }
  });
}

