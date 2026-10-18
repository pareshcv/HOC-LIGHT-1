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
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState('');

  const identity = useMemo(() => {
    if (isAdminAuthenticated) return { id: 'member-admin-1', role: 'MAIN_ADMIN' };
    if (memberUser?.id) return { id: memberUser.id, role: memberRole || memberUser.role || 'STAFF' };
    if (currentRep?.id) return { id: currentRep.id, role: 'SALES_REPRESENTATIVE' };
    if (currentUser?.id) return { id: currentUser.id, role: 'CUSTOMER' };
    return null;
  }, [currentUser?.id, currentRep?.id, isAdminAuthenticated, memberRole, memberUser?.id, memberUser?.role, role]);

  const load = useCallback(async () => {
    if (!identity) return;
    try {
      const [response, alertResponse] = await Promise.all([
        fetch('/api/notifications?limit=100'),
        fetch(`/api/admin/alerts?role=${encodeURIComponent(String(identity.role))}`)
      ]);
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) setNotifications(data);
      }
      if (alertResponse.ok) {
        const data = await alertResponse.json();
        if (Array.isArray(data)) setBlockingAlerts(data.filter((item: BlockingAlert) => item.eventType === 'ORDER_CANCELLED'));
      }
    } catch {
      // Keep the latest server-confirmed notification state visible during transient network loss.
    }
  }, [identity]);

  useEffect(() => {
    if (!identity) {
      setNotifications([]);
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
  const unread = notifications.filter(n => !n.read).length;

  const acknowledge = async (notification: DashboardNotification) => {
    setBusyId(notification.id);
    try {
      const endpoint = 'eventType' in notification && notification.eventType === 'ORDER_CANCELLED'
        ? `/api/admin/alerts/${encodeURIComponent(notification.id)}/acknowledge`
        : `/api/notifications/${encodeURIComponent(notification.id)}/acknowledge`;
      const response = await fetch(endpoint, { method: 'POST' });
      if (!response.ok) throw new Error('Could not acknowledge notification');
      await load();
    } catch {
      // Leave the blocking alert open unless the server confirms its persistent acknowledgement.
    } finally {
      setBusyId('');
    }
  };

  const markRead = async (notification: DashboardNotification) => {
    try {
      await fetch(`/api/notifications/${encodeURIComponent(notification.id)}/read`, { method: 'POST' });
      await load();
    } catch {
      // Retry automatically on the next refresh.
    }
  };

  if (!identity) return null;

  return (
    <>
      <div className="fixed right-4 top-20 z-[80]">
        <button
          type="button"
          onClick={() => setOpen(value => !value)}
          aria-label="Open notifications"
          className="relative flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-800 shadow-lg hover:bg-slate-50"
        >
          <Bell className="h-5 w-5" />
          {unread > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-rose-600 px-1 text-center text-[10px] font-black leading-5 text-white">{unread > 99 ? '99+' : unread}</span>}
        </button>
        {open && (
          <section className="absolute right-0 mt-2 max-h-[70dvh] w-[min(92vw,420px)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl" aria-label="Notification history">
            <header className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
              <div><h2 className="font-black text-slate-900">Notifications</h2><p className="text-[11px] text-slate-500">Recent order and account activity</p></div>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close notifications"><X className="h-4 w-4" /></button>
            </header>
            {notifications.length === 0 ? <p className="p-5 text-center text-sm text-slate-500">No notifications yet.</p> : (
              <div className="space-y-2">
                {notifications.map(item => (
                  <article key={item.id} onClick={() => !item.read && void markRead(item)} className={`rounded-xl border p-3 ${item.colorVariant === 'cancellation' ? 'border-rose-300 bg-rose-50' : item.colorVariant === 'admin-edit' ? 'border-emerald-200 bg-emerald-50' : item.colorVariant === 'rep-edit' ? 'border-sky-200 bg-sky-50' : 'border-slate-200 bg-slate-50'}`}>
                    <div className="flex items-start justify-between gap-2"><strong className="text-xs text-slate-950">{item.title}</strong>{item.read ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <span className="h-2 w-2 rounded-full bg-blue-600" />}</div>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">{item.message}</p>
                    <p className="mt-2 flex items-center gap-1 text-[10px] text-slate-500"><Clock3 className="h-3 w-3" />{new Date(item.createdAt).toLocaleString()}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {pending && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-rose-700 p-4 sm:p-8" role="alertdialog" aria-modal="true" aria-labelledby="required-order-alert-title" aria-describedby="required-order-alert-message">
          <div className="w-full max-w-3xl rounded-2xl border-4 border-white bg-rose-600 p-5 text-white shadow-2xl sm:p-8">
            <div className="mb-4 inline-flex rounded-full border-2 border-white bg-white px-4 py-1.5 text-sm font-black uppercase tracking-widest text-rose-700">Action Required · Order Cancelled</div>
            <h1 id="required-order-alert-title" className="text-2xl font-black sm:text-4xl">{pending.title}</h1>
            <div id="required-order-alert-message" className="mt-4 max-h-[48dvh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/70 bg-white p-4 text-sm font-semibold leading-relaxed text-slate-950 sm:p-6 sm:text-base">
              {pending.message}
              {(pending.masterOrderId || ('orderId' in pending ? pending.orderId : undefined)) && <p className="mt-3"><strong>Order ID:</strong> {String(pending.masterOrderId || ('orderId' in pending ? pending.orderId : ''))}</p>}
              {pending.customerShopName && <p><strong>Customer:</strong> {pending.customerShopName}{pending.customerName ? ` · ${pending.customerName}` : ''}</p>}
              {(pending.details || []).map((line, index) => <p key={index}>{line}</p>)}
            </div>
            <p className="mt-4 text-sm font-bold text-white">Review the cancellation details, then acknowledge to continue.</p>
            <button type="button" disabled={busyId === pending.id} onClick={() => void acknowledge(pending)} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-white bg-white px-5 py-3 font-black text-rose-800 hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60">
              <Check className="h-5 w-5" />{busyId === pending.id ? 'Saving acknowledgement…' : 'OK — I have read this notice'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
