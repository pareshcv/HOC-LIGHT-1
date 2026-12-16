import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { Bell, Check, Clock3, X, Volume2, Monitor, ChevronDown, ChevronRight, AlertCircle, ShieldCheck, Paintbrush } from 'lucide-react';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import { useCatalogue } from '../../context/CatalogueContext';
import { publishSalesCardNotices } from '../../utils/salesPendingActions';
import { buildNotificationUrl, getNotificationCategory, openNotificationTarget } from '../../utils/notificationNavigation';
import { onAppDataRefresh, registerBackgroundRefresh } from '../../utils/appDataRefresh';
import { getOrderEditEditor, getOrderEditFallbackChanges, type OrderEditReviewRow } from '../../utils/orderEditReview';

interface DashboardNotification {
  id: string;
  eventKey?: string;
  title: string;
  message: string;
  type?: string;
  colorVariant?: 'cancellation' | 'admin-edit' | 'rep-edit' | 'standard';
  requiresAcknowledgement?: boolean;
  acknowledged?: boolean;
  read?: boolean;
  createdAt: string;
  masterOrderId?: string;
  orderId?: string;
  customerShopName?: string;
  customerName?: string;
  details?: string[];
  targetDepartment?: string;
  targetStage?: string;
  targetDivision?: string;
  eventType?: 'ORDER_MODIFIED' | 'ORDER_CANCELLATION_REQUESTED' | 'ORDER_CANCELLED';
  eventId?: string;
  alertId?: string;
  updatedBy?: string;
  updatedByRole?: string;
  changeRows?: OrderEditReviewRow[];
}

interface BlockingAlert extends DashboardNotification {
  eventId?: string;
  updatedBy?: string;
}

function toBlockingAlertFromNotification(notification: DashboardNotification): BlockingAlert | null {
  const keyMatch = String(notification.eventKey || '').match(/^order-(?:edit|alert):([^:]+):/);
  const eventId = String(notification.eventId || keyMatch?.[1] || '');
  const inferredType = notification.eventType || (notification.type === 'modification'
    ? 'ORDER_MODIFIED'
    : notification.type === 'cancellation' && notification.requiresAcknowledgement
      ? (notification.title.toLowerCase().includes('request') ? 'ORDER_CANCELLATION_REQUESTED' : 'ORDER_CANCELLED')
      : undefined);
  if (!eventId || !inferredType || notification.acknowledged || notification.requiresAcknowledgement === false) return null;
  if (!['ORDER_MODIFIED', 'ORDER_CANCELLATION_REQUESTED', 'ORDER_CANCELLED'].includes(inferredType)) return null;
  const alertId = String(notification.alertId || eventId);
  const editor = inferredType === 'ORDER_MODIFIED' ? getOrderEditEditor(notification) : null;
  return {
    ...notification,
    id: alertId,
    alertId,
    eventId,
    eventType: inferredType,
    orderId: notification.orderId || notification.masterOrderId,
    ...(editor ? { updatedBy: editor.name, updatedByRole: editor.role || notification.updatedByRole } : {}),
    requiresAcknowledgement: true
  };
}

function getOrderReviewSpecification(line: NonNullable<OrderEditReviewRow['oldLine']>): string {
  const supplyType = String(line.supplyType || '').trim();
  const specification = String(line.specification || '').trim();
  const duplicatePrefix = `${supplyType} ·`.toLocaleLowerCase();
  return supplyType && specification.toLocaleLowerCase().startsWith(duplicatePrefix)
    ? specification.slice(duplicatePrefix.length).trim()
    : specification;
}

function mergeBlockingAlerts(...groups: BlockingAlert[][]): BlockingAlert[] {
  const unique = new Map<string, BlockingAlert>();
  for (const group of groups) for (const alert of group) {
    const key = String(alert.eventId || alert.id || '');
    if (key && !unique.has(key)) unique.set(key, alert);
  }
  return Array.from(unique.values()).sort((left, right) =>
    Date.parse(String(right.createdAt || 0)) - Date.parse(String(left.createdAt || 0))
  );
}

export const NotificationCenter: React.FC = () => {
  const { currentUser, currentRep, memberUser, memberRole, role } = useCustomerAuth();
  const { isAdminAuthenticated, adminUser } = useCatalogue();
  const canEditCurrentPage = Boolean(isAdminAuthenticated && ['SUPER_ADMIN', 'MAIN_ADMIN', 'ADMIN'].includes(String(adminUser?.role || '').toUpperCase()));
  const [notifications, setNotifications] = useState<DashboardNotification[]>([]);
  const [blockingAlerts, setBlockingAlerts] = useState<BlockingAlert[]>([]);
  const alertDialogRef = useRef<HTMLDivElement>(null);
  const alertActionRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [alertActionError, setAlertActionError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const hasLoadedInitialPageRef = useRef(false);
  const loadedNoticeIdentityRef = useRef('');
  const alertLoadSequenceRef = useRef(0);
  const locallyAcknowledgedEventIdsRef = useRef(new Set<string>());

  // Time-Group Expandable States (Requirement 5)

  // System Push Notifications State (Requirement 4)
  const [systemNotifsEnabled, setSystemNotifsEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission === 'granted';
    }
    return false;
  });

  // Desktop Floating Window / Document PiP State (Requirement 3)
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);

  // Movable Edge-Only Notification Icon State
  const [side, setSide] = useState<'right' | 'left'>('right');
  const [top, setTop] = useState<number>(96); // default top 96px (top-24)
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [mobileDockBottom, setMobileDockBottom] = useState<number | null>(null);

  const draggingRef = useRef<{
    startX: number;
    startY: number;
    startTop: number;
    hasMoved: boolean;
    pointerId: number | null;
  }>({
    startX: 0,
    startY: 0,
    startTop: 0,
    hasMoved: false,
    pointerId: null,
  });
  const suppressBellClickRef = useRef(false);

  // Load saved position from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('hoc_notification_icon_pos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.side === 'left' || parsed.side === 'right') {
          setSide(parsed.side);
        }
        if (typeof parsed.top === 'number' && !isNaN(parsed.top)) {
          const maxTop = typeof window !== 'undefined' ? Math.max(60, window.innerHeight - 80) : 500;
          setTop(Math.max(60, Math.min(parsed.top, maxTop)));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Keep position within viewport bounds on resize
  useEffect(() => {
    const handleResize = () => {
      setTop(prev => {
        const maxTop = Math.max(60, window.innerHeight - 80);
        return Math.max(60, Math.min(prev, maxTop));
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  // Keep the mobile notification control in the shared dock above bottom navigation.
  useEffect(() => {
    const measureDock = () => {
      if (window.innerWidth > 767) {
        setMobileDockBottom(null);
        return;
      }
      const nav = document.getElementById('mobile-bottom-nav');
      const rect = nav?.getBoundingClientRect();
      setMobileDockBottom(rect && rect.height > 0
        ? Math.max(0, window.innerHeight - rect.top) + 8
        : null);
    };
    measureDock();
    const nav = document.getElementById('mobile-bottom-nav');
    const observer = nav ? new ResizeObserver(measureDock) : null;
    if (nav && observer) observer.observe(nav);
    window.addEventListener('resize', measureDock);
    window.visualViewport?.addEventListener('resize', measureDock);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measureDock);
      window.visualViewport?.removeEventListener('resize', measureDock);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (window.innerWidth <= 767 || (e.button !== 0 && e.pointerType === 'mouse')) return;
    const btn = e.currentTarget;
    try {
      btn.setPointerCapture(e.pointerId);
    } catch {
      // Fallback
    }

    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startTop: top,
      hasMoved: false,
      pointerId: e.pointerId,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = draggingRef.current;
    if (drag.pointerId !== e.pointerId) return;

    const deltaX = e.clientX - drag.startX;
    const deltaY = e.clientY - drag.startY;
    const dist = Math.hypot(deltaX, deltaY);

    if (dist > 6 && !drag.hasMoved) {
      drag.hasMoved = true;
      setIsDragging(true);
    }

    if (drag.hasMoved) {
      const minTop = 60;
      const maxTop = Math.max(minTop, window.innerHeight - 80);
      const newTop = Math.max(minTop, Math.min(drag.startTop + deltaY, maxTop));
      setTop(newTop);

      const screenMid = window.innerWidth / 2;
      if (e.clientX < screenMid) {
        setSide('left');
      } else {
        setSide('right');
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = draggingRef.current;
    if (drag.pointerId !== e.pointerId) return;

    const btn = e.currentTarget;
    try {
      if (btn.hasPointerCapture(e.pointerId)) {
        btn.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (drag.hasMoved) {
      const minTop = 60;
      const maxTop = Math.max(minTop, window.innerHeight - 80);
      const finalTop = Math.max(minTop, Math.min(top, maxTop));
      setTop(finalTop);

      const finalSide = e.clientX < window.innerWidth / 2 ? 'left' : 'right';
      setSide(finalSide);

      try {
        localStorage.setItem('hoc_notification_icon_pos', JSON.stringify({
          side: finalSide,
          top: finalTop,
        }));
      } catch {
        // Ignore storage errors
      }
    }

    if (drag.hasMoved) {
      suppressBellClickRef.current = true;
      window.setTimeout(() => { suppressBellClickRef.current = false; }, 0);
    }
    setIsDragging(false);
    draggingRef.current = { startX: 0, startY: 0, startTop: 0, hasMoved: false, pointerId: null };
  };

  const identity = useMemo(() => {
    if (isAdminAuthenticated) return { id: 'member-admin-1', role: 'MAIN_ADMIN' };
    if (memberUser?.id) return { id: memberUser.id, role: memberRole || memberUser.role || 'STAFF' };
    if (currentRep?.id) return { id: currentRep.id, role: 'SALES_REPRESENTATIVE' };
    if (currentUser?.id) return { id: currentUser.id, role: 'CUSTOMER' };
    return null;
  }, [currentUser?.id, currentRep?.id, isAdminAuthenticated, memberRole, memberUser?.id, memberUser?.role, role]);

  const authHeaders = useMemo(() => {
    if (typeof window === 'undefined') return {};
    const readToken = (key: string) => {
      try {
        return window.localStorage.getItem(key) || window.sessionStorage.getItem(key) || '';
      } catch {
        return '';
      }
    };
    const roleName = String(identity?.role || '').toUpperCase();
    const token = roleName === 'CUSTOMER'
      ? readToken('hoc_customer_token')
      : roleName === 'SALES_REPRESENTATIVE' || roleName === 'SALES_REP'
        ? readToken('hoc_rep_token') || readToken('hoc_member_token')
        : ['MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(roleName)
          ? readToken('hoc_admin_token') || readToken('hoc_member_token')
          : readToken('hoc_member_token') || readToken('hoc_rep_token') || readToken('hoc_customer_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [identity?.role]);

  const load = useCallback(async () => {
    if (!identity) return;
    const loadSequence = ++alertLoadSequenceRef.current;
    const requestOptions: RequestInit = { headers: authHeaders, credentials: 'same-origin', cache: 'no-store' };
    const [notificationResult, alertResult] = await Promise.allSettled([
      fetch('/api/notifications?limit=100', requestOptions),
      fetch(`/api/admin/alerts?role=${encodeURIComponent(String(identity.role))}`, requestOptions)
    ]);
    if (loadSequence !== alertLoadSequenceRef.current) return;

    const noticeIdentity = identity.role + ':' + identity.id;
    const sameNoticeIdentity = loadedNoticeIdentityRef.current === noticeIdentity;
    loadedNoticeIdentityRef.current = noticeIdentity;
    if (!sameNoticeIdentity) {
      setNotifications([]);
      setBlockingAlerts([]);
    }
    let notificationRows: DashboardNotification[] | null = null;
    if (notificationResult.status === 'fulfilled') {
      const response = notificationResult.value;
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (loadSequence !== alertLoadSequenceRef.current) return;
        const unreadHeader = Number(response.headers.get('X-Notification-Unread-Count'));
        const hasMoreHeader = response.headers.get('X-Notification-Has-More');
        const cursorHeader = response.headers.get('X-Notification-Next-Cursor') || '';
        if (Number.isFinite(unreadHeader)) setUnreadCount(unreadHeader);
        if (Array.isArray(data)) {
          notificationRows = data;
          const retentionCutoff = Date.now() - (72 * 60 * 60 * 1000);
          const recent = (item: DashboardNotification) => {
            const timestamp = Date.parse(String(item.createdAt || ''));
            return Number.isFinite(timestamp) && timestamp >= retentionCutoff;
          };
          setNotifications(previous => {
            const merged = [...data, ...(sameNoticeIdentity ? previous : [])].filter(recent);
            const seenKeys = new Set<string>();
            return merged.filter((item: DashboardNotification) => {
              const titleKey = String(item.title || '').trim().toLowerCase();
              const orderId = String(item.masterOrderId || '').trim();
              const stableKey = item.eventKey
                || (titleKey === 'order completed and dispatched' && orderId ? `dispatch:${orderId}` : String(item.id));
              if (seenKeys.has(stableKey)) return false;
              seenKeys.add(stableKey);
              return true;
            });
          });
          if (!hasLoadedInitialPageRef.current) {
            setHasMore(hasMoreHeader === null ? data.length === 100 : hasMoreHeader === 'true');
            setNextCursor(cursorHeader);
            hasLoadedInitialPageRef.current = true;
          }
        }
      }
    }

    if (alertResult.status === 'fulfilled' && alertResult.value.ok) {
      const data = await alertResult.value.json().catch(() => null);
      if (loadSequence !== alertLoadSequenceRef.current) return;
      if (Array.isArray(data)) {
        const isLocallyAcknowledged = (item: BlockingAlert) => [item.eventId, item.id, item.alertId]
          .some(value => value != null && locallyAcknowledgedEventIdsRef.current.has(String(value)));
        const serverAlerts = data.filter((item: BlockingAlert) =>
          ['ORDER_CANCELLED', 'ORDER_CANCELLATION_REQUESTED', 'ORDER_MODIFIED'].includes(String(item.eventType || '')) &&
          !isLocallyAcknowledged(item)
        );
        const fallbackAlerts = (notificationRows || []).map(toBlockingAlertFromNotification)
          .filter((item): item is BlockingAlert => Boolean(item) && !isLocallyAcknowledged(item as BlockingAlert));
        setBlockingAlerts(mergeBlockingAlerts(serverAlerts, fallbackAlerts));
      }
    } else {
      const fallbackAlerts = (notificationRows || []).map(toBlockingAlertFromNotification)
        .filter((item): item is BlockingAlert => {
          if (!item) return false;
          return ![item.eventId, item.id, item.alertId]
            .some(value => value != null && locallyAcknowledgedEventIdsRef.current.has(String(value)));
        });
      if (fallbackAlerts.length) setBlockingAlerts(previous => mergeBlockingAlerts(
        previous.filter(item => ![item.eventId, item.id, item.alertId]
          .some(value => value != null && locallyAcknowledgedEventIdsRef.current.has(String(value)))),
        fallbackAlerts
      ));
    }
  }, [identity, authHeaders]);

  const loadOlder = async () => {
    if (!identity || !hasMore || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const response = await fetch(`/api/notifications?limit=100&cursor=${encodeURIComponent(nextCursor)}`, {
        headers: authHeaders,
        credentials: 'same-origin'
      });
      if (!response.ok) throw new Error('Could not load notification history');
      const data = await response.json();
      const unreadHeader = Number(response.headers.get('X-Notification-Unread-Count'));
      const hasMoreHeader = response.headers.get('X-Notification-Has-More');
      const cursorHeader = response.headers.get('X-Notification-Next-Cursor') || '';
      if (Number.isFinite(unreadHeader)) setUnreadCount(unreadHeader);
      if (Array.isArray(data)) {
        const retentionCutoff = Date.now() - (72 * 60 * 60 * 1000);
        const recent = data.filter((item: DashboardNotification) => {
          const timestamp = Date.parse(String(item.createdAt || ''));
          return Number.isFinite(timestamp) && timestamp >= retentionCutoff;
        });
        setNotifications(previous => {
          const freshPrevious = previous.filter(item => {
            const timestamp = Date.parse(String(item.createdAt || ''));
            return Number.isFinite(timestamp) && timestamp >= retentionCutoff;
          });
          const existingIds = new Set(freshPrevious.map(item => item.id));
          return [...freshPrevious, ...recent.filter((item: DashboardNotification) => !existingIds.has(item.id))];
        });
        setHasMore(hasMoreHeader === null ? data.length === 100 : hasMoreHeader === 'true');
        setNextCursor(cursorHeader);
      }
    } catch {
      // Keep existing history
    } finally {
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    if (!identity) {
      setNotifications([]);
      setUnreadCount(0);
      setNextCursor('');
      setHasMore(false);
      hasLoadedInitialPageRef.current = false;
      setBlockingAlerts([]);
      return;
    }
    setBlockingAlerts([]);
    void load();
    const stopBackgroundRefresh = registerBackgroundRefresh(() => load(), 15000);
    const stopRevisionRefresh = onAppDataRefresh(() => { void load(); }, ['orders', 'notifications']);
    return () => {
      stopBackgroundRefresh();
      stopRevisionRefresh();
    };
  }, [identity, load]);

  useEffect(() => {
    const refreshReadState = (event: Event) => {
      const category = (event as CustomEvent<{ category?: string }>).detail?.category;
      if (category) {
        setNotifications(previous => previous.map(notification =>
          getNotificationCategory({ ...notification, role: identity?.role }) === category
            ? { ...notification, read: true }
            : notification
        ));
      }
      void load();
    };
    window.addEventListener('hoc-notifications-read', refreshReadState);
    return () => window.removeEventListener('hoc-notifications-read', refreshReadState);
  }, [identity?.role, load]);

  useEffect(() => {
    if (!identity) return;
    const refreshNotificationState = (event: Event) => {
      const domains = (event as CustomEvent<{ domains?: string[] }>).detail?.domains;
      if (!Array.isArray(domains) || domains.includes('global') || domains.includes('orders') || domains.includes('notifications')) {
        void load();
      }
    };
    window.addEventListener('hoc-database-revision', refreshNotificationState);
    return () => window.removeEventListener('hoc-database-revision', refreshNotificationState);
  }, [identity, load]);

  useEffect(() => {
    const openNotifications = () => setOpen(true);
    window.addEventListener('hoc-open-notification-shade', openNotifications);
    return () => window.removeEventListener('hoc-open-notification-shade', openNotifications);
  }, []);

  // System Push Notifications (Requirement 4)
  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  // Android-compatible notification display helper
  const triggerDeviceNotification = async (title: string, options: NotificationOptions) => {
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          await reg.showNotification(title, {
            icon: '/icons/icon-192.png',
            badge: '/favicon-32x32.png',
            vibrate: [200, 100, 200],
            requireInteraction: true,
            ...options
          } as any);
          return;
        }
      } catch (e) {
        console.warn('SW showNotification notice:', e);
      }
    }
    try {
      const notification = new Notification(title, options);
      notification.onclick = () => {
        const data = (options as NotificationOptions & { data?: { url?: string; metadata?: Record<string, any> } }).data;
        window.focus();
        if (data?.metadata) openNotificationTarget({ ...data.metadata, role: identity?.role });
      };
    } catch (err) {
      console.warn('Notification constructor fallback notice:', err);
    }
  };

  const requestSystemNotifPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      alert('System notifications are not supported on this browser.');
      return;
    }
    try {
      let perm = Notification.permission;
      if (perm !== 'granted') {
        try {
          perm = await Notification.requestPermission();
        } catch (reqErr) {
          console.warn('Notification.requestPermission error:', reqErr);
        }
      }

      if (perm === 'granted') {
        setSystemNotifsEnabled(true);
        if ('serviceWorker' in navigator) {
          try {
            const reg = await navigator.serviceWorker.ready;
            const res = await fetch('/api/push/vapid-public-key', { headers: authHeaders });
            if (res.ok) {
              const data = await res.json();
              if (data?.publicKey) {
                const convertedKey = urlBase64ToUint8Array(data.publicKey);
                const sub = await reg.pushManager.subscribe({
                  userVisibleOnly: true,
                  applicationServerKey: convertedKey
                });
                await fetch('/api/push/subscribe', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', ...authHeaders },
                  body: JSON.stringify({ subscription: sub })
                });
              }
            }
          } catch (e) {
            console.warn('Web push subscription registration notice:', e);
          }
        }
        await triggerDeviceNotification('HOC System Notifications Enabled', {
          body: 'You will now receive system notifications for new orders, stage changes, and dispatches.',
          icon: '/icons/icon-192.png'
        });
      } else {
        setSystemNotifsEnabled(false);
        alert('Notification permission was denied or restricted. You can enable notifications in your browser settings.');
      }
    } catch (err: any) {
      console.warn('Notification permission request exception:', err);
      alert('Notification permission could not be completed in this browser context. In-app notifications are fully active.');
    }
  };

  const sendTestNotification = async () => {
    try {
      await fetch('/api/push/test-notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders }
      });
      await triggerDeviceNotification('HOC Test Notification', {
        body: 'Push and in-app system notification test succeeded!',
        icon: '/icons/icon-192.png'
      });
    } catch (err) {
      console.warn('Test notification send error:', err);
    }
  };

  // System notifications are sent by the service worker push handler. Do not replay
  // unread history here: remounts/reloads used to re-notify the same records.


  // Deep Link Service Worker Notification Message Handler
  useEffect(() => {
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'HOC_NOTIFICATION_CLICK') {
        const metadata = event.data.metadata || {};
        openNotificationTarget({ ...metadata, role: metadata.role || identity?.role });
      }
    };
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
      return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    }
  }, [identity?.role]);

  // Desktop Floating Document Picture-in-Picture Mode (Requirement 3)
  const handleOpenPipWindow = async () => {
    if (typeof window !== 'undefined' && 'documentPictureInPicture' in window) {
      try {
        const pip = await (window as any).documentPictureInPicture.requestWindow({
          width: 420,
          height: 620
        });

        // Copy styles into PiP window
        Array.from(document.styleSheets).forEach(styleSheet => {
          try {
            if (styleSheet.cssRules) {
              const newStyle = pip.document.createElement('style');
              Array.from(styleSheet.cssRules).forEach(rule => {
                newStyle.appendChild(pip.document.createTextNode(rule.cssText));
              });
              pip.document.head.appendChild(newStyle);
            } else if (styleSheet.href) {
              const newLink = pip.document.createElement('link');
              newLink.rel = 'stylesheet';
              newLink.href = styleSheet.href;
              pip.document.head.appendChild(newLink);
            }
          } catch {
            // Ignore cross-origin CSS restrictions
          }
        });

        pip.document.body.className = 'bg-slate-950 text-white font-sans p-4 antialiased overflow-y-auto';

        pip.addEventListener('pagehide', () => {
          setPipContainer(null);
        });

        setPipContainer(pip.document.body);
        setOpen(false);
      } catch (e) {
        console.warn('Document PiP window error, opening popout window:', e);
        fallbackPopout();
      }
    } else {
      fallbackPopout();
    }
  };

  const fallbackPopout = () => {
    try {
      const pop = window.open('', 'HOC_Pip_Notifications', 'width=420,height=620,resizable=yes,scrollbars=yes');
      if (pop) {
        const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] || character));
        const notifsHtml = notifications.map(n => `
          <div data-payload="${encodeURIComponent(JSON.stringify({ ...n, role: identity?.role }))}" onclick="window.opener && window.opener.postMessage({type:'HOC_NOTIFICATION_POPUP_CLICK',metadata:JSON.parse(decodeURIComponent(this.dataset.payload))}, '*')" style="background:#1e293b; border:1px solid #334155; padding:10px; border-radius:8px; margin-bottom:8px; cursor:pointer">
            <div style="font-weight:bold; color:#f59e0b; font-size:12px;">${escapeHtml(n.title)}</div>
            <div style="color:#e2e8f0; font-size:11px; margin-top:4px;">${escapeHtml(n.message)}</div>
            <div style="color:#94a3b8; font-size:9px; margin-top:6px;">${escapeHtml(new Date(n.createdAt).toLocaleString())}</div>
          </div>
        `).join('') || '<div style="color:#94a3b8; text-align:center; padding:20px;">No notifications.</div>';

        pop.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>HOC Floating Notification Window</title>
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
            </head>
            <body style="background:#0f172a; color:#f8fafc; padding:16px; font-family:system-ui,sans-serif; font-size:12px;">
              <div style="display:flex; align-items:center; justify-content:space-between; padding-bottom:12px; margin-bottom:12px; border-bottom:1px solid #334155;">
                <h2 style="font-weight:800; color:#fbbf24; font-size:14px; margin:0;">HOC Live Notification Feed</h2>
                <span style="font-size:10px; background:rgba(245,158,11,0.2); color:#fcd34d; padding:2px 8px; border-radius:9999px; border:1px solid rgba(245,158,11,0.3);">Floating Mode</span>
              </div>
              <p style="color:#94a3b8; font-size:11px; margin-bottom:12px;">Live synchronized notification feed active.</p>
              <div id="popout-content">${notifsHtml}</div>
            </body>
          </html>
        `);
        pop.document.close();
        setOpen(false);
      } else {
        alert('Popout window blocked. Please allow popups for HOC Website.');
      }
    } catch {
      alert('Could not open floating notification window.');
    }
  };

  const pendingAlert = blockingAlerts[0];
  useEffect(() => {
    if (!pendingAlert?.id || typeof window === 'undefined') return;
    const AudioContextConstructor = window.AudioContext || (window as any).webkitAudioContext;
    const context = AudioContextConstructor ? new AudioContextConstructor() : null;
    const playTone = () => {
      if (!context) return;
      if (context.state === 'suspended') void context.resume().catch(() => {});
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(620, now);
      oscillator.frequency.linearRampToValueAtTime(1180, now + 0.34);
      oscillator.frequency.linearRampToValueAtTime(620, now + 0.68);
      oscillator.frequency.linearRampToValueAtTime(1180, now + 1.02);
      oscillator.frequency.linearRampToValueAtTime(620, now + 1.36);
      gain.gain.setValueAtTime(0.32, now); // approximately one-third of full Web Audio gain
      gain.gain.setValueAtTime(0.32, now + 1.28);
      gain.gain.linearRampToValueAtTime(0.001, now + 1.42);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + 1.45);
    };
    try { navigator.vibrate?.([650, 120, 650, 120, 650]); } catch { /* Vibration is optional on unsupported browsers. */ }
    playTone();
    const timer = window.setInterval(() => {
      playTone();
      try { navigator.vibrate?.([650, 120, 650, 120, 650]); } catch { /* Browser vibration permissions vary. */ }
    }, 2200);
    return () => {
      window.clearInterval(timer);
      try { navigator.vibrate?.(0); } catch { /* Ignore unsupported vibration cancellation. */ }
      if (context) void context.close().catch(() => {});
    };
  }, [pendingAlert?.id]);
  useEffect(() => {
    const role = String(identity?.role || '').toUpperCase();
    if (!['SALES_REPRESENTATIVE', 'SALES_REP', 'SALES_HEAD', 'MAIN_ADMIN', 'ADMIN', 'SUPER_ADMIN'].includes(role)) return;
    if (loadedNoticeIdentityRef.current !== identity?.role + ':' + identity?.id) return;
    publishSalesCardNotices([...blockingAlerts.map(alert => ({ ...alert, requiresAcknowledgement: true })), ...notifications]);
    return () => publishSalesCardNotices([]);
  }, [identity?.role, identity?.id, blockingAlerts, notifications]);

  const pending = pendingAlert || notifications.find(n => n.requiresAcknowledgement && !n.acknowledged);
  // Review polling is intentionally silent; only durable recipient alerts block work.
  const blockingPending = pendingAlert;
  const pendingColor = pendingAlert?.eventType === 'ORDER_MODIFIED' ? (pendingAlert.colorVariant || 'admin-edit') : pendingAlert?.eventType === 'ORDER_CANCELLATION_REQUESTED' ? 'cancel-request' : pendingAlert?.eventType === 'ORDER_CANCELLED' ? 'cancellation' : (pending?.colorVariant || 'cancellation');
  const blockingCardClassName = `flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 p-4 shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:p-6 ${pendingColor === 'admin-edit' ? 'border-emerald-700 bg-emerald-50 text-emerald-950' : pendingColor === 'rep-edit' ? 'border-sky-700 bg-sky-50 text-sky-950' : pendingColor === 'cancel-request' ? 'border-rose-600 bg-rose-50 text-rose-950' : 'border-white bg-rose-600 text-white'}`;
  const unread = unreadCount;

  useEffect(() => {
    if (!blockingPending || typeof document === 'undefined') return;
    const appRoot = document.getElementById('root') as (HTMLElement & { inert?: boolean }) | null;
    const previousInert = appRoot?.inert;
    const previousAriaHidden = appRoot?.getAttribute('aria-hidden');
    const previousBodyOverflow = document.body.style.overflow;
    if (appRoot) {
      appRoot.inert = true;
      appRoot.setAttribute('aria-hidden', 'true');
    }
    document.body.style.overflow = 'hidden';
    const previousHistoryState = window.history.state;
    const historySentinel = {
      ...(previousHistoryState && typeof previousHistoryState === 'object' ? previousHistoryState : {}),
      __hocBlockingAlert: String(blockingPending.eventId || blockingPending.id)
    };
    const restoreBlockingHistory = () => {
      window.history.forward();
    };
    window.history.pushState(historySentinel, '', window.location.href);
    window.addEventListener('popstate', restoreBlockingHistory);
    const focusTimer = window.setTimeout(() => alertActionRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('popstate', restoreBlockingHistory);
      if (window.history.state?.__hocBlockingAlert === historySentinel.__hocBlockingAlert) {
        window.history.replaceState(previousHistoryState, '', window.location.href);
      }
      if (appRoot) {
        appRoot.inert = Boolean(previousInert);
        if (previousAriaHidden === null) appRoot.removeAttribute('aria-hidden');
        else appRoot.setAttribute('aria-hidden', previousAriaHidden);
      }
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [blockingPending?.id]);

  const handleBlockingDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = Array.from(alertDialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])') || []);
    if (!controls.length) { event.preventDefault(); return; }
    if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
    else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
  };

  const acknowledge = async (notification: DashboardNotification) => {
    setBusyId(notification.id);
    setAlertActionError('');
    try {
      const endpoint = 'eventType' in notification && ['ORDER_CANCELLED', 'ORDER_CANCELLATION_REQUESTED', 'ORDER_MODIFIED'].includes(String(notification.eventType || ''))
        ? `/api/admin/alerts/${encodeURIComponent(notification.id)}/acknowledge`
        : `/api/notifications/${encodeURIComponent(notification.id)}/acknowledge`;
      const response = await fetch(endpoint, { method: 'POST', headers: authHeaders, credentials: 'same-origin' });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(String(failure?.message || failure?.error || `Could not acknowledge notification (${response.status})`));
      }
      if ('eventType' in notification) {
        const data = await response.json();
        const alert = data?.alert;
        const acknowledgedEventId = String(alert?.eventId || notification.eventId || notification.id);
        const acknowledgedKeys = [acknowledgedEventId, notification.id, notification.alertId, alert?.id]
          .filter(Boolean).map(String);
        acknowledgedKeys.forEach(key => locallyAcknowledgedEventIdsRef.current.add(key));
        alertLoadSequenceRef.current += 1;
        const target = { ...notification, ...(alert || {}), orderId: alert?.orderId || notification.orderId, masterOrderId: alert?.orderId || notification.masterOrderId || notification.orderId, role: identity?.role };
        setBlockingAlerts(previous => previous.filter(item => ![item.eventId, item.id, item.alertId]
          .some(value => value != null && locallyAcknowledgedEventIdsRef.current.has(String(value)))));
        setNotifications(previous => previous.map(item => {
          const matchesAcknowledgedAlert = [item.eventId, item.id, item.alertId]
            .some(value => value != null && acknowledgedKeys.includes(String(value)));
          return matchesAcknowledgedAlert ? { ...item, acknowledged: true, requiresAcknowledgement: false, read: true } : item;
        }));
        if (target.orderId || target.masterOrderId) openNotificationTarget(target);
      }
      await load();
    } catch (error) {
      setAlertActionError(error instanceof Error ? error.message : 'Could not save acknowledgement. Check the connection and retry.');
    } finally {
      setBusyId('');
    }
  };

  const markRead = async (notification: DashboardNotification) => {
    try {
      await fetch(`/api/notifications/${encodeURIComponent(notification.id)}/read`, { method: 'POST', headers: authHeaders, credentials: 'same-origin' });
      await load();
    } catch {
      // Retry automatically on next refresh
    }
  };

  const openNotification = (notification: DashboardNotification) => {
    if (!notification.read) void markRead(notification);
    const target = { ...notification, role: identity?.role };
    openNotificationTarget(target);
    setOpen(false);
  };

  useEffect(() => {
    const onPopupMessage = (event: MessageEvent) => {
      if (event.data?.type === 'HOC_NOTIFICATION_POPUP_CLICK' && event.data.metadata) {
        const notification = notifications.find(item => item.id === event.data.metadata.id);
        if (notification && !notification.read) void markRead(notification);
        openNotificationTarget({ ...event.data.metadata, role: identity?.role });
      }
    };
    window.addEventListener('message', onPopupMessage);
    return () => window.removeEventListener('message', onPopupMessage);
  }, [identity?.role, notifications]);

  if (!identity) return null;

  if (!identity) return null;

  // Requirement 5: Asia/Kolkata Calendar Days Grouping (Today, Yesterday, Previous Day)
  const getIstCalendarDateString = (d: Date | string | number = new Date()): string => {
    try {
      const dateObj = new Date(d);
      if (isNaN(dateObj.getTime())) return '';
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(dateObj);
    } catch {
      return '';
    }
  };

  const nowObj = new Date();
  const todayIstStr = getIstCalendarDateString(nowObj);
  const yesterdayIstStr = getIstCalendarDateString(nowObj.getTime() - 24 * 60 * 60 * 1000);
  const withinRetention = notifications.filter(item => {
    const timestamp = new Date(item.createdAt).getTime();
    return Number.isFinite(timestamp) && timestamp >= nowObj.getTime() - 72 * 60 * 60 * 1000;
  });
  const groupToday = withinRetention.filter(item => getIstCalendarDateString(item.createdAt) === todayIstStr);
  const groupYesterday = withinRetention.filter(item => getIstCalendarDateString(item.createdAt) === yesterdayIstStr);
  const groupOlderHistory = withinRetention.filter(item => {
    const day = getIstCalendarDateString(item.createdAt);
    return day !== todayIstStr && day !== yesterdayIstStr;
  });
  const groupedOlderHistory = Object.entries(groupOlderHistory.reduce((groups: Record<string, DashboardNotification[]>, item) => {
    const day = getIstCalendarDateString(item.createdAt);
    (groups[day] ||= []).push(item);
    return groups;
  }, {})).sort(([left], [right]) => right.localeCompare(left));

  const mainNotificationContent = (
    <div className="flex h-full min-h-0 flex-col text-xs">
      <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-2 border-b border-slate-700 !bg-slate-950 px-3 py-3 !text-white shadow-md sm:px-4">
        <div>
          <h2 className="font-extrabold text-white text-sm sm:text-base">Notification Center</h2>
          <p className="text-[11px] text-slate-300">Live order & workflow updates (Asia/Kolkata)</p>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Desktop PiP Button (Requirement 3) */}
          <button
            type="button"
            onClick={handleOpenPipWindow}
            title="Open Desktop Floating Notification Window (PiP)"
            className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Monitor className="w-3.5 h-3.5 text-amber-600" />
            <span className="hidden sm:inline">Floating PiP</span>
          </button>

          {/* System Push Notification Button (Requirement 4) */}
          <button
            type="button"
            onClick={requestSystemNotifPermission}
            title={systemNotifsEnabled ? 'System Notifications Active' : 'Enable Device Push Notifications'}
            className={`px-2.5 py-1 border rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
              systemNotifsEnabled
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
            }`}
          >
            <Volume2 className={`w-3.5 h-3.5 ${systemNotifsEnabled ? 'text-emerald-600' : 'text-slate-500'}`} />
            <span className="hidden sm:inline">{systemNotifsEnabled ? 'Push Active' : 'Enable Push'}</span>
          </button>

          {canEditCurrentPage && <button
            type="button"
            onClick={() => {
              setOpen(false);
              window.dispatchEvent(new CustomEvent('hoc:open-page-design-editor'));
            }}
            title="Edit the current page"
            aria-label="Open Theme Editor for the current page"
            className="px-2.5 py-1 border border-indigo-300 rounded-xl bg-indigo-50 text-indigo-900 hover:bg-indigo-100 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Paintbrush className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Theme Editor</span>
          </button>}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-red-700 bg-red-600 p-1 text-white shadow-sm transition-colors hover:bg-red-500 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">

      {/* Requirement 5: Today / Yesterday / Older groups */}
      <details open className="space-y-2">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-extrabold text-[11px] uppercase tracking-wide text-amber-900"><span>Today (${todayIstStr})</span><span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-black text-slate-950">{groupToday.length}</span></summary>
        {groupToday.length === 0 ? <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center text-xs text-slate-500">No new notifications today.</div> : groupToday.map(item => (
          <article key={item.id} onClick={() => openNotification(item)} className={`cursor-pointer rounded-xl border p-3 transition-colors ${item.colorVariant === 'cancellation' ? 'border-rose-300 bg-rose-50' : item.colorVariant === 'admin-edit' ? 'border-emerald-200 bg-emerald-50' : item.colorVariant === 'rep-edit' ? 'border-sky-200 bg-sky-50' : 'border-slate-200 bg-slate-50 hover:bg-slate-100/80'}`}>
            <div className="flex items-start justify-between gap-2"><strong className="text-xs font-bold text-slate-950">{item.title}</strong>{item.read ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" /> : <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-rose-600" />}</div>
            <p className="mt-1 whitespace-pre-wrap text-xs font-medium leading-relaxed text-slate-700">{item.message}</p><p className="mt-2 flex items-center gap-1 text-[10px] text-slate-500"><Clock3 className="h-3 w-3" />{new Date(item.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
          </article>
        ))}
      </details>
      <details className="space-y-2 border-t border-slate-200 pt-2">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800"><span>Yesterday (${yesterdayIstStr})</span><span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-black">{groupYesterday.length}</span></summary>
        {groupYesterday.map(item => <article key={item.id} onClick={() => openNotification(item)} className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 p-3 hover:bg-slate-100"><div className="flex items-start justify-between gap-2"><strong className="text-xs font-semibold text-slate-900">{item.title}</strong>{item.read ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <span className="h-2 w-2 rounded-full bg-rose-600" />}</div><p className="mt-1 whitespace-pre-wrap text-xs leading-normal text-slate-700">{item.message}</p><p className="mt-1 text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p></article>)}
      </details>
      <details className="space-y-2 border-t border-slate-200 pt-2">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800"><span>Older</span><span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-black">{groupOlderHistory.length}</span></summary>
        {groupedOlderHistory.map(([day, dayNotifications]) => <div key={day} className="space-y-2"><div className="flex items-center justify-between rounded-xl border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800"><span>{day} (Asia/Kolkata)</span><span>{dayNotifications.length}</span></div>{dayNotifications.map(item => <article key={item.id} onClick={() => openNotification(item)} className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 p-3 opacity-90 hover:opacity-100"><div className="flex items-start justify-between gap-2"><strong className="text-xs font-semibold text-slate-900">{item.title}</strong>{item.read ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <span className="h-2 w-2 rounded-full bg-rose-600" />}</div><p className="mt-1 whitespace-pre-wrap text-xs leading-normal text-slate-700">{item.message}</p><p className="mt-1 text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p></article>)}</div>)}
      </details>

      {hasMore && (
        <button
          type="button"
          onClick={() => void loadOlder()}
          disabled={loadingOlder}
          className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
        >
          {loadingOlder ? 'Loading older history…' : 'Load more historical notifications'}
        </button>
      )}
      </div>
    </div>
  );

  return (
    <>
      {/* 1. 3D Animated Floating Notification Bell (Requirement 1) */}
      <div
        data-mobile-floating-dock="notifications"
        className="fixed z-[80] select-none pointer-events-none"
        style={{
          top: `${top}px`,
          left: side === 'left' ? '12px' : 'auto',
          right: side === 'right' ? '12px' : 'auto',
          ...(mobileDockBottom !== null ? { bottom: `${mobileDockBottom}px` } : {}),
          transition: isDragging
            ? 'none'
            : 'top 0.25s cubic-bezier(0.2, 0, 0, 1), left 0.25s cubic-bezier(0.2, 0, 0, 1), right 0.25s cubic-bezier(0.2, 0, 0, 1)',
        }}
      >
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={event => {
            if (suppressBellClickRef.current) {
              event.preventDefault();
              suppressBellClickRef.current = false;
              return;
            }
            setOpen(true);
          }}
          aria-label="Open notifications"
          title="Open notifications. Drag along the edge on desktop."
          className={`pointer-events-auto touch-none relative flex items-center justify-center rounded-full
            w-12 h-12 sm:w-16 sm:h-16
            theme-notification-bell-shell
            p-[2px] shadow-[0_10px_25px_-5px_rgba(245,158,11,0.5),0_8px_10px_-6px_rgba(0,0,0,0.3)]
            hover:shadow-[0_15px_30px_-5px_rgba(245,158,11,0.7),0_10px_12px_-5px_rgba(0,0,0,0.4)]
            hover:scale-105 active:scale-95 transition-all duration-200 cursor-grab active:cursor-grabbing
            group select-none`}
        >
          {/* Outer glowing halo ring */}
          <span className={`absolute -inset-1 rounded-full theme-notification-bell-halo opacity-75 blur-xs group-hover:opacity-100 transition-opacity ${unread > 0 ? 'animate-pulse' : ''}`} />
          
          {/* Inner 3D glossy metallic sphere */}
          <span className="relative w-full h-full rounded-full theme-notification-bell-core flex items-center justify-center overflow-hidden shadow-inner">
            {/* Top glossy light reflection curve */}
            <span className="absolute top-0 left-0 right-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent rounded-t-full pointer-events-none" />

            {/* 3D Bell Icon with ringing animation when unread > 0 */}
            <svg 
              className={`w-6 h-6 sm:w-8 sm:h-8 theme-notification-bell-icon ${
                unread > 0 ? 'animate-[bounce_2s_infinite]' : 'group-hover:rotate-12 transition-transform'
              }`} 
              viewBox="0 0 24 24" 
              fill="currentColor" 
              stroke="currentColor" 
              strokeWidth="0.5"
            >
              <path d="M12 2a2 2 0 0 0-2 2v1.071c-3.128.535-5.5 3.25-5.5 6.429v4.286L3 17v1h18v-1l-1.5-1.214V11.5c0-3.179-2.372-5.894-5.5-6.429V4a2 2 0 0 0-2-2zm-3 17a3 3 0 0 0 6 0H9z" />
            </svg>
          </span>

          {/* Red unread count badge bubble */}
          {unread > 0 && (
            <span
              data-notification-count-badge="true"
              className="absolute -top-2.5 -right-2.5 sm:-top-3 sm:-right-3 z-20 min-w-[22px] sm:min-w-[26px] h-[22px] sm:h-[26px] px-1 rounded-full bg-gradient-to-r from-rose-500 to-red-600 border-2 border-white text-center text-[10px] sm:text-[11px] font-black leading-none flex items-center justify-center text-white shadow-lg"
            >
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>
      </div>

      {/* Render Document PiP Portal if active */}
      {pipContainer && ReactDOM.createPortal(mainNotificationContent, pipContainer)}

      {/* Standard In-App Notification Modal Shade */}
      {open && !pipContainer && (
        <div 
          data-theme-overlay="true" className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-fade-in" 
          onClick={() => setOpen(false)}
        >
          <section 
            data-theme-surface-level="2" className="flex max-h-[85dvh] min-h-0 w-[min(94vw,440px)] flex-col overflow-hidden rounded-3xl border-2 border-[var(--theme-surface-border-2,#4b5563)] bg-[var(--theme-surface-2,#cbd5e1)] shadow-2xl" 
            aria-label="Notification history"
            onClick={e => e.stopPropagation()}
          >
            {mainNotificationContent}
          </section>
        </div>
      )}

      {/* Fullscreen blocking alert for durable order events. Review polling stays silent. */}
      {blockingPending && typeof document !== 'undefined' && ReactDOM.createPortal(
        <div ref={alertDialogRef} onKeyDown={handleBlockingDialogKeyDown} className="fixed inset-0 z-[2147483647] flex items-center justify-center overscroll-contain bg-slate-950/45 p-3 backdrop-blur-md sm:p-6" role="alertdialog" aria-modal="true" aria-labelledby="required-order-alert-title" aria-describedby="required-order-alert-message">
          <div className={blockingCardClassName}>
            <div className={`mb-3 inline-flex rounded-full border-2 px-4 py-1.5 text-sm font-black uppercase tracking-widest ${pendingColor === 'admin-edit' ? 'border-emerald-800 bg-emerald-200 text-emerald-950' : pendingColor === 'rep-edit' ? 'border-sky-800 bg-sky-200 text-sky-950' : pendingColor === 'cancel-request' ? 'border-rose-700 bg-rose-200 text-rose-950' : 'border-white bg-white text-rose-800'}`}>
              {pendingAlert?.eventType === 'ORDER_MODIFIED' ? 'Order Edit · Review Required' : pendingAlert?.eventType === 'ORDER_CANCELLATION_REQUESTED' ? 'Order Cancellation Request · Review Required' : 'Order Cancelled · Review Required'}
            </div>
            <h1 id="required-order-alert-title" className="text-2xl font-black sm:text-4xl">{String(blockingPending.masterOrderId || blockingPending.orderId || blockingPending.title)}</h1>
            {blockingPending.customerShopName && <p className="mt-1 text-xl font-black sm:text-2xl">{blockingPending.customerShopName}</p>}
            <p className="mt-2 text-sm font-bold">Review required</p>
            <div id="required-order-alert-message" className={`mt-2 max-h-[45dvh] overflow-y-auto rounded-xl border-2 p-1.5 text-xs font-semibold leading-snug sm:p-2 sm:text-sm ${pendingColor === 'admin-edit' ? 'border-emerald-300 bg-white text-slate-950' : pendingColor === 'rep-edit' ? 'border-sky-300 bg-white text-slate-950' : pendingColor === 'cancel-request' ? 'border-rose-300 bg-white text-slate-950' : 'border-white bg-white text-slate-950'}`}>
              {blockingPending.eventType === 'ORDER_MODIFIED' ? <>
                {(() => {
                  const editor = getOrderEditEditor(blockingPending);
                  return <p><strong>Edited by:</strong> {editor.name}{editor.role ? ` (${editor.role})` : ''}</p>;
                })()}
                {blockingPending.createdAt && <p><strong>Time:</strong> {new Date(blockingPending.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (Asia/Kolkata)</p>}
                <div className="mt-2 space-y-1.5">
                  {(blockingPending.changeRows || []).some(row => row.oldLine) && <section className="w-full overflow-x-auto rounded-lg border border-rose-300 bg-rose-50 p-1">
                    <strong className="mb-0.5 block text-xs sm:text-sm">Old order line</strong>
                    <div className="space-y-0.5">
                      {(blockingPending.changeRows || []).map(row => row.oldLine && <p key={`old-${row.rowNumber}`} className="m-0 min-w-max whitespace-nowrap text-xs leading-tight sm:text-sm">
                        <strong>Row {row.rowNumber}</strong> · {row.oldLine.supplyType} · {getOrderReviewSpecification(row.oldLine)} · {row.oldLine.quantity} {row.oldLine.unit}{identity?.role?.toUpperCase() === 'ACCOUNTING' && row.oldLine.price && row.oldLine.price !== '—' && <> · Price {row.oldLine.price}</>}
                      </p>)}
                    </div>
                  </section>}
                  {(blockingPending.changeRows || []).some(row => row.newLine) && <section className="w-full overflow-x-auto rounded-lg border border-emerald-300 bg-emerald-50 p-1">
                    <strong className="mb-0.5 block text-xs sm:text-sm">New order line</strong>
                    <div className="space-y-0.5">
                      {(blockingPending.changeRows || []).map(row => row.newLine && <p key={`new-${row.rowNumber}`} className="m-0 min-w-max whitespace-nowrap text-xs leading-tight sm:text-sm">
                        <strong>Row {row.rowNumber}</strong> · {row.newLine.supplyType} · {getOrderReviewSpecification(row.newLine)} · {row.newLine.quantity} {row.newLine.unit}{identity?.role?.toUpperCase() === 'ACCOUNTING' && row.newLine.price && row.newLine.price !== '—' && <> · Price {row.newLine.price}</>}
                      </p>)}
                    </div>
                  </section>}
                  {(!blockingPending.changeRows || blockingPending.changeRows.length === 0) && getOrderEditFallbackChanges(blockingPending.details, identity?.role?.toUpperCase() === 'ACCOUNTING').map((line, index) => <p key={index}>{line}</p>)}
                  {(!blockingPending.changeRows || blockingPending.changeRows.length === 0) && getOrderEditFallbackChanges(blockingPending.details, identity?.role?.toUpperCase() === 'ACCOUNTING').length === 0 && <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950">This older review event does not contain an order-line snapshot. The order record remains unchanged by this review screen.</p>}
                </div>
              </> : <>
                <p><strong>Order ID:</strong> {String(blockingPending.masterOrderId || blockingPending.orderId || '')}</p>
                {blockingPending.customerShopName && <p><strong>Party:</strong> {blockingPending.customerShopName}</p>}
                {blockingPending.updatedBy && <p><strong>Requested by:</strong> {blockingPending.updatedBy}{blockingPending.updatedByRole ? ` (${blockingPending.updatedByRole})` : ''}</p>}
                {blockingPending.createdAt && <p><strong>Time:</strong> {new Date(blockingPending.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (Asia/Kolkata)</p>}
                <p>{blockingPending.message}</p>
              </>}
            </div>
            <p className={`mt-4 text-sm font-bold ${pendingColor === 'admin-edit' ? 'text-emerald-950' : pendingColor === 'rep-edit' ? 'text-sky-950' : pendingColor === 'cancel-request' ? 'text-rose-950' : 'text-white'}`}>
              {pendingAlert?.eventType === 'ORDER_CANCELLATION_REQUESTED' ? 'Review the request; it remains pending until Admin decides. Acknowledge to continue.' : 'Review the order update, then acknowledge to continue work.'}
            </p>
            {pendingAlert && <button ref={alertActionRef} type="button" disabled={busyId === pendingAlert.id} onClick={() => void acknowledge(pendingAlert)} className={`mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 px-5 py-3 font-black disabled:cursor-wait disabled:opacity-60 ${pendingColor === 'admin-edit' ? 'border-emerald-800 bg-emerald-700 text-white hover:bg-emerald-800' : pendingColor === 'rep-edit' ? 'border-sky-800 bg-sky-700 text-white hover:bg-sky-800' : pendingColor === 'cancel-request' ? 'border-rose-800 bg-rose-700 text-white hover:bg-rose-800' : 'border-white bg-white text-rose-800 hover:bg-rose-50'}`}>
              <Check className="h-5 w-5" />{busyId === pendingAlert.id ? 'Saving acknowledgement…' : 'Review / Acknowledge'}
            </button>}
            {alertActionError && <p role="status" className="mt-2 rounded-lg bg-white px-3 py-2 text-sm font-bold text-rose-800">{alertActionError}</p>}
          </div>
        </div>, document.body
      )}
    </>
  );
};

