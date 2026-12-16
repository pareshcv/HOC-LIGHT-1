import { CustomerPartyPicker } from '../common/CustomerPartyPicker';
import { UniversalActionButton } from '../common/UniversalActionButton';
import { matchesCustomerSearch } from '../../utils/partySearch';
import { InlineLoadMoreButton } from '../common/InlineLoadMoreButton';
import { useOrderMonthOptions } from '../dashboard/MonthlyOrderReport';
import { MonthSelect } from '../dashboard/MonthSelect';
import { onAppDataRefresh } from '../../utils/appDataRefresh';
import { useHorizontalScrollRetention } from '../../hooks/useHorizontalScrollRetention';
import { EnquiryItemTable } from '../dashboard/EnquiryItemTable';
import { OrderCardItemMatrix } from '../dashboard/OrderCardItemMatrix';
import React, { useState, useEffect } from 'react';
import { Customer, SalesRepresentative, EnquiryRecord, OrderRecord, AuditLogRecord, CrmStats } from '../../types';
import { getAlternatingOrderCardClass, isOrderCancelled, normalizeShortUnit, getOrderCardStateAttributes } from '../../utils/universalOrderItemUtils';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend, BarChart, Bar, CartesianGrid, XAxis, YAxis } from 'recharts';
import { 
  Users, 
  Briefcase, 
  MessageSquare, 
  ShoppingBag, 
  TrendingUp, 
  Target, 
  Plus, 
  Edit, 
  Trash2, 
  CheckCircle2, 
  XCircle, 
  Search, 
  FileDown, 
  RefreshCw, 
  ShieldCheck, 
  ArrowRight,
  Filter,
  Phone,
  Mail,
  MapPin,
  Store,
  Clock,
  UserCheck,
  AlertTriangle,
  X,
  Award,
  Bell,
  BellRing,
  ExternalLink,
  Wrench,
  Eye,
  EyeOff,
  Activity
} from 'lucide-react';
import { EnquiryReminderModal } from '../EnquiryReminderModal';
import { sortByOldestFirst, sortByNewestFirst, getItemTimestamp, formatShortInquiryId } from '../../utils/pipelineDateUtils';
import { sortOrdersUniversally, UNIVERSAL_SORT_OPTIONS, UniversalOrderSortOption } from '../../utils/orderSortingUtils';
import { sortCustomersAZ } from '../../utils/customerDirectoryUtils';
import { getOrderStatusDistribution, getOrderStatusPresentation, classifyFactoryOrderTab } from '../../utils/crmOrderStatusUtils';
import { highlightNotificationTarget, NotificationTarget, useNotificationTargetListener } from '../../utils/notificationNavigation';
import { FollowupReminderBanner } from '../dashboard/FollowupReminderBanner';
import { PhotoUploadInput } from '../common/PhotoUploadInput';
import { UserAvatar } from '../common/UserAvatar';
import { OrderEditItemsEditor } from '../dashboard/OrderEditItemsEditor';
import { GenerateHerePIFlow, type GenerateHerePiTarget } from '../dashboard/GenerateHerePIFlow';
import { currentReportMonth, currentReportTheme, formatReportMonth, reportMonthOptions } from '../../utils/reportMonth';
type CrmDataSnapshot = {
  stats: CrmStats | null;
  salesHeads: any[];
  salesReps: SalesRepresentative[];
  customers: Customer[];
  inquiries: EnquiryRecord[];
  orders: OrderRecord[];
  auditLogs: AuditLogRecord[];
  totalOrderCount: number;
  factoryOrderCounts: { total: number; running: number; completed: number; cancelled: number; rejected: number };
  hasOlderOrders: boolean;
  olderOrdersCursor: string | null;
};

const CRM_SNAPSHOT_STORAGE_PREFIX = 'hoc_crm_snapshot_v2:';
const CRM_SNAPSHOT_MAX_AGE_MS = 12 * 60 * 60 * 1000;

function countCustomersAssignedToRep(customers: Customer[], rep: SalesRepresentative): number {
  const normalizeId = (value: unknown) => String(value || '').trim().toLowerCase().replace(/^member-/, '');
  const normalizeMobile = (value: unknown) => String(value || '').replace(/\D/g, '').slice(-10);
  const identifiers = new Set([rep.id, rep.employeeId].map(normalizeId).filter(Boolean));
  const mobile = normalizeMobile(rep.mobile);

  return customers.filter(customer => {
    const assignedId = normalizeId(customer.assignedSalesRepId);
    const assignedIdMobile = normalizeMobile(customer.assignedSalesRepId);
    const assignedMobile = normalizeMobile(customer.assignedSalesRepMobile);
    const referenceMobile = normalizeMobile(customer.referenceId);
    return identifiers.has(assignedId) || Boolean(mobile && [assignedIdMobile, assignedMobile, referenceMobile].includes(mobile));
  }).length;
}
const crmDataSnapshots = new Map<string, { savedAt: number; data: Partial<CrmDataSnapshot> }>();

function getCrmDataCacheKey(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const read = (key: string) => localStorage.getItem(key) || sessionStorage.getItem(key);
    const rawUser = read('hoc_admin_user') || read('hoc_member_user');
    if (rawUser) {
      const user = JSON.parse(rawUser);
      const id = user?.id || user?.memberId || user?.mobile;
      if (id) return `${read('hoc_member_role') || user?.role || 'staff'}:${String(id)}`;
    }

    // If a legacy account has no saved profile record, key its tab snapshot by a token hash.
    const token = read('hoc_admin_token') || read('hoc_member_token');
    if (!token) return null;
    let hash = 2166136261;
    for (let index = 0; index < token.length; index++) {
      hash ^= token.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return `token:${(hash >>> 0).toString(36)}`;
  } catch {
    return null;
  }
}

function removeInlineImagePayloads(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.startsWith('data:image/') ? undefined : value;
  }
  if (Array.isArray(value)) return value.map(removeInlineImagePayloads);
  if (value && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([key, item]) => {
      const result = removeInlineImagePayloads(item);
      if (result !== undefined) cleaned[key] = result;
    });
    return cleaned;
  }
  return value;
}

function readCrmDataSnapshot(): Partial<CrmDataSnapshot> {
  const key = getCrmDataCacheKey();
  if (!key) return {};
  const now = Date.now();
  const inMemory = crmDataSnapshots.get(key);
  if (inMemory && now - inMemory.savedAt <= CRM_SNAPSHOT_MAX_AGE_MS) return inMemory.data;

  try {
    const raw = sessionStorage.getItem(`${CRM_SNAPSHOT_STORAGE_PREFIX}${key}`);
    if (!raw) return {};
    const stored = JSON.parse(raw);
    if (stored?.version !== 2 || !Number.isFinite(stored.savedAt) || now - stored.savedAt > CRM_SNAPSHOT_MAX_AGE_MS) return {};
    if (!stored.data || typeof stored.data !== 'object') return {};
    crmDataSnapshots.set(key, { savedAt: stored.savedAt, data: stored.data });
    return stored.data;
  } catch {
    return {};
  }
}

function updateCrmDataSnapshot(update: Partial<CrmDataSnapshot>) {
  const key = getCrmDataCacheKey();
  if (!key) return;
  const previous = crmDataSnapshots.get(key)?.data || readCrmDataSnapshot();
  const data = { ...previous, ...update };
  const savedAt = Date.now();
  crmDataSnapshots.set(key, { savedAt, data });
  try {
    const cleaned = removeInlineImagePayloads(data);
    const serialized = JSON.stringify({ version: 2, savedAt, data: cleaned });
    // Keep the payload below common per-tab storage limits; the memory cache still works if storage is full.
    if (serialized.length <= 1_500_000) {
      sessionStorage.setItem(`${CRM_SNAPSHOT_STORAGE_PREFIX}${key}`, serialized);
    }
  } catch {
    // Quota or privacy-mode storage errors must not interrupt CRM state updates.
  }
}


const formatCrmRevenueAxis = (value: number) => {
  const amount = Number(value) || 0;
  if (amount >= 10000000) return `₹${(amount / 10000000).toLocaleString('en-IN', { maximumFractionDigits: 1 })}Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toLocaleString('en-IN', { maximumFractionDigits: 1 })}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toLocaleString('en-IN', { maximumFractionDigits: 0 })}K`;
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
};
export const CrmManagementTab: React.FC = () => {
  // Keep the last successful CRM snapshot in memory while this route temporarily unmounts
  // (for example, while opening and closing an order history page).
  const [initialCrmData] = useState(readCrmDataSnapshot);
  const [stats, setStats] = useState<CrmStats | null>(initialCrmData.stats || null);
  const [salesHeads, setSalesHeads] = useState<any[]>(initialCrmData.salesHeads || []);
  const [teamAssignmentMessage, setTeamAssignmentMessage] = useState('');
  const [salesReps, setSalesReps] = useState<SalesRepresentative[]>(initialCrmData.salesReps || []);
  const [customers, setCustomers] = useState<Customer[]>(initialCrmData.customers || []);
  const [inquiries, setInquiries] = useState<EnquiryRecord[]>(initialCrmData.inquiries || []);
  const [orders, setOrders] = useState<OrderRecord[]>(initialCrmData.orders || []);
  const [ordersFeedError, setOrdersFeedError] = useState('');
  const [ordersLastSuccessfulRefresh, setOrdersLastSuccessfulRefresh] = useState<string | null>(null);
  const crmOrderRequestSequenceRef = React.useRef(0);
  const crmOrdersRequestRef = React.useRef<AbortController | null>(null);
  const customerSearchRequestRef = React.useRef(0);
  const inquirySearchRequestRef = React.useRef(0);
  const [hasOlderOrders, setHasOlderOrders] = useState(Boolean(initialCrmData.hasOlderOrders));
  const [olderOrdersCursor, setOlderOrdersCursor] = useState<string | null>(initialCrmData.olderOrdersCursor || null);
  const [loadingOlderOrders, setLoadingOlderOrders] = useState(false);
  const [totalOrderCount, setTotalOrderCount] = useState(Number(initialCrmData.totalOrderCount) || initialCrmData.orders?.length || 0);
  const [factoryOrderCounts, setFactoryOrderCounts] = useState(initialCrmData.factoryOrderCounts || {
    total: Number(initialCrmData.totalOrderCount) || initialCrmData.orders?.length || 0,
    running: 0,
    completed: 0,
    cancelled: 0,
    rejected: 0
  });
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>(initialCrmData.auditLogs || []);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionType, setAuditActionType] = useState('ALL');
  const [auditSalesRepId, setAuditSalesRepId] = useState('');
  const [auditCursor, setAuditCursor] = useState<string | null>(null);
  const [auditHasMore, setAuditHasMore] = useState(false);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditCountLoaded, setAuditCountLoaded] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [orderRecoveryInProgress, setOrderRecoveryInProgress] = useState(false);
  const [orderRecoveryMessage, setOrderRecoveryMessage] = useState('');

  // Active Sessions Monitor State
  const [activeSessionsData, setActiveSessionsData] = useState<{
    totalActiveSessions: number;
    totalAccounts: number;
    accounts: Array<{
      userId: string;
      role: string;
      name: string;
      identifier: string;
      sessionCount: number;
      createdAt: string;
      ipAddresses: string[];
      userAgents: string[];
    }>;
  } | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const fetchActiveSessions = async () => {
    setSessionsLoading(true);
    try {
      const token = localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '';
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
        headers['x-auth-token'] = token;
      }
      const res = await fetch('/api/admin/active-sessions', { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setActiveSessionsData(data);
        }
      }
    } catch (e) {
      console.error('Failed to load active sessions:', e);
    } finally {
      setSessionsLoading(false);
    }
  };

  const refreshAuditLogs = async (append = false) => {
    if (auditLoading) return;
    setAuditLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (append && auditCursor) params.set('cursor', auditCursor);
      if (auditSearch.trim()) params.set('q', auditSearch.trim());
      if (auditActionType !== 'ALL') params.set('actionType', auditActionType);
      if (auditSalesRepId) params.set('salesRepId', auditSalesRepId);
      const res = await fetch(`/api/crm/audit-logs?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const page: AuditLogRecord[] = data.records || [];
      setAuditLogs(current => append ? [...current, ...page] : page);
      setAuditCursor(data.nextCursor || null);
      setAuditHasMore(Boolean(data.hasMore));
      setAuditTotal(Number(data.totalMatches) || 0);
    } catch (error) {
      console.error('Failed to refresh audit logs:', error);
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshAuditLogs(false); }, 250);
    return () => window.clearTimeout(timer);
  }, [auditSearch, auditActionType, auditSalesRepId]);

  // Password Reveal state (server-authorized, masked by default)
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, string>>({});
  const [revealingIds, setRevealingIds] = useState<Record<string, boolean>>({});

  const handleToggleRevealPassword = async (rep: SalesRepresentative) => {
    if (revealedPasswords[rep.id]) {
      setRevealedPasswords(prev => {
        const next = { ...prev };
        delete next[rep.id];
        return next;
      });
      return;
    }

    setRevealingIds(prev => ({ ...prev, [rep.id]: true }));
    try {
      const token = localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '';
      const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
        headers['x-auth-token'] = token;
      }

      const res = await fetch(`/api/sales-reps/${encodeURIComponent(rep.id)}/reveal-password`, {
        headers,
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data.isAvailable && data.password) {
        setRevealedPasswords(prev => ({ ...prev, [rep.id]: data.password }));
      } else {
        setRevealedPasswords(prev => ({ ...prev, [rep.id]: 'Unavailable—reset required' }));
      }
    } catch {
      setRevealedPasswords(prev => ({ ...prev, [rep.id]: 'Unavailable—reset required' }));
    } finally {
      setRevealingIds(prev => ({ ...prev, [rep.id]: false }));
    }
  };

  // Active Sub-tab with sessionStorage persistence for exact return navigation
  const [subTab, setSubTab] = useState<'reps' | 'customers' | 'inquiries' | 'orders' | 'audit' | 'sessions'>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = sessionStorage.getItem('hoc_crm_subtab');
        if (saved && ['reps', 'customers', 'inquiries', 'orders', 'audit', 'sessions'].includes(saved)) {
          return saved as any;
        }
      } catch {}
    }
    return 'reps';
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('hoc_crm_subtab', subTab);
    } catch {}
  }, [subTab]);

  // Allow effortless desktop mouse drag and Shift+Wheel horizontal scrolling on all CRM
  // horizontal strips while letting mobile touch use 100% native two-axis compositor scrolling.
  useEffect(() => {
    const SELECTOR = '[data-theme-crm-order-tabs], [data-theme-crm-order-filters], [data-audit-log-filters], .crm-scroll-row';
    let activeDrag: {
      container: HTMLElement;
      startX: number;
      startY: number;
      scrollLeft: number;
      dragging: boolean;
      lastX: number;
      lastAt: number;
      velocityX: number;
    } | null = null;
    let suppressClickUntil = 0;

    const glide = (container: HTMLElement, velocityX: number) => {
      if (Math.abs(velocityX) < 0.04) return;
      let previous = performance.now();
      const tick = (now: number) => {
        const elapsed = Math.min(now - previous, 32);
        previous = now;
        container.scrollLeft += velocityX * elapsed;
        velocityX *= Math.pow(0.92, elapsed / 16);
        if (Math.abs(velocityX) > 0.015 && container.scrollLeft > 0 && container.scrollLeft < container.scrollWidth - container.clientWidth) {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    };

    const onPointerDown = (event: PointerEvent) => {
      if ((event as unknown as { __hocHorizontalScrollHandled?: boolean }).__hocHorizontalScrollHandled) return;
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target.closest('textarea, [contenteditable="true"], [data-select-popup-menu]')) return;
      const container = target.closest<HTMLElement>(SELECTOR);
      if (!container || container.scrollWidth <= container.clientWidth + 2) return;
      (event as unknown as { __hocHorizontalScrollHandled?: boolean }).__hocHorizontalScrollHandled = true;
      activeDrag = {
        container,
        startX: event.clientX,
        startY: event.clientY,
        scrollLeft: container.scrollLeft,
        dragging: false,
        lastX: event.clientX,
        lastAt: performance.now(),
        velocityX: 0
      };
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!activeDrag || event.pointerType !== 'mouse') return;
      const dx = event.clientX - activeDrag.startX;
      const dy = event.clientY - activeDrag.startY;
      if (!activeDrag.dragging && (Math.abs(dx) < 5 || Math.abs(dx) <= Math.abs(dy))) return;
      activeDrag.dragging = true;
      event.preventDefault();
      const now = performance.now();
      const elapsed = Math.max(1, now - activeDrag.lastAt);
      activeDrag.velocityX = ((activeDrag.lastX - event.clientX) / elapsed) * 1.25;
      activeDrag.lastX = event.clientX;
      activeDrag.lastAt = now;
      activeDrag.container.scrollLeft = activeDrag.scrollLeft - dx * 1.25;
    };

    const onPointerEnd = () => {
      if (!activeDrag) return;
      if (activeDrag.dragging) {
        suppressClickUntil = Date.now() + 350;
        glide(activeDrag.container, activeDrag.velocityX);
      }
      activeDrag = null;
    };

    const onClickCapture = (event: MouseEvent) => {
      if (Date.now() >= suppressClickUntil) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    const onWheel = (event: WheelEvent) => {
      if ((event as unknown as { __hocHorizontalScrollHandled?: boolean }).__hocHorizontalScrollHandled) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const container = target.closest<HTMLElement>(SELECTOR);
      if (!container || container.scrollWidth <= container.clientWidth + 2) return;
      if (event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        (event as unknown as { __hocHorizontalScrollHandled?: boolean }).__hocHorizontalScrollHandled = true;
        container.scrollLeft += event.deltaY;
        event.preventDefault();
      }
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, { capture: true, passive: false });
    document.addEventListener('pointerup', onPointerEnd, true);
    document.addEventListener('pointercancel', onPointerEnd, true);
    document.addEventListener('click', onClickCapture, true);
    document.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerup', onPointerEnd, true);
      document.removeEventListener('pointercancel', onPointerEnd, true);
      document.removeEventListener('click', onClickCapture, true);
      document.removeEventListener('wheel', onWheel);
    };
  }, []);

  // Follow-up Alarm & Reminder Modal State
  const [reminderInquiry, setReminderInquiry] = useState<EnquiryRecord | null>(null);
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);

  const todayStr = React.useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const handleSaveReminder = async (inquiryId: string, reminderDate: string, reminderDescription: string) => {
    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}/reminder`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reminderDate, reminderDescription })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInquiries(prev => prev.map(inq => inq.id === inquiryId ? { ...inq, ...data.enquiry } : inq));
      } else {
        alert(data.error || 'Failed to set reminder');
      }
    } catch {
      alert('Network error saving reminder');
    }
  };

  const handleCompleteReminder = async (inquiryId: string) => {
    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}/complete-reminder`, {
        method: 'POST'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInquiries(prev => prev.map(inq => inq.id === inquiryId ? { ...inq, ...data.enquiry } : inq));
      } else {
        alert(data.error || 'Failed to complete reminder');
      }
    } catch {
      alert('Network error completing reminder');
    }
  };

  const handleClearReminder = async (inquiryId: string) => {
    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}/reminder`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reminderDate: null, reminderDescription: null })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInquiries(prev => prev.map(inq => inq.id === inquiryId ? { ...inq, reminderDate: undefined, reminderDescription: undefined, reminderStatus: undefined } : inq));
      }
    } catch {
      alert('Network error clearing reminder');
    }
  };

  const handleAdvanceInquiryStage = async (inquiryId: string, nextStage: string) => {
    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStage })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInquiries(prev => prev.map(inq => inq.id === inquiryId ? { ...inq, ...data.enquiry } : inq));
      }
    } catch {
      alert('Network error advancing status');
    }
  };

  const isOrderLocked = (ord: OrderRecord) => {
    const stage = ord.factoryStage || '';
    const status = ord.orderStatus || '';
    const lockedStages = ['packing', 'packed', 'parcel_packed', 'dispatch', 'completed'];
    return lockedStages.includes(stage) || status === 'dispatched' || status === 'completed';
  };

  const handleCancelOrder = async (order: OrderRecord) => {
    const orderId = String(order.id || order.masterOrderId || '');
    if (!orderId || !window.confirm(`Cancel order #${order.masterOrderId || orderId}? The order and its full history will be retained.`)) return;
    const reason = window.prompt('Enter the reason for cancelling this order:')?.trim();
    if (!reason) return;
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to cancel order.');
        return;
      }
      setOrders(previous => previous.map(item => item.id === order.id ? { ...item, ...data.order } : item));
      if (modifyingOrder?.id === order.id) setModifyingOrder(null);
      alert(data.message || 'Order cancelled. Its history remains available.');
    } catch {
      alert('Network error cancelling order.');
    }
  };

  const handleDeleteInquiry = async (inquiryId: string) => {
    if (!confirm(`Remove inquiry #${inquiryId} only if it is a duplicate? The matching inquiry must remain.`)) return;
    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setInquiries(prev => prev.filter(inq => inq.id !== inquiryId));
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete inquiry.');
      }
    } catch {
      alert('Network error deleting inquiry.');
    }
  };

  const handleSaveInquiryEdits = async () => {
    if (!editingInquiry) return;
    setIsSavingInquiryEdit(true);
    try {
      const token = localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '';
      const res = await fetch(`/api/crm/enquiries/${encodeURIComponent(editingInquiry.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}`, 'x-auth-token': token } : {})
        },
        body: JSON.stringify({
          customerId: editingInquiry._selectedParty?.id,
          customerName: editingInquiry.customerName || '',
          customerShopName: editingInquiry.customerShopName || editingInquiry.shopName || '',
          customerMobile: editingInquiry.customerMobile || editingInquiry.customerPhone || '',
          customerEmail: editingInquiry.customerEmail || '',
          city: editingInquiry.city || '',
          message: editingInquiry.message || ''
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Failed to update inquiry.');
        return;
      }
      setInquiries(prev => prev.map(item => item.id === editingInquiry.id ? { ...item, ...data.enquiry } : item));
      setEditingInquiry(null);
    } catch {
      alert('Network error updating inquiry.');
    } finally {
      setIsSavingInquiryEdit(false);
    }
  };

  // Admin Item-wise Editing State
  const [modifyingOrder, setModifyingOrder] = useState<OrderRecord | null>(null);
  const [modifyingCustomerId, setModifyingCustomerId] = useState<string>('__current__');
  const [modifyingCustomerSearch, setModifyingCustomerSearch] = useState('');
  const [isModifyingCustomerListOpen, setIsModifyingCustomerListOpen] = useState(false);
  const [modifiedItems, setModifiedItems] = useState<any[]>([]);
  const [showModifiedPriceFields, setShowModifiedPriceFields] = useState(false);
  const [modifiedOrderFields, setModifiedOrderFields] = useState({
    customerName: '',
    customerShopName: '',
    customerMobile: '',
    customerCity: '',
    customerAddress: '',
    salesRepId: '',
    shareInstructions: '',
    factoryInstructions: '',
    notes: '',
    piInstructions: '',
    deliveryTimeline: 4,
    emergencyProduction: false,
    piRequired: false
  });
  const [isModifyingSaving, setIsModifyingSaving] = useState(false);
  const [needChangeInPi, setNeedChangeInPi] = useState(false);
  const [generatePiHere, setGeneratePiHere] = useState(false);
  const [piFlowTarget, setPiFlowTarget] = useState<GenerateHerePiTarget | null>(null);

  const handleStartEditOrderItems = (order: OrderRecord) => {
    setNeedChangeInPi(false);
    setGeneratePiHere(false);
    setModifyingOrder(order);
    const matchedCustomer = customers.find(customer => customer.id === order.customerId)
      || customers.find(customer => String(customer.shopName || '').toLowerCase() === String(order.customerShopName || order.shopName || '').toLowerCase());
    setModifyingCustomerId(matchedCustomer?.id || '__current__');
    setModifyingCustomerSearch(matchedCustomer?.shopName || matchedCustomer?.fullName || order.customerShopName || order.shopName || order.customerName || '');
    setIsModifyingCustomerListOpen(false);
    const orderItems = order.items || [];
    setShowModifiedPriceFields(orderItems.some(item => item.quotedPrice !== undefined && item.quotedPrice !== null && item.quotedPrice !== ''));
    setModifiedItems(orderItems.map(item => ({
      ...item,
      id: item.id || `item-${Date.now()}-${Math.random()}`,
      productName: item.productName || item.description || '',
      quantity: Number(item.quantity) || 1,
      unit: normalizeShortUnit(item.unit),
      status: item.status || 'active',
      isRejected: Boolean(item.isRejected || item.status === 'rejected' || item.rejected)
    })));
    setModifyOrderError('');
    setModifiedOrderFields({
      customerName: order.customerName || '',
      customerShopName: order.customerShopName || order.shopName || '',
      customerMobile: order.customerMobile || '',
      customerCity: order.customerCity || order.city || '',
      customerAddress: order.customerAddress || '',
      salesRepId: order.salesRepId || '',
      shareInstructions: order.shareInstructions || '',
      factoryInstructions: order.factoryInstructions || '',
      notes: order.notes || '',
      piInstructions: order.piInstructions || '',
      deliveryTimeline: order.deliveryTimeline !== undefined && Number.isFinite(Number(order.deliveryTimeline)) ? Number(order.deliveryTimeline) : 4,
      emergencyProduction: Boolean(order.emergencyProduction),
      piRequired: Boolean(order.piRequired)
    });
  };

  const [modifyOrderError, setModifyOrderError] = useState<string>('');

  const handleSaveModifiedItems = async () => {
    if (!modifyingOrder) return;
    setModifyOrderError('');
    const activeItems = modifiedItems.filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);
    if (activeItems.length === 0) {
      setModifyOrderError('At least one active non-rejected item is required in the order.');
      return;
    }
    const invalidQtyRow = modifiedItems.findIndex(
      item => !item.isRejected && item.status !== 'rejected' && !item.rejected && !(parseInt(String(item.quantity ?? ''), 10) >= 1)
    );
    if (invalidQtyRow !== -1) {
      setModifyOrderError(`Please enter a valid whole-number quantity (at least 1) for Item #${invalidQtyRow + 1}.`);
      return;
    }

    const sanitizedItems = modifiedItems.map(item => {
      const parsedQty = parseInt(String(item.quantity ?? ''), 10);
      return {
        ...item,
        quantity: Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1,
        unit: normalizeShortUnit(item.unit)
      };
    });

    setIsModifyingSaving(true);
    try {
      const res = await fetch(`/api/admin/orders/${modifyingOrder.id}/modify-items`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: sanitizedItems,
          customerId: modifyingCustomerId === '__current__' ? undefined : modifyingCustomerId,
          ...modifiedOrderFields,
          needChangeInPi,
          generatePiHere: needChangeInPi && generatePiHere,
          updatedBy: 'Admin (Master Editor)'
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setModifyOrderError(data.error || 'Failed to modify order items.');
      } else {
        const savedOrder = data.order || modifyingOrder;
        setModifyingOrder(null);
        setIsModifyingCustomerListOpen(false);
        setModifyOrderError('');
        loadAllCrmData();
        if (needChangeInPi && generatePiHere) {
          setPiFlowTarget({
            kind: 'order',
            id: String(savedOrder.id),
            referenceId: String(savedOrder.masterOrderId || savedOrder.id),
            party: String(savedOrder.customerShopName || savedOrder.shopName || savedOrder.customerName || 'Customer'),
            mobile: String(savedOrder.customerMobile || ''),
            customerCity: String(savedOrder.customerCity || savedOrder.city || ''),
            items: sanitizedItems
          });
        }
      }
    } catch {
      setModifyOrderError('Network error saving modified order items.');
    } finally {
      setIsModifyingSaving(false);
    }
  };

  // Order Filters, Sorting, Tabs & Search State
  const [factoryOrderTab, setFactoryOrderTab] = useState<'running' | 'completed' | 'cancelled_rejected'>(() => {
    try {
      const saved = sessionStorage.getItem('hoc_crm_factory_order_tab');
      if (saved === 'running' || saved === 'completed' || saved === 'cancelled_rejected') return saved;
    } catch {}
    return 'running';
  });
  const {
    scrollRef: factoryOrderTabsRef,
    rememberScroll: rememberFactoryOrderTabScroll,
    preserveScrollOnChange: preserveFactoryOrderTabScroll
  } = useHorizontalScrollRetention<HTMLDivElement>('admin-crm-factory-order-tabs', factoryOrderTab);
  useEffect(() => {
    try { sessionStorage.setItem('hoc_crm_factory_order_tab', factoryOrderTab); } catch {}
  }, [factoryOrderTab]);
  const [orderMonth, setOrderMonth] = useState(currentReportMonth);
  const { options: orderMonthOptions, currentCount, orderCount } = useOrderMonthOptions('all');
  const [loadedOrdersView, setLoadedOrdersView] = useState<{ month: string; tab: string; query: string } | null>(null);
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [orderRepFilter, setOrderRepFilter] = useState('ALL');
  const [orderCustomerFilter, setOrderCustomerFilter] = useState('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [pendingNotificationOrder, setPendingNotificationOrder] = useState<NotificationTarget | null>(null);

  useNotificationTargetListener(['admin'], target => {
    if (!(target.masterOrderId || target.orderId)) return;
    setSubTab('orders');
    setOrderSearchQuery('');
    setOrderRepFilter('ALL');
    setOrderCustomerFilter('ALL');
    setOrderStatusFilter('ALL');
    setPendingNotificationOrder(target);
  });

  useEffect(() => {
    if (!pendingNotificationOrder) return;
    const identifiers = [pendingNotificationOrder.orderId, pendingNotificationOrder.masterOrderId].filter(Boolean).map(String);
    const order = orders.find(item => identifiers.includes(String(item.id)) || identifiers.includes(String(item.masterOrderId || '')));
    if (!order) return;
    setFactoryOrderTab(classifyFactoryOrderTab(order));
    setPendingNotificationOrder(null);
    highlightNotificationTarget({ ...pendingNotificationOrder, orderId: order.id, masterOrderId: undefined });
  }, [pendingNotificationOrder, orders]);
  const [orderSortBy, setOrderSortBy] = useState<UniversalOrderSortOption>('NEWEST_FIRST');
  const [selectedInquiryForMatrix, setSelectedInquiryForMatrix] = useState<EnquiryRecord | null>(null);
  const [editingInquiry, setEditingInquiry] = useState<any | null>(null);
  const [isSavingInquiryEdit, setIsSavingInquiryEdit] = useState(false);

  // Compute tab counts
  const runningOrders = React.useMemo(() => orders.filter(o => classifyFactoryOrderTab(o) === 'running'), [orders]);
  const completedOrders = React.useMemo(() => orders.filter(o => classifyFactoryOrderTab(o) === 'completed'), [orders]);
  const cancelledOrders = React.useMemo(() => orders.filter(o => classifyFactoryOrderTab(o) === 'cancelled_rejected'), [orders]);

  // Extract unique customer/party list from orders
  const uniqueOrderCustomers = React.useMemo(() => {
    const custMap = new Map<string, { name: string; count: number }>();
    orders.forEach(o => {
      const name = o.customerShopName || o.shopName || o.customerName;
      if (name) {
        const existing = custMap.get(name);
        if (existing) {
          existing.count += 1;
        } else {
          custMap.set(name, { name, count: 1 });
        }
      }
    });
    return Array.from(custMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [orders]);

  // Extract unique sales rep list from orders
  const uniqueOrderReps = React.useMemo(() => {
    const repMap = new Map<string, { name: string; count: number }>();
    orders.forEach(o => {
      if (o.salesRepName) {
        const existing = repMap.get(o.salesRepName);
        if (existing) {
          existing.count += 1;
        } else {
          repMap.set(o.salesRepName, { name: o.salesRepName, count: 1 });
        }
      }
    });
    return Array.from(repMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [orders]);

  // Pie Chart: Show ONLY Running Orders status distribution
  const orderStatusDistributionData = React.useMemo(() => getOrderStatusDistribution(runningOrders), [runningOrders]);

  // Compute Filtered and Sorted Orders List
  const isOrdersViewLoaded = loadedOrdersView?.month === orderMonth
    && loadedOrdersView.tab === factoryOrderTab && loadedOrdersView.query === orderSearchQuery;
  const filteredOrders = React.useMemo(() => {
    if (!isOrdersViewLoaded) return [];
    return sortOrdersUniversally(orders.filter(ord => {
      // 0. Filter by Customer Orders 3 Tabs (Running / Completed / Cancelled)
      if (classifyFactoryOrderTab(ord) !== factoryOrderTab) return false;

      // 1. Search Query Filter (Order ID, Inquiry ID, Customer Shop, Customer Name, Mobile, Rep Name)
      if (orderSearchQuery.trim()) {
        const q = orderSearchQuery.toLowerCase().trim();
        const masterId = (ord.masterOrderId || ord.id || '').toLowerCase();
        const inqId = (ord.inquiryId || '').toLowerCase();
        const shop = (ord.customerShopName || ord.shopName || '').toLowerCase();
        const custName = (ord.customerName || '').toLowerCase();
        const mobile = (ord.customerMobile || '').toLowerCase();
        const rep = (ord.salesRepName || '').toLowerCase();

        const matchesQuery = 
          masterId.includes(q) ||
          inqId.includes(q) ||
          shop.includes(q) ||
          custName.includes(q) ||
          mobile.includes(q) ||
          rep.includes(q);

        if (!matchesQuery) return false;
      }

      // 2. Sales Representative Filter
      if (orderRepFilter !== 'ALL') {
        if (ord.salesRepName !== orderRepFilter && ord.salesRepId !== orderRepFilter) {
          return false;
        }
      }

      // 3. Customer / Party Filter
      if (orderCustomerFilter !== 'ALL') {
        const custName = ord.customerShopName || ord.shopName || ord.customerName;
        if (custName !== orderCustomerFilter) return false;
      }

      // 4. Status / Stage Filter
      if (orderStatusFilter !== 'ALL') {
        if (orderStatusFilter === 'HOLD') {
          if (!ord.isHold && ord.orderStatus !== 'HOLD' && ord.holdStatus !== 'ON_HOLD') return false;
        } else if (orderStatusFilter === 'BILLING_PENDING') {
          if (ord.billingStatus !== 'BILLING_PENDING') return false;
        } else if (orderStatusFilter === 'BILLING_COMPLETED') {
          if (ord.billingStatus !== 'BILLING_COMPLETED') return false;
        } else {
          const statusMatch = getOrderStatusPresentation(ord).key.toLowerCase() === orderStatusFilter.toLowerCase();
          const stageMatch = ord.factoryStage === orderStatusFilter;
          if (!statusMatch && !stageMatch) return false;
        }
      }

      return true;
    }), orderSortBy);
  }, [orders, isOrdersViewLoaded, factoryOrderTab, orderSearchQuery, orderRepFilter, orderCustomerFilter, orderStatusFilter, orderSortBy]);

  const filteredBilledValue = filteredOrders.reduce((sum, order: any) => {
    const invoiceValue = Number(order.invoiceAmount || order.finalInvoiceAmount || order.billedAmount) || 0;
    const splitInvoiceValue = Array.isArray(order.deliveryParts)
      ? order.deliveryParts.reduce((partSum: number, part: any) => partSum + (Number(part.invoiceAmount) || 0), 0)
      : 0;
    return sum + (invoiceValue || splitInvoiceValue);
  }, 0);

  const hasActiveOrderFilters = orderSearchQuery.trim() !== '' || orderRepFilter !== 'ALL' || orderCustomerFilter !== 'ALL' || orderStatusFilter !== 'ALL' || orderSortBy !== 'NEWEST_FIRST';

  const resetOrderFilters = () => {
    setOrderSearchQuery('');
    setOrderRepFilter('ALL');
    setOrderCustomerFilter('ALL');
    setOrderStatusFilter('ALL');
    setOrderSortBy('NEWEST_FIRST');
  };

  // Rep Modal States
  const [isRepModalOpen, setIsRepModalOpen] = useState(false);
  const [editingRep, setEditingRep] = useState<SalesRepresentative | null>(null);
  const [repForm, setRepForm] = useState({
    name: '',
    employeeId: '',
    mobile: '',

    whatsappNumber: '',
    email: '',
    city: 'Surat',
    monthlyTarget: 30,
    monthlyVisitTarget: 0,
    monthlyInquiryTarget: 50,
    monthlyOrderTarget: 20,
    monthlyAmountTarget: 500000,
    password: '',
    status: 'active' as 'active' | 'inactive',
    photoUrl: '',
    canPlaceDirectFactoryOrder: false,
    canPlaceCustomOrder: false,
    canEditOrders: false
  });

  // Customer Filters & Reassign Modal
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerCursor, setCustomerCursor] = useState<string | null>(null);
  const [hasMoreCustomerRecords, setHasMoreCustomerRecords] = useState(false);
  const [customerTotalRecords, setCustomerTotalRecords] = useState(0);
  const [loadingMoreCustomers, setLoadingMoreCustomers] = useState(false);
  const [inquirySearch, setInquirySearch] = useState('');
  const [inquiryCursor, setInquiryCursor] = useState<string | null>(null);
  const [hasMoreInquiries, setHasMoreInquiries] = useState(false);
  const [inquiryTotal, setInquiryTotal] = useState(0);
  const [loadingMoreInquiries, setLoadingMoreInquiries] = useState(false);
  const [selectedRepFilter, setSelectedRepFilter] = useState('all');
  const [reassignModalCustomer, setReassignModalCustomer] = useState<Customer | null>(null);
  const [targetRepId, setTargetRepId] = useState('');
  const [selectedRepPerformance, setSelectedRepPerformance] = useState<SalesRepresentative | null>(null);
  const [reportRep, setReportRep] = useState<SalesRepresentative | null>(null);
  const [reportMonth, setReportMonth] = useState(currentReportMonth());
  const [availableReportMonths, setAvailableReportMonths] = useState<string[]>([]);
  const [reportPayload, setReportPayload] = useState<any>(null);
  const [reportTargets, setReportTargets] = useState<any>(null);
  const [reportSection, setReportSection] = useState('inquiries');
  const [reportSequence, setReportSequence] = useState('all');
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [monthlyRepAnalytics, setMonthlyRepAnalytics] = useState<{ month: string; targets: any[] } | null>(null);
  const reportRequestRef = React.useRef(0);
  const openSalesReport = async (rep: SalesRepresentative, month = currentReportMonth()) => {
    const request = ++reportRequestRef.current;
    setReportRep(rep); setReportMonth(month); setReportPayload(null); setReportTargets(null); setReportError(''); setReportLoading(true);
    try {
      const token = localStorage.getItem('hoc_member_token') || '';
      const headers = { Authorization: `Bearer ${token}` };
      const monthOptionsResponse = await fetch(`/api/crm/month-options?scope=report&repId=${encodeURIComponent(rep.id)}`, { headers });
      const monthOptionsPayload = monthOptionsResponse.ok ? await monthOptionsResponse.json() : { months: [] };
      if (!monthOptionsResponse.ok) throw new Error(monthOptionsPayload.error || 'Unable to load report months.');
      const months = reportMonthOptions(monthOptionsPayload.months || []);
      if (request !== reportRequestRef.current) return;
      setAvailableReportMonths(months);
      const selectedMonth = months.includes(month) ? month : months[0] || currentReportMonth();
      setReportMonth(selectedMonth);
      const query = new URLSearchParams({ month: selectedMonth, repId: rep.id });
      const [reportResponse, targetResponse] = await Promise.all([fetch(`/api/crm/reports/data?${query}`, { headers }), fetch(`/api/crm/analytics?${query}`, { headers })]);
      const [report, targetData] = await Promise.all([reportResponse.json(), targetResponse.json()]);
      if (!reportResponse.ok) throw new Error(report.error || 'Unable to load this report.');
      if (!targetResponse.ok) throw new Error(targetData.error || 'Unable to load target overview.');
      if (request !== reportRequestRef.current) return;
      setReportPayload(report); setReportTargets((targetData.targets || []).find((item: any) => item.id === rep.id) || null);
    } catch (error: any) { if (request === reportRequestRef.current) setReportError(error?.message || 'Unable to load this report.'); }
    finally { if (request === reportRequestRef.current) setReportLoading(false); }
  };
  const exportSalesReport = async (kind: 'pdf' | 'xlsx') => {
    if (!reportRep || !reportPayload) return;
    const token = localStorage.getItem('hoc_member_token') || '';
    const query = new URLSearchParams({ month: reportMonth, repId: reportRep.id });
    const theme = currentReportTheme();
    if (kind === 'pdf') {
      Object.entries(theme).forEach(([key,value])=>query.set(key,value));
      const response = await fetch(`/api/crm/reports/pdf?type=detailed&${query}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error((await response.json()).error || 'PDF export failed.');
      const representativeName = reportRep.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim() || 'Sales Representative';
      const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
        .format(new Date(reportMonth + '-01T00:00:00Z'));
      const blob = await response.blob(); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${representativeName} - ${monthLabel} - CRM Sales Report.pdf`; link.click(); URL.revokeObjectURL(link.href); return;
    }
    const values = (rows: any[]) => rows.map((row: any) => [row.timestamp || row.createdAt || row.date || '', row.shopName || row.customerName || row.partyName || '', row.mobileNumber || row.customerMobile || row.mobile || '', row.title || row.productName || row.purpose || row.status || '', row.outcome || row.response || row.stage || row.orderStatus || '', row.totalAmount || row.grandTotal || row.amount || '', row.partyType || '', [row.notes || row.description || '',row.photoUrl ? `Visit photo: ${String(row.photoUrl).startsWith('data:')?'attached':row.photoUrl}` : '',row.gpsLocation?.mapUrl || ''].filter(Boolean).join(' · ')]);
    const { buildXlsxWorkbook } = await import('../../utils/xlsxExport');
    const workbook = buildXlsxWorkbook([
      { name: 'Overview', rows: [['Representative','Metric','Target','Achieved','Remaining','Completion %'], ...['calls','visits','inquiries','orders','revenue'].filter(key=>Number(reportTargets?.targets?.[key]||0)>0).map(key=>[reportRep.name,key,Number(reportTargets?.targets?.[key]||0),Number(reportTargets?.achieved?.[key]||0),Number(reportTargets?.pending?.[key]||0),Math.min(100,Math.round(Number(reportTargets?.achieved?.[key]||0)*100/Number(reportTargets.targets[key])))])] },
      { name: 'Chart Data', rows: [['Chart','Metric','Target','Achieved'], ...([['Calls','calls',Number(reportTargets?.targets?.calls||0),Number(reportPayload?.calls?.length||0)],['Visits','visits',Number(reportTargets?.targets?.visits||0),Number(reportPayload?.visits?.length||0)],['Inquiries','inquiries',Number(reportTargets?.targets?.inquiries||0),Number(reportPayload?.inquiries?.length||0)],['Completed Orders','orders',Number(reportTargets?.targets?.orders||0),Number(reportPayload?.completedOrders?.length||0)],['Revenue','revenue',Number(reportTargets?.targets?.revenue||0),Number(reportTargets?.achieved?.revenue||0)]] as const).filter(([,key])=>Number(reportTargets?.targets?.[key]||0)>0).map(([label,,target,achieved])=>[label,label,target,achieved])] },
      { name: 'Party Summary', rows: [['Party type','Party','Contact','Mobile','Created'], ...[...(reportPayload.partySummary?.newParties||[]).map((x:any)=>['New',x.shopName||x.fullName||'',x.contactPerson||x.fullName||'',x.mobile||'',x.createdAt||'']), ...(reportPayload.partySummary?.existingParties||[]).map((x:any)=>['Existing',x.shopName||x.fullName||'',x.contactPerson||x.fullName||'',x.mobile||'',x.createdAt||''])]] },
      ...(['calls','visits','followups','inquiries','completedOrders','pendingInquiries','pendingOrders'] as const).map(key=>({name:({completedOrders:'Completed Orders',pendingInquiries:'Pending Inquiries',pendingOrders:'Pending Orders'} as any)[key]||key[0].toUpperCase()+key.slice(1),rows:[['Date / Time','Party','Contact','Activity / Item','Outcome / Status','Amount','Party Type','Notes'],...values(reportPayload[key]||[])]}))
    ], `HOC Sales Performance · ${formatReportMonth(reportMonth)} · ${reportRep.name}`, theme);
    const link=document.createElement('a');link.href=URL.createObjectURL(workbook);link.download=`HOC_Sales_Report_${reportMonth}_${reportRep.id}.xlsx`;link.click();URL.revokeObjectURL(link.href);
  };
  const [selectedRepInquiryCounts, setSelectedRepInquiryCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!selectedRepPerformance) { setSelectedRepInquiryCounts({}); return; }
    let active = true;
    const params = new URLSearchParams({ salesRepId: selectedRepPerformance.id, limit: '1' });
    fetch(`/api/crm/enquiries?${params.toString()}`)
      .then(response => response.ok ? response.json() : null)
      .then(payload => { if (active && payload?.statusCounts) setSelectedRepInquiryCounts(payload.statusCounts); })
      .catch(() => { if (active) setSelectedRepInquiryCounts({}); });
    return () => { active = false; };
  }, [selectedRepPerformance?.id]);
  const [pipelineStageFilter, setPipelineStageFilter] = useState<string>('all');

  const crmLatestViewRef = React.useRef({ factoryOrderTab, orderMonth, orderSearchQuery, customerSearch, inquirySearch, subTab });
  crmLatestViewRef.current = { factoryOrderTab, orderMonth, orderSearchQuery, customerSearch, inquirySearch, subTab };

  const crmLoadController = React.useRef<AbortController | null>(null);
  useEffect(() => {
    void loadAllCrmData(false, false);
    const stop = onAppDataRefresh(() => {
      void loadAllCrmData(false);
      if (crmLatestViewRef.current.subTab === 'sessions') void fetchActiveSessions();
    });
    return () => { stop(); crmLoadController.current?.abort(); };
  }, [subTab]);

  // Cache successful in-memory state so returning to CRM never paints zeroed counts first.
  useEffect(() => {
    updateCrmDataSnapshot({ stats, salesHeads, salesReps, customers, inquiries, orders, auditLogs, totalOrderCount, factoryOrderCounts, hasOlderOrders, olderOrdersCursor });
  }, [stats, salesHeads, salesReps, customers, inquiries, orders, auditLogs, totalOrderCount, factoryOrderCounts, hasOlderOrders, olderOrdersCursor]);

  useEffect(() => {
    if (subTab === 'sessions') {
      fetchActiveSessions();
    }
  }, [subTab]);

  const loadAllCrmData = async (showSyncIndicator = false, refreshOrders = true) => {
    if (showSyncIndicator) setLoading(true);
    const currentView = crmLatestViewRef.current;
    crmLoadController.current?.abort();
    const controller = new AbortController();
    crmLoadController.current = controller;
    if (!showSyncIndicator) setLoading(false);
    const { signal } = controller;
    const isCurrent = () => !signal.aborted && crmLatestViewRef.current.subTab === currentView.subTab;
    const optionalFetch = (enabled: boolean, url: string) => enabled
      ? fetch(url, { signal }).catch(() => null) : Promise.resolve(null);
    const orderRequest = refreshOrders && currentView.subTab === 'orders'
      ? loadCrmOrders(currentView.factoryOrderTab, false)
      : Promise.resolve(null);
    const customerRequest = ++customerSearchRequestRef.current;
    const inquiryRequest = ++inquirySearchRequestRef.current;
    try {
      const safeJson = async (res: Response) => {
        if (!res.ok) return null;
        const contentType = res.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          try {
            const data = await res.json();
            return isCurrent() ? data : null;
          } catch (err) {
            console.error('Failed to parse JSON for:', res.url, err);
            return null;
          }
        }
        return null;
      };

      const monthlyAnalyticsRequest = currentView.subTab === 'reps'
        ? optionalFetch(true, `/api/crm/analytics?month=${encodeURIComponent(currentReportMonth())}&repId=all`)
        : Promise.resolve(null);
      const [statsRes, repsRes, custRes, inqRes, auditRes, membersRes, monthlyAnalyticsRes] = await Promise.all([
        optionalFetch(true, '/api/crm/stats'),
        optionalFetch(['reps', 'customers', 'orders', 'inquiries'].includes(currentView.subTab), '/api/sales-reps?all=true&forAdmin=true'),
        optionalFetch(['customers', 'inquiries', 'orders'].includes(currentView.subTab), `/api/customers?limit=50${currentView.customerSearch.trim() ? `&q=${encodeURIComponent(currentView.customerSearch.trim())}` : ''}`),
        optionalFetch(currentView.subTab === 'inquiries', `/api/crm/enquiries?limit=50${currentView.inquirySearch.trim() ? `&q=${encodeURIComponent(currentView.inquirySearch.trim())}` : ''}`),
        optionalFetch(currentView.subTab === 'audit', '/api/crm/audit-logs?limit=50'),
        optionalFetch(currentView.subTab === 'reps', '/api/members'),
        monthlyAnalyticsRequest
      ]);

      if (!isCurrent()) return;
      if (monthlyAnalyticsRes) {
        const data = await safeJson(monthlyAnalyticsRes);
        if (data?.month === currentReportMonth() && Array.isArray(data.targets)) {
          setMonthlyRepAnalytics({ month: data.month, targets: data.targets });
        }
      }
      if (statsRes) {
        const data = await safeJson(statsRes);
        if (data && isCurrent()) {
          setStats(data);
          if (currentView.subTab !== 'customers') setCustomerTotalRecords(Number(data.totalCustomers) || 0);
          if (currentView.subTab !== 'inquiries') setInquiryTotal(Number(data.totalInquiries) || 0);
        }
      }
      if (repsRes) {
        const data = await safeJson(repsRes);
        if (data) setSalesReps(data);
      }
      if (custRes) {
        const data = await safeJson(custRes);
        if (data && customerRequest === customerSearchRequestRef.current && currentView.customerSearch === crmLatestViewRef.current.customerSearch) {
          const page = Array.isArray(data) ? data : data.records || [];
          setCustomers(page);
          setCustomerCursor(data.nextCursor || null);
          setHasMoreCustomerRecords(Boolean(data.hasMore));
          setCustomerTotalRecords(Number(data.totalMatches) || page.length);
        }
      }
      if (inqRes) {
        const data = await safeJson(inqRes);
        if (data && inquiryRequest === inquirySearchRequestRef.current && currentView.inquirySearch === crmLatestViewRef.current.inquirySearch) {
          const page = Array.isArray(data) ? data : data.records || [];
          setInquiries(page);
          setInquiryCursor(data.nextCursor || null);
          setHasMoreInquiries(Boolean(data.hasMore));
          setInquiryTotal(Number(data.totalMatches) || page.length);
        }
      }
      if (membersRes) { const data = await safeJson(membersRes); if (Array.isArray(data)) setSalesHeads(data.filter(m => m.role === 'SALES_HEAD' && m.status !== 'inactive')); }
      if (auditRes) {
        const data = await safeJson(auditRes);
        if (data && isCurrent()) { setAuditCountLoaded(true); setAuditLogs(data.records || []); setAuditCursor(data.nextCursor || null); setAuditHasMore(Boolean(data.hasMore)); setAuditTotal(Number(data.totalMatches) || 0); }
      }
    } catch (e) {
      console.error('Failed to load CRM data:', e);
    } finally {
      await orderRequest;
      if (showSyncIndicator && isCurrent()) setLoading(false);
    }
  };

  const recoverMissingDirectOrders = async () => {
    if (orderRecoveryInProgress) return;
    setOrderRecoveryInProgress(true);
    setOrderRecoveryMessage('');
    try {
      const token = localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
        headers['x-auth-token'] = token;
      }
      const response = await fetch('/api/admin/recover-missing-direct-factory-orders', {
        method: 'POST',
        headers,
        credentials: 'same-origin'
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result?.success !== true) {
        throw new Error(String(result?.message || result?.error || `Recovery failed (HTTP ${response.status}).`));
      }
      const created = Array.isArray(result.created) ? result.created.length : 0;
      const skipped = Array.isArray(result.skipped) ? result.skipped.length : 0;
      setOrderRecoveryMessage(`Recovery saved. ${created} restored; ${skipped} already present or skipped. Refreshing orders…`);
      await loadAllCrmData(true);
    } catch (error: any) {
      setOrderRecoveryMessage(String(error?.message || 'Could not restore the verified missing orders. Retry after the order service is available.'));
    } finally {
      setOrderRecoveryInProgress(false);
    }
  };

  const loadOlderCustomers = async (): Promise<boolean | null> => {
    if (!hasMoreCustomerRecords || !customerCursor || loadingMoreCustomers) return loadingMoreCustomers ? null : false;
    setLoadingMoreCustomers(true);
    try {
      const params = new URLSearchParams({ limit: '50', cursor: customerCursor });
      if (customerSearch.trim()) params.set('q', customerSearch.trim());
      const response = await fetch(`/api/customers?${params.toString()}`);
      if (!response.ok) return response.status >= 500 ? null : false;
      const payload = await response.json();
      const page: Customer[] = payload.records || [];
      setCustomers(current => [...current, ...page.filter(item => !current.some(existing => existing.id === item.id))]);
      setCustomerCursor(payload.nextCursor || null);
      const more = Boolean(payload.hasMore);
      setHasMoreCustomerRecords(more);
      setCustomerTotalRecords(Number(payload.totalMatches) || 0);
      return more;
    } catch { return null; } finally { setLoadingMoreCustomers(false); }
  };

  const previousCustomerSearch = React.useRef(customerSearch);
  useEffect(() => {
    if (customerSearch === previousCustomerSearch.current) return;
    previousCustomerSearch.current = customerSearch;
    const controller = new AbortController();
    const requestId = ++customerSearchRequestRef.current;
    const timer = window.setTimeout(async () => {
      const query = encodeURIComponent(customerSearch.trim());
      try {
        const response = await fetch(`/api/customers?limit=50&q=${query}`, { signal: controller.signal });
        if (!response.ok) return;
        const payload = await response.json();
        if (controller.signal.aborted || requestId !== customerSearchRequestRef.current || customerSearch !== crmLatestViewRef.current.customerSearch) return;
        const page = Array.isArray(payload) ? payload : payload.records || [];
        setCustomers(page);
        setCustomerCursor(payload.nextCursor || null);
        setHasMoreCustomerRecords(Boolean(payload.hasMore));
        setCustomerTotalRecords(Number(payload.totalMatches) || page.length);
      } catch (error) {
        if (!controller.signal.aborted) console.warn('CRM search failed:', error);
      }
    }, customerSearch.trim() ? 300 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [customerSearch]);

  const loadOlderInquiries = async (): Promise<boolean | null> => {
    if (!hasMoreInquiries || !inquiryCursor || loadingMoreInquiries) return loadingMoreInquiries ? null : false;
    setLoadingMoreInquiries(true);
    try {
      const params = new URLSearchParams({ limit: '50', cursor: inquiryCursor });
      if (inquirySearch.trim()) params.set('q', inquirySearch.trim());
      const response = await fetch(`/api/crm/enquiries?${params.toString()}`);
      if (!response.ok) return response.status >= 500 ? null : false;
      const payload = await response.json();
      const page: EnquiryRecord[] = payload.records || [];
      setInquiries(current => [...current, ...page.filter(item => !current.some(existing => existing.id === item.id))]);
      setInquiryCursor(payload.nextCursor || null);
      const more = Boolean(payload.hasMore);
      setHasMoreInquiries(more);
      setInquiryTotal(Number(payload.totalMatches) || 0);
      return more;
    } catch { return null; } finally { setLoadingMoreInquiries(false); }
  };

  const previousInquirySearch = React.useRef(inquirySearch);
  useEffect(() => {
    if (inquirySearch === previousInquirySearch.current) return;
    previousInquirySearch.current = inquirySearch;
    const controller = new AbortController();
    const requestId = ++inquirySearchRequestRef.current;
    const timer = window.setTimeout(async () => {
      const query = encodeURIComponent(inquirySearch.trim());
      try {
        const response = await fetch(`/api/crm/enquiries?limit=50&q=${query}`, { signal: controller.signal });
        if (!response.ok) return;
        const payload = await response.json();
        if (controller.signal.aborted || requestId !== inquirySearchRequestRef.current || inquirySearch !== crmLatestViewRef.current.inquirySearch) return;
        const page = Array.isArray(payload) ? payload : payload.records || [];
        setInquiries(page);
        setInquiryCursor(payload.nextCursor || null);
        setHasMoreInquiries(Boolean(payload.hasMore));
        setInquiryTotal(Number(payload.totalMatches) || page.length);
      } catch (error) {
        if (!controller.signal.aborted) console.warn('CRM search failed:', error);
      }
    }, inquirySearch.trim() ? 300 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [inquirySearch]);

  const loadCrmOrders = async (tab = factoryOrderTab, append = false): Promise<boolean | null> => {
    if (append && loadingOlderOrders) return null;
    const orderRequestSequence = ++crmOrderRequestSequenceRef.current;
    crmOrdersRequestRef.current?.abort();
    const controller = new AbortController();
    crmOrdersRequestRef.current = controller;
    setLoadingOlderOrders(true);
    try {
      const params = new URLSearchParams({
        window: append ? 'older' : 'initial',
        limit: '50',
        factoryBucket: tab,
        orderMonth,
        q: orderSearchQuery.trim()
      });
      if (append && olderOrdersCursor) params.set('cursor', olderOrdersCursor);
      let res: Response | undefined;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const response = await fetch(`/api/orders?${params.toString()}`, { signal: controller.signal });
          if (response.status < 500 || attempt === 2) {
            res = response;
            break;
          }
        } catch (error) {
          if (controller.signal.aborted || attempt === 2) throw error;
        }
        await new Promise(resolve => window.setTimeout(resolve, 250 * (attempt + 1)));
        if (controller.signal.aborted) return null;
      }
      if (!res) throw new Error('Orders request did not return a response.');
      if (!res.ok) {
        if (orderRequestSequence === crmOrderRequestSequenceRef.current) setOrdersFeedError(`CRM orders could not be read (HTTP ${res.status}). Retry the request.`);
        return res.status >= 500 ? null : false;
      }
      const payload = await res.json();
      if (orderRequestSequence !== crmOrderRequestSequenceRef.current || orderMonth !== crmLatestViewRef.current.orderMonth || tab !== crmLatestViewRef.current.factoryOrderTab || orderSearchQuery !== crmLatestViewRef.current.orderSearchQuery) return null;
      const page: OrderRecord[] = Array.isArray(payload) ? payload : payload.orders || [];
      setOrders(current => {
        if (!append) return page;
        const ids = new Set(current.map(order => order.id));
        return [...current, ...page.filter(order => !ids.has(order.id))];
      });
      setHasOlderOrders(Boolean(payload.hasMore));
      setOlderOrdersCursor(payload.nextCursor || null);
      setTotalOrderCount(Number(payload.factoryOrderCounts?.total ?? payload.totalMatches ?? 0));
      if (payload.factoryOrderCounts) setFactoryOrderCounts(payload.factoryOrderCounts);
      setLoadedOrdersView({ month: orderMonth, tab, query: orderSearchQuery });
      setOrdersFeedError('');
      setOrdersLastSuccessfulRefresh(new Date().toISOString());
      return Boolean(payload.hasMore);
    } catch (error) {
      if (controller.signal.aborted) return null;
      console.warn('Unable to load CRM order history:', error);
      if (orderRequestSequence === crmOrderRequestSequenceRef.current) setOrdersFeedError('CRM orders could not be read because the network request failed. Retry the request.');
      return null;
    } finally {
      if (orderRequestSequence === crmOrderRequestSequenceRef.current) setLoadingOlderOrders(false);
    }
  };
  const loadOlderOrders = () => loadCrmOrders(factoryOrderTab, true);

  useEffect(() => {
    if (subTab !== 'orders') return;
    setHasOlderOrders(false);
    setOlderOrdersCursor(null);
    const timer = window.setTimeout(() => { void loadCrmOrders(factoryOrderTab, false); }, orderSearchQuery.trim() ? 300 : 0);
    return () => { window.clearTimeout(timer); crmOrdersRequestRef.current?.abort(); };
  }, [subTab, factoryOrderTab, orderMonth, orderSearchQuery]);

  const handleOpenAddRep = () => {
    setEditingRep(null);
    setRepForm({
      name: '',
      employeeId: `HOC-SR-${100 + salesReps.length + 1}`,
      mobile: '',
      whatsappNumber: '',
      email: '',
      city: 'Surat',
      monthlyTarget: 30,
      monthlyVisitTarget: 0,
      monthlyInquiryTarget: 50,
      monthlyOrderTarget: 20,
      monthlyAmountTarget: 500000,
      password: '',
      status: 'active',
      photoUrl: '',
      canPlaceDirectFactoryOrder: false,
      canPlaceCustomOrder: false,
      canEditOrders: false
    });
    setIsRepModalOpen(true);
  };

  const handleOpenEditRep = (rep: SalesRepresentative) => {
    setEditingRep(rep);
    setRepForm({
      name: rep.name,
      employeeId: rep.employeeId,
      mobile: rep.mobile,
      whatsappNumber: rep.whatsappNumber,
      email: rep.email,
      city: rep.city,
      monthlyTarget: rep.monthlyTarget ?? 30,
      monthlyVisitTarget: rep.monthlyVisitTarget ?? 0,
      monthlyInquiryTarget: rep.monthlyInquiryTarget ?? 50,
      monthlyOrderTarget: rep.monthlyOrderTarget ?? 20,
      monthlyAmountTarget: rep.monthlyAmountTarget ?? 500000,
      password: '',
      status: rep.status,
      photoUrl: rep.photoUrl || rep.avatarUrl || '',
      canPlaceDirectFactoryOrder: Boolean(rep.canPlaceDirectFactoryOrder),
      canPlaceCustomOrder: Boolean(rep.canPlaceCustomOrder),
      canEditOrders: Boolean(rep.canEditOrders)
    });
    setIsRepModalOpen(true);
  };

  const handleSaveRep = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMobile = repForm.mobile.replace(/[^0-9]/g, '').slice(-10);
    if (!repForm.name || cleanMobile.length !== 10) {
      alert('Representative Name and a valid 10-digit Mobile Number are required.');
      return;
    }

    try {
      const url = editingRep ? `/api/sales-reps/${editingRep.id}` : '/api/sales-reps';
      const method = editingRep ? 'PUT' : 'POST';
      const token = localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
        headers['x-auth-token'] = token;
      }

      const payload = {
        ...repForm,
        mobile: cleanMobile,
        employeeId: cleanMobile,
        whatsappNumber: cleanMobile.startsWith('91') ? cleanMobile : `91${cleanMobile}`
      };

      const res = await fetch(url, {
        method,
        headers,
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to save sales representative');
      } else {
        if (editingRep) {
          setRevealedPasswords(prev => {
            const next = { ...prev };
            delete next[editingRep.id];
            return next;
          });
        }
        setIsRepModalOpen(false);
        loadAllCrmData();
      }
    } catch {
      alert('Network error saving sales representative');
    }
  };

  const handleAssignSalesHead = async (repId: string, salesHeadId: string) => {
    try {
      const response = await fetch('/api/crm/team-assignment', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repId, salesHeadId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Team assignment failed.');
      setTeamAssignmentMessage('Team assignment saved.'); void loadAllCrmData();
    } catch (error: any) { setTeamAssignmentMessage(error.message); }
  };

  const handleDeleteRep = async (id: string) => {
    if (!confirm('Are you sure you want to deactivate or remove this Sales Representative?')) return;
    try {
      const res = await fetch(`/api/sales-reps/${id}`, { method: 'DELETE' });
      if (res.ok) {
        loadAllCrmData();
      } else {
        const d = await res.json();
        alert(d.error || 'Could not delete representative');
      }
    } catch (e) {
      alert('Error deleting representative');
    }
  };

  const handleReassignCustomer = async () => {
    if (!reassignModalCustomer || !targetRepId) return;
    try {
      const res = await fetch(`/api/customers/${reassignModalCustomer.id}/reassign-rep`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || ''}` },
        body: JSON.stringify({ newSalesRepId: targetRepId })
      });
      if (res.ok) {
        setReassignModalCustomer(null);
        loadAllCrmData();
      } else {
        const d = await res.json();
        alert(d.error || 'Failed to reassign customer');
      }
    } catch (e) {
      alert('Error reassigning customer');
    }
  };

  const handleToggleCustomerStatus = async (cust: Customer) => {
    const newStatus = cust.status === 'inactive' ? 'active' : 'inactive';
    try {
      const res = await fetch(`/api/customers/${cust.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus,
          editorName: 'Super Admin',
          editorRole: 'super_admin'
        })
      });
      if (res.ok) {
        setCustomers(prev => prev.map(c => c.id === cust.id ? { ...c, status: newStatus } : c));
      } else {
        const d = await res.json();
        alert(d.error || 'Failed to update customer status');
      }
    } catch {
      alert('Network error while updating customer status');
    }
  };

  const handleDeleteCustomer = async (id: string, shopName: string) => {
    if (!window.confirm(`Are you sure you want to permanently delete customer "${shopName}"? Active sessions on their devices will also be logged out immediately.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/customers/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setCustomers(prev => prev.filter(c => c.id !== id));
      } else {
        const d = await res.json();
        alert(d.error || 'Failed to delete customer');
      }
    } catch {
      alert('Network error while deleting customer');
    }
  };

  const exportCustomersCsv = () => {
    const headers = ['ID', 'Shop Name', 'Full Name', 'Mobile', 'Email', 'City', 'Area', 'Address', 'Pincode', 'GST', 'Business Type', 'Reference ID', 'Assigned Sales Rep', 'Status', 'Registered Date'];
    const rows = customers.map(c => [
      c.id,
      `"${c.shopName.replace(/"/g, '""')}"`,
      `"${c.fullName.replace(/"/g, '""')}"`,
      `"${c.mobile}"`,
      `"${c.email}"`,
      `"${c.city}"`,
      `"${c.area}"`,
      `"${c.address.replace(/"/g, '""')}"`,
      `"${c.pincode}"`,
      `"${c.gstNumber || ''}"`,
      `"${c.businessType || ''}"`,
      `"${c.referenceId}"`,
      `"${c.assignedSalesRepName}"`,
      c.status,
      c.createdAt?.slice(0, 10)
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `hoc_customers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportInquiriesCsv = () => {
    const headers = ['ID', 'Customer Shop', 'Customer Name', 'Mobile', 'Product Model', 'Product Name', 'Quantity', 'Assigned Sales Rep', 'Reference ID', 'Status', 'Date', 'Time'];
    const rows = inquiries.map(i => [
      i.id,
      `"${(i.shopName || '').replace(/"/g, '""')}"`,
      `"${(i.name || i.customerName || '').replace(/"/g, '""')}"`,
      `"${i.phone || i.customerMobile || ''}"`,
      `"${i.modelNumber || i.productModel || ''}"`,
      `"${(i.productName || '').replace(/"/g, '""')}"`,
      `"${i.quantity || ''}"`,
      `"${i.salesRepName || ''}"`,
      `"${i.referenceId || ''}"`,
      i.status || 'pending',
      i.date || '',
      i.time || ''
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `hoc_inquiries_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered Customers
  const filteredCustomers = sortCustomersAZ(customers.filter(c => {
    const matchesSearch = matchesCustomerSearch(customerSearch, c);
    const matchesRep = selectedRepFilter === 'all' || c.assignedSalesRepId === selectedRepFilter;
    return matchesSearch && matchesRep;
  }));

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden" id="crm-management-page">

      {/* Top Banner & KPI Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-amber-600 shrink-0" />
            <span>CRM & Sales Reference Management</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage sales representatives, reference ID verification, customer accounts, and automated inquiry routing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => loadAllCrmData(true)}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync CRM</span>
          </button>
          <button
            type="button"
            onClick={() => void recoverMissingDirectOrders()}
            disabled={orderRecoveryInProgress}
            className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 disabled:opacity-60 text-amber-900 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${orderRecoveryInProgress ? 'animate-spin' : ''}`} />
            <span>{orderRecoveryInProgress ? 'Restoring Orders…' : 'Restore Missing Orders'}</span>
          </button>

        </div>
      </div>
      {orderRecoveryMessage && (
        <p role="status" className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {orderRecoveryMessage}
        </p>
      )}


      {/* 6 Management Tab Buttons */}
      <div data-theme-crm-stats className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2.5 md:gap-3 w-full">
        {/* 1. Sales Representatives */}
        <button
          type="button"
          onClick={() => setSubTab('reps')}
          data-theme-crm-stat="reps"
          aria-pressed={subTab === 'reps'}
          className={`p-2 sm:p-3 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer shadow-2xs min-h-[72px] sm:min-h-[82px] min-w-0 ${
            subTab === 'reps'
              ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-md ring-2 ring-amber-400/40'
              : 'bg-[var(--theme-surface-2)] text-[var(--theme-surface-heading-2)] border-[var(--theme-surface-border-2)]'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <Briefcase className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${subTab === 'reps' ? 'text-slate-950' : 'text-amber-600'}`} />
            <span data-theme-crm-stat-count className={`px-1.5 py-0.5 rounded-full text-xs sm:text-sm font-black ${
              subTab === 'reps' ? 'bg-slate-950 text-amber-400' : 'bg-[var(--theme-surface-3)] text-[var(--theme-surface-heading-3)] border border-[var(--theme-surface-border-3)]'
            }`}>
              {salesReps.length}
            </span>
          </div>
          <span className="text-xs sm:text-sm md:text-sm font-extrabold mt-1.5 leading-tight whitespace-normal break-words hyphens-auto">
            Sales Representatives
          </span>
        </button>

        {/* 2. Customer Accounts */}
        <button
          type="button"
          onClick={() => setSubTab('customers')}
          data-theme-crm-stat="customers"
          aria-pressed={subTab === 'customers'}
          className={`p-2 sm:p-3 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer shadow-2xs min-h-[72px] sm:min-h-[82px] min-w-0 ${
            subTab === 'customers'
              ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-md ring-2 ring-amber-400/40'
              : 'bg-[var(--theme-surface-2)] text-[var(--theme-surface-heading-2)] border-[var(--theme-surface-border-2)]'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <Users className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${subTab === 'customers' ? 'text-slate-950' : 'text-indigo-600'}`} />
            <span data-theme-crm-stat-count className={`px-1.5 py-0.5 rounded-full text-xs sm:text-sm font-black ${
              subTab === 'customers' ? 'bg-slate-950 text-amber-400' : 'bg-[var(--theme-surface-3)] text-[var(--theme-surface-heading-3)] border border-[var(--theme-surface-border-3)]'
            }`}>
              {stats ? customerTotalRecords : '…'}
            </span>
          </div>
          <span className="text-xs sm:text-sm md:text-sm font-extrabold mt-1.5 leading-tight whitespace-normal break-words hyphens-auto">
            Customer Accounts
          </span>
        </button>

        {/* 3. Inquiries Routing */}
        <button
          type="button"
          onClick={() => setSubTab('inquiries')}
          data-theme-crm-stat="inquiries"
          aria-pressed={subTab === 'inquiries'}
          className={`p-2 sm:p-3 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer shadow-2xs min-h-[72px] sm:min-h-[82px] min-w-0 ${
            subTab === 'inquiries'
              ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-md ring-2 ring-amber-400/40'
              : 'bg-[var(--theme-surface-2)] text-[var(--theme-surface-heading-2)] border-[var(--theme-surface-border-2)]'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <MessageSquare className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${subTab === 'inquiries' ? 'text-slate-950' : 'text-amber-600'}`} />
            <span data-theme-crm-stat-count className={`px-1.5 py-0.5 rounded-full text-xs sm:text-sm font-black ${
              subTab === 'inquiries' ? 'bg-slate-950 text-amber-400' : 'bg-[var(--theme-surface-3)] text-[var(--theme-surface-heading-3)] border border-[var(--theme-surface-border-3)]'
            }`}>
              {stats ? inquiryTotal : '…'}
            </span>
          </div>
          <span className="text-xs sm:text-sm md:text-sm font-extrabold mt-1.5 leading-tight whitespace-normal break-words hyphens-auto">
            Inquiries Routing
          </span>
        </button>

        {/* 4. Customer Orders */}
        <button
          type="button"
          onClick={() => setSubTab('orders')}
          data-theme-crm-stat="orders"
          aria-pressed={subTab === 'orders'}
          className={`p-2 sm:p-3 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer shadow-2xs min-h-[72px] sm:min-h-[82px] min-w-0 ${
            subTab === 'orders'
              ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-md ring-2 ring-amber-400/40'
              : 'bg-[var(--theme-surface-2)] text-[var(--theme-surface-heading-2)] border-[var(--theme-surface-border-2)]'
          }`}
        >
          <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-1 gap-y-1.5 sm:flex sm:items-center sm:gap-1">
            <ShoppingBag className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${subTab === 'orders' ? 'text-slate-950' : 'text-purple-600'}`} />
            <span className="col-span-2 row-start-2 min-w-0 flex-1 max-sm:whitespace-nowrap text-[clamp(9px,2.65vw,11px)] font-extrabold leading-none sm:break-words sm:text-sm sm:leading-tight">Customer Orders</span>
            <span data-theme-crm-stat-count className={`col-start-2 row-start-1 justify-self-end px-1.5 max-sm:min-w-[calc(4ch+0.75rem)] max-sm:text-center max-sm:tabular-nums py-0.5 rounded-full text-xs sm:text-sm font-black ${
              subTab === 'orders' ? 'bg-slate-950 text-amber-400' : 'bg-[var(--theme-surface-3)] text-[var(--theme-surface-heading-3)] border border-[var(--theme-surface-border-3)]'
            }`}>
              {orderCount ?? (ordersLastSuccessfulRefresh || initialCrmData.factoryOrderCounts ? totalOrderCount : '…')}
            </span>
          </div>
          <span className="mt-1 inline-flex items-baseline gap-x-0.5 whitespace-nowrap text-[9px] font-semibold leading-tight sm:hidden">
            Current Month <span aria-hidden="true">:</span>
            <span className="inline-block min-w-[3ch] text-right tabular-nums">{currentCount?.toLocaleString('en-IN') ?? '…'}</span>
          </span>
          <span className="hidden text-[10px] font-semibold leading-tight sm:inline">
            Current Month: {currentCount?.toLocaleString('en-IN') ?? '…'}
          </span>
        </button>

        {/* 5. Audit Log */}
        <button
          type="button"
          onClick={() => { setSubTab('audit'); void refreshAuditLogs(); }}
          data-theme-crm-stat="audit"
          aria-pressed={subTab === 'audit'}
          className={`p-2 sm:p-3 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer shadow-2xs min-h-[72px] sm:min-h-[82px] min-w-0 ${
            subTab === 'audit'
              ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-md ring-2 ring-amber-400/40'
              : 'bg-[var(--theme-surface-2)] text-[var(--theme-surface-heading-2)] border-[var(--theme-surface-border-2)]'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <ShieldCheck className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${subTab === 'audit' ? 'text-slate-950' : 'text-blue-600'}`} />
            <span data-theme-crm-stat-count className={`px-1.5 py-0.5 rounded-full text-xs sm:text-sm font-black ${
              subTab === 'audit' ? 'bg-slate-950 text-amber-400' : 'bg-[var(--theme-surface-3)] text-[var(--theme-surface-heading-3)] border border-[var(--theme-surface-border-3)]'
            }`}>
              {auditCountLoaded ? auditTotal : '…'}
            </span>
          </div>
          <span className="text-xs sm:text-sm md:text-sm font-extrabold mt-1.5 leading-tight whitespace-normal break-words hyphens-auto">
            Audit Log
          </span>
        </button>

        {/* 6. Active Sessions Monitor */}
        <button
          type="button"
          onClick={() => setSubTab('sessions')}
          data-theme-crm-stat="sessions"
          aria-pressed={subTab === 'sessions'}
          className={`p-2 sm:p-3 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer shadow-2xs min-h-[72px] sm:min-h-[82px] min-w-0 ${
            subTab === 'sessions'
              ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-md ring-2 ring-amber-400/40'
              : 'bg-[var(--theme-surface-2)] text-[var(--theme-surface-heading-2)] border-[var(--theme-surface-border-2)]'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <Activity className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${subTab === 'sessions' ? 'text-slate-950' : 'text-emerald-600'}`} />
            <span data-theme-crm-stat-count className={`px-1.5 py-0.5 rounded-full text-xs sm:text-sm font-black ${
              subTab === 'sessions' ? 'bg-slate-950 text-amber-400' : 'bg-[var(--theme-surface-3)] text-[var(--theme-surface-heading-3)] border border-[var(--theme-surface-border-3)]'
            }`}>
              Active
            </span>
          </div>
          <span className="text-xs sm:text-sm md:text-sm font-extrabold mt-1.5 leading-tight whitespace-normal break-words hyphens-auto">
            Active Sessions
          </span>
        </button>
      </div>

      {/* 1. SALES REPRESENTATIVES MODULE */}
      {subTab === 'reps' && (
        <div className="space-y-4">
          <details className="rounded-xl border border-slate-200 bg-white p-3 text-xs"><summary className="cursor-pointer font-bold">Sales Head team assignments</summary>
            <p className="my-2 text-slate-500">Assign representatives to an active Sales Head. Unassigned representatives are visible only within their own scope and to administrators.</p>
            {teamAssignmentMessage && <p role="status" className="mb-2 font-semibold">{teamAssignmentMessage}</p>}
            <div className="grid gap-2 sm:grid-cols-2">{salesReps.map(rep => <label key={rep.id} className="flex items-center justify-between gap-2 rounded border border-slate-200 p-2"><span>{rep.name}</span><select aria-label={`Sales Head for ${rep.name}`} value={rep.salesHeadId || ''} onChange={e => void handleAssignSalesHead(rep.id, e.target.value)} className="max-w-48 rounded border border-slate-300 p-1"><option value="">Unassigned</option>{salesHeads.map(head => <option key={head.id} value={head.id}>{head.name}</option>)}</select></label>)}</div>
          </details>

          <div className="overflow-x-auto scrollbar-thin bg-white rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-left text-xs min-w-[1320px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3.5 min-w-[340px]">Representative</th>
                  <th className="p-3.5 min-w-[120px]">Employee ID</th>
                  <th className="p-3.5 min-w-[140px]">City / Territory</th>
                  <th className="p-3.5 min-w-[150px]">Assigned Customers</th>
                  <th className="p-3.5 min-w-[170px]">Inquiries & Converted</th>
                  <th className="p-3.5 min-w-[130px]">Inquiry Target</th>
                  <th className="p-3.5 min-w-[130px]">Order Target</th>
                  <th className="p-3.5 min-w-[150px]">Revenue Target</th>
                  <th className="p-3.5 min-w-[110px]">Status</th>
                  <th className="p-3.5 min-w-[180px] text-right">Monthly Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {salesReps.map((rep) => {
                  const repCusts = typeof rep.assignedCustomerCount === 'number'
                    ? rep.assignedCustomerCount
                    : countCustomersAssignedToRep(customers, rep);
                  const repInqs = inquiries.filter(i => i.salesRepId === rep.id);
                  const converted = repInqs.filter(i => i.status === 'converted').length;
                  const repMonth = monthlyRepAnalytics?.month === currentReportMonth()
                    ? monthlyRepAnalytics.targets.find((item: any) => String(item.id) === String(rep.id))
                    : null;
                  const monthTargets = repMonth?.targets || {};
                  const monthAchieved = repMonth?.achieved || {};
                  const inquiryTgt = Number(monthTargets.inquiries ?? rep.monthlyInquiryTarget ?? 50);
                  const orderTgt = Number(monthTargets.orders ?? rep.monthlyOrderTarget ?? 20);
                  const amountTgt = Number(monthTargets.revenue ?? rep.monthlyAmountTarget ?? 500000);

                  return (
                    <tr key={rep.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="p-3.5 min-w-[340px]">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            src={rep.photoUrl || rep.avatarUrl}
                            name={rep.name}
                            size="md"
                            status={rep.status}
                            className="shrink-0 cursor-pointer hover:ring-2 hover:ring-amber-500 rounded-full transition-all"
                            onClick={() => {
                              setSelectedRepPerformance(rep);
                              setPipelineStageFilter('all');
                            }}
                          />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRepPerformance(rep);
                                setPipelineStageFilter('all');
                              }}
                              data-theme-inline-link="true"
                              className="font-bold text-slate-900 text-left hover:text-amber-600 hover:underline cursor-pointer flex items-center gap-1.5 group"
                              title="Click to open this representative's complete 8-stage pipeline"
                            >
                              <span className="text-sm font-extrabold whitespace-nowrap">{rep.name}</span>
                              <TrendingUp className="w-3.5 h-3.5 text-amber-500 opacity-80 group-hover:opacity-100 transition-opacity shrink-0" />
                            </button>
                            <div className="text-xs font-medium text-slate-500 whitespace-nowrap">
                              <Phone className="inline-block w-3 h-3 mr-1" />
                              +91 {rep.mobile}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {rep.employeeId}
                      </td>
                      <td className="p-3.5 font-medium text-slate-700 whitespace-nowrap">
                        {rep.city}
                      </td>
                      <td className="p-3.5 font-bold text-indigo-700 whitespace-nowrap">
                        {repCusts} Customers
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <span className="font-semibold text-slate-900">{repInqs.length}</span> Inquiries
                        <span className="text-emerald-600 font-bold ml-1">({converted} Won)</span>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">
                          🔍 {repMonth ? Number(monthAchieved.inquiries ?? 0).toLocaleString('en-IN') : '—'} / <span className="text-slate-500">{inquiryTgt}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">Inquiry Target</div>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">
                          📦 {repMonth ? Number(monthAchieved.orders ?? 0).toLocaleString('en-IN') : '—'} / <span className="text-slate-500">{orderTgt}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">Order Target</div>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-bold text-indigo-700 font-mono">
                          ₹{repMonth ? Number(monthAchieved.revenue ?? 0).toLocaleString('en-IN') : '—'}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          Tgt: ₹{amountTgt.toLocaleString()}
                        </div>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <span className={`record-status-badge ${rep.status === 'active' ? 'record-status-active' : 'record-status-inactive'}`}>
                          {rep.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" onClick={() => void openSalesReport(rep)} className="px-2.5 py-1.5 rounded-lg border border-[var(--theme-surface-border-2)] bg-[var(--theme-button)] text-[var(--theme-button-text)] text-xs font-bold transition-colors flex items-center gap-1.5" title={`Open ${rep.name}'s monthly sales report`}>
                            <FileDown className="w-3.5 h-3.5" /><span>Report</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. CUSTOMER ACCOUNTS MODULE */}
      {subTab === 'customers' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Search */}
              <div className="relative w-64">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search customer, shop, mobile..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none"
                />
              </div>

              {/* Rep Filter */}
              <select
                value={selectedRepFilter}
                onChange={(e) => setSelectedRepFilter(e.target.value)}
                className="text-xs px-3 py-1.5 border border-slate-300 rounded-lg bg-white outline-none font-medium"
              >
                <option value="all">All Sales Representatives</option>
                {salesReps.map(r => (
                  <option key={r.id} value={r.id}>
                    Rep: {r.name} ({r.city})
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={exportCustomersCsv}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold rounded-lg shadow-sm flex items-center gap-1.5"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export Customers (CSV)</span>
            </button>
          </div>

          <div className="overflow-x-auto scrollbar-thin bg-white rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-left text-xs min-w-[1280px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3.5 min-w-[340px]">Shop / Customer</th>
                  <th className="p-3.5 min-w-[180px]">Contact</th>
                  <th className="p-3.5 min-w-[200px]">Location</th>
                  <th className="p-3.5 min-w-[180px]">Assigned Sales Rep</th>
                  <th className="p-3.5 min-w-[140px]">Reference ID</th>
                  <th className="p-3.5 min-w-[110px]">Status</th>
                  <th className="p-3.5 min-w-[170px] text-right">Reassign / Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 font-semibold">
                      No customer accounts found matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((cust) => (
                    <tr key={cust.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="p-3.5 min-w-[340px]">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            src={cust.photoUrl || cust.shopLogoUrl}
                            name={cust.shopName}
                            size="md"
                            status={cust.status === 'active' ? 'active' : 'inactive'}
                            className="shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 text-sm whitespace-nowrap">{cust.shopName}</div>
                            <div className="text-xs text-slate-500 whitespace-nowrap">{cust.fullName}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-mono text-slate-800 font-semibold">+91 {cust.mobile}</div>
                        <div className="text-[11px] text-slate-400">{cust.email}</div>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="text-slate-800 font-medium">{cust.city}, {cust.state}</div>
                        <div className="text-[11px] text-slate-400">{cust.area} - {cust.pincode}</div>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <span className="font-semibold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                          {cust.assignedSalesRepName}
                        </span>
                      </td>
                      <td className="p-3.5 font-mono text-amber-900 font-bold whitespace-nowrap">
                        {cust.referenceId}
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleCustomerStatus(cust)}
                          className={`record-status-badge cursor-pointer transition-colors ${cust.status === 'active' ? 'record-status-active' : 'record-status-inactive'}`}
                          title={`Click to mark ${cust.status === 'active' ? 'Inactive' : 'Active'}`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          <span>{cust.status}</span>
                        </button>
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setReassignModalCustomer(cust);
                              setTargetRepId(cust.assignedSalesRepId);
                            }}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-950 text-white border border-slate-950 font-bold rounded-md text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                            title="Reassign to another Sales Representative"
                          >
                            <UserCheck className="w-3 h-3 text-white" />
                            <span>Reassign</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteCustomer(cust.id, cust.shopName)}
                            className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded text-[11px] inline-flex items-center cursor-pointer transition-colors"
                            title="Delete Customer Account"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'customers' && hasMoreCustomerRecords && <button type="button" onClick={() => { void loadOlderCustomers(); }} disabled={loadingMoreCustomers} className="mx-auto block rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-60">{loadingMoreCustomers ? 'Loading…' : `Load next 50 customer accounts (${customers.length} / ${customerTotalRecords})`}</button>}

      {/* 3. INQUIRIES ROUTING MODULE */}
      {subTab === 'inquiries' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Live audit of every WhatsApp and quotation inquiry, showing automatic routing to assigned seller.
            </p>
            <button
              onClick={exportInquiriesCsv}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold rounded-lg shadow-sm flex items-center gap-1.5"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export Inquiries (CSV)</span>
            </button>
          </div>

          {/* Follow-up Reminder Banner (Office Hours Alert 10:00 - 19:00) */}
          <div className="flex items-center justify-between gap-3"><input value={inquirySearch} onChange={event => setInquirySearch(event.target.value)} placeholder="Search all inquiries by customer, phone, model, or item" className="w-full max-w-xl rounded-lg border border-slate-300 px-3 py-2 text-sm" /><span className="shrink-0 text-xs text-slate-500">{inquiries.length} / {inquiryTotal}</span></div>
          <FollowupReminderBanner
            inquiries={inquiries}
            onOpenReminderModal={(inq) => {
              setReminderInquiry(inq);
              setIsReminderModalOpen(true);
            }}
            onAdvanceStage={handleAdvanceInquiryStage}
            onCompleteReminder={handleCompleteReminder}
          />

          <div className="lg:hidden">
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {inquiries.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm font-semibold text-slate-400 shadow-sm xl:col-span-2">
                No inquiries recorded yet.
              </div>
            ) : (
              inquiries.slice().sort(sortByNewestFirst).map((inq, inquiryIndex) => {
                const customerMatch = customers.find(c =>
                  (c.mobile && (c.mobile === inq.phone || c.mobile === inq.customerMobile)) ||
                  (inq.customerId && c.id === inq.customerId)
                );
                const shopDisplayName = inq.customerShopName || inq.shopName || customerMatch?.shopName || inq.companyName;
                const contactName = inq.customerName || inq.visitorName || customerMatch?.fullName;
                const contactMobile = inq.phone || inq.customerMobile || customerMatch?.mobile;
                const inquiryCity = inq.city || customerMatch?.city || '';
                const inquiryItems = Array.isArray(inq.inquiryItems) && inq.inquiryItems.length > 0
                  ? inq.inquiryItems
                  : [{
                      id: 'inquiry-item-' + inq.id,
                      modelNumber: inq.modelNumber || inq.productModel || '',
                      productName: inq.productName || inq.modelNumber || inq.productModel || 'Inquiry item',
                      quantity: Number.parseFloat(String(inq.quantity || '1')) || 1,
                      unit: (inq as any).unit || String(inq.quantity || '').match(/[A-Za-z]+$/)?.[0] || 'Pcs',
                      quotedPrice: (inq as any).quotedPrice ?? (inq as any).quotePrice
                    }];
                const statusClass = inq.status === 'converted'
                  ? 'bg-emerald-100 text-emerald-800'
                  : inq.status === 'contacted'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-amber-100 text-amber-800';

                return (
                  <article key={inq.id} data-theme-order-card="true" className={"rounded-xl border border-slate-200 p-3 shadow-sm " + getAlternatingOrderCardClass(inquiryIndex)}>
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="min-w-0 break-all font-mono text-sm font-extrabold text-blue-700">
                        #{formatShortInquiryId(inq)}
                      </div>
                      <div className="shrink-0 text-right">
                        <span className={"inline-block rounded px-2 py-1 text-[9px] font-bold uppercase " + statusClass}>
                          {inq.status || 'pending'}
                        </span>
                        <div className="mt-1 whitespace-nowrap font-mono text-[9px] text-slate-500">
                          {inq.date || inq.createdAt?.slice(0, 10)} {inq.time}
                        </div>
                      </div>
                    </div>

                    <div className="mt-1.5 min-w-0">
                      <div className="break-words text-sm font-extrabold leading-snug text-slate-900 [overflow-wrap:anywhere]">
                        {shopDisplayName || contactName || 'B2B Client'}
                        {inquiryCity && <span className="font-semibold text-slate-600"> - {inquiryCity}</span>}
                      </div>
                      {(contactName || contactMobile) && (
                        <div className="mt-0.5 break-words text-[11px] text-slate-600 [overflow-wrap:anywhere]">
                          {contactName || 'Contact'}{contactMobile ? ` - +91 ${contactMobile}` : ''}
                        </div>
                      )}
                    </div>

                    <OrderCardItemMatrix order={inq} items={inquiryItems} compact showQuotedPrice />
                    {!inq.inquiryItems?.some(item => item.quotedPrice !== undefined && item.quotedPrice !== null && item.quotedPrice !== '') &&
                      Number((inq as any).quotedAmount) > 0 && (
                        <div className="mt-1 flex items-center justify-end gap-1 text-xs font-bold" style={{ color: 'var(--theme-surface-heading-4, var(--theme-surface-text-4, #172033))' }}>
                          <span>Quoted total</span><span>₹{Number((inq as any).quotedAmount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                        </div>
                      )}

                    <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2">
                      <div className="min-w-0 flex-1 text-xs">
                        <span className="mr-1 text-[9px] font-bold uppercase tracking-wide text-slate-500">Routed To</span>
                        <span className="break-words font-semibold text-indigo-700 [overflow-wrap:anywhere]">{inq.salesRepName || 'Unassigned'}</span>
                      </div>
                      {['pricing_shared', 'followup_1', 'followup_2', 'followup_3'].includes(inq.status || '') ? (
                        <button
                          type="button"
                          onClick={() => {
                            setReminderInquiry(inq);
                            setIsReminderModalOpen(true);
                          }}
                          className={"inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[10px] font-bold " + (
                            inq.reminderDate && inq.reminderStatus !== 'completed'
                              ? inq.reminderDate <= todayStr ? 'border-rose-700 bg-rose-600 text-white' : 'border-amber-300 bg-amber-100 text-amber-950'
                              : inq.reminderStatus === 'completed'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          )}
                          title={inq.reminderDescription ? 'Note: ' + inq.reminderDescription : 'Set Follow-up Alarm'}
                        >
                          <Bell className="h-3.5 w-3.5" />
                          {inq.reminderDate && inq.reminderStatus !== 'completed'
                            ? inq.reminderDate <= todayStr ? 'Due: ' + inq.reminderDate.slice(5) : 'Alarm: ' + inq.reminderDate
.slice(5)
                            : inq.reminderStatus === 'completed' ? 'Reminder Done' : 'Set Alarm'}
                        </button>
                      ) : <span className="text-[10px] text-slate-400">No follow-up alarm</span>}
                      <button
                        type="button"
                        onClick={() => handleDeleteInquiry(inq.id)}
                        className="ml-auto inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700"
                        title="Remove verified duplicate inquiry"
                        aria-label={"Delete inquiry " + (inq.referenceId || inq.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove duplicate
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
          </div>
          <div className="hidden lg:block overflow-hidden bg-white rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full table-fixed text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-2 py-2 w-[12%]">Inquiry No.</th>
                  <th className="px-2 py-2 w-[15%]">Customer Shop</th>
                  <th className="px-2 py-2 w-[23%]">Items Summary</th>
                  <th className="px-2 py-2 w-[8%] text-right">Total Qty</th>
                  <th className="px-2 py-2 w-[10%]">Assigned Sales Rep</th>
                  <th className="px-2 py-2 w-[7%]">Status</th>
                  <th className="px-2 py-2 w-[9%]">Date / Time</th>
                  <th className="px-2 py-2 w-[16%] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inquiries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 font-semibold">
                      No inquiries recorded yet.
                    </td>
                  </tr>
                ) : (
                  inquiries.slice().sort(sortByNewestFirst).map((inq) => {
                    const customerMatch = customers.find(c => (c.mobile && (c.mobile === inq.phone || c.mobile === inq.customerMobile)) || (inq.customerId && c.id === inq.customerId));
                    const shopDisplayName = inq.customerShopName || inq.shopName || customerMatch?.shopName || inq.companyName || inq.customerName || inq.visitorName || customerMatch?.fullName || 'B2B Client';
                    const inquiryItems = Array.isArray(inq.inquiryItems) && inq.inquiryItems.length
                      ? inq.inquiryItems
                      : [{
                          modelNumber: inq.modelNumber || inq.productModel,
                          productName: inq.productName,
                          variant: inq.selectedVariant,
                          quantity: inq.quantity ?? 1,
                          unit: (inq as any).unit || 'Pcs',
                          quotedPrice: (inq as any).quotedPrice ?? (inq as any).quotePrice
                        }];
                    const itemsSummary = inquiryItems.map((item: any) => {
                      const modelNumber = String(item.modelNumber || '').trim();
                      const isCustom = Boolean(item.isCustom || item.itemType || ['FINISH', 'SKD'].includes(modelNumber.toUpperCase()));
                      if (isCustom) {
                        const itemType = item.itemType || (modelNumber.toUpperCase() === 'SKD' ? 'SKD' : 'Finish');
                        const description = (item.productName || item.description || modelNumber || 'Custom Item').replace(/^(?:Finish|SKD)\s*/i, '');
                        return `[${itemType}] ${description} (${item.quantity ?? 0} ${item.unit || 'Pcs'})${item.quotedPrice !== undefined && item.quotedPrice !== null && item.quotedPrice !== '' ? ` — ₹${item.quotedPrice}` : ''}`;
                      }
                      const description = modelNumber || item.productName || item.description || 'Inquiry item';
                      return `Model ${description} (${item.quantity ?? 0} ${item.unit || 'Pcs'})${item.quotedPrice !== undefined && item.quotedPrice !== null && item.quotedPrice !== '' ? ` — ₹${item.quotedPrice}` : ''}`;
                    }).join(', ');
                    const statusClass = inq.status === 'converted'
                      ? 'bg-emerald-100 text-emerald-800'
                      : inq.status === 'contacted'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-amber-100 text-amber-800';

                    return (
                      <tr key={inq.id} className="h-12 hover:bg-slate-50/60 transition-colors">
                        <td className="px-2 py-2 font-mono font-bold text-blue-700 whitespace-nowrap">
                          <span className="block truncate" title={String(inq.id)}>#{formatShortInquiryId(inq)}</span>
                        </td>
                        <td className="px-2 py-2">
                          <span className="block truncate font-bold text-slate-900" title={shopDisplayName}>
                            {shopDisplayName}
                          </span>
                        </td>
                        <td className="px-2 py-2">
                          <span className="block truncate text-slate-700" title={itemsSummary}>
                            {itemsSummary || 'No item details'}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                          {inq.quantity || '1 Project'}
                        </td>
                        <td className="px-2 py-2">
                          <span className="block truncate font-semibold text-indigo-700" title={inq.salesRepName || 'Unassigned'}>
                            {inq.salesRepName || 'Unassigned'}
                          </span>
                        </td>
                        <td className="px-2 py-2">
                          <span className={"inline-flex max-w-full truncate rounded px-1.5 py-1 text-[10px] font-bold uppercase " + statusClass} title={inq.status || 'pending'}>
                            {inq.status || 'pending'}
                          </span>
                        </td>
                        <td className="px-2 py-2 font-mono text-[10px] text-slate-500">
                          <span className="block truncate">{inq.date || inq.createdAt?.slice(0, 10)}</span>
                          <span className="block truncate">{inq.time}</span>
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex flex-nowrap items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedInquiryForMatrix(inq)}
                              className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
                              title="Show full item matrix"
                              aria-label={"Show item matrix for inquiry " + inq.id}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Show Matrix</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingInquiry({ ...inq })}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                              title="Edit inquiry"
                              aria-label={"Edit inquiry " + inq.id}
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </button>
                            {['pricing_shared', 'followup_1', 'followup_2', 'followup_3'].includes(inq.status || '') && (
                              <button
                                type="button"
                                onClick={() => { setReminderInquiry(inq); setIsReminderModalOpen(true); }}
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-amber-700 hover:bg-amber-50"
                                title={inq.reminderDescription ? 'Note: ' + inq.reminderDescription : 'Set follow-up alarm'}
                                aria-label={"Set follow-up alarm for inquiry " + inq.id}
                              >
                                <Bell className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteInquiry(inq.id)}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              title="Remove verified duplicate inquiry"
                              aria-label={"Delete inquiry " + inq.id}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'inquiries' && hasMoreInquiries && <button type="button" onClick={() => { void loadOlderInquiries(); }} disabled={loadingMoreInquiries} className="mx-auto block rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-60">{loadingMoreInquiries ? 'Loading…' : 'Load next 50 inquiries'}</button>}

      {/* 4. ORDERS MODULE */}
      {subTab === 'orders' && (
        <div className="space-y-3">
          <MonthSelect value={orderMonth} options={orderMonthOptions} label="Select customer order month" busy={loadingOlderOrders} onChange={month => { setOrderMonth(month); }} />
          {ordersFeedError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
            <div><p className="font-bold">{ordersFeedError}</p><p className="mt-1 text-xs">{ordersLastSuccessfulRefresh ? `Last successful refresh: ${new Date(ordersLastSuccessfulRefresh).toLocaleString('en-IN')}` : 'No successful refresh is available yet.'}</p></div>
            <button type="button" onClick={() => { void loadCrmOrders(factoryOrderTab, false); }} className="rounded-lg border border-red-400 bg-white px-3 py-2 text-xs font-bold text-red-800">Retry</button>
          </div>}
          {/* Admin Customer Orders 3 Tabs (Running / Completed / Cancelled) */}
          <div
            ref={factoryOrderTabsRef}
            data-theme-crm-order-tabs
            onScroll={rememberFactoryOrderTabScroll}
            className="crm-scroll-row flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-2xl border border-slate-300/80 overflow-x-auto overscroll-x-contain touch-auto scrollbar-thin"
          >
            <button
              type="button"
              onClick={() => preserveFactoryOrderTabScroll(() => { setFactoryOrderTab('running'); setOrderStatusFilter('ALL'); })}
              aria-pressed={factoryOrderTab === 'running'}
              className={`theme-filter-tab px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
                factoryOrderTab === 'running'
                  ? 'bg-slate-900 text-amber-400 font-black shadow-sm'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80'
              }`}
            >
              <span>Running Orders</span>
              <span data-theme-tab-count className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                factoryOrderTab === 'running' ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-100 text-slate-700'
              }`}>
                {loadedOrdersView && true ? factoryOrderCounts.running : '…'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => preserveFactoryOrderTabScroll(() => { setFactoryOrderTab('completed'); setOrderStatusFilter('ALL'); })}
              aria-pressed={factoryOrderTab === 'completed'}
              className={`theme-filter-tab px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
                factoryOrderTab === 'completed'
                  ? 'bg-slate-900 text-emerald-400 font-black shadow-sm'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80'
              }`}
            >
              <span>Completed Orders</span>
              <span data-theme-tab-count className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                factoryOrderTab === 'completed' ? 'bg-emerald-400/20 text-emerald-300' : 'bg-slate-100 text-slate-700'
              }`}>
                {loadedOrdersView && loadedOrdersView.month === orderMonth ? factoryOrderCounts.completed : '…'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => preserveFactoryOrderTabScroll(() => { setFactoryOrderTab('cancelled_rejected'); setOrderStatusFilter('ALL'); })}
              aria-pressed={factoryOrderTab === 'cancelled_rejected'}
              className={`theme-filter-tab px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
                factoryOrderTab === 'cancelled_rejected'
                  ? 'bg-slate-900 text-rose-400 font-black shadow-sm'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80'
              }`}
            >
              <span>Cancelled / Rejected</span>
              <span data-theme-tab-count className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                factoryOrderTab === 'cancelled_rejected' ? 'bg-rose-400/20 text-rose-300' : 'bg-slate-100 text-slate-700'
              }`}>
                {loadedOrdersView && loadedOrdersView.month === orderMonth ? factoryOrderCounts.cancelled + factoryOrderCounts.rejected : '…'}
              </span>
            </button>
          </div>

          {/* Recharts Pie Chart - Order Status Distribution (Shown for Running Orders) */}
          {factoryOrderTab === 'running' && orderStatusDistributionData.length > 0 && (
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-black text-sm sm:text-base text-slate-900 flex items-center gap-2">
                  <span>Order Status Distribution (Pie Chart)</span>
                  <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">Interactive</span>
                </h3>
                {orderStatusFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setOrderStatusFilter('ALL')}
                    className="px-3 py-1 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Clear Filter ({orderStatusFilter})
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500 mb-2">Click on any chart segment or legend item to instantly view running orders for that stage.</p>
              <div className="w-full h-64 sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={orderStatusDistributionData}
                      cx="50%"
                      cy="50%"
                      innerRadius={0}
                      outerRadius={105}
                      paddingAngle={1.5}
                      dataKey="value"
                      onClick={(entry: any) => {
                        const key = entry?.statusKey || entry?.payload?.statusKey;
                        if (key) {
                          setOrderStatusFilter(key);
                        }
                      }}
                      className="cursor-pointer"
                      labelLine={false}
                      label={({ cx, cy, midAngle, innerRadius, outerRadius, percent, name, value }: any) => {
                        if (!value || percent <= 0) return null;
                        const RADIAN = Math.PI / 180;
                        const radius = (innerRadius || 0) + ((outerRadius || 105) - (innerRadius || 0)) * 0.58;
                        const x = cx + radius * Math.cos(-midAngle * RADIAN);
                        const y = cy + radius * Math.sin(-midAngle * RADIAN);
                        const pctString = `${(percent * 100).toFixed(0)}%`;

                        if (percent < 0.06) {
                          return (
                            <text
                              x={x}
                              y={y}
                              fill="#ffffff"
                              textAnchor="middle"
                              dominantBaseline="central"
                              style={{
                                fontSize: '10px',
                                fontWeight: 'bold',
                                filter: 'drop-shadow(0px 1px 2px rgba(0,0,0,0.85))',
                                pointerEvents: 'none',
                                userSelect: 'none'
                              }}
                            >
                              {`${value} (${pctString})`}
                            </text>
                          );
                        }

                        return (
                          <text
                            x={x}
                            y={y}
                            fill="#ffffff"
                            textAnchor="middle"
                            dominantBaseline="central"
                            style={{
                              fontSize: '11px',
                              fontWeight: '800',
                              filter: 'drop-shadow(0px 1.5px 2.5px rgba(0,0,0,0.9))',
                              pointerEvents: 'none',
                              userSelect: 'none'
                            }}
                          >
                            <tspan x={x} dy="-0.5em">{name}</tspan>
                            <tspan x={x} dy="1.2em">{`${value} (${pctString})`}</tspan>
                          </text>
                        );
                      }}
                    >
                      {orderStatusDistributionData.map((entry, index) => (
                        <Cell 
                          key={`cell-${index}`} 
                          fill={entry.color} 
                          stroke="#ffffff"
                          strokeWidth={1.5}
                          className="cursor-pointer hover:opacity-85 transition-opacity" 
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: any, name: any) => [`${value} Orders`, name]} />
                    <Legend 
                      verticalAlign="bottom" 
                      height={36} 
                      onClick={(e: any) => {
                        const key = e?.payload?.statusKey || e?.statusKey;
                        if (key) {
                          setOrderStatusFilter(key);
                        }
                      }}
                      wrapperStyle={{ fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Single-Row Search, Filter & Sort Control Bar */}
          <div className="bg-white p-2.5 sm:p-3 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
            <div data-theme-crm-order-filters="true" className="crm-scroll-row flex items-center gap-2 overflow-x-auto overscroll-x-contain touch-auto scrollbar-thin pb-1 sm:pb-0 w-full">
              {/* 1. Search Box (Order ID, Customer Name, Rep Name) */}
              <div data-theme-crm-order-search="true" className="relative flex min-w-0 basis-0 flex-1 sm:min-w-[220px] sm:basis-[220px] sm:flex-none">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orderSearchQuery}
                  onChange={(e) => setOrderSearchQuery(e.target.value)}
                  placeholder="Search Order ID, Customer, Rep..."
                  className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-semibold outline-none focus:border-amber-500 focus:bg-white transition-all"
                />
                {orderSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setOrderSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* 2. Sales Representative Filter */}
              <div data-theme-dropdown-shell="true" className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 text-[11px] font-semibold shrink-0">
                <Briefcase className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="text-slate-500 hidden xl:inline">Rep:</span>
                <select
                  value={orderRepFilter}
                  onChange={(e) => setOrderRepFilter(e.target.value)}
                  className="bg-transparent text-slate-900 font-bold outline-none cursor-pointer max-w-[125px] truncate text-[11px]"
                >
                  <option value="ALL">All Reps ({salesReps.length})</option>
                  {uniqueOrderReps.map(r => (
                    <option key={r.name} value={r.name}>
                      {r.name} ({r.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Customer / Party Name Filter */}
              <div data-theme-dropdown-shell="true" className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 text-[11px] font-semibold shrink-0">
                <Users className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span className="text-slate-500 hidden xl:inline">Party:</span>
                <select
                  value={orderCustomerFilter}
                  onChange={(e) => setOrderCustomerFilter(e.target.value)}
                  className="bg-transparent text-slate-900 font-bold outline-none cursor-pointer max-w-[135px] truncate text-[11px]"
                >
                  <option value="ALL">All Parties</option>
                  {uniqueOrderCustomers.map(c => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* 4. Status / Stage Filter */}
              <div data-theme-dropdown-shell="true" className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 text-[11px] font-semibold shrink-0">
                <Filter className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="text-slate-500 hidden xl:inline">Status:</span>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="bg-transparent text-slate-900 font-bold outline-none cursor-pointer max-w-[120px] text-[11px]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="new_order">New Order</option>
                  <option value="material_skd">Material / SKD</option>
                  <option value="material_requested">Material Requested</option>
                  <option value="material_issued">Material Issued</option>
                  <option value="in_production">In Production</option>
                  <option value="qc">QC Inspection</option>
                  <option value="packing">Packing / Packed</option>
                  <option value="dispatched">Dispatched</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="HOLD">On Hold ⏸️</option>
                  <option value="BILLING_PENDING">Billing Pending 💳</option>
                  <option value="BILLING_COMPLETED">Billing Cleared ✅</option>
                </select>
              </div>

              {/* 5. Sort By Dropdown */}
              <div data-theme-dropdown-shell="true" className="flex items-center gap-1 bg-amber-500/10 border border-amber-500/30 rounded-xl px-2 py-1.5 text-[11px] font-semibold shrink-0">
                <span className="text-amber-900 font-bold hidden xl:inline">Sort:</span>
                <select
                  value={orderSortBy}
                  onChange={(e) => setOrderSortBy(e.target.value as any)}
                  className="bg-transparent text-slate-900 font-bold outline-none cursor-pointer max-w-[150px] text-[11px]"
                >
                  {UNIVERSAL_SORT_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* 6. Reserved Clear Filters Slot (Single-row alignment) */}
              <div className="shrink-0 min-w-[68px]">
                {hasActiveOrderFilters ? (
                  <button
                    type="button"
                    onClick={resetOrderFilters}
                    className="w-full px-2 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer"
                    title="Reset all filters"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="w-full px-2 py-1.5 bg-slate-100 text-slate-300 border border-slate-200/60 font-semibold text-[11px] rounded-xl flex items-center justify-center gap-1 opacity-50 cursor-not-allowed"
                    title="No active filters"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filter Summary Strip */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1.5 border-t border-slate-100 flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap font-semibold">
                <span className="font-bold text-slate-900">
                  {!isOrdersViewLoaded ? (ordersFeedError ? 'Orders unavailable' : 'Loading orders…') : <>Showing {filteredOrders.length} loaded of {factoryOrderTab === 'running' ? factoryOrderCounts.running : factoryOrderTab === 'completed' ? factoryOrderCounts.completed : factoryOrderCounts.cancelled + factoryOrderCounts.rejected} {factoryOrderTab === 'running' ? 'Running' : factoryOrderTab === 'completed' ? 'Completed' : 'Cancelled'} Orders</>}
                </span>
                {orderRepFilter !== 'ALL' && (
                  <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded font-bold text-[10px]">
                    Rep: {orderRepFilter}
                  </span>
                )}
                {orderCustomerFilter !== 'ALL' && (
                  <span className="bg-blue-100 text-blue-900 px-2 py-0.5 rounded font-bold text-[10px]">
                    Party: {orderCustomerFilter}
                  </span>
                )}
                {orderStatusFilter !== 'ALL' && (
                  <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded font-bold text-[10px]">
                    Status: {orderStatusFilter}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3">
              <div className="font-mono text-[11px] font-bold text-slate-700">
                Filtered Total Quantity:{' '}
                <span className="text-amber-600 font-black">
                  {filteredOrders.reduce((sum, o) => sum + (o.totalOrderedQty || parseInt(String(o.totalQuantity), 10) || 0), 0)} Units
                </span>
              </div>
                <div className="font-mono text-[11px] font-bold text-slate-700">Filtered billed value: <span className="text-emerald-700 font-black">₹{filteredBilledValue.toLocaleString('en-IN')}</span></div>
              </div>
            </div>
          </div>

          <div data-theme-crm-order-list="mobile" className="space-y-3 lg:hidden">
            {filteredOrders.length === 0 && !ordersFeedError ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm font-semibold text-slate-400 shadow-sm">
                {!isOrdersViewLoaded ? 'Loading orders…' : hasActiveOrderFilters
                  ? 'No commercial orders match your search and filter criteria.'
                  : 'No commercial orders submitted yet.'}
              </div>
            ) : (
              filteredOrders.map((ord, orderIndex) => {
                const customerMatch = customers.find(c => (c.mobile && c.mobile === ord.customerMobile) || ((ord as any).customerId && c.id === (ord as any).customerId));
                const orderShopName = ord.shopName || ord.customerShopName || customerMatch?.shopName;
                const statusPresentation = getOrderStatusPresentation(ord);
                

                return (
                  <article
                    key={`mobile-${ord.id}`}
                    id={`order-card-mobile-${ord.id}`}
                    data-theme-order-card="true"
                    data-order-id={ord.masterOrderId || ord.id}
                    {...getOrderCardStateAttributes(ord)}
                    className={`rounded-xl border border-slate-200 p-2.5 shadow-sm ${getAlternatingOrderCardClass(orderIndex)}`}
                  >
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <a
                        href={`#order-detail/${ord.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          window.location.hash = `
order-detail/${ord.id}`;
                        }}
                        className="min-w-0 break-all font-mono text-xs font-bold text-blue-700 hover:underline"
                        title="Open full timeline, audit history and details"
                      >
                        #{ord.masterOrderId || ord.id}
                      </a>
                      <div className="shrink-0 text-right">
                        <span
                          className={`block max-w-[48vw] break-words rounded px-2 py-1 text-right text-[9px] font-bold uppercase leading-tight ${statusPresentation.className}`}
                          title={ord.factoryStage ? `Factory stage: ${ord.factoryStage.replace(/_/g, ' ')}` : `Order status: ${ord.orderStatus}`}
                        >
                          {statusPresentation.label}
                        </span>
                        <div className="mt-1 whitespace-nowrap font-mono text-[9px] text-slate-500">
                          {ord.date} {ord.time}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 min-w-0">
                      <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Customer / Shop</div>
                      <div className="break-words text-sm font-bold leading-snug text-slate-900 [overflow-wrap:anywhere]">
                        {orderShopName || ord.customerName || ord.customerMobile || 'Customer Shop'}
                      </div>
                    </div>

                    <OrderCardItemMatrix order={ord} compact showQuotedPrice />

                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-200 pt-2 text-xs">
                      <div className="min-w-0">
                        <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Total Qty</div>
                        <div className="break-words font-bold text-slate-900">{ord.totalQuantity} Units</div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Assigned Sales Rep</div>
                        <div className="break-words text-slate-800 [overflow-wrap:anywhere]">{ord.salesRepName || '—'}</div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                      {isOrderCancelled(ord) ? (
                        <>
                          <span className="rounded bg-rose-100 px-2 py-1 text-[9px] font-bold text-rose-800">CANCELLED — ACTIONS DISABLED</span>
                          
                        </>
                      ) : isOrderLocked(ord) ? (
                        <>
                          <button type="button" onClick={() => handleStartEditOrderItems(ord)} data-order-card-action="modify" className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-amber-500 bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-2xs" title="Admin: edit completed order lines"><Wrench className="h-3.5 w-3.5" /> Modify Items</button>
                          <a
                            href={`#order-detail/${ord.id}`}
                            data-order-card-action="timeline"
                            onClick={(e) => {
                              e.preventDefault();
                              window.location.hash = `order-detail/${ord.id}`;
                            }}
                            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-800 shadow-2xs"
                            title="View Details & Timeline"
                          >
                            <Edit className="h-3.5 w-3.5" /> Timeline
                          </a>
                          <button type="button" onClick={() => handleCancelOrder(ord)} data-order-card-action="cancel" data-theme-button="cancel" className="ml-auto inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-rose-600 bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs" title="Cancel order and retain its history" aria-label={`Cancel order ${ord.masterOrderId || ord.id}`}><XCircle className="h-4 w-4" /> Cancel Order</button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartEditOrderItems(ord)}
                            data-order-card-action="modify"
                            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-amber-500 bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-2xs"
                            title="Admin: Modify individual item models and quantities"
                          >
                            <Wrench className="h-3.5 w-3.5" /> Modify Items
                          </button>
                          <a
                            href={`#order-detail/${ord.id}`}
                            data-order-card-action="timeline"
                            onClick={(e) => {
                              e.preventDefault();
                              window.location.hash = `order-detail/${ord.id}`;
                            }}
                            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-800 shadow-2xs"
                            title="Edit / View Details & Timeline"
                          >
                            <Edit className="h-3.5 w-3.5" /> Timeline
                          </a>
                          <button type="button" onClick={() => handleCancelOrder(ord)} data-order-card-action="cancel" data-theme-button="cancel" className="ml-auto inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-rose-600 bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs" title="Cancel order and retain its history" aria-label={`Cancel order ${ord.masterOrderId || ord.id}`}><XCircle className="h-4 w-4" /> Cancel Order</button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <div className="hidden lg:block overflow-x-auto lg:overflow-x-hidden scrollbar-thin bg-white rounded-xl border border-slate-200 shadow-xs">
            <table className="w-full table-fixed text-left text-[10px] min-w-[1420px] lg:min-w-0">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3.5 lg:px-1.5 lg:py-2 min-w-[130px] lg:min-w-0 lg:w-[12%] whitespace-nowrap">Order ID</th>
                  <th className="p-3.5 lg:px-1.5 lg:py-2 min-w-[320px] lg:min-w-0 lg:w-[11%] whitespace-nowrap">Customer Shop</th>
                  <th className="p-3.5 lg:px-1.5 lg:py-2 min-w-[360px] lg:min-w-0 lg:w-[22%] whitespace-nowrap">Items Summary</th>
                  <th className="p-3.5 lg:px-1.5 lg:py-2 min-w-[110px] lg:min-w-0 lg:w-[7%] whitespace-nowrap">Total Qty</th>
                  <th className="p-3.5 lg:px-1.5 lg:py-2 min-w-[180px] lg:min-w-0 lg:w-[12%] whitespace-nowrap">Assigned Sales Rep</th>
                  <th className="p-3.5 lg:px-1.5 lg:py-2 min-w-[120px] lg:min-w-0 lg:w-[9%] whitespace-nowrap">Status</th>
                  <th className="p-3.5 lg:px-1.5 lg:py-2 min-w-[160px] lg:min-w-0 lg:w-[11%] whitespace-nowrap">Date & Time</th>
                  <th className="p-3.5 lg:px-1.5 lg:py-2 min-w-[220px] lg:min-w-0 lg:w-[15%] whitespace-nowrap text-right">Actions / Rights</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.length === 0 && !ordersFeedError ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 font-semibold">
                      {!isOrdersViewLoaded ? 'Loading orders…' : hasActiveOrderFilters
                        ? 'No commercial orders match your search and filter criteria.'
                        : 'No commercial orders submitted yet.'}
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord, orderIndex) => {
                    const customerMatch = customers.find(c => (c.mobile && c.mobile === ord.customerMobile) || ((ord as any).customerId && c.id === (ord as any).customerId));
                    const orderShopName = ord.shopName || ord.customerShopName || customerMatch?.shopName;
                    const statusPresentation = getOrderStatusPresentation(ord);

                    return (
                      <tr key={ord.id} id={`order-card-${ord.id}`} data-order-id={ord.id} data-master-order-id={ord.masterOrderId || undefined} data-theme-order-card="true" {...getOrderCardStateAttributes(ord)} className={`${getAlternatingOrderCardClass(orderIndex)} hover:bg-slate-100 transition-colors`}>
                        <td className="lg:min-w-0 lg:overflow-hidden lg:text-ellipsis lg:whitespace-nowrap p-3.5 lg:px-2 lg:py-2 font-mono font-bold text-slate-900 whitespace-nowrap lg:text-[13px]">
                          <a
                            href={`#order-detail/${ord.id}`}
                            onClick={(e) => {
                              e.preventDefault();
                              window.location.hash = `order-detail/${ord.id}`;
                            }}
                            className="text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 cursor-pointer"
                            title="Open full timeline, audit history and details"
                          >
                            <span className={isOrderCancelled(ord) ? 'cancelled-order-id' : ''}>#{ord.masterOrderId || ord.id}</span>
                            <ExternalLink className="w-3 h-3 text-blue-500 shrink-0" />
                          </a>
                        </td>
                        <td className="lg:min-w-0 lg:overflow-hidden lg:text-ellipsis lg:whitespace-nowrap p-3.5 lg:px-1.5 lg:py-2 min-w-[320px]">
                          <div className="min-w-0 lg:truncate">
                            {orderShopName ? (
                              <div className="font-bold text-slate-900 text-sm whitespace-nowrap">{orderShopName}</div>
                            ) : (
                              <div className="text-xs font-semibold text-slate-700 whitespace-nowrap">{ord.customerName || ord.customerMobile || 'Customer Shop'}</div>
                            )}
                          </div>
                        </td>
                        <td className="lg:min-w-0 lg:overflow-hidden lg:text-ellipsis lg:whitespace-nowrap p-3.5 lg:px-1.5 lg:py-2 min-w-[360px]">
                          <div className="text-slate-700 lg:block lg:max-w-full lg:truncate lg:whitespace-nowrap">
                            {ord.items.map(i => {
                              const isCust = Boolean(i.isCustom || i.itemType || i.modelNumber === 'Finish' || i.modelNumber === 'SKD');
                              if (isCust) {
                                const t = i.itemType || (i.modelNumber === 'SKD' ? 'SKD' : 'Finish');
                                const d = (i.productName || i.description || 'Custom Item').replace(/^(?:Finish|SKD)\s*/i, '');
                                return `[${t}] ${d} (${i.quantity} ${i.unit || 'Pcs'})${i.quotedPrice ? ` — ₹${i.quotedPrice}` : ''}`;
                              }
                              return `Model ${i.modelNumber} (${i.quantity} ${i.unit || 'Pcs'})`;
                            }).join(', ')}
                          </div>
                        </td>
                        <td className="lg:min-w-0 lg:overflow-hidden lg:text-ellipsis lg:whitespace-nowrap p-3.5 lg:px-1.5 lg:py-2 font-bold text-slate-900 whitespace-nowrap">
                          {ord.totalQuantity} Units
                        </td>
                        <td className="lg:min-w-0 lg:overflow-hidden lg:text-ellipsis lg:whitespace-nowrap p-3.5 lg:px-1.5 lg:py-2 font-semibold text-slate-800 whitespace-nowrap">
                          {ord.salesRepName}
                        </td>
                        <td className="lg:min-w-0 lg:overflow-hidden lg:text-ellipsis lg:whitespace-nowrap p-3.5 lg:px-1.5 lg:py-2 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 lg:px-1 lg:text-[8px] rounded text-[10px] font-bold uppercase ${statusPresentation.className}`}
                            title={ord.factoryStage ? `Factory stage: ${ord.factoryStage.replace(/_/g, ' ')}` : `Order status: ${ord.orderStatus}`}
                          >
                            {statusPresentation.label}
                          </span>
                        </td>
                        <td className="lg:min-w-0 lg:overflow-hidden lg:text-ellipsis lg:whitespace-nowrap p-3.5 lg:px-1.5 lg:py-2 text-[11px] text-slate-500 whitespace-nowrap font-mono">
                          {ord.date} {ord.time}
                        </td>
                        <td className="lg:min-w-0 lg:overflow-hidden lg:text-ellipsis lg:whitespace-nowrap p-3.5 lg:px-1.5 lg:py-2 text-right whitespace-nowrap">
                          {isOrderCancelled(ord) ? (
                            <div className="flex items-center justify-end gap-2 lg:gap-1 lg:overflow-hidden">
                              <span className="cancelled-status-badge lg:max-w-[6rem] lg:truncate" title="Cancelled orders cannot be modified or forwarded">CANCELLED — ACTIONS DISABLED</span>
                              
                            </div>
                          ) : isOrderLocked(ord) ? (
                            <div className="flex flex-nowrap items-center justify-end gap-1 overflow-x-auto lg:overflow-visible text-[11px] whitespace-nowrap lg:gap-1">
                              <button type="button" onClick={() => handleStartEditOrderItems(ord)} data-order-card-action="modify" className="px-2.5 py-1 lg:px-1.5 lg:py-0.5 bg-amber-500 text-slate-950 border border-amber-600 rounded-xl text-[11px] lg:text-[9px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0" title="Admin: edit completed order lines"><Wrench className="w-3 h-3" /><span>Modify</span></button>
                              <a
                                href={`#order-detail/${ord.id}`}
                                data-order-card-action="timeline"
                                onClick={(e) => {
                                  e.preventDefault();
                                  window.location.hash = `order-detail/${ord.id}`;
                                }}
                                className="px-2.5 py-1 lg:px-1.5 lg:py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-[11px] lg:text-[9px] font-bold inline-flex items-center gap-1 lg:gap-0.5 cursor-pointer shrink-0"
                                title="View Details & Timeline"
                              >
                                <Edit className="w-3 h-3" />
                                <span>Timeline</span>
                              </a>
                              <button type="button" onClick={() => handleCancelOrder(ord)} data-order-card-action="cancel" data-theme-button="cancel" className="px-2.5 py-1 lg:px-1.5 lg:py-0.5 bg-rose-600 hover:bg-rose-700 text-white border border-rose-700 rounded-xl text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0" title="Cancel order and retain its history"><XCircle className="w-3.5 h-3.5" /><span>Cancel</span></button>
                            </div>
                          ) : (
                            <div className="flex flex-nowrap items-center justify-end gap-1 lg:gap-1 overflow-x-auto lg:overflow-visible text-[11px] whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleStartEditOrderItems(ord)}
                                data-order-card-action="modify"
                                className="px-2.5 py-1 lg:px-1.5 lg:py-0.5 bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-600 rounded-xl text-[11px] lg:text-[9px] font-bold inline-flex items-center gap-1 lg:gap-0.5 cursor-pointer transition-colors shadow-2xs shrink-0"
                                title="Admin: Modify individual item models and quantities"
                              >
                                <Wrench className="w-3 h-3" />
                                <span>Modify Items</span>
                              </button>
                              <a
                                href={`#order-detail/${ord.id}`}
                                data-order-card-action="timeline"
                                onClick={(e) => {
                                  e.preventDefault();
                                  window.location.hash = `order-detail/${ord.id}`;
                                }}
                                className="px-2.5 py-1 lg:px-1.5 lg:py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 lg:gap-0.5 cursor-pointer shrink-0"
                                title="Edit / View Details & Timeline"
                              >
                                <Edit className="w-3 h-3" />
                                <span>Timeline</span>
                              </a>
                              <button type="button" onClick={() => handleCancelOrder(ord)} data-order-card-action="cancel" data-theme-button="cancel" className="px-2.5 py-1 lg:px-1.5 lg:py-0.5 bg-rose-600 hover:bg-rose-700 text-white border border-rose-700 rounded-xl text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0" title="Cancel order and retain its history"><XCircle className="w-3.5 h-3.5" /><span>Cancel</span></button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'orders' && <InlineLoadMoreButton hasMore={hasOlderOrders} loading={loadingOlderOrders} onClick={() => { void loadOlderOrders(); }} label="Load more orders" loadingLabel="Loading orders…" />}

      {/* 5. AUDIT LOGS MODULE */}
      {subTab === 'audit' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Activity history keeps the latest 1,000 events. Showing {auditLogs.length} of {auditTotal} matching activities.
          </p>

          <div data-audit-log-filters className="crm-scroll-row flex w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain touch-auto whitespace-nowrap pb-1 scrollbar-thin">
            <input value={auditSearch} onChange={event => setAuditSearch(event.target.value)} placeholder="Search user, action, details, IP, order, item / model" aria-label="Search all audit log fields" className="min-w-[270px] flex-[1.5] rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select value={auditActionType} onChange={event => setAuditActionType(event.target.value)} aria-label="Filter audit activity type" className="min-w-[165px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="ALL">All activities</option><option value="NEW_ORDER">New order</option><option value="EDIT_ORDER">Edited order</option>
            </select>
            <select value={auditSalesRepId} onChange={event => setAuditSalesRepId(event.target.value)} aria-label="Filter audit sales representative" className="min-w-[205px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">All sales representatives</option>{salesReps.map(rep => <option key={rep.id} value={rep.id}>{rep.name}</option>)}
            </select>
          </div>

          <div data-scroll-container className="overflow-x-auto scrollbar-thin bg-white rounded-xl border border-slate-200 shadow-sm">
            <table className="w-full text-left text-xs min-w-[1100px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="p-3.5 min-w-[180px]">Timestamp</th>
                  <th className="p-3.5 min-w-[120px]">Role</th>
                  <th className="p-3.5 min-w-[180px]">User</th>
                  <th className="p-3.5 min-w-[160px]">Action</th>
                  <th className="p-3.5 min-w-[320px]">Details</th>
                  <th className="p-3.5 min-w-[140px]">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 font-semibold">
                      No audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/60 font-mono text-[11px]">
                      <td className="p-3.5 text-slate-500 whitespace-nowrap">
                        {[log.date, log.time].filter(Boolean).join(' ') || log.timestamp || '—'}
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <span
                          data-audit-role-badge={String(log.role || 'staff').toLowerCase()}
                          className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border"
                        >
                          {log.role}
                        </span>
                      </td>
                      <td className="p-3.5 font-semibold text-slate-800 whitespace-nowrap">
                        {log.userName || log.user || '—'}
                      </td>
                      <td className="p-3.5 font-bold text-slate-900 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="p-3.5 text-slate-600 max-w-sm truncate" title={log.details}>
                        {log.details}
                      </td>
                      <td className="p-3.5 text-slate-400 whitespace-nowrap">
                        {log.ipAddress || log.ip || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {auditHasMore && (
            <button type="button" onClick={() => { void refreshAuditLogs(true); }} disabled={auditLoading} className="mx-auto block rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-60">
              {auditLoading ? 'Loading…' : 'Load next 50 activities'}
            </button>
          )}
        </div>
      )}

      {/* 6. ACTIVE SESSIONS MONITOR MODULE */}
      {subTab === 'sessions' && (
        <div className="space-y-4">
          <div data-theme-active-sessions className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 text-white p-4 sm:p-5 rounded-2xl shadow-md border border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-emerald-400 shrink-0" />
                <h3 className="font-bold text-sm sm:text-base text-white">Active Sessions Monitor</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  READ-ONLY
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Real-time active logged-in device sessions across all enterprise portal accounts (Customers, Sales Representatives, Sales Head, Factory Manager, Production, Storekeeper, Accounting, Admins).
              </p>
            </div>
            <button
              type="button"
              onClick={fetchActiveSessions}
              disabled={sessionsLoading}
              className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 shrink-0 transition-all cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${sessionsLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Sessions</span>
            </button>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block">Total Logged-In Accounts</span>
              <span className="text-2xl font-black text-slate-900 mt-1 block">
                {activeSessionsData ? activeSessionsData.totalAccounts : 0}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">Unique users connected</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block">Active Device Sessions</span>
              <span className="text-2xl font-black text-emerald-600 mt-1 block">
                {activeSessionsData ? activeSessionsData.totalActiveSessions : 0}
              </span>
              <span className="text-[10px] text-emerald-600 font-medium mt-0.5 block">Unique tracked device IDs</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs col-span-2">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block">Security Compliance</span>
              <p className="text-xs text-slate-600 mt-1 font-medium leading-relaxed">
                Read-only active session monitor. Forced termination and credential exposure are omitted for security compliance.
              </p>
            </div>
          </div>

          {/* Sessions Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <h4 className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>Connected Account Sessions Directory</span>
              </h4>
              <span className="text-xs font-mono font-bold text-slate-500">
                {activeSessionsData ? activeSessionsData.accounts.length : 0} Connected Accounts
              </span>
            </div>

            <div data-scroll-container className="overflow-x-auto scrollbar-thin">
              <table className="w-full text-left text-xs min-w-[800px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3.5 min-w-[200px]">User Account</th>
                    <th className="p-3.5 min-w-[140px]">Role / Department</th>
                    <th className="p-3.5 min-w-[140px]">Identifier / Mobile</th>
                    <th className="p-3.5 min-w-[110px] text-center">Active Sessions</th>
                    <th className="p-3.5 min-w-[150px]">Connected Time</th>
                    <th className="p-3.5 min-w-[130px]">IP Address</th>
                    <th className="p-3.5 min-w-[200px]">User Agent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {sessionsLoading && !activeSessionsData ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-slate-400" />
                        <span>Loading active sessions directory...</span>
                      </td>
                    </tr>
                  ) : !activeSessionsData || activeSessionsData.accounts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        <UserCheck className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                        <span>No active sessions currently registered on server.</span>
                      </td>
                    </tr>
                  ) : (
                    activeSessionsData.accounts.map((acc, idx) => {
                      const roleBadgeClass =
                        acc.role === 'MAIN_ADMIN' || acc.role === 'ADMIN'
                          ? 'bg-purple-100 text-purple-800 border-purple-200'
                          : acc.role === 'SALES_REPRESENTATIVE' || acc.role === 'SALES_HEAD'
                          ? 'bg-blue-100 text-blue-800 border-blue-200'
                          : acc.role === 'CUSTOMER' || acc.role === 'customer'
                          ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-200';

                      return (
                        <tr key={`${acc.role}-${acc.userId}-${idx}`} className=
"hover:bg-slate-50/70 transition-colors">
                          <td className="p-3.5 font-bold text-slate-900">
                            {acc.name || acc.userId}
                          </td>
                          <td className="p-3.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase ${roleBadgeClass}`}>
                              {acc.role}
                            </span>
                          </td>
                          <td className="p-3.5 font-mono text-slate-600">
                            {acc.identifier || acc.userId}
                          </td>
                          <td className="p-3.5 text-center">
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 font-black rounded-full font-mono text-[11px]">
                              {acc.sessionCount} {acc.sessionCount === 1 ? 'Device' : 'Devices'}
                            </span>
                          </td>
                          <td className="p-3.5 text-slate-500 font-mono text-[11px]">
                            {acc.createdAt ? new Date(acc.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'}
                          </td>
                          <td className="p-3.5 font-mono text-slate-600">
                            {acc.ipAddresses && acc.ipAddresses.length > 0 ? acc.ipAddresses.join(', ') : '127.0.0.1'}
                          </td>
                          <td className="p-3.5 text-slate-500 text-[11px] truncate max-w-xs" title={acc.userAgents ? acc.userAgents.join('; ') : ''}>
                            {acc.userAgents && acc.userAgents.length > 0 ? acc.userAgents[0] : 'Web Browser'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SALES REPRESENTATIVE MODAL (CREATE / EDIT) */}
      {isRepModalOpen && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto overscroll-contain">
          <div data-theme-surface-level="2" className="w-full max-w-xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] my-auto sm:my-0 min-w-0">
            {/* Modal Header */}
            <div data-theme-navigation className="p-4 sm:p-5 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2 truncate">
                <Briefcase className="w-5 h-5 shrink-0" />
                <div className="min-w-0">
                  <h3 data-theme-foreground="navigation" className="font-bold text-sm truncate">
                    {editingRep ? 'Edit Sales Representative' : 'Add New Sales Representative'}
                  </h3>
                  <p className="text-[10px] opacity-85 mt-0.5 truncate">
                    Configure staff identity, reference directory and target quotas.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRepModalOpen(false)}
                data-theme-button="close"
                aria-label="Close sales representative modal"
                className="p-1.5 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveRep} className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto overflow-x-auto flex-1 text-xs overscroll-contain min-w-0">
              {/* SECTION 1: Personal & Territory Info */}
              <div className="space-y-3">
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                  1. Profile Identity & Territory
                </span>

                {/* Sales Rep Photo Upload */}
                <PhotoUploadInput
                  label="Representative Photo"
                  subLabel="Upload profile photo (Optional)"
                  value={repForm.photoUrl}
                  onChange={(url) => setRepForm({ ...repForm, photoUrl: url })}
                />
                
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Representative Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Paresh V. (Head of Sales)"
                    value={repForm.name}
                    onChange={(e) => setRepForm({ ...repForm, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Employee ID / Login ID *
                    </label>
                    <input
                      type="text"
                      required
                      readOnly
                      placeholder="Auto-synced with mobile number"
                      value={repForm.employeeId || repForm.mobile}
                      className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 text-xs text-slate-600 font-mono font-bold cursor-not-allowed rounded-xl"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Employee ID = Registered 10-digit mobile number (auto-synced).
                    </p>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Reference ID (10-Digit Mobile) *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      placeholder="e.g. 9727477761"
                      value={repForm.mobile}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 10);
                        setRepForm({ ...repForm, mobile: raw, employeeId: raw });
                      }}
                      className="w-full px-3.5 py-2.5 bg-amber-50/40 border border-amber-200 rounded-xl text-xs text-amber-900 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Calling Target *</label>
                    <input type="number" min={0} value={repForm.monthlyTarget} onChange={(e) => setRepForm({ ...repForm, monthlyTarget: Number(e.target.value) })} className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Shop Visit Target *</label>
                    <input type="number" min={0} value={repForm.monthlyVisitTarget} onChange={(e) => setRepForm({ ...repForm, monthlyVisitTarget: Number(e.target.value) })} className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-semibold text-slate-700 block mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      placeholder="rep@hoclighting.com"
                      value={repForm.email}
                      onChange={(e) => setRepForm({ ...repForm, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      City / Territory
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Surat"
                      value={repForm.city}
                      onChange={(e) => setRepForm({ ...repForm, city: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    WhatsApp Routing Number (Optional)
                  </label>
                  <input
                    type="tel"
                    placeholder="Default uses Mobile (Leave blank if same)"
                    value={repForm.whatsappNumber}
                    onChange={(e) => setRepForm({ ...repForm, whatsappNumber: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                  />
                </div>
              </div>

              {/* SECTION 2: Monthly Performance Targets */}
              <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <span className="text-[10px] font-black uppercase text-indigo-500 tracking-wider block">
                  2. Monthly Target Quotas Setup
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Inquiries Target *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={repForm.monthlyInquiryTarget}
                      onChange={(e) => setRepForm({ ...repForm, monthlyInquiryTarget: Number(e.target.value) })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Orders Target *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={repForm.monthlyOrderTarget}
                      onChange={(e) => setRepForm({ ...repForm, monthlyOrderTarget: Number(e.target.value) })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Amount Target (₹) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={repForm.monthlyAmountTarget}
                      onChange={(e) => setRepForm({ ...repForm, monthlyAmountTarget: Number(e.target.value) })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 3: Security & Login Configuration */}
              <div className="space-y-3">
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                  3. Security & Portal Access
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      {editingRep ? 'Change Password (Blank to keep)' : 'Initial Password *'}
                    </label>
                    <input
                      type="password"
                      placeholder={editingRep ? 'Leave blank to keep current' : 'Enter login password (min 4 chars)'}
                      value={repForm.password}
                      onChange={(e) => setRepForm({ ...repForm, password: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">
                      Account Status
                    </label>
                    <select
                      value={repForm.status}
                      onChange={(e) => setRepForm({ ...repForm, status: e.target.value as any })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition-all cursor-pointer select"
                    >
                      <option value="active">Active (Can accept Clients)</option>
                      <option value="inactive">Inactive / Deactivated</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* SECTION 4: Order Placement Access Rights */}
              <div className="space-y-3 bg-amber-50/60 p-4 rounded-2xl border border-amber-200">
                <span className="text-[10px] font-black uppercase text-amber-900 tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                  <span>4. Order Placement Access Rights</span>
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <label className="flex items-start gap-2.5 p-3 bg-white rounded-xl border border-amber-200 cursor-pointer hover:bg-amber-50/50 transition-colors shadow-xs">
                    <input
                      type="checkbox"
                      checked={Boolean(repForm.canPlaceDirectFactoryOrder)}
                      onChange={(e) => setRepForm({ ...repForm, canPlaceDirectFactoryOrder: e.target.checked })}
                      className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                    />
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1">
                        <span>Allow Direct Factory Order</span>
                        <span className="text-[9px] bg-blue-100 text-blue-800 px-1 rounded font-mono">1-Click</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                        Enables the floating Direct Factory Order button across all pages to place production orders without inquiry
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 bg-white rounded-xl border border-amber-200 cursor-pointer hover:bg-amber-50/50 transition-colors shadow-xs">
                    <input
                      type="checkbox"
                      checked={Boolean(repForm.canPlaceCustomOrder)}
                      onChange={(e) => setRepForm({ ...repForm, canPlaceCustomOrder: e.target.checked })}
                      className="mt-0.5 rounded text-amber-600 focus:ring-amber-500 w-4 h-4 cursor-pointer"
                    />
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1">
                        <span>Allow Place Custom Order</span>
                        <span className="text-[9px] bg-amber-100 text-amber-800 px-1 rounded font-mono">Custom</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                        Enables the floating Place Custom Order button across all pages for custom unlisted items
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 bg-white rounded-xl border border-emerald-200 cursor-pointer hover:bg-emerald-50/50 transition-colors shadow-xs col-span-1 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={Boolean(repForm.canEditOrders)}
                      onChange={(e) => setRepForm({ ...repForm, canEditOrders: e.target.checked })}
                      className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                    />
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1">
                        <span>Can Edit Orders (Any Stage)</span>
                        <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1 rounded font-mono">Admin Rights</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                        Allows this Sales Representative to edit orders at any stage, triggering departmental notification with siren alarm and light green highlight
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsRepModalOpen(false)}
                  className="px-5 py-2.5 border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl cursor-pointer transition-all shadow-md shadow-amber-500/10 flex items-center gap-1.5"
                >
                  <span>{editingRep ? 'Save Changes' : 'Create Representative'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REASSIGN CUSTOMER MODAL */}
      {reassignModalCustomer && (
        <div data-theme-reassign-customer data-theme-overlay="true" role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div data-theme-reassign-panel data-theme-surface-level="2" className="w-full max-w-md bg-white rounded-2xl my-auto sm:my-0 shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div data-theme-navigation className="px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3 border-b shrink-0">
              <h3 data-theme-foreground="navigation" className="font-bold text-sm sm:text-base text-white flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-amber-400 shrink-0" />
                <span data-theme-foreground="navigation">Reassign Customer to Sales Rep</span>
              </h3>
              <button
                type="button"
                onClick={() => setReassignModalCustomer(null)}
                data-theme-button="close"
                aria-label="Close reassign modal"
                className="p-1.5 rounded-xl cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Customer: <strong>{reassignModalCustomer.shopName}</strong> ({reassignModalCustomer.fullName})<br />
                Current Representative: <strong>{reassignModalCustomer.assignedSalesRepName}</strong> (Ref ID: {reassignModalCustomer.referenceId})
              </p>

              <div>
                <label className="font-semibold text-slate-700 block mb-1 text-xs">
                  Select New Sales Representative:
                </label>
                <select
                  value={targetRepId}
                  onChange={(e) => setTargetRepId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none text-xs font-semibold bg-white"
                >
                  {salesReps.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {r.role === 'SALES_HEAD' ? 'Sales Head' : 'Sales Representative'} ({r.city}) - Ref ID: {r.mobile}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-[11px] text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                ⚡ All future customer inquiries and quotation requests will immediately route to the new representative's WhatsApp and dashboard.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReassignModalCustomer(null)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleReassignCustomer}
                  className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs shadow cursor-pointer"
                >
                  Confirm Reassignment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SALES REPRESENTATIVE COMPREHENSIVE 8-STAGE PIPELINE MODAL */}
      {selectedRepPerformance && (() => {
        const rep = selectedRepPerformance;
        const repCusts = countCustomersAssignedToRep(customers, rep);
        const repInqs = inquiries.filter(i => i.salesRepId === rep.id || (i.referenceId && i.referenceId.includes(rep.mobile)));
        const repOrds = orders.filter(o => o.salesRepId === rep.id || (o.referenceId && o.referenceId.includes(rep.mobile)) || (rep.mobile && o.customerMobile === rep.mobile));
        
        const repBilledRevenue = repOrds.reduce((sum, ord) => {
          let amt = 0;
          if (ord.invoiceAmount && typeof ord.invoiceAmount === 'number' && ord.invoiceAmount > 0) {
            amt = ord.invoiceAmount;
          } else if ((ord as any).finalInvoiceAmount && typeof (ord as any).finalInvoiceAmount === 'number' && (ord as any).finalInvoiceAmount > 0) {
            amt = (ord as any).finalInvoiceAmount;
          } else if ((ord as any).billedAmount && typeof (ord as any).billedAmount === 'number' && (ord as any).billedAmount > 0) {
            amt = (ord as any).billedAmount;
          } else if (Array.isArray(ord.deliveryParts) && ord.deliveryParts.length > 0) {
            const partsTotal = ord.deliveryParts.reduce((pSum: number, part: any) => pSum + (Number(part.invoiceAmount) || 0), 0);
            if (partsTotal > 0) amt = partsTotal;
          }
          return sum + amt;
        }, 0);

        const inquiryTgt = rep.monthlyInquiryTarget || 50;
        const orderTgt = rep.monthlyOrderTarget || 20;
        const amountTgt = rep.monthlyAmountTarget || 500000;

        // 8 Pipeline Stages
        const newInqs = repInqs.filter(i => i.status === 'pending' || !i.status);
        const contactedInqs = repInqs.filter(i => i.status === 'contacted');
        const pricingInqs = repInqs.filter(i => i.status === 'pricing_shared');
        const f1Inqs = repInqs.filter(i => i.status === 'followup_1');
        const f2Inqs = repInqs.filter(i => i.status === 'followup_2');
        const f3Inqs = repInqs.filter(i => i.status === 'followup_3');
        const convertedInqs = repInqs.filter(i => i.status === 'converted');
        const rejectedInqs = repInqs.filter(i => i.status === 'rejected');

        const repInquiryTotal = Object.values(selectedRepInquiryCounts).reduce((total, count) => total + count, 0) || repInqs.length;
        const stageCount = (status: string, fallback: number) => selectedRepInquiryCounts[status] ?? fallback;
        const totalFollowups = stageCount('followup_1', f1Inqs.length) + stageCount('followup_2', f2Inqs.length) + stageCount('followup_3', f3Inqs.length);
        const convertedCount = stageCount('converted', convertedInqs.length);
        const rejectedCount = stageCount('rejected', rejectedInqs.length);
        const conversionRate = repInquiryTotal > 0 ? Math.round((convertedCount / repInquiryTotal) * 100) : 0;
        const inquiryProgress = Math.min(100, Math.round((repInquiryTotal / inquiryTgt) * 100));
        const orderProgress = Math.min(100, Math.round((repOrds.length / orderTgt) * 100));
        const revenueProgress = Math.min(100, Math.round((repBilledRevenue / amountTgt) * 100));

        // Group rejections by reason
        const rejectionReasonCounts: { [reason: string]: number } = {};
        rejectedInqs.forEach(inq => {
          const r = inq.rejectionReason || 'Reason Not Specified';
          rejectionReasonCounts[r] = (rejectionReasonCounts[r] || 0) + 1;
        });

        const STAGES = [
          { id: 'all', label: 'All Inquiries', count: repInquiryTotal, color: 'text-slate-800', bg: 'bg-slate-100', activeBg: 'bg-slate-900 text-white' },
          { id: 'pending', label: '1. New', count: stageCount('pending', newInqs.length), color: 'text-amber-800', bg: 'bg-amber-50 border-amber-200', activeBg: 'bg-amber-500 text-slate-950 font-black' },
          { id: 'contacted', label: '2. Contacted', count: stageCount('contacted', contactedInqs.length), color: 'text-blue-800', bg: 'bg-blue-50 border-blue-200', activeBg: 'bg-blue-600 text-white font-black' },
          { id: 'pricing_shared', label: '3. Pricing', count: stageCount('pricing_shared', pricingInqs.length), color: 'text-indigo-800', bg: 'bg-indigo-50 border-indigo-200', activeBg: 'bg-indigo-600 text-white font-black' },
          { id: 'followup_1', label: '4. Follow 1', count: stageCount('followup_1', f1Inqs.length), color: 'text-purple-800', bg: 'bg-purple-50 border-purple-200', activeBg: 'bg-purple-600 text-white font-black' },
          { id: 'followup_2', label: '5. Follow 2', count: stageCount('followup_2', f2Inqs.length), color: 'text-pink-800', bg: 'bg-pink-50 border-pink-200', activeBg: 'bg-pink-600 text-white font-black' },
          { id: 'followup_3', label: '6. Follow 3', count: stageCount('followup_3', f3Inqs.length), color: 'text-rose-800', bg: 'bg-rose-50 border-rose-200', activeBg: 'bg-rose-600 text-white font-black' },
          { id: 'converted', label: '7. Won ✓', count: convertedCount, color: 'text-emerald-800', bg: 'bg-emerald-50 border-emerald-200', activeBg: 'bg-emerald-600 text-white font-black' },
          { id: 'rejected', label: '8. Lost ✗', count: rejectedCount, color: 'text-red-800', bg: 'bg-red-50 border-red-200', activeBg: 'bg-red-600 text-white font-black' },
        ];

        const displayedInquiries = pipelineStageFilter === 'all'
          ? repInqs
          : pipelineStageFilter === 'pending'
          ? newInqs
          : pipelineStageFilter === 'contacted'
          ? contactedInqs
          : pipelineStageFilter === 'pricing_shared'
          ? pricingInqs
          : pipelineStageFilter === 'followup_1'
          ? f1Inqs
          : pipelineStageFilter === 'followup_2'
          ? f2Inqs
          : pipelineStageFilter === 'followup_3'
          ? f3Inqs
          : pipelineStageFilter === 'converted'
          ? convertedInqs
          : rejectedInqs;

        return (
          <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto touch-pan-y overscroll-y-auto">
            <div data-theme-surface-level="1" className="w-full max-w-4xl rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] overflow-hidden my-auto sm:my-0">
              {/* Modal Header */}
              <div data-theme-surface-level="2" className="p-4 sm:p-5 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    src={rep.photoUrl || rep.avatarUrl}
                    name={rep.name}
                    size="lg"
                    status={rep.status}
                    className="shrink-0 ring-2 ring-amber-400"
                  />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-black text-base sm:text-lg text-[var(--theme-heading)]">
                        {rep.name}
                      </h3>
                      <span data-theme-surface-level="3" className="text-xs font-mono font-bold px-2 py-0.5 rounded border">
                        {rep.employeeId}
                      </span>
                          <
span className={`record-status-badge ${rep.status === 'active' ? 'record-status-active' : 'record-status-inactive'}`}>
                        {rep.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      <span>📍 Territory: <strong>{rep.city}</strong></span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRepPerformance(null)}
                    className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Close"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Modal Content */}
              <div data-theme-surface-level="1" className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 touch-pan-y overscroll-y-auto">
                
                {/* 4 High-Level Performance Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                  <div data-theme-surface-level="3" className="p-2 rounded-2xl text-center">
                    <span className="text-[11px] font-bold text-slate-500 uppercase block tracking-tight">Total Inquiries</span>
                    <span className="text-2xl font-black text-[var(--theme-heading)] mt-0.5 block">{repInquiryTotal}</span>
                    <span className="text-[10px] text-[var(--theme-muted)] font-bold mt-0.5 block">{stageCount('pending', newInqs.length)} New / Uncontacted</span>
                  </div>

                  <div data-theme-surface-level="3" className="p-2 rounded-2xl text-center">
                    <span className="text-[11px] font-bold text-slate-500 uppercase block tracking-tight">Active Pipeline</span>
                    <span className="text-2xl font-black text-[var(--theme-link)] mt-0.5 block">
                      {stageCount('contacted', contactedInqs.length) + stageCount('pricing_shared', pricingInqs.length) + totalFollowups}
                    </span>
                    <span className="text-[10px] text-[var(--theme-link)] font-bold mt-0.5 block">Stages 2 through 6</span>
                  </div>

                  <div data-theme-surface-level="3" className="p-2 rounded-2xl text-center">
                    <span className="text-[11px] font-bold text-slate-500 uppercase block tracking-tight">Won Deals</span>
                    <span className="text-2xl font-black text-[var(--theme-button-success)] mt-0.5 block">{convertedCount}</span>
                    <span className="text-[10px] text-[var(--theme-button-success)] font-bold mt-0.5 block">{conversionRate}% Win Rate</span>
                  </div>

                  <div data-theme-surface-level="3" className="p-2 rounded-2xl text-center">
                    <span className="text-[11px] font-bold text-slate-500 uppercase block tracking-tight">Lost / Rejected</span>
                    <span className="text-2xl font-black text-[var(--theme-button-danger)] mt-0.5 block">{rejectedCount}</span>
                    <span className="text-[10px] text-[var(--theme-button-danger)] font-bold mt-0.5 block">Closed Lost</span>
                  </div>
                </div>

                {/* Monthly Targets Card */}
                <div data-theme-surface-level="2" className="p-3 rounded-2xl shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Target className="w-4 h-4 text-amber-400" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-[var(--theme-heading)]">
                        Monthly Sales Targets & Realization
                      </h4>
                    </div>
                    <span className="text-xs font-mono text-slate-400">
                      Billed Revenue: <strong className="text-[var(--theme-button-success)]">₹{repBilledRevenue.toLocaleString()}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    {/* Inquiry Target */}
                    <div data-theme-surface-level="3" className="p-2 rounded-xl">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-slate-300">Inquiry Target:</span>
                        <span className="font-bold text-[var(--theme-link)] font-mono">{repInquiryTotal} / {inquiryTgt}</span>
                      </div>
                      <div data-theme-surface-level="4" className="w-full h-1.5 rounded-full overflow-hidden">
                        <div className="h-1.5 rounded-full bg-[var(--theme-link)]" style={{ width: `${inquiryProgress}%` }} />
                      </div>
                    </div>

                    {/* Order Target */}
                    <div data-theme-surface-level="3" className="p-2 rounded-xl">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-slate-300">Order Target:</span>
                        <span className="font-bold text-[var(--theme-link)] font-mono">{repOrds.length} / {orderTgt}</span>
                      </div>
                      <div data-theme-surface-level="4" className="w-full h-1.5 rounded-full overflow-hidden">
                        <div className="h-1.5 rounded-full bg-[var(--theme-link)]" style={{ width: `${orderProgress}%` }} />
                      </div>
                    </div>

                    {/* Revenue Target */}
                    <div data-theme-surface-level="3" className="p-2 rounded-xl">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-slate-300">Revenue Goal:</span>
                        <span className="font-bold text-[var(--theme-button-success)] font-mono">₹{repBilledRevenue.toLocaleString()} / ₹{amountTgt.toLocaleString()}</span>
                      </div>
                      <div data-theme-surface-level="4" className="w-full h-1.5 rounded-full overflow-hidden">
                        <div className="h-1.5 rounded-full bg-[var(--theme-button-success)]" style={{ width: `${revenueProgress}%` }} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* THE 8 PIPELINE STAGES INTERACTIVE BAR */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-amber-600" />
                      <span>8-Stage Sales Pipeline Stages</span>
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      Select a stage to inspect assigned leads
                    </span>
                  </div>

                  <div data-theme-surface-level="3" className="rounded-xl p-2">
                    <label className="sr-only" htmlFor="rep-pipeline-stage-filter">Filter inquiries by pipeline stage</label>
                    <select
                      id="rep-pipeline-stage-filter"
                      value={pipelineStageFilter}
                      onChange={event => setPipelineStageFilter(event.target.value)}
                      className="w-full rounded-lg border px-3 py-2 text-sm font-semibold"
                    >
                      {STAGES.map(stage => (
                        <option key={stage.id} value={stage.id}>
                          {stage.label} - {stage.count} INQ
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* DEALS / INQUIRIES LIST FOR THE SELECTED STAGE */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-amber-600" />
                      <h4 className="text-xs font-bold text-slate-900">
                        Deals & Inquiries in: <span className="text-amber-700 underline font-black">
                          {STAGES.find(s => s.id === pipelineStageFilter)?.label || 'All'}
                        </span> ({displayedInquiries.length})
                      </h4>
                    </div>
                    {pipelineStageFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setPipelineStageFilter('all')}
                        className="text-[11px] text-slate-500 hover:text-slate-800 font-semibold cursor-pointer underline"
                      >
                        Show All Inquiries
                      </button>
                    )}
                  </div>

                  {displayedInquiries.length === 0 ? (
                    <div data-theme-surface-level="3" className="p-8 text-center rounded-2xl border border-dashed text-slate-500">
                      <p className="text-xs font-medium">
                        No inquiries currently in this stage for <strong>{rep.name}</strong>.
                      </p>
                      <button
                        type="button"
                        onClick={() => setPipelineStageFilter('all')}
                        className="mt-2 text-xs text-amber-700 font-bold hover:underline cursor-pointer"
                      >
                        View all {repInqs.length} inquiries instead
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto divide-y divide-slate-100 pr-1">
                      {displayedInquiries.map((inq) => {
                        const inqStage = STAGES.find(s => s.id === (inq.status || 'pending'));
                        const inqMobile = inq.customerMobile || inq.customerPhone || inq.visitorPhone || inq.phone || (inq as any).mobile;
                        const inqShop = inq.customerShopName || inq.shopName || inq.companyName || 'Trade Buyer Shop';
                        const inqContact = inq.customerName || inq.visitorName || inq.name;
                        const showContact = inqContact && inqContact.trim().toLowerCase() !== inqShop.trim().toLowerCase();
                        const inqCreator = inq.createdByName;
                        const inqCity = inq.city || rep.city;
                        const rawModel = inq.modelNumber || inq.productModel || inq.productName || 'Standard Inquiry';
                        const quoted = (inq as any).quotedAmount || (inq as any).quotePrice;
                        const noteText = (inq as any).followupNotes || inq.message || inq.orderInstructions;

                        return (
                          <div
                            key={inq.id}
                            data-theme-surface-level="3"
                            className="rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-extrabold text-xs sm:text-sm text-slate-900">
                                  {inqShop}
                                </span>
                                {showContact && (
                                  <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                                    Contact: {inqContact}
                                  </span>
                                )}
                                {inqCreator && (
                                  <span className="text-[10px] font-bold text-amber-900 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                    Creator: {inqCreator}
                                  </span>
                                )}
                                <span className="text-[10px] font-semibold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                  <MapPin className="w-2.5 h-2.5 text-slate-400" />
                                  {inqCity}
                                </span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${inqStage?.bg || 'bg-slate-100'} ${inqStage?.color || 'text-slate-700'}`}>
                                  {inqStage?.label || inq.status}
                                </span>
                              </div>

                              <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap">
                                <span>Model: <strong className="text-slate-900">{rawModel}</strong></span>
                                {inq.quantity && <span>• Qty: <strong className="text-slate-900">{inq.quantity}</strong></span>}
                                {quoted && (
                                  <span>• Quote: <strong className="text-emerald-700 font-mono">₹{Number(quoted).toLocaleString()}</strong></span>
                                )}
                              </div>

                              {inq.status === 'rejected' && (
                                <div className="text-[11px] text-red-700 bg-red-50 p-1.5 rounded-lg border border-red-200 mt-1">
                                  <strong>Rejection:</strong> {inq.rejectionReason || 'No reason specified'}
                                  {inq.rejectionNotes && ` • "${inq.rejectionNotes}"`}
                                </div>
                              )}

                              {noteText && inq.status !== 'rejected' && (
                                <div className="text-[11px] text-slate-500 italic">
                                  Note: "{noteText}"
                                </div>
                              )}

                              <div className="text-[10px] text-slate-400">
                                Received: {inq.date || 'Recent'} {inq.time ? `at ${inq.time}` : ''}
                              </div>
                            </div>

                            {/* Contact Affordances */}
                            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                              {inqMobile && <span className="mr-1 whitespace-nowrap text-xs font-semibold text-slate-700">{inqMobile}</span>}
                              {inqMobile && (
                                <>
                                  <a
                                    href={`https://wa.me/91${inqMobile.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello from ${rep.name} regarding your inquiry`)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs"
                                    title="Open WhatsApp"
                                  >
                                    <span>WhatsApp</span>
                                  </a>
                                  <a
                                    href={`tel:+91${inqMobile.replace(/\D/g, '')}`}
                                    className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs transition-colors"
                                    title="Call Customer"
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                  </a>
                                </>
                              )}
                              <button type="button" onClick={() => { setReminderInquiry(inq); setIsReminderModalOpen(true); }} className="rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-bold text-white">Follow-up</button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Rejection Reasons Analysis (If Any Rejections) */}
                {rejectedInqs.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <h4 className="text-xs font-bold text-red-800 uppercase tracking-wider flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-red-600" />
                      <span>Rejection Reasons Breakdown ({rejectedInqs.length} Lost)</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {Object.entries(rejectionReasonCounts).map(([reason, count]) => (
                        <div key={reason} className="p-2.5 bg-red-50/70 border border-red-200 rounded-lg flex items-center justify-between text-xs">
                          <span className="font-semibold text-red-900">{reason}</span>
                          <span className="px-2 py-0.5 rounded-full font-bold bg-red-200 text-red-900 text-[11px] font-mono">
                            {count}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>

              {/* Modal Footer */}
              <div data-theme-surface-level="2" className="border-t p-3 sm:p-4 flex items-center justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedRepPerformance(null)}
                  data-theme-button="primary" className="px-5 py-2 font-bold text-xs rounded-xl cursor-pointer ml-auto"
                >
                  Close Pipeline
                </button>
              </div>

            </div>
          </div>
        );
      })()}

      {/* Follow-up Alarm & Reminder Modal */}
      <EnquiryReminderModal
        isOpen={isReminderModalOpen}
        onClose={() => {
          setIsReminderModalOpen(false);
          setReminderInquiry(null);
        }}
        inquiry={reminderInquiry}
        onSaveReminder={handleSaveReminder}
        onCompleteReminder={handleCompleteReminder}
        onClearReminder={handleClearReminder}
      />

      {/* Admin: Edit Order Items Modal popup */}
      {modifyingOrder && (
        <div data-theme-overlay="true" data-order-edit-modal="true" role="dialog" aria-modal="true" aria-label="Edit customer order" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div data-theme-surface-level="2" className="w-full lg:w-[82vw] lg:max-w-[54rem] rounded-2xl sm:rounded-3xl shadow-2xl border my-auto sm:my-0 overflow-hidden flex flex-col max-h-[calc(100dvh-4.5rem)] sm:max-h-[96vh]">
            <div data-theme-navigation className="px-3 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm sm:text-base">Factory Order & Inquiry Portal</h3>
              </div>
              <button onClick={() => { setModifyingOrder(null); setIsModifyingCustomerListOpen(false); setModifyOrderError(''); }} data-theme-button="close" data-theme-foreground="navigation" className="p-1.5 rounded-xl cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-2.5 sm:p-4 overflow-y-auto overscroll-contain space-y-3 flex-1">
              {modifyOrderError && (
                <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{modifyOrderError}</span>
                </div>
              )}
              <section data-theme-customer-party-picker data-theme-surface-level="3" className="relative rounded-xl border p-3 space-y-2">
                <label htmlFor="modifying-customer-search" className="block text-xs font-bold">Party name</label>
                <input
                  id="modifying-customer-search"
                  type="search"
                  role="combobox"
                  aria-expanded={isModifyingCustomerListOpen}
                  aria-controls="modifying-customer-options"
                  aria-autocomplete="list"
                  autoComplete="off"
                  value={modifyingCustomerSearch}
                  onFocus={() => setIsModifyingCustomerListOpen(true)}
                  onChange={event => {
                    setModifyingCustomerSearch(event.target.value);
                    setIsModifyingCustomerListOpen(true);
                  }}
                  placeholder="Search party name..."
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                />
                {isModifyingCustomerListOpen && (
                  <div id="modifying-customer-options" role="listbox" className="absolute left-3 right-3 top-full z-30 mt-1 max-h-52 overflow-y-auto rounded-xl border shadow-xl">
                    {customers
                      .filter(customer => customer.status !== 'inactive' || customer.id === modifyingOrder.customerId)
                      .filter(customer => matchesCustomerSearch(modifyingCustomerSearch, customer))
                      .sort((a, b) => String(a.shopName || a.fullName || '').localeCompare(String(b.shopName || b.fullName || ''), 'en-IN', { sensitivity: 'base' }))
                      .map(customer => (
                        <button
                          key={customer.id}
                          type="button"
                          role="option"
                          aria-selected={modifyingCustomerId === customer.id}
                          onClick={() => {
                            setModifyingCustomerId(customer.id);
                            setModifyingCustomerSearch(customer.shopName || customer.fullName || '');
                            setIsModifyingCustomerListOpen(false);
                            setModifiedOrderFields(previous => ({
                              ...previous,
                              customerName: customer.fullName || customer.shopName || previous.customerName,
                              customerShopName: customer.shopName || customer.fullName || previous.customerShopName,
                              customerMobile: customer.mobile || previous.customerMobile,
                              customerCity: customer.city || previous.customerCity,
                              customerAddress: customer.address || previous.customerAddress
                            }));
                          }}
                          className="block w-full px-3 py-2 text-left text-sm"
                        >
                          {customer.shopName || customer.fullName || 'Customer'}
                        </button>
                      ))}
                    {customers.filter(customer => customer.status !== 'inactive' || customer.id === modifyingOrder.customerId)
                      .filter(customer => matchesCustomerSearch(modifyingCustomerSearch, customer)).length === 0 && (
                      <p className="px-3 py-2 text-sm">No matching party names.</p>
                    )}
                  </div>
                )}
              </section>
              <OrderEditItemsEditor
                items={modifiedItems}
                onItemsChange={setModifiedItems}
                showPriceFields={showModifiedPriceFields}
                onShowPriceFieldsChange={setShowModifiedPriceFields}
                showPriceToggle={true}
                showSummary={false}
                title="Order Lines & Item Specifications"
              />
              {modifyingOrder.factoryDivision === 'MIXED' && modifiedItems.map((item, index) =>
                !(modifyingOrder.items || []).some(existing => String(existing.id) === String(item.id)) && !item.isRejected ? (
                  <label key={item.id || index} className="mt-2 flex items-center gap-2 text-xs font-semibold">
                    New line {index + 1} · Route
                    <select value={item.workflowDivision || ''} onChange={event => setModifiedItems(current => current.map((line, i) => i === index ? { ...line, workflowDivision: event.target.value } : line))} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-900">
                      <option value="">Choose line</option>
                      <option value="RAW_MATERIAL">SKD</option>
                      <option value="PRODUCTION_LINE">Production</option>
                    </select>
                  </label>
                ) : null
              )}
            </div>

            <div className="mx-3 mb-2 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border p-2.5 text-xs font-semibold">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={needChangeInPi} onChange={event => { setNeedChangeInPi(event.target.checked); if (!event.target.checked) setGeneratePiHere(false); }} className="h-4 w-4 accent-slate-800" />
                <span>Need to Change in Proforma Invoice</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={generatePiHere} disabled={!needChangeInPi} onChange={event => setGeneratePiHere(event.target.checked)} className="h-4 w-4 accent-slate-800 disabled:opacity-50" />
                <span>Generate PI Here</span>
              </label>
            </div>

            <div data-order-edit-actions="true" data-theme-surface-level="3" className="p-3 sm:p-4 border-t flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => { setModifyingOrder(null); setIsModifyingCustomerListOpen(false); }}
                disabled={isModifyingSaving}
                data-theme-button="secondary" className="px-4 py-2 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveModifiedItems}
                disabled={isModifyingSaving}
                data-theme-button="primary" className="px-5 py-2 font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer transition-all"
              >
                {isModifyingSaving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Specifications & Trigger Notification</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingInquiry && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit inquiry"
          onMouseDown={(event) => { if (event.target === event.currentTarget && !isSavingInquiryEdit) setEditingInquiry(null); }}
        >
          <form
            data-theme-surface-level="2"
            className="my-auto w-full max-w-2xl max-h-[calc(100dvh-2rem)] overflow-hidden rounded-2xl bg-white shadow-2xl flex flex-col"
            onSubmit={(event) => { event.preventDefault(); void handleSaveInquiryEdits(); }}
          >
            <div data-theme-navigation className="px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3 border-b shrink-0">
              <div>
                <h2 className="text-base sm:text-lg font-black">Edit Inquiry</h2>
                <p className="text-xs opacity-80">#{editingInquiry.referenceId || editingInquiry.id}</p>
              </div>
              <UniversalActionButton action="close" label="Close edit inquiry" disabled={isSavingInquiryEdit} onClick={() => setEditingInquiry(null)} />
            </div>
            <div className="p-5 overflow-y-auto overscroll-contain space-y-4">
              <CustomerPartyPicker value={editingInquiry._selectedParty || { id: editingInquiry.customerId,
                shopName: editingInquiry.customerShopName || editingInquiry.shopName, fullName: editingInquiry.customerName }}
                onChange={customer => setEditingInquiry((current: any) => ({ ...current, _selectedParty: customer }))} />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold text-slate-600">
                  Customer / Contact Name
                  <input value={editingInquiry.customerName || editingInquiry.visitorName || ''} onChange={event => setEditingInquiry((current: any) => ({ ...current, customerName: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" />
                </label>
                <label className="text-xs font-bold text-slate-600">
                  Customer Shop
                  <input value={editingInquiry.customerShopName || editingInquiry.shopName || editingInquiry.companyName || ''} onChange={event => setEditingInquiry((current: any) => ({ ...current, customerShopName: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" />
                </label>
                <label className="text-xs font-bold text-slate-600">
                  Mobile
                  <input value={editingInquiry.customerMobile || editingInquiry.customerPhone || ''} onChange={event => setEditingInquiry((current: any) => ({ ...current, customerMobile: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" />
                </label>
                <label className="text-xs font-bold text-slate-600">
                  Email
                  <input type="email" value={editingInquiry.customerEmail || ''} onChange={event => setEditingInquiry((current: any) => ({ ...current, customerEmail: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" />
                </label>
                <label className="text-xs font-bold text-slate-600 sm:col-span-2">
                  City
                  <input value={editingInquiry.city || ''} onChange={event => setEditingInquiry((current: any) => ({ ...current, city: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" />
                </label>
                <label className="text-xs font-bold text-slate-600 sm:col-span-2">
                  Inquiry Message / Instructions
                  <textarea rows={3} value={editingInquiry.message || ''} onChange={event => setEditingInquiry((current: any) => ({ ...current, message: event.target.value }))} className="mt-1 w-full resize-y rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900" />
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button type="button" onClick={() => setEditingInquiry(null)} disabled={isSavingInquiryEdit} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button>
                <button type="submit" disabled={isSavingInquiryEdit} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-wait disabled:opacity-60">{isSavingInquiryEdit ? 'Saving…' : 'Save Changes'}</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Complete Inquiry Item Matrix Modal (Stage 2 Requirement 6) */}
      {selectedInquiryForMatrix && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-md flex items-start sm:items-center justify-center p-2 sm:p-6 pt-14 sm:pt-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Inquiry item matrix"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedInquiryForMatrix(null); }}
        >
          <div data-theme-surface-level="2" className="w-full max-w-5xl max-h-[calc(100dvh-4.5rem)] sm:max-h-[92dvh] my-auto sm:my-0 overflow-hidden rounded-2xl bg-white shadow-2xl flex flex-col">
            <div data-theme-navigation className="px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3 border-b shrink-0">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-black">Inquiry Item Matrix</h2>
                  <span className="font-mono text-xs font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md">
                    #{selectedInquiryForMatrix.referenceId || selectedInquiryForMatrix.id}
                  </span>
                </div>
                <p className="text-xs opacity-85 mt-1">
                  Customer: <strong>{selectedInquiryForMatrix.customerShopName || selectedInquiryForMatrix.shopName || selectedInquiryForMatrix.customerName || selectedInquiryForMatrix.name}</strong> · Rep: <strong>{selectedInquiryForMatrix.salesRepName || 'Sales Rep'}</strong> · Date: {selectedInquiryForMatrix.date || selectedInquiryForMatrix.createdAt || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInquiryForMatrix(null)}
                data-theme-button="close"
                aria-label="Close inquiry item matrix"
                className="p-1.5 rounded-xl cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              {/* Matrix Table */}
              <EnquiryItemTable items={selectedInquiryForMatrix.inquiryItems?.length ? selectedInquiryForMatrix.inquiryItems : [{
                modelNumber: selectedInquiryForMatrix.modelNumber || selectedInquiryForMatrix.productModel,
                productName: selectedInquiryForMatrix.productName,
                variant: selectedInquiryForMatrix.selectedVariant,
                quantity: selectedInquiryForMatrix.quantity ?? 1,
                quotedPrice: (selectedInquiryForMatrix as any).quotedPrice
              }]} />
            </div>
          </div>
        </div>
      )}

      {reportRep && (
        <div className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-slate-950/70 p-2 pt-12 backdrop-blur-sm sm:p-6 sm:pt-8" role="dialog" aria-modal="true" aria-label={`${reportRep.name} monthly sales report`} onMouseDown={event=>{if(event.target===event.currentTarget)setReportRep(null);}}>
          <section data-theme-surface-level="2" className="my-auto w-full max-w-6xl overflow-hidden rounded-2xl border border-[var(--theme-surface-border-2)] bg-[var(--theme-surface-2)] shadow-2xl">
            <div data-theme-navigation className="flex items-center justify-between gap-3 border-b border-[var(--theme-surface-border-2)] px-4 py-3 sm:px-5 sm:py-3.5">
              <div><h2 data-theme-foreground="navigation" className="text-base sm:text-lg font-black">Monthly Sales Report</h2><p data-theme-foreground="navigation" className="mt-0.5 text-xs opacity-85">{reportRep.name} · {reportRep.employeeId} · Month-based achievement and activity registers</p></div>
              <button type="button" onClick={() => { reportRequestRef.current++; setReportRep(null); }} data-theme-button="close" aria-label="Close monthly sales report" className="p-1.5 rounded-xl cursor-pointer shrink-0"><X className="w-5 h-5" /></button>
            </div>
            <header data-theme-surface-level="3" className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-3)] px-4 py-2.5 sm:px-5">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--theme-surface-body-3)]">
                <span>Month</span>
                <MonthSelect
                  value={reportMonth}
                  options={reportMonthOptions(availableReportMonths).map(month => ({ value: month, label: formatReportMonth(month) }))}
                  onChange={month => { void openSalesReport(reportRep, month); }}
                  label="Report month"
                  busy={reportLoading}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2"><button type="button" disabled={reportLoading||!reportPayload} onClick={()=>void exportSalesReport('pdf').catch(error=>setReportError(error.message))} className="rounded-xl bg-[var(--theme-button)] px-3.5 py-1.5 text-xs font-bold text-[var(--theme-button-text)] disabled:opacity-50 cursor-pointer">PDF</button><button type="button" disabled={reportLoading||!reportPayload} onClick={()=>void exportSalesReport('xlsx').catch(error=>setReportError(error.message))} className="rounded-xl bg-[var(--theme-button-success)] px-3.5 py-1.5 text-xs font-bold text-[var(--theme-button-success-text)] disabled:opacity-50 cursor-pointer">Excel</button></div>
            </header>
            <div className="max-h-[calc(100dvh-11rem)] space-y-4 overflow-y-auto p-4 sm:p-5">
              {reportError&&<div role="alert" className="rounded-lg border border-[var(--theme-button-danger)] p-3 text-xs font-semibold text-[var(--theme-button-danger)]">{reportError}</div>}
              {reportLoading?<div className="p-10 text-center text-sm text-[var(--theme-surface-muted-2)]">Loading month report…</div>:reportTargets&&<>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">{([['calls','Calling'],['visits','Shop Visits'],['inquiries','Inquiries'],['orders','Completed Orders'],['revenue','Revenue']] as const).filter(([key])=>Number(reportTargets.targets?.[key]||0)>0).map(([key,label])=>{const target=Number(reportTargets.targets?.[key]||0),achieved=Number(reportTargets.achieved?.[key]||0),pct=target?Math.min(100,Math.round(achieved*100/target)):achieved?100:0;return <article key={key} data-theme-surface-level="3" className="rounded-xl border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-3)] p-3 shadow-xs"><div className="text-[10px] font-bold uppercase tracking-wide text-[var(--theme-surface-muted-3)]">{label}</div><div className="mt-1 text-sm font-black text-[var(--theme-surface-heading-3)]">{key==='revenue'?`₹${achieved.toLocaleString('en-IN')} / ₹${target.toLocaleString('en-IN')}`:`${achieved.toLocaleString('en-IN')} / ${target.toLocaleString('en-IN')}`}</div><div data-theme-progress-track="true" className="mt-2 h-2 rounded-full bg-[var(--theme-surface-5)]"><div className="h-2 rounded-full bg-[var(--theme-link)]" style={{width:`${pct}%`}}/></div><div className="mt-1 flex justify-between text-[10px] text-[var(--theme-surface-muted-3)]"><span>{pct}% achieved</span><span>Left: {key==='revenue'?`₹${Math.max(0,target-achieved).toLocaleString('en-IN')}`:Math.max(0,target-achieved).toLocaleString('en-IN')}</span></div></article>})}</div>
                <div className="grid gap-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">{([['calls','Calls',Number(reportPayload?.calls?.length||0)],['visits','Shop Visits',Number(reportPayload?.visits?.length||0)],['inquiries','Inquiries',Number(reportPayload?.inquiries?.length||0)],['orders','Completed Orders',Number(reportPayload?.completedOrders?.length||0)],['revenue','Revenue',Number(reportTargets.achieved?.revenue||reportPayload?.completedOrders?.reduce((sum:number,row:any)=>sum+Number(row.totalAmount||row.grandTotal||row.amount||0),0)||0)]] as const).filter(([key])=>Number(reportTargets.targets?.[key]||0)>0).map(([key,label,achieved])=>{const target=Number(reportTargets.targets?.[key]||0);const chartValue=[{metric:label,Target:target,Achieved:achieved}];const axisMax=Math.max(target,Number(achieved)||0,1);const revenueTicks=Array.from({length:5},(_,index)=>axisMax*index/4);return <section key={key} data-theme-surface-level="3" className="rounded-xl border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-3)] p-3 shadow-xs"><h3 className="mb-2 text-sm font-black text-[var(--theme-surface-heading-3)]">{label}</h3><div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartValue} barSize={28} margin={{top:4,right:4,left:-10,bottom:0}}><CartesianGrid strokeDasharray="3 3" stroke="var(--theme-surface-border-3)"/><XAxis dataKey="metric" tick={{fontSize:10,fill:'var(--theme-surface-muted-3)'}} tickMargin={2}/><YAxis allowDecimals={key==='revenue'} domain={[0,axisMax]} ticks={key==='revenue'?revenueTicks:undefined} width={key==='revenue'?42:34} tickMargin={2} axisLine={false} tickLine={false} tickFormatter={key==='revenue'?formatCrmRevenueAxis:undefined} tick={{fontSize:10,fill:'var(--theme-surface-muted-3)'}}/><Tooltip formatter={(value:any)=>key==='revenue'?['₹'+Number(value||0).toLocaleString('en-IN'),'']:Number(value||0)} contentStyle={{background:'var(--theme-surface-2)',borderColor:'var(--theme-surface-border-3)',color:'var(--theme-surface-text-2)'}}/><Legend/><Bar dataKey="Target" name="Target" fill="#2563eb"/><Bar dataKey="Achieved" name="Achieved" fill="#16a34a"/></BarChart></ResponsiveContainer></div></section>})}</div>
                  <section data-theme-surface-level="3" className="rounded-xl border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-3)] p-3 shadow-xs"><h3 className="mb-2 text-sm font-black text-[var(--theme-surface-heading-3)]">Party Summary</h3><div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(0,1fr))]"><div data-theme-surface-level="4" className="rounded-lg border border-[var(--theme-surface-border-4)] bg-[var(--theme-surface-4)] p-3"><div className="text-xs text-[var(--theme-surface-muted-4)]">New Parties</div><strong className="text-2xl text-[var(--theme-surface-heading-4)]">{reportPayload?.partySummary?.newParties?.length||0}</strong></div><div data-theme-surface-level="4" className="rounded-lg border border-[var(--theme-surface-border-4)] bg-[var(--theme-surface-4)] p-3"><div className="text-xs text-[var(--theme-surface-muted-4)]">Existing Parties</div><strong className="text-2xl text-[var(--theme-surface-heading-4)]">{reportPayload?.partySummary?.existingParties?.length||0}</strong></div>{Number(reportTargets.targets?.calls||0)>0&&<div data-theme-surface-level="4" className="rounded-lg border border-[var(--theme-surface-border-4)] bg-[var(--theme-surface-4)] p-3"><div className="text-xs text-[var(--theme-surface-muted-4)]">Monthly Calls</div><strong className="text-2xl text-[var(--theme-surface-heading-4)]">{reportPayload?.calls?.length||0}</strong></div>}{Number(reportTargets.targets?.visits||0)>0&&<div data-theme-surface-level="4" className="rounded-lg border border-[var(--theme-surface-border-4)] bg-[var(--theme-surface-4)] p-3"><div className="text-xs text-[var(--theme-surface-muted-4)]">Monthly Visits</div><strong className="text-2xl text-[var(--theme-surface-heading-4)]">{reportPayload?.visits?.length||0}</strong></div>}</div></section>
                </div>
                <section data-theme-surface-level="3" className="rounded-xl border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-3)] p-3 shadow-xs">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-black text-[var(--theme-surface-heading-3)]">Monthly Registers</h3><div className="flex gap-2"><select aria-label="Report register" value={reportSection} onChange={event=>{setReportSection(event.target.value);setReportSequence('all');}} className="rounded-lg border border-[var(--theme-input-border)] bg-[var(--theme-input)] px-2 py-2 text-xs text-[var(--theme-input-text)]">{[['inquiries','Inquiry Details'],['completedOrders','Completed Orders'],['pendingInquiries','Pending Inquiries'],['pendingOrders','Pending Orders'],['calls','Call Register'],['visits','Shop Visit Register'],['followups','Follow-up Details'],['partySummary','Party Summary']].map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>{['visits','followups'].includes(reportSection)&&<select aria-label={`${reportSection} number`} value={reportSequence} onChange={event=>setReportSequence(event.target.value)} className="rounded-lg border border-[var(--theme-input-border)] bg-[var(--theme-input)] px-2 py-2 text-xs text-[var(--theme-input-text)]"><option value="all">All {reportSection}</option>{Array.from({length:Math.max(0,...(reportPayload?.[reportSection]||[]).map((x:any)=>Number(x.reportSequence)||0))},(_,i)=><option key={i+1} value={String(i+1)}>{reportSection==='visits'?'Visit':'Follow-up'} {i+1}</option>)}</select>}</div></div>
                  <div className="overflow-x-auto"><table className="w-full min-w-[820px] border-collapse text-left text-xs"><thead><tr className="bg-[var(--theme-table)] text-[var(--theme-table-heading)]">{['Date / Time','Party','Activity / Product','Status / Result','Party Type','Amount / Notes'].map(x=><th key={x} className="px-3 py-2 font-bold">{x}</th>)}</tr></thead><tbody>{(reportSection==='partySummary'?[...(reportPayload?.partySummary?.newParties||[]).map((x:any)=>({...x,_reportType:'New Party'})),...(reportPayload?.partySummary?.existingParties||[]).map((x:any)=>({...x,_reportType:'Existing Party'}))]:(reportPayload?.[reportSection]||[]).filter((x:any)=>reportSequence==='all'||String(x.reportSequence||'')===reportSequence)).map((row:any,index:number)=><tr key={row.id||index} className="border-b border-[var(--theme-surface-border-3)] text-[var(--theme-surface-body-3)]"><td className="px-3 py-2">{row.timestamp||row.createdAt||row.date||'—'}</td><td className="px-3 py-2">{row.shopName||row.customerShopName||row.customerName||row.fullName||'—'}</td><td className="px-3 py-2">{row._reportType||row.productName||row.purpose||row.title||row.stage||row.status||'—'}{row.reportSequence?` · #${row.reportSequence}`:''}</td><td className="px-3 py-2">{row.outcome||row.response||row.status||row.orderStatus||'—'}</td><td className="px-3 py-2">{row.partyType||row._reportType||'—'}</td><td className="px-3 py-2">{row.totalAmount||row.grandTotal||row.amount||row.notes||row.description||row.photoUrl||'—'}</td></tr>)}</tbody></table>{!((reportPayload?.[reportSection]||[]).length)&&reportSection!=='partySummary'&&<p className="p-5 text-center text-xs text-[var(--theme-surface-muted-3)]">No records for this register in the selected month.</p>}</div>
                </section>
              </>}
            </div>
          </section>
        </div>
      )}
      {piFlowTarget && (
        <GenerateHerePIFlow
          target={piFlowTarget}
          actorName="Admin"
          onComplete={loadAllCrmData}
          onDismiss={() => setPiFlowTarget(null)}
        />
      )}
    </div>
  );
};

