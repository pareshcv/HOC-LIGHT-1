import { useEffect, useRef } from 'react';

export type NotificationCategory =
  | 'orders' | 'inquiries' | 'inquiry_pi' | 'order_pi' | 'stock_jv' | 'finished_stock_jv' | 'pcb_mount_jv' | 'billing' | 'billing_history' | 'dispatch_billed'
  | 'factory_orders' | 'production_orders' | 'production_material' | 'production_qc'
  | 'store_orders' | 'store_issued' | 'factory_running' | 'dispatch' | 'other';

export interface NotificationTarget {
  id?: string;
  title?: string;
  message?: string;
  type?: string;
  role?: string;
  masterOrderId?: string;
  orderId?: string;
  enquiryId?: string;
  requestId?: string;
  targetDepartment?: string;
  targetStage?: string;
  targetDivision?: string;
  category?: NotificationCategory;
  eventType?: 'ORDER_MODIFIED' | 'ORDER_CANCELLATION_REQUESTED' | 'ORDER_CANCELLED';
  colorVariant?: 'admin-edit' | 'rep-edit' | 'cancel-request' | 'cancellation' | 'standard';
}

const dashboardByRole: Record<string, string> = {
  CUSTOMER: 'customer-dashboard',
  SALES_REPRESENTATIVE: 'rep-dashboard', SALES_REP: 'rep-dashboard', SALES_HEAD: 'sales-head-dashboard',
  ACCOUNTING: 'accounting-dashboard', PRODUCTION_TEAM: 'production-manager',
  STORE_KEEPER_WAREHOUSE: 'store-keeper', FACTORY_MANAGER: 'factory-manager', FACTORY_HEAD: 'factory-manager', PCB_JOB_WORK_PARTY: 'mounting-pcb-party',
  MAIN_ADMIN: 'admin', ADMIN: 'admin', SUPER_ADMIN: 'admin'
};

export function getNotificationCategory(target: NotificationTarget): NotificationCategory {
  if (target.category) return target.category;
  const role = String(target.role || '').toUpperCase();
  const title = String(target.title || '').toLowerCase();
  const type = String(target.type || '').toLowerCase();
  const stage = String(target.targetStage || '').toLowerCase();
  const division = String(target.targetDivision || '').toLowerCase();
  const hasOrder = Boolean(target.masterOrderId || target.orderId);
  const hasEnquiry = Boolean(target.enquiryId);

  if (role === 'ACCOUNTING') {
    if (type === 'pi' && hasEnquiry) return 'inquiry_pi';
    if (type === 'pi' && hasOrder) return 'order_pi';
    if (/stock\s*(journal|jv)|journal pending/.test(title)) return 'stock_jv';
    if (type === 'billing' || /billing/.test(title)) return 'billing';
    if (hasEnquiry) return 'inquiries';
    if (hasOrder) return 'order_pi';
  }
  if (role === 'CUSTOMER' || role.startsWith('SALES_REP')) return hasEnquiry ? 'inquiries' : 'orders';
  if (role === 'PRODUCTION_TEAM') {
    if (/qc|quality/.test(stage) || /qc|quality/.test(title)) return 'production_qc';
    if (/material\s*(request|issue|issued)|stock check|ready stock/.test(title) || ['material_requested', 'material_issued'].includes(stage)) return 'production_material';
    return 'production_orders';
  }
  if (role === 'STORE_KEEPER_WAREHOUSE') {
    if (/issued|issue/.test(title) || stage === 'material_issued') return 'store_issued';
    return 'store_orders';
  }
  if (role === 'FACTORY_MANAGER' || role === 'FACTORY_HEAD') {
    if (/dispatch|delivery/.test(title) || ['dispatch', 'completed'].includes(stage)) return 'dispatch';
    if (division.includes('production')) return 'production_orders';
    if (division.includes('raw') || division.includes('skd')) return 'factory_running';
    if (type === 'factory') return 'factory_running';
    return 'factory_orders';
  }
  if (hasEnquiry) return 'inquiries';
  return hasOrder ? 'orders' : 'other';
}

export function getNotificationDashboard(target: NotificationTarget): string {
  return dashboardByRole[String(target.role || '').toUpperCase()] || 'admin';
}

export function getNotificationCategoryForTab(roleName: string, tab: string): NotificationCategory | null {
  const role = String(roleName || '').toUpperCase();
  const byTab: Record<string, NotificationCategory> = {
    inquiry_pi: 'inquiry_pi', order_pi: 'order_pi', stock_jv: 'stock_jv', finished_stock_change: 'finished_stock_jv', finished_stock_history: 'finished_stock_jv', pcb_mount_pending: 'pcb_mount_jv', pcb_mount_history: 'pcb_mount_jv', billing: 'billing', billing_history: 'billing_history', delivery_without_bill: 'dispatch', delivery_with_bill: 'dispatch_billed',
    new_orders: role === 'PRODUCTION_TEAM' ? 'production_orders' : 'factory_orders',
    all_orders: role === 'PRODUCTION_TEAM' ? 'production_orders' : role === 'STORE_KEEPER_WAREHOUSE' ? 'store_orders' : 'factory_orders',
    production_line: 'production_orders', ready_stock: role === 'PRODUCTION_TEAM' ? 'production_material' : 'store_issued',
    qc_queue: 'production_qc', material_requested: 'production_material', material_issued: 'store_issued',
    new: 'store_orders', new_requests: 'store_orders', issued: 'store_issued', new_orders_factory: 'factory_orders',
    running_orders: 'factory_running', skd_line: 'factory_running', dispatch: 'dispatch', packing_dispatch: 'dispatch',
    delivery_dispatch: 'dispatch', completed: role === 'FACTORY_MANAGER' || role === 'FACTORY_HEAD' ? 'dispatch' : 'store_orders',
    packing: role === 'FACTORY_MANAGER' ? 'dispatch' : 'store_orders', inquiries: 'inquiries', orders: 'orders',
    order_requests: 'orders', dashboard: 'orders', enquiries: 'inquiries'
  };
  return byTab[tab] || null;
}

function scrollNotificationTargetIntoView(element: Element): void {
  const target = element as HTMLElement;
  let parent = target.parentElement;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const style = window.getComputedStyle(parent);
    const overflow = style.overflowY + ' ' + style.overflow;
    if (/(auto|scroll|overlay)/.test(overflow) && parent.scrollHeight > parent.clientHeight + 8) {
      const parentRect = parent.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      parent.scrollTo({
        top: parent.scrollTop + targetRect.top - parentRect.top - Math.max(0, (parent.clientHeight - target.clientHeight) / 2),
        behavior: 'smooth'
      });
      return;
    }
    parent = parent.parentElement;
  }
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export function highlightNotificationTarget(target: NotificationTarget): void {
  const orderIds = Array.from(new Set([target.orderId, target.masterOrderId].filter(Boolean).map(String)));
  const enquiryId = String(target.enquiryId || '');
  if (orderIds.length === 0 && !enquiryId) return;

  const isVisible = (element: Element | null | undefined): element is Element => {
    if (!element || element.getClientRects().length === 0) return false;
    const style = window.getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden';
  };

  const findTargetElement = (): Element | undefined => {
    if (orderIds.length > 0) {
      for (const orderId of orderIds) {
        const byId = document.getElementById(`order-card-${orderId}`)
          || document.getElementById(`order-card-${encodeURIComponent(orderId)}`);
        if (isVisible(byId)) return byId;
        const byDataId = Array.from(document.querySelectorAll('[data-order-id]'))
          .find(item => item.getAttribute('data-order-id') === orderId && isVisible(item));
        if (byDataId) return byDataId;
        const byMasterId = Array.from(document.querySelectorAll('[data-master-order-id]'))
          .find(item => item.getAttribute('data-master-order-id') === orderId && isVisible(item));
        if (byMasterId) return byMasterId;
      }
      return undefined;
    }
    const byId = document.getElementById(`enquiry-card-${enquiryId}`);
    return isVisible(byId) ? byId : Array.from(document.querySelectorAll('[data-enquiry-id]'))
      .find(item => item.getAttribute('data-enquiry-id') === enquiryId && isVisible(item));
  };

  const startedAt = Date.now();
  let loadMoreClicks = 0;
  let lastLoadMoreAt = 0;
  const tryHighlight = () => {
    const element = findTargetElement();
    if (element) {
      scrollNotificationTargetIntoView(element);
      const backgroundColor = window.getComputedStyle(element).backgroundColor;
      const alertKind = target.eventType || (target.type === 'cancellation' ? 'ORDER_CANCELLED' : undefined);
      const flashColor = alertKind === 'ORDER_CANCELLED' || alertKind === 'ORDER_CANCELLATION_REQUESTED'
        ? '#fecaca'
        : target.colorVariant === 'admin-edit' ? '#f6f6e5'
          : target.colorVariant === 'rep-edit' ? '#e0f2fe' : '#fde047';
      const deepFlashColor = alertKind === 'ORDER_CANCELLED' || alertKind === 'ORDER_CANCELLATION_REQUESTED'
        ? '#f87171'
        : target.colorVariant === 'admin-edit' ? '#d5e4ad'
          : target.colorVariant === 'rep-edit' ? '#7dd3fc' : '#facc15';
      try {
        // Five alternating flashes make the exact row visible on any theme.
        const keyframes = Array.from({ length: 11 }, (_, index) => ({
          backgroundColor: index === 10 ? backgroundColor : index % 2 === 0 ? flashColor : deepFlashColor,
          offset: index / 10
        }));
        element.animate(keyframes, { duration: 2200, iterations: 1, easing: 'ease-in-out' });
      } catch {
        element.classList.add('bg-amber-200');
        window.setTimeout(() => element.classList.remove('bg-amber-200'), 3000);
      }
      return;
    }
    // Dashboard data may arrive after the tab switch. Keep looking briefly so
    // the selected card is highlighted after its list and filters have rendered.
    if (Date.now() - startedAt < 45000) {
      const now = Date.now();
      if (loadMoreClicks < 40 && now - lastLoadMoreAt >= 900) {
        const loadMoreButton = Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
          .find(button => /load more orders/i.test(button.textContent || '') && !button.disabled && button.getAttribute('aria-busy') !== 'true');
        if (loadMoreButton) {
          loadMoreClicks += 1;
          lastLoadMoreAt = now;
          loadMoreButton.click();
        }
      }
      window.setTimeout(tryHighlight, 180);
    }
  };
  window.setTimeout(tryHighlight, 0);
}

export function buildNotificationUrl(target: NotificationTarget): string {
  const dashboard = getNotificationDashboard(target);
  const query = new URLSearchParams();
  const category = getNotificationCategory(target);
  query.set('category', category);
  if (target.id) query.set('notificationId', target.id);
  if (target.masterOrderId || target.orderId) query.set('orderId', String(target.masterOrderId || target.orderId));
  if (target.enquiryId) query.set('enquiryId', String(target.enquiryId));
  if (target.targetDepartment) query.set('targetDepartment', target.targetDepartment);
  if (target.targetStage) query.set('targetStage', target.targetStage);
  if (target.targetDivision) query.set('targetDivision', target.targetDivision);
  if (target.eventType) query.set('eventType', target.eventType);
  if (target.colorVariant) query.set('colorVariant', target.colorVariant);
  return `${window.location.origin}/#notification/${dashboard}?${query.toString()}`;
}

export function readNotificationTargetFromHash(): (NotificationTarget & { dashboard: string }) | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash.startsWith('notification/')) return null;
  const [route, query = ''] = hash.split('?');
  const params = new URLSearchParams(query);
  const dashboard = route.slice('notification/'.length);
  const category = params.get('category') as NotificationCategory | null;
  return {
    dashboard,
    category: category || undefined,
    id: params.get('notificationId') || undefined,
    masterOrderId: params.get('orderId') || undefined,
    enquiryId: params.get('enquiryId') || undefined,
    targetDepartment: params.get('targetDepartment') || undefined,
    targetStage: params.get('targetStage') || undefined,
    targetDivision: params.get('targetDivision') || undefined,
    eventType: params.get('eventType') as NotificationTarget['eventType'] || undefined,
    colorVariant: params.get('colorVariant') as NotificationTarget['colorVariant'] || undefined
  };
}

function consumeNotificationHash(dashboard: string): void {
  if (typeof window === 'undefined') return;
  const current = readNotificationTargetFromHash();
  if (!current || current.dashboard !== dashboard) return;
  const url = new URL(window.location.href);
  url.hash = dashboard;
  window.history.replaceState(window.history.state, '', url.href);
}

export function openNotificationTarget(target: NotificationTarget): void {
  if (typeof window === 'undefined') return;
  const url = new URL(buildNotificationUrl(target));
  const nextHash = url.hash;
  if (window.location.hash === nextHash) {
    window.dispatchEvent(new CustomEvent('hoc-notification-target', { detail: { ...target, dashboard: getNotificationDashboard(target) } }));
    return;
  }
  window.location.hash = nextHash;
}

export function categoryForNotificationType(category: NotificationCategory): string[] {
  switch (category) {
    case 'orders': return ['order', 'modification', 'cancellation'];
    case 'inquiries': return ['order', 'pi'];
    case 'inquiry_pi': return ['pi'];
    case 'order_pi': return ['pi', 'order'];
    case 'stock_jv': return ['billing'];
    case 'finished_stock_jv': return ['billing'];
    case 'pcb_mount_jv': return ['billing'];
    case 'billing': return ['billing'];
    case 'billing_history': return ['billing'];
    case 'dispatch_billed': return ['order', 'billing'];
    case 'production_orders': return ['order', 'factory', 'cancellation'];
    case 'production_material': return ['factory'];
    case 'production_qc': return ['factory', 'billing'];
    case 'store_orders': return ['order', 'factory'];
    case 'store_issued': return ['factory', 'billing'];
    case 'factory_orders': return ['order', 'factory'];
    case 'factory_running': return ['factory', 'order'];
    case 'dispatch': return ['order', 'billing'];
    default: return [];
  }
}
export function useNotificationTargetListener(
  dashboards: string[],
  onTarget: (target: NotificationTarget) => void
): void {
  const onTargetRef = useRef(onTarget);
  onTargetRef.current = onTarget;
  const dashboardKey = dashboards.join('|');
  useEffect(() => {
    const accept = (target: NotificationTarget & { dashboard?: string }) => {
      if (target.dashboard && dashboardKey.split('|').includes(target.dashboard)) {
        onTargetRef.current(target);
        consumeNotificationHash(target.dashboard);
      }
    };
    const fromHash = () => {
      const target = readNotificationTargetFromHash();
      if (target) accept(target);
    };
    const fromEvent = (event: Event) => accept((event as CustomEvent<NotificationTarget>).detail || {});
    window.addEventListener('hashchange', fromHash);
    window.addEventListener('hoc-notification-target', fromEvent);
    fromHash();
    return () => {
      window.removeEventListener('hashchange', fromHash);
      window.removeEventListener('hoc-notification-target', fromEvent);
    };
  }, [dashboardKey]);
}

export function useNotificationCategoryRead(role: string, category: NotificationCategory | null): void {
  const initialDeepLinkHandled = useRef(false);
  useEffect(() => {
    if (!category || typeof window === 'undefined') return;
    const upperRole = String(role || '').toUpperCase();
    const deepLink = readNotificationTargetFromHash();
    const expectedDashboard = getNotificationDashboard({ role: upperRole });
    const isOwnDashboard = deepLink?.dashboard === expectedDashboard ||
      (['SALES_REPRESENTATIVE', 'SALES_REP', 'SALES_HEAD'].includes(upperRole) && deepLink?.dashboard === 'sales-head-dashboard');
    if (!initialDeepLinkHandled.current && isOwnDashboard && deepLink?.category && deepLink.category !== category) {
      initialDeepLinkHandled.current = true;
      return;
    }
    initialDeepLinkHandled.current = true;
    // These navigation categories have no bulk mark-read behavior on the server.
    if (['finished_stock_jv', 'pcb_mount_jv', 'billing_history', 'dispatch_billed', 'other'].includes(category)) return;

    const tokenKeys = upperRole === 'CUSTOMER'
      ? 'hoc_customer_token'
      : upperRole.startsWith('SALES_REP') || upperRole === 'SALES_HEAD'
        ? 'hoc_rep_token,hoc_member_token'
        : ['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(upperRole)
          ? 'hoc_admin_token,hoc_member_token'
          : 'hoc_member_token';
    let token = '';
    try {
      token = tokenKeys.split(',').map(key => localStorage.getItem(key) || sessionStorage.getItem(key) || '').find(Boolean) || '';
    } catch { /* storage may be unavailable */ }
    void fetch('/api/notifications/mark-read-by-category', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      credentials: 'same-origin',
      body: JSON.stringify({ category })
    }).then(response => {
      if (response.ok) window.dispatchEvent(new CustomEvent('hoc-notifications-read', { detail: { category } }));
    }).catch(() => undefined);
  }, [role, category]);
}
