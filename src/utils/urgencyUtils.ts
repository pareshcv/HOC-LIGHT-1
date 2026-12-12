import { OrderRecord } from '../types';

export interface UrgencyInfo {
  isUrgent: boolean;
  isVeryUrgent: boolean; // <= 1 day
  isTodayUrgent: boolean; // 0 days remaining
  isEmergency: boolean;   // emergencyProduction true
  remainingDays: number;
  label: string;
}

function localCalendarDate(value?: string): Date | null {
  if (!value) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  const parsed = dateOnly ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])) : new Date(value);
  if (!Number.isFinite(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function calendarDayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

export function getOrderUrgencyInfo(order: OrderRecord, todayOverride: Date = new Date()): UrgencyInfo {
  const isEmergency = Boolean(order.emergencyProduction);
  const configuredTimeline = order.deliveryTimeline !== undefined ? Number(order.deliveryTimeline) : 4;
  const timeline = Number.isFinite(configuredTimeline) ? configuredTimeline : 4;
  // Use the user's local day so UTC conversion cannot shift early-morning India dates.
  const currentDay = calendarDayNumber(new Date(todayOverride.getFullYear(), todayOverride.getMonth(), todayOverride.getDate()));
  const due = localCalendarDate(order.dueDate);
  const created = localCalendarDate(order.createdAt) || localCalendarDate(order.date);

  // A valid dueDate takes precedence. Date-only values are interpreted as local calendar dates.
  // Invalid/missing due dates fall back to the established creation-date plus deliveryTimeline rule.
  const remainingDays = due
    ? calendarDayNumber(due) - currentDay
    : timeline - (created ? currentDay - calendarDayNumber(created) : 0);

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

/** Shows the selected SLA with the live remaining-day countdown. */
export function getOrderTimelineLabel(order: OrderRecord, todayOverride: Date = new Date()): string {
  const rawTimeline = order.deliveryTimeline !== undefined ? Number(order.deliveryTimeline) : 4;
  const slaDays = Number.isFinite(rawTimeline) ? rawTimeline : 4;
  const urgency = getOrderUrgencyInfo(order, todayOverride);
  const remaining = urgency.remainingDays;
  const pendingLabel = remaining < 0
    ? `Overdue by ${Math.abs(remaining)} ${Math.abs(remaining) === 1 ? 'Day' : 'Days'}`
    : remaining === 0
      ? 'Deliver Today'
      : `${remaining} ${remaining === 1 ? 'Day' : 'Days'} Pending`;
  return `Timeline: ${slaDays} ${slaDays === 1 ? 'Day' : 'Days'} SLA · ${urgency.isEmergency ? 'Emergency · ' : ''}${pendingLabel}`;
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
      badgeColorClass: 'theme-urgency-safe',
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
      badgeColorClass: 'theme-urgency-safe font-black',
      daysSavedOrLate: diffDays
    };
  } else if (diffDays === 1) {
    return {
      isCompleted: true,
      statusKey: 'DELIVERED_EARLY',
      label: 'Great Job! Delivered 1 Day Early',
      badgeColorClass: 'theme-urgency-safe font-bold',
      daysSavedOrLate: 1
    };
  } else if (diffDays === 0) {
    return {
      isCompleted: true,
      statusKey: 'ON_SCHEDULE',
      label: 'Perfect Timing! Delivered On Schedule',
      badgeColorClass: 'theme-urgency-approaching font-bold',
      daysSavedOrLate: 0
    };
  } else if (diffDays >= -2) {
    const overDays = Math.abs(diffDays);
    return {
      isCompleted: true,
      statusKey: 'SLIGHT_DELAY',
      label: `Delayed Completion (+${overDays} Day${overDays > 1 ? 's' : ''} Over SLA)`,
      badgeColorClass: 'theme-urgency-warning font-bold',
      daysSavedOrLate: diffDays
    };
  } else {
    const overDays = Math.abs(diffDays);
    return {
      isCompleted: true,
      statusKey: 'SEVERE_DELAY',
      label: `Overdue Completion (+${overDays} Days Over SLA)`,
      badgeColorClass: 'theme-urgency-high font-bold',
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

export function getMobileCircleDaysBadge(order: OrderRecord, todayOverride: Date = new Date()): MobileCircleBadgeInfo {
  const perfInfo = getCompletedOrderPerformanceInfo(order);
  if (perfInfo.isCompleted) {
    const isEarly = perfInfo.statusKey === 'GREAT_JOB_EARLY' || perfInfo.statusKey === 'DELIVERED_EARLY';
    return {
      label: isEarly ? 'Early' : 'Done',
      badgeColorClass: 'theme-urgency-safe'
    };
  }

  const uInfo = getOrderUrgencyInfo(order, todayOverride);
  const rem = uInfo.remainingDays;
  if (uInfo.isEmergency) {
    return { label: rem < 0 ? `Emergency · ${Math.abs(rem)}d late` : rem === 0 ? 'Emergency · Today' : `Emergency · ${rem}d`, badgeColorClass: 'theme-urgency-emergency font-black' };
  }

  if (rem >= 4) {
    return {
      label: `${rem}d left`,
      badgeColorClass: 'theme-urgency-safe'
    };
  } else if (rem === 3) {
    return {
      label: '3d left',
      badgeColorClass: 'theme-urgency-approaching'
    };
  } else if (rem === 2) {
    return {
      label: '2d left',
      badgeColorClass: 'theme-urgency-warning'
    };
  } else if (rem === 1) {
    return {
      label: '1d left',
      badgeColorClass: 'theme-urgency-high'
    };
  } else {
    return {
      label: rem < 0 ? `${Math.abs(rem)}d late` : 'Today',
      badgeColorClass: 'theme-urgency-critical'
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

