Warning: truncated output (original token count: 62712)
Total output lines: 4259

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
import { buildXlsxWorkbook } from '../../utils/xlsxExport';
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

  useEffect(() => {
    void loadAllCrmData(false, false);
    return onAppDataRefresh(() => {
      void loadAllCrmData(false);
      if (crmLatestViewRef.current.subTab === 'sessions') void fetchActiveSessions();
    });
  }, []);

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
            return await res.json();
          } catch (err) {
            console.error('Failed to parse JSON for:', res.url, err);
            return null;
          }
        }
        return null;
      };

      const monthlyAnalyticsRequest = currentView.subTab === 'reps'
        ? fetch(`/api/crm/analytics?month=${encodeURIComponent(currentReportMonth())}&repId=all`).catch(() => null)
        : Promise.resolve(null);
      const [statsRes, repsRes, custRes, inqRes, auditRes, membersRes, monthlyAnalyticsRes] = await Promise.all([
        fetch('/api/crm/stats').catch(() => null),
        fetch('/api/sales-reps?all=true&forAdmin=true').catch(() => null),
        fetch(`/api/customers?limit=50${currentView.customerSearch.trim() ? `&q=${encodeURIComponent(currentView.customerSearch.trim())}` : ''}`).catch(() => null),
        fetch(`/api/crm/enquiries?limit=50${currentView.inquirySearch.trim() ? `&q=${encodeURIComponent(currentView.inquirySearch.trim())}` : ''}`).catch(() => null),
        fetch('/api/crm/audit-logs?limit=50').catch(() => null),
        fetch('/api/members').catch(() => null),
        monthlyAnalyticsRequest
      ]);

      if (monthlyAnalyticsRes) {
        const data = await safeJson(monthlyAnalyticsRes);
        if (data?.month === currentReportMonth() && Array.isArray(data.targets)) {
          setMonthlyRepAnalytics({ month: data.month, targets: data.targets });
        }
      }
      if (statsRes) {
        const data = await safeJson(statsRes);
        if (data) setStats(data);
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
        if (data) { setAuditLogs(data.records || []); setAuditCursor(data.nextCursor || null); setAuditHasMore(Boolean(data.hasMore)); setAuditTotal(Number(data.totalMatches) || 0); }
      }
    } catch (e) {
      console.error('Failed to load CRM data:', e);
    } finally {
      await orderRequest;
      if (showSyncIndicator) setLoading(false);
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
      const query = encodeURIC…32712 tokens truncated…xt-slate-900 flex items-center gap-1">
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
                      .filter(customer => String(customer.shopName || customer.fullName || '').toLowerCase().includes(modifyingCustomerSearch.trim().toLowerCase()))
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
                      .filter(customer => String(customer.shopName || customer.fullName || '').toLowerCase().includes(modifyingCustomerSearch.trim().toLowerCase())).length === 0 && (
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
              <button type="button" onClick={() => setEditingInquiry(null)} disabled={isSavingInquiryEdit} data-theme-button="close" aria-label="Close edit inquiry modal" className="p-1.5 rounded-xl cursor-pointer disabled:opacity-50">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto overscroll-contain space-y-4">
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

