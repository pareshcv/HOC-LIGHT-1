import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Check, Clock3, X } from 'lucide-react';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import { useCatalogue } from '../../context/CatalogueContext';

interface DashboardNotification {
  id: string;
  title: string;
  message: string;
  type?: string;
  colorVariant?: 'cancellation' | 'admin-edit' | 'rep-edit' | 'standard';
  requiresAcknowledgement?: boolean;
  acknowledged?: boolean;
  read?: boolean;
  createdAt: string;
  masterOrderId?: string;
  customerShopName?: string;
  customerName?: string;
  details?: string[];
  targetDepartment?: string;
  targetStage?: string;
  targetDivision?: string;
}

interface BlockingAlert extends DashboardNotification {
  eventType?: string;
  orderId?: string;
}

export const NotificationCenter: React.FC = () => {
  const { currentUser, currentRep, memberUser, memberRole, role } = useCustomerAuth();
  const { isAdminAuthenticated } = useCatalogue();
  const [notifications, setNotifications] = useState<DashboardNotification[]>([]);
  const [blockingAlerts, setBlockingAlerts] = useState<BlockingAlert[]>([]);
  const [alertStateReady, setAlertStateReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [showOlder, setShowOlder] = useState(false);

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
        : readToken('hoc_member_token') || readToken('hoc_rep_token') || readToken('hoc_customer_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [identity?.role]);

  const load = useCallback(async () => {
    if (!identity) return;
    try {
      const requestOptions: RequestInit = { headers: authHeaders, credentials: 'same-origin' };
      const [response, alertResponse] = await Promise.all([
        fetch('/api/notifications?limit=100&offset=0', requestOptions),
        fetch(`/api/admin/alerts?role=${encodeURIComponent(String(identity.role))}`, requestOptions)
      ]);
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) {
          setNotifications(previous => {
            const pageIds = new Set(data.map((item: DashboardNotification) => item.id));
            return [...data, ...previous.filter(item => !pageIds.has(item.id))];
          });
          setHasMore(data.length === 100);
        }
      }
      if (alertResponse.ok) {
        const data = await alertResponse.json();
        if (Array.isArray(data)) setBlockingAlerts(data.filter((item: BlockingAlert) => item.eventType === 'ORDER_CANCELLED'));
        setAlertStateReady(true);
      }
    } catch {
      // Keep the latest server-confirmed notification state visible during transient network loss.
    }
  }, [identity, authHeaders]);

  const loadOlder = async () => {
    if (!identity || !hasMore || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const response = await fetch(`/api/notifications?limit=100&offset=${notifications.length}`, {
        headers: authHeaders,
        credentials: 'same-origin'
      });
      if (!response.ok) throw new Error('Could not load notification history');
      const data = await response.json();
      if (Array.isArray(data)) {
        setNotifications(previous => {
          const existingIds = new Set(previous.map(item => item.id));
          return [...previous, ...data.filter((item: DashboardNotification) => !existingIds.has(item.id))];
        });
        setHasMore(data.length === 100);
      }
    } catch {
      // Keep the existing history available when paging temporarily fails.
    } finally {
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    if (!identity) {
      setNotifications([]);
      setHasMore(false);
      setBlockingAlerts([]);
      setAlertStateReady(false);
      return;
    }
    void load();
    const interval = window.setInterval(() => void load(), 10000);
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [identity, load]);

  useEffect(() => {
    const openNotifications = () => setOpen(true);
    window.addEventListener('hoc-open-notification-shade', openNotifications);
    return () => window.removeEventListener('hoc-open-notification-shade', openNotifications);
  }, []);

  const pendingAlert = blockingAlerts[0];
  const pending = pendingAlert || notifications.find(n => n.requiresAcknowledgement && !n.acknowledged);
  // Only show a blocking notice after the server confirms it is pending.
  const blockingPending = alertStateReady ? pending : null;
  const pendingColor = pendingAlert ? 'cancellation' : (pending?.colorVariant || 'cancellation');
  const unread = notifications.filter(n => !n.read).length;

  const acknowledge = async (notification: DashboardNotification) => {
    setBusyId(notification.id);
    try {
      const endpoint = 'eventType' in notification && notification.eventType === 'ORDER_CANCELLED'
        ? `/api/admin/alerts/${encodeURIComponent(notification.id)}/acknowledge`
        : `/api/notifications/${encodeURIComponent(notification.id)}/acknowledge`;
      const response = await fetch(endpoint, { method: 'POST', headers: authHeaders, credentials: 'same-origin' });
      if (!response.ok) throw new Error('Could not acknowledge notification');
      if ('eventType' in notification && notification.eventType === 'ORDER_CANCELLED') {
        const data = await response.json();
        const alert = data?.alert;
        if (alert?.orderId) {
          window.dispatchEvent(new CustomEvent('hoc-navigate-order', {
            detail: { orderId: String(alert.orderId), targetDepartment: alert.targetDepartment, targetStage: alert.targetStage, targetDivision: alert.targetDivision }
          }));
        }
      }
      await load();
    } catch {
      // Leave the blocking alert open unless the server confirms its persistent acknowledgement.
    } finally {
      setBusyId('');
    }
  };

  const markRead = async (notification: DashboardNotification) => {
    try {
      await fetch(`/api/notifications/${encodeURIComponent(notification.id)}/read`, { method: 'POST', headers: authHeaders, credentials: 'same-origin' });
      await load();
    } catch {
      // Retry automatically on the next refresh.
    }
  };

  const [pos, setPos] = useState<{ side: 'left' | 'right'; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);
  const [dragStartY, setDragStartY] = useState(0);
  const [initialY, setInitialY] = useState(80);

  useEffect(() => {
    if (typeof window !== 'undefined' && !pos) {
      setPos({ side: 'right', y: 80 });
    }
  }, [pos]);

  const handlePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!pos) return;
    setDragging(true);
    setHasDragged(false);
    setDragStartY(e.clientY);
    setInitialY(pos.y);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging || !pos) return;
    const deltaY = e.clientY - dragStartY;
    const newY = initialY + deltaY;

    if (Math.abs(deltaY) > 3) {
      setHasDragged(true);
    }

    // Determine side based on clientX (left half vs right half of screen)
    const side = e.clientX < window.innerWidth / 2 ? 'left' : 'right';

    // Clamp Y strictly to screen edges (upper, middle, lower)
    const minY = 60;
    const maxY = window.innerHeight - 80;
    const clampedY = Math.max(minY, Math.min(newY, maxY));

    setPos({ side, y: clampedY });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragging) {
      setDragging(false);
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    if (hasDragged) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    setOpen(value => !value);
  };

  if (!identity) return null;

  return (
    <>
      <div 
        className={`fixed z-[80] select-none ${isAdminAuthenticated ? 'admin-mobile-notification' : ''}`}
        style={{
          ...(pos?.side === 'left' ? { left: '12px' } : { right: '12px' }),
          top: `${pos?.y ?? 80}px`
        }}
      >
        <button
          type="button"
          onClick={handleClick}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          aria-label="Open notifications (Hold and drag along edge)"
          title="Hold and drag up/down along screen edge"
          className="relative flex h-12 w-12 items-center justify-center rounded-full border-2 border-slate-900 bg-white text-slate-900 shadow-2xl hover:bg-slate-50 cursor-grab active:cursor-grabbing transition-transform active:scale-105 touch-none"
        >
          <Bell className="h-6 w-6" />
          {unread > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-rose-600 px-1 text-center text-[10px] font-black leading-5 text-white">{unread > 99 ? '99+' : unread}</span>}
        </button>
      </div>

      {open && (() => {
        const isToday = (dateString: string) => {
          try {
            const d = new Date(dateString);
            const now = new Date();
            return d.getFullYear() === now.getFullYear() &&
                   d.getMonth() === now.getMonth() &&
                   d.getDate() === now.getDate();
          } catch {
            return false;
          }
        };

        const todayNotifications = notifications.filter(item => isToday(item.createdAt));
        const olderNotifications = notifications.filter(item => !isToday(item.createdAt));

        return (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-2xs animate-fade-in" onClick={() => setOpen(false)}>
            <section 
              className="max-h-[85dvh] w-[min(94vw,440px)] overflow-y-auto rounded-3xl border-2 border-slate-900 bg-white p-4 sm:p-5 shadow-2xl space-y-3" 
              aria-label="Notification history"
              onClick={e => e.stopPropagation()}
            >
              <header className="mb-2 flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h2 className="font-black text-slate-900 text-base">Today's Notifications</h2>
                  <p className="text-xs text-slate-500">Resets daily at midnight (12:01 AM - Midnight)</p>
                </div>
                <button 
                  type="button" 
                  onClick={() => setOpen(false)} 
                  className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 transition-colors" 
                  aria-label="Close notifications"
                >
                  <X className="h-5 w-5" />
                </button>
              </header>

              {todayNotifications.length === 0 ? (
                <div className="p-4 text-center bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                  <p className="text-sm font-bold text-slate-700">No notifications for today yet.</p>
                  <p className="text-[11px] text-slate-500">Today's shade resets daily at midnight.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {todayNotifications.map(item => (
                    <article key={item.id} onClick={() => !item.read && void markRead(item)} className={`rounded-xl border p-3 ${item.colorVariant === 'cancellation' ? 'border-rose-300 bg-rose-50' : item.colorVariant === 'admin-edit' ? 'border-emerald-200 bg-emerald-50' : item.colorVariant === 'rep-edit' ? 'border-sky-200 bg-sky-50' : 'border-slate-200 bg-slate-50'}`}>
                      <div className="flex items-start justify-between gap-2"><strong className="text-xs text-slate-950">{item.title}</strong>{item.read ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <span className="h-2 w-2 rounded-full bg-blue-600" />}</div>
                      <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">{item.message}</p>
                      <p className="mt-2 flex items-center gap-1 text-[10px] text-slate-500"><Clock3 className="h-3 w-3" />{new Date(item.createdAt).toLocaleString()}</p>
                    </article>
                  ))}
                </div>
              )}

              {/* Show Old Notifications Section */}
              <div className="pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowOlder(v => !v)}
                  className="w-full py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl border border-slate-300 transition-colors flex items-center justify-between"
                >
                  <span>{showOlder ? 'Hide Old Notifications' : `Show Old Notifications (${olderNotifications.length})`}</span>
                  <span className="text-[10px] bg-slate-200 px-2 py-0.5 rounded-full">{showOlder ? '▲' : '▼'}</span>
                </button>

                {showOlder && (
                  <div className="mt-3 space-y-2 pt-2 border-t border-dashed border-slate-200 max-h-[35dvh] overflow-y-auto">
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-1">Previous Days Notifications</p>
                    {olderNotifications.length === 0 ? (
                      <p className="p-3 text-center text-xs text-slate-500 bg-slate-50 rounded-xl">No older notifications found.</p>
                    ) : (
                      olderNotifications.map(item => (
                        <article key={item.id} onClick={() => !item.read && void markRead(item)} className={`rounded-xl border p-3 opacity-90 ${item.colorVariant === 'cancellation' ? 'border-rose-300 bg-rose-50' : item.colorVariant === 'admin-edit' ? 'border-emerald-200 bg-emerald-50' : item.colorVariant === 'rep-edit' ? 'border-sky-200 bg-sky-50' : 'border-slate-200 bg-slate-50'}`}>
                          <div className="flex items-start justify-between gap-2"><strong className="text-xs text-slate-950">{item.title}</strong>{item.read ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <span className="h-2 w-2 rounded-full bg-blue-600" />}</div>
                          <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">{item.message}</p>
                          <p className="mt-2 flex items-center gap-1 text-[10px] text-slate-500"><Clock3 className="h-3 w-3" />{new Date(item.createdAt).toLocaleString()}</p>
                        </article>
                      ))
                    )}
                    {hasMore && (
                      <button type="button" onClick={() => void loadOlder()} disabled={loadingOlder} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60">
                        {loadingOlder ? 'Loading older history…' : 'Load more historical notifications'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>
        );
      })()}

      {blockingPending && (
        <div className={`fixed inset-0 z-[10000] flex items-center justify-center p-4 sm:p-8 ${pendingColor === 'admin-edit' ? 'bg-emerald-100' : pendingColor === 'rep-edit' ? 'bg-sky-100' : 'bg-rose-700'}`} role="alertdialog" aria-modal="true" aria-labelledby="required-order-alert-title" aria-describedby="required-order-alert-message">
          <div className={`w-full max-w-3xl rounded-2xl border-4 p-5 shadow-2xl sm:p-8 ${pendingColor === 'admin-edit' ? 'border-emerald-700 bg-emerald-50 text-emerald-950' : pendingColor === 'rep-edit' ? 'border-sky-700 bg-sky-50 text-sky-950' : 'border-white bg-rose-600 text-white'}`}>
            <div className={`mb-4 inline-flex rounded-full border-2 px-4 py-1.5 text-sm font-black uppercase tracking-widest ${pendingColor === 'admin-edit' ? 'border-emerald-800 bg-emerald-200 text-emerald-950' : pendingColor === 'rep-edit' ? 'border-sky-800 bg-sky-200 text-sky-950' : 'border-white bg-white text-rose-800'}`}>{pendingColor === 'cancellation' ? 'Action Required · Order Cancelled' : pendingColor === 'admin-edit' ? 'Order Updated by Admin' : pendingColor === 'rep-edit' ? 'Order Updated by Sales Representative' : 'Action Required'}</div>
            <h1 id="required-order-alert-title" className="text-2xl font-black sm:text-4xl" style={pendingColor === 'cancellation' ? { WebkitTextStroke: '0.55px #111827', paintOrder: 'stroke fill' } : undefined}>{blockingPending.title}</h1>
            <div id="required-order-alert-message" className={`mt-4 max-h-[48dvh] overflow-y-auto whitespace-pre-wrap rounded-xl border-2 p-4 text-sm font-semibold leading-relaxed sm:p-6 sm:text-base ${pendingColor === 'admin-edit' ? 'border-emerald-300 bg-white text-slate-950' : pendingColor === 'rep-edit' ? 'border-sky-300 bg-white text-slate-950' : 'border-white bg-white text-slate-950'}`}>
              {blockingPending.message}
              {(blockingPending.masterOrderId || ('orderId' in blockingPending ? blockingPending.orderId : undefined)) && <p className="mt-3"><strong>Order ID:</strong> {String(blockingPending.masterOrderId || ('orderId' in blockingPending ? blockingPending.orderId : ''))}</p>}
              {blockingPending.customerShopName && <p><strong>Customer:</strong> {blockingPending.customerShopName}{blockingPending.customerName ? ` · ${blockingPending.customerName}` : ''}</p>}
              {(blockingPending.details || []).map((line, index) => <p key={index}>{line}</p>)}
            </div>
            <p className={`mt-4 text-sm font-bold ${pendingColor === 'admin-edit' ? 'text-emerald-950' : pendingColor === 'rep-edit' ? 'text-sky-950' : 'text-white'}`}>{pendingColor === 'cancellation' ? 'Review the cancellation details, then acknowledge to continue.' : 'Review the order update, then acknowledge to continue.'}</p>
            {pending && <button type="button" disabled={busyId === pending.id} onClick={() => void acknowledge(pending)} className={`mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 px-5 py-3 font-black disabled:cursor-wait disabled:opacity-60 ${pendingColor === 'admin-edit' ? 'border-emerald-800 bg-emerald-700 text-white hover:bg-emerald-800' : pendingColor === 'rep-edit' ? 'border-sky-800 bg-sky-700 text-white hover:bg-sky-800' : 'border-white bg-white text-rose-800 hover:bg-rose-50'}`}>
              <Check className="h-5 w-5" />{busyId === pending.id ? 'Saving acknowledgement…' : 'OK — I have read this notice'}
            </button>}
          </div>
        </div>
      )}
    </>
  );
};
