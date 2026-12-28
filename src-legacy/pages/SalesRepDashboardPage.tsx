import { inquiryPendingActions, orderPendingActions, noticesForOrder, subscribeSalesCardNotices, getSalesCardNotices, shouldShowPendingActionCount } from '../utils/salesPendingActions';
import { MixedPartStatuses, OrderRouteBadge } from '../components/dashboard/OrderRouteBadge';
import { getDefaultItemTaxPercentage, parseItemTaxPercentage, type ItemTaxPercentage } from '../utils/orderItemTax';
import { fetchOrderWrite } from '../utils/orderWriteIdempotency';
import { useEnsureQueueRows } from '../hooks/useEnsureQueueRows';
import { InlineLoadMoreButton } from '../components/common/InlineLoadMoreButton';
import { MonthSelect } from '../components/dashboard/MonthSelect';
import { onAppDataRefresh, registerBackgroundRefresh } from '../utils/appDataRefresh';
import { useHorizontalScrollRetention } from '../hooks/useHorizontalScrollRetention';
import { PiLinePriceTable } from '../components/dashboard/PiLinePriceTable';
import { formatPiSplitShareMessage } from '../utils/piShareMessage';
import { isInquiryPiAwaitingApproval } from '../utils/inquiryPiHistory';
import { getOrderBlockingTaskDetails } from '../../shared/erp/crmOrderStatusUtils';
import { formatPendingBlockerLabel } from '../../shared/erp/pendingBlockerPresentation';
import React, { useState, useEffect, useRef, useMemo, startTransition, useSyncExternalStore } from 'react';
import { reportBackgroundAction } from '../components/BackgroundActionNotice';
import OrderItemSuggestionInput from '../components/common/OrderItemSuggestionInput';
import { useDashboardSnapshotState } from '../utils/dashboardSnapshotState';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useOrderSupplyTypes } from '../utils/useOrderSupplyTypes';
import { useDocumentViewer } from '../context/DocumentViewerContext';
import { Customer, EnquiryRecord, OrderRecord, EnquiryStatus } from '../types';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { CustomOrderFloatingModal } from '../components/CustomOrderFloatingModal';
import { 
  usePipelineMonthFilter, 
  isItemInSelectedMonth,
  getYearMonth,
  sortByOldestFirst,
  sortByNewestFirst,
  getItemTimestamp,
  formatShortInquiryId
} from '../utils/pipelineDateUtils';
import { UniversalOrderFilterBar } from '../components/dashboard/UniversalOrderFilterBar';
import { OrderCardItemMatrix } from '../components/dashboard/OrderCardItemMatrix';
import { CompanyRunningOrdersTab } from '../components/dashboard/CompanyRunningOrdersTab';
import { UniversalOrderSortOption, sortOrdersUniversally } from '../utils/orderSortingUtils';
import { sortCustomersAZ } from '../utils/customerDirectoryUtils';
import {
  DUE_DAYS_OPTIONS,
  filterOrdersByDueDays,
  sortOrdersByUrgency
} from '../utils/urgencyUtils';
import { 
  Briefcase, 
  Boxes,
  Users, 
  MessageSquare, 
  ShoppingBag, 
  TrendingUp, 
  Target, 
  CheckCircle2, 
  Clock, 
  Phone, 
  Mail, 
  Store, 
  Search, 
  ExternalLink, 
  FileDown, 
  RefreshCw,
  LogOut,
  ChevronRight,
  Filter,
  Package,
  Globe,
  UserPlus,
  AlertTriangle,
  AlertCircle,
  XCircle,
  Copy,
  Key,
  Lock,
  Eye,
  Bell,
  X,
  FileText,
  Menu,
  LayoutDashboard,
  Edit2,
  Pencil,
  Save,
  RotateCcw,
  Check,
  Truck,
  Plus,
  Download,
  ArrowLeft,
  ArrowUpDown,
  Calendar,
  Layers,
  SortAsc
} from 'lucide-react';
import { StaffProfileSettingsSection } from '../components/dashboard/StaffProfileSettingsSection';
import { AddCustomerModal } from '../components/admin/AddCustomerModal';
import { CustomerEditModal } from '../components/dashboard/CustomerEditModal';
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { HeaderBrandLogo } from '../components/logos/HeaderBrandLogo';
import { ConvertInquiryModal } from '../components/ConvertInquiryModal';
import { ProformaInvoiceMatrixView } from '../components/dashboard/ProformaInvoiceMatrixView';
import { EnquiryReminderModal } from '../components/EnquiryReminderModal';
import { FollowupReminderBanner } from '../components/dashboard/FollowupReminderBanner';
import { NotificationCenter } from '../components/dashboard/NotificationCenter';
import { formatOrderReceivedSubtitle } from '../utils/orderNotificationUtils';
import { getNotificationCategory, getNotificationCategoryForTab, highlightNotificationTarget, NotificationTarget, useNotificationCategoryRead, useNotificationTargetListener } from '../utils/notificationNavigation';
import { getAppNavigationSnapshotValue, isAppNavigationState, pushAppNavigationSnapshot, replaceAppNavigationSnapshot } from '../utils/appNavigationHistory';
import { UserAvatar } from '../components/common/UserAvatar';
import { OrderStagePhotosGrid } from '../components/dashboard/OrderStagePhotosGrid';
import { OrderEditItemsEditor } from '../components/dashboard/OrderEditItemsEditor';
import { getDefaultOrderUnit } from '../utils/orderItemUnits';
import { GenerateHerePIFlow, type GenerateHerePiTarget } from '../components/dashboard/GenerateHerePIFlow';
import { ShopCardTitle } from '../components/dashboard/ShopCardTitle';
import { UniversalOrderSearchPage } from './UniversalOrderSearchPage';
import {
  DEFAULT_UNITS as CANONICAL_ORDER_UNITS,
  normalizeSupplyType,
  tryNormalizeSupplyType,
  stripSupplyTypePrefix,
  normalizeShortUnit,
  sanitizeIntegerQuantityInput,
  blockNonIntegerQuantityKeys,
  ORDER_SUPPLY_TYPES,
  SupplyType,
  formatUniversalItemLine,
  parseUniversalItemLine,
  parseToUniversalItem,
  isOrderCancelled,
  getAlternatingOrderCardClass,
  getOrderCardStateAttributes
} from '../utils/universalOrderItemUtils';
import { buildFactoryOrderWhatsAppMessage } from '../utils/factoryOrderWhatsApp';
import { shareContent } from '../utils/universalShare';
import { getInstructionAuthor } from '../utils/instructionHistoryUtils';
import { getOrderStatusDistribution, getOrderStatusPresentation, classifyFactoryOrderTab } from '../utils/crmOrderStatusUtils';
import { SalesHeadTeamOverview } from './SalesHeadTeamOverview';
import { SalesCrmMasterHub } from '../components/crm/SalesCrmMasterHub';
import { currentReportMonth, formatReportMonth, reportMonthOptions } from '../utils/reportMonth';

export interface SalesRepDashboardPageProps {
  setCurrentView?: (view: string, slug?: string) => void;
  overrideSalesRep?: any;
  onBackToAdmin?: () => void;
  embeddedInAdmin?: boolean;
  isSalesHead?: boolean;
}

// 8 CRM Pipeline Stages Definition + All Inquiries at position 9
export const PIPELINE_STAGES: { id: EnquiryStatus | 'all'; labelEn: string; labelGu: string; color: string; bg: string }[] = [
  { id: 'pending', labelEn: '1. New', labelGu: '1. New', color: 'text-amber-700', bg: 'bg-amber-100' },
  { id: 'contacted', labelEn: '2. Contacted', labelGu: '2. Contacted', color: 'text-blue-700', bg: 'bg-blue-100' },
  { id: 'pricing_shared', labelEn: '3. Pricing', labelGu: '3. Pricing', color: 'text-indigo-700', bg: 'bg-indigo-100' },
  { id: 'followup_1', labelEn: '4. Follow 1', labelGu: '4. Follow 1', color: 'text-purple-700', bg: 'bg-purple-100' },
  { id: 'followup_2', labelEn: '5. Follow 2', labelGu: '5. Follow 2', color: 'text-pink-700', bg: 'bg-pink-100' },
  { id: 'followup_3', labelEn: '6. Follow 3', labelGu: '6. Follow 3', color: 'text-rose-700', bg: 'bg-rose-100' },
  { id: 'converted', labelEn: '7. Won ✓', labelGu: '7. Won ✓', color: 'text-emerald-700', bg: 'bg-emerald-100' },
  { id: 'rejected', labelEn: '8. Rejected ✗', labelGu: '8. Rejected ✗', color: 'text-red-700', bg: 'bg-red-100' },
  { id: 'all', labelEn: '9. All', labelGu: '9. All', color: 'text-slate-800', bg: 'bg-slate-100' },
];

export const DEFAULT_UNITS = CANONICAL_ORDER_UNITS;

export const REJECTION_REASONS = [
  'Price High / Budget Issue',
  'Stock Delivery Delay',
  'Bought from Local Competitor',
  'Specification / Wattage Mismatch',
  'Client Postponed Project',
  'Invalid / Testing Inquiry',
  'Customer Not Answering Calls',
  'Other / Custom Reason'
];

// Helper to safely extract integer quantity from any number or string (e.g. "80 pieces", "80 pcs", 80)
export const parseCleanQty = (raw: any, fallback = 10): number => {
  if (typeof raw === 'number' && !isNaN(raw) && raw > 0) return Math.round(raw);
  if (!raw) return fallback;
  const str = String(raw).trim();
  const match = str.match(/\d+/);
  if (match) {
    const val = parseInt(match[0], 10);
    return isNaN(val) || val <= 0 ? fallback : val;
  }
  return fallback;
};

// Helper to extract structured item rows from text if inquiryItems is not populated
export const parseInquiryItemsFromText = (
  rawMsg?: string,
  fallbackModel?: string,
  fallbackProductName?: string,
  fallbackVariant?: string,
  fallbackQty?: number | string
): any[] => {
  const items: any[] = [];
  if (!rawMsg) {
    if (fallbackModel && fallbackModel !== 'GENERAL') {
      const parsedFallbackSupply = tryNormalizeSupplyType(fallbackModel, false);
      const isCustom = Boolean(parsedFallbackSupply) || fallbackModel.toUpperCase().startsWith('CUSTOM-');
      const unitMatch = fallbackVariant?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i);
      const resolvedSupply = parsedFallbackSupply || 'Finish';
      return [{
        id: `item-1`,
        isCustom,
        supplyType: isCustom ? resolvedSupply : undefined,
        itemType: isCustom ? resolvedSupply : undefined,
        modelNumber: fallbackModel,
        productName: fallbackProductName || fallbackModel,
        variant: fallbackVariant || 'Standard',
        quantity: parseCleanQty(fallbackQty, 1),
        unit: unitMatch?.[2] || 'Pcs',
        status: 'active'
      }];
    }
    return [];
  }

  // Parse each line looking for numbered order lines (e.g. "1. Finish 17mm...", "2. SKD 205...", "1. Model 101...")
  const lines = rawMsg.split(/\r?\n/);
  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('*') || line.startsWith('http') || line.startsWith('📝') || line.startsWith('📍') || line.startsWith('🏬') || line.startsWith('🏢') || line.startsWith('📊') || line.startsWith('📋') || line.startsWith('---')) return;

    // Check if line matches universal item line format
    const parsedUniversal = parseUniversalItemLine(line);
    if (parsedUniversal && (parsedUniversal.modelNumber || parsedUniversal.customName)) {
      items.push({
        id: `item-${idx + 1}`,
        isCustom: parsedUniversal.isCustom,
        supplyType: parsedUniversal.supplyType || 'Finish',
        itemType: parsedUniversal.supplyType || 'Finish',
        modelNumber: parsedUniversal.modelNumber || (parsedUniversal.isCustom ? 'Custom' : 'Item'),
        productName: parsedUniversal.isCustom ? (parsedUniversal.customName || 'Custom Luminaire Specification') : (parsedUniversal.modelNumber || 'Item'),
        customName: parsedUniversal.customName,
        wattage: parsedUniversal.wattage,
        shape: parsedUniversal.shape,
        bodyColor: parsedUniversal.bodyColor,
        reflectorColor: parsedUniversal.reflectorColor,
        cct: parsedUniversal.cct,
        driverType: parsedUniversal.driverType,
        variant: formatUniversalItemLine(parsedUniversal, { includeIndex: false, includeQuantity: false }),
        description: parsedUniversal.customName,
        quantity: parsedUniversal.quantity || 1,
        unit: parsedUniversal.unit || 'PCS',
        status: 'active'
      });
      return;
    }

    let rest = line;
    const numMatch = line.match(/^(\d+)\.\s*(.+)$/);
    if (numMatch) {
      rest = numMatch[2].trim();
    }
    if (!rest || rest.startsWith('*') || rest.startsWith('http') || rest.startsWith('📝') || rest.startsWith('📍') || rest.startsWith('🏬') || rest.startsWith('🏢')) return;

    let qty = 10;
    let unit = 'Pcs';
    let content = rest;

    const endMatch = rest.match(/(?:[·•|,-]\s*)?(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces|Units|Unit)?\s*$/i);
    if (endMatch) {
      qty = parseInt(endMatch[1], 10) || 10;
      if (endMatch[2]) {
        unit = endMatch[2].trim();
      }
      content = rest.substring(0, endMatch.index).trim();
    }

    content = content.replace(/[\s·•|,-]+$/, '').trim();

    let itemType: SupplyType = 'Finish';
    const prefixTypeMatch = content.match(/^(?:Complete\s+|Full\s+)?(Chip\s*(?:&|and|_)\s*PCB|Extra\s*Item|Extra|Finish(?:ed)?|SKD|Housing(?:\s+Only)?|Strip|SMPS|Driver)\b/i);
    if (prefixTypeMatch) {
      itemType = normalizeSupplyType(prefixTypeMatch[1]);
      content = stripSupplyTypePrefix(content);
    } else if (/\b(?:Housing)\b/i.test(content)) {
      itemType = 'Housing';
    } else if (/\b(?:SKD)\b/i.test(content)) {
      itemType = 'SKD';
    }

    // Check for standard model number (e.g. "103 · 18W · Round..." or "Model 101 | ...")
    const modelMatch = content.match(/^(?:Model\s+)?([A-Za-z0-9_-]{1,8})\s*(?:[·•|]\s*(.*))?$/);
    const hasSpecsAfterModel = Boolean(modelMatch && modelMatch[2] && (
      /\b(\d+W|Round|Square|White|Black|6K|4K|3K|3IN1|Philips|LPF|HPF|Driver)\b/i.test(modelMatch[2])
    ));

    // Also check space-separated universal model format: e.g. "213 12W BK BK" or "103 18W BK"
    const spaceModelMatch = !hasSpecsAfterModel ? content.match(/^([A-Za-z0-9_-]{1,8})\s+(\d+W.*)$/) : null;

    if (modelMatch && hasSpecsAfterModel) {
      const cleanModel = modelMatch[1].replace(/^Model\s+/i, '').trim();
      const specDetails = modelMatch[2].trim();
      items.push({
        id: `item-${idx + 1}`,
        isCustom: false,
        supplyType: itemType,
        itemType,
        modelNumber: cleanModel,
        productName: `Model ${cleanModel}`,
        variant: `${itemType} · ${specDetails}`,
        quantity: qty,
        unit,
        status: 'active'
      });
    } else if (spaceModelMatch) {
      const cleanModel = spaceModelMatch[1].replace(/^Model\s+/i, '').trim();
      const specDetails = spaceModelMatch[2].trim();
      items.push({
        id: `item-${idx + 1}`,
        isCustom: false,
        supplyType: itemType,
        itemType,
        modelNumber: cleanModel,
        productName: `Model ${cleanModel}`,
        variant: `${itemType} ${cleanModel} ${specDetails}`,
        description: specDetails,
        quantity: qty,
        unit,
        status: 'active'
      });
    } else {
      items.push({
        id: `item-${idx + 1}`,
        isCustom: true,
        supplyType: itemType,
        itemType,
        modelNumber: itemType,
        productName: content,
        variant: content,
        description: content,
        quantity: qty,
        unit,
        status: 'active'
      });
    }
  });

  if (items.length > 0) return items;

  if (fallbackModel && fallbackModel !== 'GENERAL') {
    const parsedFallbackSupply = tryNormalizeSupplyType(fallbackModel, false);
    const isCustom = Boolean(parsedFallbackSupply) || fallbackModel.toUpperCase().startsWith('CUSTOM-');
    const unitMatch = fallbackVariant?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i);
    const resolvedSupply = parsedFallbackSupply || 'Finish';
    return [{
      id: `item-1`,
      isCustom,
      supplyType: isCustom ? resolvedSupply : undefined,
      itemType: isCustom ? resolvedSupply : undefined,
      modelNumber: fallbackModel,
      productName: fallbackProductName || fallbackModel,
      variant: fallbackVariant || 'Standard',
      quantity: parseCleanQty(fallbackQty, 1),
      unit: unitMatch?.[2] || 'Pcs',
      status: 'active'
    }];
  }

  return [];
};

import { getCleanOrderInstructions } from '../utils/universalOrderItemUtils';

// Helper to extract clean single order instructions
export const extractOrderInstructions = (inq: EnquiryRecord): string | undefined => {
  return getCleanOrderInstructions(inq);
};

// Helper to extract Estimate PI info
export const extractEstimatePiInfo = (inq: EnquiryRecord): { requested: boolean; terms?: string } => {
  if (inq.inquiryPiRequired) {
    return { requested: true, terms: inq.inquiryPiInstructions };
  }
  if (!inq.message) return { requested: false };
  const reqMatch = inq.message.match(/\*Estimate PI Requested:\*\s*(Yes|True)/i);
  const termsMatch = inq.message.match(/(?:\*PI Instructions \/ Terms:\*|Terms:)\s*([^\n|]+)/i);
  if (reqMatch) {
    return {
      requested: true,
      terms: termsMatch ? termsMatch[1].replace(/Please share commercial.*$/i, '').trim() : undefined
    };
  }
  return { requested: false };
};

export const SalesRepDashboardPage: React.FC<SalesRepDashboardPageProps> = ({ 
  setCurrentView,
  overrideSalesRep,
  onBackToAdmin,
  embeddedInAdmin,
  isSalesHead = false
}) => {
  const orderSupplyTypes = useOrderSupplyTypes();
  const { salesRepUser: authRepUser, logout } = useCustomerAuth();
  const salesRepUser = overrideSalesRep || authRepUser;
  const { openDocumentViewer } = useDocumentViewer();

  const [activeTab, setActiveTabState] = useState<'overview' | 'inquiries' | 'customers' | 'orders' | 'profile' | 'order_search' | 'team' | 'company_running_orders' | 'crm'>(() => getAppNavigationSnapshotValue('hocSalesTab', 'overview', ['overview', 'inquiries', 'customers', 'orders', 'profile', 'order_search', 'team', 'company_running_orders', 'crm'] as const));
  const setActiveTab = (next: React.SetStateAction<typeof activeTab>) => {
    const resolved = typeof next === 'function' ? next(activeTab) : next;
    if (resolved !== activeTab) pushAppNavigationSnapshot({ hocSalesTab: resolved });
    setActiveTabState(resolved);
  };
  useEffect(() => {
    const restoreTab = (event: PopStateEvent) => {
      if (isAppNavigationState(event.state) && typeof event.state.hocSalesTab === 'string') {
        setActiveTabState(event.state.hocSalesTab as typeof activeTab);
      }
    };
    window.addEventListener('popstate', restoreTab);
    return () => window.removeEventListener('popstate', restoreTab);
  }, []);
  useNotificationCategoryRead('SALES_REPRESENTATIVE', getNotificationCategoryForTab('SALES_REPRESENTATIVE', activeTab));
  useNotificationTargetListener(['rep-dashboard', 'sales-head-dashboard'], target => {
    const category = getNotificationCategory({ ...target, role: 'SALES_REPRESENTATIVE' });
    setSearchQuery('');
    if (category === 'inquiries') {
      setActiveTab('inquiries');
      setInquiryStatusFilter('all');
      highlightNotificationTarget(target);
      return;
    }
    setActiveTab('orders');
    setOrderSearchQuery('');
    setOrderStatusFilter('ALL');
    const stage = String(target.targetStage || '').toLowerCase();
    setFactoryOrderSubTab(/complete|delivered/.test(stage) ? 'completed' : /reject|cancel/.test(stage) ? 'cancelled_rejected' : 'running');
    setDueDaysFilter('ALL');
    setPendingNotificationOrder(target);
    window.setTimeout(() => highlightNotificationTarget(target), 120);
  });
  const [factoryOrderSubTab, setFactoryOrderSubTab] = useState<'running' | 'completed' | 'cancelled_rejected'>(() => getAppNavigationSnapshotValue('hocSalesOrderSubTab', 'running', ['running', 'completed', 'cancelled_rejected'] as const));
  useEffect(() => {
    replaceAppNavigationSnapshot({ hocSalesOrderSubTab: factoryOrderSubTab });
  }, [factoryOrderSubTab]);
  const [orderSortOption, setOrderSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [customers, setCustomers] = useDashboardSnapshotState<Customer[]>('sales-dashboard:customers', []);
  const [customerTotalCount, setCustomerTotalCount] = useState(0);
  const [inquiries, setInquiries] = useDashboardSnapshotState<EnquiryRecord[]>('sales-dashboard:inquiries', []);
  const inquiryItemDraftsRef = useRef(new Map<string, any[]>());
  const inquiryItemWriteQueuesRef = useRef(new Map<string, Promise<void>>());
  useEffect(() => {
    for (const enquiry of inquiries) {
      const id = String(enquiry.id);
      if (inquiryItemWriteQueuesRef.current.has(id)) continue;
      inquiryItemDraftsRef.current.set(id, Array.isArray(enquiry.inquiryItems) ? enquiry.inquiryItems : []);
    }
  }, [inquiries]);
  const [inquiryStageCounts, setInquiryStageCounts] = useState<Record<string, number>>({});
  const [allTimeInquiryStageCounts, setAllTimeInquiryStageCounts] = useState<Record<string, number>>({});
  const [monthlyOrderSummaries, setMonthlyOrderSummaries] = useState<Array<{ month: string; count: number; billedAmount: number; completedCount: number }>>([]);
  const [monthlyCrmAnalytics, setMonthlyCrmAnalytics] = useState<any>(null);
  const [availableDashboardMonths, setAvailableDashboardMonths] = useState<string[]>([]);
  const [customerCursor, setCustomerCursor] = useState<string | null>(null);
  const [hasMoreCustomers, setHasMoreCustomers] = useState(false);
  const [loadingMoreCustomers, setLoadingMoreCustomers] = useState(false);
  const [inquiryCursor, setInquiryCursor] = useState<string | null>(null);
  const [hasMoreInquiries, setHasMoreInquiries] = useState(false);
  const [loadingMoreInquiries, setLoadingMoreInquiries] = useState(false);
  const [orders, setOrders] = useDashboardSnapshotState<OrderRecord[]>('sales-dashboard:orders', []);
  const [hasOlderOrders, setHasOlderOrders] = useState(false);
  const [olderOrdersCursor, setOlderOrdersCursor] = useState<string | null>(null);
  const [loadingOlderOrders, setLoadingOlderOrders] = useState(false);
  const [totalOrderCount, setTotalOrderCount] = useState(0);
  const [factoryOrderCounts, setFactoryOrderCounts] = useState({ total: 0, running: 0, completed: 0, cancelled: 0, rejected: 0 });
  const [piApprovalBlockerOrders, setPiApprovalBlockerOrders] = useState<OrderRecord[]>([]);
  const piBlockerRequestInFlight = useRef(false);
  const [piBlockerCompletionOrder, setPiBlockerCompletionOrder] = useState<OrderRecord | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    const active = Boolean(piBlockerCompletionOrder || piApprovalBlockerOrders.length);
    if (active) root.dataset.salesPiBlockerActive = 'true';
    else delete root.dataset.salesPiBlockerActive;
    window.dispatchEvent(new Event('hoc-sales-pi-blocker-change'));
  }, [piApprovalBlockerOrders.length, piBlockerCompletionOrder?.id]);
  useEffect(() => () => {
    delete document.documentElement.dataset.salesPiBlockerActive;
    window.dispatchEvent(new Event('hoc-sales-pi-blocker-change'));
  }, []);
  const refreshPiApprovalBlockers = async () => {
    if (!salesRepUser || piBlockerRequestInFlight.current) return;
    piBlockerRequestInFlight.current = true;
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_rep_token') || '';
      const response = await fetch('/api/sales/pi-approval-blockers', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}`, ...(token ? { 'x-auth-token': token } : {}) }
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok && payload?.success && Array.isArray(payload.orders)) setPiApprovalBlockerOrders(payload.orders);
    } catch (error) {
      console.warn('[Sales PI approval blocker] Could not refresh pending PI orders:', error);
    } finally {
      piBlockerRequestInFlight.current = false;
    }
  };
  const [pendingNotificationOrder, setPendingNotificationOrder] = useState<NotificationTarget | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!pendingNotificationOrder) return;
    const identifiers = [pendingNotificationOrder.orderId, pendingNotificationOrder.masterOrderId].filter(Boolean).map(String);
    const order = orders.find(item => identifiers.includes(String(item.id)) || identifiers.includes(String(item.masterOrderId || '')));
    if (!order) return;
    setFactoryOrderSubTab(classifyFactoryOrderTab(order));
    setPendingNotificationOrder(null);
    highlightNotificationTarget({ ...pendingNotificationOrder, orderId: order.id, masterOrderId: undefined });
  }, [pendingNotificationOrder, orders]);
  const [orderMonth, setOrderMonth] = useState(currentReportMonth);
  const orderMonthRef = useRef(orderMonth);
  orderMonthRef.current = orderMonth;
  const orderRequestSequence = useRef(0);
  const orderMonthOptions = reportMonthOptions(monthlyOrderSummaries).map(month => ({
    value: month,
    label: `${formatReportMonth(month)} · ${(monthlyOrderSummaries.find(item => item.month === month)?.count ?? 0).toLocaleString('en-IN')}`
  }));
  const { selectedMonth, setSelectedMonth } = usePipelineMonthFilter();
  const [dueDaysFilter, setDueDaysFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>(() => getAppNavigationSnapshotValue('hocSalesSearch', ''));
  useEffect(() => { replaceAppNavigationSnapshot({ hocSalesSearch: searchQuery }); }, [searchQuery]);
  useEffect(() => {
    if (!salesRepUser?.id) return;
    const params = new URLSearchParams({ salesRepId: salesRepUser.id, limit: '1', month: selectedMonth });
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    let active = true;
    fetch(`/api/crm/enquiries?${params.toString()}`)
      .then(response => response.ok ? response.json() : null)
      .then(payload => { if (active && payload?.statusCounts) setInquiryStageCounts(payload.statusCounts); })
      .catch(() => { if (active) setInquiryStageCounts({}); });
    const allTimeParams = new URLSearchParams({ salesRepId: salesRepUser.id, limit: '1' });
    if (searchQuery.trim()) allTimeParams.set('q', searchQuery.trim());
    fetch(`/api/crm/enquiries?${allTimeParams.toString()}`)
      .then(response => response.ok ? response.json() : null)
      .then(payload => { if (active && payload?.statusCounts) setAllTimeInquiryStageCounts(payload.statusCounts); })
      .catch(() => { if (active) setAllTimeInquiryStageCounts({}); });
    return () => { active = false; };
  }, [salesRepUser?.id, selectedMonth, searchQuery]);
  useEffect(() => {
    if (!salesRepUser?.id) return;
    let active = true;
    const params = new URLSearchParams({ window: 'monthly-summary', salesRepId: salesRepUser.id });
    fetchOrderWrite(`/api/orders?${params.toString()}`, { cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(payload => { if (active && Array.isArray(payload?.months)) setMonthlyOrderSummaries(payload.months); })
      .catch(() => { if (active) setMonthlyOrderSummaries([]); });
    return () => { active = false; };
  }, [salesRepUser?.id]);
  useEffect(() => {
    if (!salesRepUser?.id) return;
    let active = true;
    const query = new URLSearchParams({ month: selectedMonth, repId: salesRepUser.id });
    fetch(`/api/crm/analytics?${query.toString()}`)
      .then(response => response.ok ? response.json() : null)
      .then(payload => { if (active) setMonthlyCrmAnalytics(payload); })
      .catch(() => { if (active) setMonthlyCrmAnalytics(null); });
    return () => { active = false; };
  }, [salesRepUser?.id, selectedMonth]);
  useEffect(() => {
    if (!salesRepUser?.id) return;
    let active = true;
    const query = new URLSearchParams({ scope: 'sales-dashboard', repId: salesRepUser.id });
    fetch(`/api/crm/month-options?${query.toString()}`)
      .then(response => response.ok ? response.json() : null)
      .then(payload => { if (active) setAvailableDashboardMonths(reportMonthOptions(payload?.months || [])); })
      .catch(() => { if (active) setAvailableDashboardMonths([]); });
    return () => { active = false; };
  }, [salesRepUser?.id]);
  useEffect(() => {
    const months = reportMonthOptions(availableDashboardMonths);
    if (months.length && !months.includes(selectedMonth)) setSelectedMonth(months[0]);
  }, [availableDashboardMonths, selectedMonth]);
  const fullInquiryCount = Object.values(inquiryStageCounts).reduce((total, count) => total + count, 0);
  const allTimeInquiryCount = Object.values(allTimeInquiryStageCounts).reduce((total, count) => total + count, 0);
  const getFullInquiryStageCount = (stage: string) => stage === 'all' ? allTimeInquiryCount : (allTimeInquiryStageCounts[stage] ?? 0);
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');

  const handleDueDaysChange = (val: string) => {
    setDueDaysFilter(val);
  };
  const [inquiryStatusFilter, setInquiryStatusFilter] = useState<EnquiryStatus | 'all'>('pending');
  const {
    scrollRef: inquiryStageTabsRef,
    rememberScroll: rememberInquiryStageScroll,
    preserveScrollOnChange: preserveInquiryStageScroll
  } = useHorizontalScrollRetention<HTMLDivElement>('sales-rep-inquiry-pipeline-stages', inquiryStatusFilter);
  const [isAddCustomerModalOpen, setIsAddCustomerModalOpen] = useState(false);

  // Rep Password Form State
  const [repOldPassword, setRepOldPassword] = useState('');
  const [repNewPassword, setRepNewPassword] = useState('');
  const [repConfirmPassword, setRepConfirmPassword] = useState('');
  const [showRepOldPass, setShowRepOldPass] = useState(false);
  const [showRepNewPass, setShowRepNewPass] = useState(false);
  const [showRepConfirmPass, setShowRepConfirmPass] = useState(false);
  const [repPassLoading, setRepPassLoading] = useState(false);
  const [repPassSuccess, setRepPassSuccess] = useState('');
  const [repPassError, setRepPassError] = useState('');

  // Rejection Modal State
  const [rejectingInquiry, setRejectingInquiry] = useState<EnquiryRecord | null>(null);
  const [selectedRejectReason, setSelectedRejectReason] = useState<string>(REJECTION_REASONS[0]);
  const [rejectNotes, setRejectNotes] = useState<string>('');
  const [isSubmittingReject, setIsSubmittingReject] = useState(false);

  // Convert Inquiry to Order Modal State
  const [convertingInquiry, setConvertingInquiry] = useState<EnquiryRecord | null>(null);

  // Inline Item Row Editing State (Phase Evolution)
  // Inline Item Row Editing State (Universal Single-String Editing)
  const [editingItemKey, setEditingItemKey] = useState<string | null>(null);
  const [editItemFullString, setEditItemFullString] = useState<string>('');
  const [editInquirySupplyType, setEditInquirySupplyType] = useState('Finish');
  const [editInquiryTax, setEditInquiryTax] = useState<ItemTaxPercentage | null>(null);
  const [editItemQuantity, setEditItemQuantity] = useState<string>('1');
  const [editItemUnit, setEditItemUnit] = useState<string>('Pcs');
  const [savingItemKey, setSavingItemKey] = useState<string | null>(null);
  const [needChangeInquiryPi, setNeedChangeInquiryPi] = useState(false);
  const [generateInquiryPiHere, setGenerateInquiryPiHere] = useState(false);

  // Customer Orders Tab Sorting & Search State (Day Wise, Process Stage, New First, Old First, Party Name)
  const [orderSortMethod, setOrderSortMethod] = useState<'day_wise' | 'stage_wise' | 'newest' | 'oldest' | 'party_name'>(() => {
    try {
      const saved = localStorage.getItem('rep_orders_sort_method');
      if (saved && ['day_wise', 'stage_wise', 'newest', 'oldest', 'party_name'].includes(saved)) {
        return saved as any;
      }
    } catch (e) {}
    return 'newest';
  });

  const handleSetOrderSortMethod = (method: 'day_wise' | 'stage_wise' | 'newest' | 'oldest' | 'party_name') => {
    setOrderSortMethod(method);
    try {
      localStorage.setItem('rep_orders_sort_method', method);
    } catch (e) {}
  };

  const handleStartEditItem = (inqId: string, idx: number, item: any) => {
    setNeedChangeInquiryPi(false);
    setGenerateInquiryPiHere(false);
    setEditingItemKey(`${inqId}-${idx}`);
    const lineStr = formatUniversalItemLine(item, { includeIndex: false, includeQuantity: false });
    setEditItemFullString(stripSupplyTypePrefix(lineStr));
    setEditInquirySupplyType(parseToUniversalItem(item).supplyType);
    setEditInquiryTax(parseItemTaxPercentage(item.taxPercentage));
    const parsedQty = parseInt(String(item.quantity ?? ''), 10);
    setEditItemQuantity(Number.isFinite(parsedQty) && parsedQty >= 1 ? String(parsedQty) : '');
    setEditItemUnit(normalizeShortUnit(item.unit));
  };

  const handleCancelEditItem = () => {
    setEditingItemKey(null);
  };

  // Pre-Factory Order Editing Modal State
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [editCustomerId, setEditCustomerId] = useState<string>('__current__');
  const [editCustomerOptions, setEditCustomerOptions] = useState<Customer[]>([]);
  const [showPriceFields, setShowPriceFields] = useState<boolean>(false);
  const [editOrderItems, setEditOrderItems] = useState<any[]>([]);
  const [editOrderInstructions, setEditOrderInstructions] = useState<string>('');
  const [isSavingOrderEdit, setIsSavingOrderEdit] = useState<boolean>(false);
  const [orderEditError, setOrderEditError] = useState<string>('');
  const [needChangeInPi, setNeedChangeInPi] = useState(false);
  const [generatePiHere, setGeneratePiHere] = useState(false);
  const [piFlowTarget, setPiFlowTarget] = useState<GenerateHerePiTarget | null>(null);

  const isPendingFactoryAcceptance = (ord: OrderRecord): boolean => {
    return !ord.factoryDivision && 
           ord.factoryAcceptanceStatus !== 'FULL_ACCEPTED' && 
           (ord.factoryStage === 'order_confirmed' || ord.factoryStage === 'new_order' || !ord.factoryStage);
  };

  const loadAllAssignedCustomersForEdit = async () => {
    if (!salesRepUser?.id) return;
    const collected = new Map<string, Customer>();
    let cursor: string | null = null;
    for (let pageNumber = 0; pageNumber < 30; pageNumber += 1) {
      const params = new URLSearchParams({ salesRepId: salesRepUser.id, limit: '100' });
      if (cursor) params.set('cursor', cursor);
      const response = await fetch(`/api/customers?${params.toString()}`);
      if (!response.ok) throw new Error('Could not load the full assigned customer list.');
      const payload = await response.json();
      const page: Customer[] = Array.isArray(payload) ? payload : payload.records || [];
      page.forEach(customer => collected.set(String(customer.id), customer));
      cursor = typeof payload.nextCursor === 'string' ? payload.nextCursor : null;
      if (!payload.hasMore || !cursor) break;
    }
    setEditCustomerOptions(Array.from(collected.values()));
  };

  const handleStartEditOrder = (ord: OrderRecord) => {
    if (isOrderCancelled(ord)) return;
    if (!isPendingFactoryAcceptance(ord) && !salesRepUser?.canEditOrders) {
      alert("You do not have permission to edit orders at this stage. Please contact Admin to grant 'Can Edit Orders' permission.");
      return;
    }
    const lockedStages = ['packing', 'packed', 'parcel_packed', 'dispatch', 'dispatched', 'completed'];
    const isAdminEditor = String((salesRepUser as any)?.role || '').toUpperCase() === 'ADMIN' ||
      (salesRepUser as any)?.isAdmin === true;
    if (!isAdminEditor && (lockedStages.includes(String(ord.factoryStage || '').toLowerCase()) ||
        ['dispatched', 'completed'].includes(String(ord.orderStatus || '').toLowerCase()))) {
      alert("Order is locked after packing or dispatch. Use the existing modification request workflow.");
      return;
    }
    setEditingOrder(ord);
    setEditCustomerOptions(customers);
    void loadAllAssignedCustomersForEdit().catch(error => { console.warn('Unable to load all assigned customers for order edit:', error); });
    const matchedCustomer = customers.find(customer => customer.id === ord.customerId)
      || customers.find(customer => String(customer.shopName || '').toLowerCase() === String(ord.customerShopName || ord.shopName || '').toLowerCase());
    setEditCustomerId(matchedCustomer?.id || '__current__');
    const orderItems = JSON.parse(JSON.stringify(ord.items || [])).map((item: any) => ({
      ...item,
      unit: normalizeShortUnit(item.unit),
      taxPercentage: parseItemTaxPercentage(item.taxPercentage ?? item.gstRate ?? item.taxPercent) ?? getDefaultItemTaxPercentage(item.productName || item.modelNumber || item.description || item.itemName)
    }));
    setShowPriceFields(orderItems.some((item: any) => item.quotedPrice !== undefined && item.quotedPrice !== null && item.quotedPrice !== ''));
    setEditOrderItems(orderItems);
    setEditOrderInstructions(getCleanOrderInstructions(ord) || '');
    setNeedChangeInPi(false);
    setGeneratePiHere(false);
    setOrderEditError('');
  };

  const handleSaveOrderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    setOrderEditError('');
    const activeRows = editOrderItems.filter(item => !item.isRejected && item.status !== 'rejected' && !item.rejected);
    if (activeRows.length === 0) {
      setOrderEditError('At least one active non-rejected item is required in the order.');
      return;
    }
    const invalidQtyRow = editOrderItems.findIndex(
      item => !item.isRejected && item.status !== 'rejected' && !item.rejected && !(parseInt(String(item.quantity ?? ''), 10) >= 1)
    );
    if (invalidQtyRow !== -1) {
      setOrderEditError(`Please enter a valid whole-number quantity (at least 1) for Item #${invalidQtyRow + 1}.`);
      return;
    }
    const sanitizedItems = editOrderItems.map(item => {
      const parsedQty = parseInt(String(item.quantity ?? ''), 10);
      return { ...item, quantity: Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1, unit: normalizeShortUnit(item.unit) };
    });
    const orderToSave = editingOrder;
    const isRunningEdit = !isPendingFactoryAcceptance(orderToSave);
    const endpoint = isRunningEdit ? `/api/admin/orders/${orderToSave.id}/modify-items` : `/api/orders/${orderToSave.id}/edit-pre-factory`;
    const payload = isRunningEdit ? {
      version: Number((orderToSave as any).version) || 1,
      items: sanitizedItems,
      customerId: editCustomerId === '__current__' ? undefined : editCustomerId,
      updatedBy: salesRepUser?.name || 'Sales Rep',
      isSalesRep: true,
      needChangeInPi: needChangeInPi || generatePiHere,
      generatePiHere
    } : {
      version: Number((orderToSave as any).version) || 1,
      items: sanitizedItems,
      customerId: editCustomerId === '__current__' ? undefined : editCustomerId,
      factoryInstructions: editOrderInstructions.trim() || undefined,
      shareInstructions: editOrderInstructions.trim() || undefined,
      notes: editOrderInstructions.trim() || undefined,
      updatedBy: salesRepUser?.name || 'Sales Rep',
      needChangeInPi: needChangeInPi || generatePiHere,
      generatePiHere
    };
    setIsSavingOrderEdit(true);
    setEditingOrder(null);
    reportBackgroundAction({ kind: 'info', title: 'Saving order update', message: 'The update is being saved in the background. You can continue working; a result message will appear when it finishes.' });
    void (async () => {
      try {
        const res = await fetchOrderWrite(endpoint, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
          const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || (res.status === 409 ? 'Order changed elsewhere. Refresh and reopen it before saving.' : 'Failed to update order.'));
        if (data.order?.version !== undefined) setOrders(prev => prev.map(o => o.id === orderToSave.id ? { ...o, version: Number(data.order.version) || 1 } : o));
        reportBackgroundAction({ kind: 'success', title: 'Order updated', message: `Order #${orderToSave.masterOrderId || orderToSave.id} was saved successfully.` });
        if (generatePiHere) {
          setPiFlowTarget({
            kind: 'order',
            id: String(orderToSave.id),
            referenceId: String(orderToSave.masterOrderId || orderToSave.id),
            party: orderToSave.customerShopName || orderToSave.customerName || '',
            mobile: orderToSave.customerMobile,
            customerCity: orderToSave.customerCity || orderToSave.city || '',
            items: sanitizedItems
          });
        }
        loadRepData(false);
      } catch (err: any) {
        reportBackgroundAction({ kind: 'error', title: 'Order update failed', message: err.message || 'The order could not be saved. Reopen the order and retry.' });
      } finally {
        setIsSavingOrderEdit(false);
      }
    })();
  };

  const handleSaveItemEdit = async (inq: EnquiryRecord, idx: number, currentItems: any[]) => {
    const key = `${inq.id}-${idx}`;
    setSavingItemKey(key);
    const updated = [...currentItems];
    const cleanFullStr = editItemFullString.trim();
    const supplyType = normalizeSupplyType(editInquirySupplyType);
    const standardSupply = tryNormalizeSupplyType(supplyType, false);
    const parsed = parseUniversalItemLine(standardSupply ? `${standardSupply} · ${cleanFullStr}` : cleanFullStr);
    const isCustom = parsed ? Boolean(parsed.isCustom) : Boolean(updated[idx].isCustom);
    const cleanModel = parsed?.modelNumber || (isCustom ? 'Custom' : (updated[idx].modelNumber || ''));
    const cleanDesc = parsed?.customName || cleanFullStr;

    updated[idx] = {
      ...updated[idx],
      isCustom,
      supplyType,
      itemType: supplyType,
      modelNumber: cleanModel,
      wattage: parsed?.wattage || updated[idx].wattage,
      shape: parsed?.shape || updated[idx].shape,
      bodyColor: parsed?.bodyColor || updated[idx].bodyColor,
      reflectorColor: parsed?.reflectorColor || updated[idx].reflectorColor,
      cct: parsed?.cct || updated[idx].cct,
      driverType: parsed?.driverType || updated[idx].driverType,
      productName: isCustom ? cleanDesc : (updated[idx].productName || cleanModel),
      variant: cleanFullStr,
      description: cleanDesc,
      taxPercentage: editInquiryTax ?? undefined,
      quantity: Math.max(1, parseInt(editItemQuantity, 10) || 1),
      unit: normalizeShortUnit(editItemUnit.trim() || updated[idx].unit)
    };

    try {
      const res = await fetch(`/api/crm/enquiries/${inq.id}/items`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: updated,
          needChangeInPi: needChangeInquiryPi || generateInquiryPiHere,
          generatePiHere: generateInquiryPiHere,
          updatedBy: salesRepUser?.name || 'Sales Representative'
        })
      });
      if (res.ok) {
        const data = await res.json();
        setInquiries(prev => prev.map(e => e.id === inq.id ? { ...e, inquiryItems: updated, quantity: data.enquiry?.quantity ?? e.quantity, inquiryPiRequired: data.enquiry?.inquiryPiRequired, inquiryPiStatus: data.enquiry?.inquiryPiStatus } : e));
        if (generateInquiryPiHere) {
          setPiFlowTarget({
            kind: 'inquiry',
            id: String(inq.id),
            referenceId: String(inq.id),
            party: inq.customerShopName || inq.customerName || '',
            mobile: inq.customerMobile || inq.customerPhone,
            customerCity: inq.city || '',
            items: updated
          });
        }
        setNeedChangeInquiryPi(false);
        setGenerateInquiryPiHere(false);
        setEditingItemKey(null);
      }
    } catch (e) {
      console.error('Failed to save item edit:', e);
    } finally {
      setSavingItemKey(null);
    }
  };

  const handleToggleItemReject = async (inq: EnquiryRecord, idx: number, currentItems: any[]) => {
    const enquiryId = String(inq.id);
    const latestItems = inquiryItemDraftsRef.current.get(enquiryId);
    const items = latestItems?.length ? latestItems : currentItems;
    const currentItem = items[idx];
    if (!currentItem) return;

    const key = `${enquiryId}-${idx}`;
    const isCurrentlyRejected = Boolean(currentItem.isRejected || currentItem.rejected || currentItem.status === 'rejected');
    const updated = items.map((item, row) => row === idx
      ? { ...item, isRejected: !isCurrentlyRejected, rejected: !isCurrentlyRejected, status: isCurrentlyRejected ? 'active' : 'rejected' }
      : item);
    const activeQuantity = updated
      .filter(item => !item.isRejected && !item.rejected && item.status !== 'rejected')
      .reduce((total, item) => total + Math.max(0, Number(item.quantity) || 0), 0);

    // Reflect the rejection immediately. Keep the latest full item list in a ref
    // so quick clicks on different rows cannot build overlapping stale payloads.
    inquiryItemDraftsRef.current.set(enquiryId, updated);
    setInquiries(previous => previous.map(entry => entry.id === inq.id
      ? { ...entry, inquiryItems: updated, quantity: activeQuantity }
      : entry));
    setSavingItemKey(key);

    const previousWrite = inquiryItemWriteQueuesRef.current.get(enquiryId) || Promise.resolve();
    const currentWrite = previousWrite.catch(() => undefined).then(async () => {
      const response = await fetch(`/api/crm/enquiries/${encodeURIComponent(enquiryId)}/items`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: updated })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success === false) {
        throw new Error(data.message || data.error || 'Failed to save the inquiry line status.');
      }
    });
    inquiryItemWriteQueuesRef.current.set(enquiryId, currentWrite);

    try {
      await currentWrite;
    } catch (error: any) {
      console.error('Failed to persist inquiry item rejection:', error);
      reportBackgroundAction({
        kind: 'error',
        title: 'Inquiry line update failed',
        message: error?.message || 'The rejection could not be confirmed by the server. Refresh the inquiry and retry.'
      });
      if (inquiryItemWriteQueuesRef.current.get(enquiryId) === currentWrite) {
        inquiryItemDraftsRef.current.delete(enquiryId);
        loadRepData(false);
      }
    } finally {
      if (inquiryItemWriteQueuesRef.current.get(enquiryId) === currentWrite) {
        inquiryItemWriteQueuesRef.current.delete(enquiryId);
      }
      setSavingItemKey(current => current === key ? null : current);
    }
  };

  // Add Item Row Modal State
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [targetInquiryForNewItem, setTargetInquiryForNewItem] = useState<EnquiryRecord | null>(null);
  const [newItemSupplyType, setNewItemSupplyType] = useState<SupplyType>('Housing');
  const [newItemModel, setNewItemModel] = useState('');
  const [newItemVariant, setNewItemVariant] = useState('');
  const [newItemQuantity, setNewItemQuantity] = useState<string>('');
  const [newItemUnit, setNewItemUnit] = useState<string>('Pcs');
  const [isAddingItem, setIsAddingItem] = useState(false);

  // Add / Edit Order Delivery Instructions State
  const [editingInstructionInqId, setEditingInstructionInqId] = useState<string | null>(null);
  const [instructionDraft, setInstructionDraft] = useState('');
  const [isSavingInstruction, setIsSavingInstruction] = useState(false);

  // Estimate PI Matrix & Copy Toast State
  const [viewingPiOrder, setViewingPiOrder] = useState<OrderRecord | null>(null);
  const [viewingPiInquiry, setViewingPiInquiry] = useState<EnquiryRecord | null>(null);
  const [copyToast, setCopyToast] = useState<string>('');

  const handleAddNewItemToInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedNewQty = parseInt(newItemQuantity, 10);
    if (!targetInquiryForNewItem || !newItemModel.trim() || !(parsedNewQty >= 1)) return;

    setIsAddingItem(true);
    const addedItem = {
      id: `item-${Date.now()}`,
      supplyType: newItemSupplyType,
      itemType: newItemSupplyType,
      modelNumber: newItemModel.trim(),
      productName: newItemModel.trim(),
      variant: `${newItemSupplyType} · ${newItemModel.trim()}${newItemVariant.trim() ? ` · ${newItemVariant.trim()}` : ''}`,
      quantity: parsedNewQty,
      unit: normalizeShortUnit(newItemUnit),
      status: 'active'
    };

    try {
      const res = await fetch(`/api/crm/enquiries/${targetInquiryForNewItem.id}/items`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newItem: addedItem })
      });
      if (res.ok) {
        const data = await res.json();
        setInquiries(prev => prev.map(e => e.id === targetInquiryForNewItem.id ? { 
          ...e, 
          inquiryItems: data.enquiry?.inquiryItems || [...(e.inquiryItems || []), addedItem], 
          quantity: data.enquiry?.quantity ?? ((Number(e.quantity) || 0) + addedItem.quantity)
        } : e));
        setIsAddItemModalOpen(false);
        setNewItemModel('');
        setNewItemVariant('');
        setNewItemQuantity('');
        setNewItemUnit('Pcs');
        setNewItemSupplyType('Housing');
      }
    } catch (e) {
      console.error('Failed to add item to inquiry:', e);
    } finally {
      setIsAddingItem(false);
    }
  };

  const handleSaveInstruction = async (inq: EnquiryRecord) => {
    setIsSavingInstruction(true);
    try {
      const res = await fetch(`/api/crm/enquiries/${inq.id}/items`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          orderInstructions: instructionDraft.trim() || undefined,
          shareInstructions: instructionDraft.trim() || undefined
        })
      });
      if (res.ok) {
        setInquiries(prev => prev.map(e => e.id === inq.id ? {
          ...e,
          orderInstructions: instructionDraft.trim() || undefined,
          shareInstructions: instructionDraft.trim() || undefined
        } : e));
        setEditingInstructionInqId(null);
      }
    } catch (e) {
      console.error('Failed to save instructions:', e);
    } finally {
      setIsSavingInstruction(false);
    }
  };

  const handleCopyPiPhotoAndOpenWhatsApp = async (inq: EnquiryRecord, photoUrl: string) => {
    try {
      const response = await fetch(photoUrl);
      if (!response.ok) throw new Error('Could not load the PI image.');
      const blob = await response.blob();
      const extension = blob.type.includes('png') ? 'png' : 'jpg';
      const file = new File([blob], `PI-${inq.id || 'inquiry'}.${extension}`, { type: blob.type || 'image/jpeg' });
      const shared = await shareContent({ files: [file] });
      setCopyToast(shared ? 'PI photo shared through the app chooser.' : 'Choose Share to send the PI photo.');
    } catch (error) {
      console.warn('Could not share PI photo:', error);
      setCopyToast('Could not prepare the PI photo for sharing.');
    }
    window.setTimeout(() => setCopyToast(''), 4500);
  };

  // PI Rejection Modal State
  const [rejectingPiOrder, setRejectingPiOrder] = useState<OrderRecord | null>(null);
  const [approvingPiOrder, setApprovingPiOrder] = useState<OrderRecord | null>(null);
  const [shareApprovedPiWithCustomer, setShareApprovedPiWithCustomer] = useState(false);
  const [piApprovalSubmitting, setPiApprovalSubmitting] = useState(false);
  const piApprovalInFlightRef = useRef<Set<string>>(new Set());
  const [piRejectReasonSelect, setPiRejectReasonSelect] = useState('Price Mismatch / Incorrect Rates');
  const [piRejectCustomNotes, setPiRejectCustomNotes] = useState('');
  const [piRejectSubmitting, setPiRejectSubmitting] = useState(false);
  const [piRejectError, setPiRejectError] = useState('');

  // Inquiry PI Rejection State
  const [rejectingInquiryForPi, setRejectingInquiryForPi] = useState<EnquiryRecord | null>(null);
  const [inquiryPiRejectReasonSelect, setInquiryPiRejectReasonSelect] = useState('Price Mismatch / Incorrect Rates');
  const [inquiryPiRejectCustomNotes, setInquiryPiRejectCustomNotes] = useState('');
  const [inquiryPiRejectSubmitting, setInquiryPiRejectSubmitting] = useState(false);
  const [inquiryPiRejectError, setInquiryPiRejectError] = useState('');

  // Customer Edit & Status Toggle State
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [togglingCustomerId, setTogglingCustomerId] = useState<string | null>(null);

  // Real-time Notification State
  const [realtimeAlert, setRealtimeAlert] = useState<{
    id: string;
    type: 'inquiry' | 'order';
    title: string;
    subtitle: string;
    item?: any;
  } | null>(null);

  const prevInquiryCountRef = useRef<number | null>(null);
  const prevOrderCountRef = useRef<number | null>(null);
  const hasInitializedRef = useRef<boolean>(false);
  const [makePiChoices, setMakePiChoices] = useState<Record<string, boolean>>({});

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

  // Play pleasant synth chime via Web Audio API
  const playNotificationSound = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch {
      // Audio playback might be silenced by browser policy
    }
  };

  useEffect(() => {
    if (salesRepUser) {
      loadRepData(true);
    }
  }, [salesRepUser]);

  useEffect(() => {
    const handleOrderNavigation = (event: Event) => {
      const orderId = (event as CustomEvent<{ orderId?: string }>).detail?.orderId;
      if (!orderId || !orders.some(order => order.id === orderId || order.masterOrderId === orderId)) return;
      setActiveTab('orders');

      setOrderStatusFilter('cancelled');
      window.setTimeout(() => {
        const order = orders.find(item => item.id === orderId || item.masterOrderId === orderId);
        const element = order && document.getElementById(`order-card-${order.id}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          element.classList.add('ring-4', 'ring-amber-400');
          window.setTimeout(() => element.classList.remove('ring-4', 'ring-amber-400'), 4000);
        }
      }, 350);
    };
    window.addEventListener('hoc-navigate-order', handleOrderNavigation);
    return () => window.removeEventListener('hoc-navigate-order', handleOrderNavigation);
  }, [orders]);

  // Keep the full-page PI approval gate current for Sales Rep and Sales Head.
  useEffect(() => {
    if (!salesRepUser) { setPiApprovalBlockerOrders([]); return; }
    void refreshPiApprovalBlockers();
    const stopRefresh = onAppDataRefresh(() => { void refreshPiApprovalBlockers(); }, ['orders', 'notifications']);
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') void refreshPiApprovalBlockers();
    }, 30000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshPiApprovalBlockers();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      stopRefresh();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [salesRepUser?.id, isSalesHead]);

  // Real-time polling check every 15 seconds
  useEffect(() => {
    if (!salesRepUser) return;
    const stopRefreshListener = onAppDataRefresh(() => { void loadRepData(false); }, ['orders', 'crm', 'notifications']);
    const stopBackgroundRefresh = registerBackgroundRefresh(() => loadRepData(false), 30000);
    return () => {
      stopRefreshListener();
      stopBackgroundRefresh();
    };
  }, [salesRepUser]);

  const loadRepData = async (isInitial = false) => {
    if (!salesRepUser) return;
    const month = orderMonthRef.current;
    const request = ++orderRequestSequence.current;
    if (isInitial) setLoading(true);
    try {
      const safeJson = async (res: Response) => {
        if (!res.ok) return null;
        const ct = res.headers.get('content-type');
        if (ct && ct.includes('application/json')) {
          try { return await res.json(); } catch { return null; }
        }
        return null;
      };

      const [custRes, inqRes, ordRes] = await Promise.all([
        fetch(`/api/customers?salesRepId=${encodeURIComponent(salesRepUser.id)}&limit=50${searchQuery.trim() ? `&q=${encodeURIComponent(searchQuery.trim())}` : ''}`).catch(() => null),
        fetch(`/api/crm/enquiries?salesRepId=${encodeURIComponent(salesRepUser.id)}&limit=50${searchQuery.trim() ? `&q=${encodeURIComponent(searchQuery.trim())}` : ''}`).catch(() => null),
        fetchOrderWrite(`/api/orders?salesRepId=${encodeURIComponent(salesRepUser.id)}&window=initial&limit=20&pendingFirst=1&orderMonth=${month}`).catch(() => null)
      ]);

      if (custRes) {
        const d = await safeJson(custRes);
        if (d) { const page = Array.isArray(d) ? d : d.records || []; setCustomers(page); setCustomerCursor(d.nextCursor || null); setHasMoreCustomers(Boolean(d.hasMore)); setCustomerTotalCount(Number(d.totalMatches ?? page.length)); }
      }

      if (inqRes) {
        const inquiryPayload = await safeJson(inqRes);
        const inqData: EnquiryRecord[] = Array.isArray(inquiryPayload) ? inquiryPayload : inquiryPayload?.records || [];
        setInquiryCursor(inquiryPayload?.nextCursor || null);
        setHasMoreInquiries(Boolean(inquiryPayload?.hasMore));
        if (inqData) {
          // Detect new incoming inquiries
          if (!searchQuery.trim() && hasInitializedRef.current && prevInquiryCountRef.current !== null && inqData.length > prevInquiryCountRef.current) {
            const newest = inqData[0];
            playNotificationSound();
            setRealtimeAlert({
              id: newest.id,
              type: 'inquiry',
              title: '🔔 New Trade Inquiry Received!',
              subtitle: `${newest.customerShopName || newest.shopName || newest.customerName} - ${newest.productModel || newest.modelNumber || 'Product'}`,
              item: newest
            });
          }
          if (!searchQuery.trim()) prevInquiryCountRef.current = inqData.length;
          setInquiries(inqData);
        }
      }

      if (ordRes) {
        const orderPayload = await safeJson(ordRes);
        if (month !== orderMonthRef.current || request !== orderRequestSequence.current || !orderPayload) return;
        const ordData: OrderRecord[] = Array.isArray(orderPayload) ? orderPayload : orderPayload?.orders || [];
        setHasOlderOrders(Boolean(orderPayload?.hasMore));
        setOlderOrdersCursor(orderPayload?.nextCursor || null);
        setTotalOrderCount(Number(orderPayload?.totalMatches ?? ordData.length));
        if (orderPayload?.factoryOrderCounts) setFactoryOrderCounts(orderPayload.factoryOrderCounts);
        if (ordData) {
          // Detect new incoming orders
          if (hasInitializedRef.current && prevOrderCountRef.current !== null && ordData.length > prevOrderCountRef.current) {
            const newestOrd = ordData[0];
            playNotificationSound();
            setRealtimeAlert({
              id: newestOrd.id,
              type: 'order',
              title: '📦 New Order Received!',
              subtitle: formatOrderReceivedSubtitle(newestOrd),
              item: newestOrd
            });
          }
          prevOrderCountRef.current = ordData.length;
          setOrders(ordData);
        }
      }

      hasInitializedRef.current = true;
    } catch (e) {
      console.error('Error fetching rep data:', e);
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    if (salesRepUser && hasInitializedRef.current) void loadRepData(false);
  }, [orderMonth]);

  const loadOlderOrders = async (): Promise<boolean | null> => {
    if (!hasOlderOrders) return false;
    if (loadingOlderOrders || !salesRepUser?.id) return null;
    setLoadingOlderOrders(true);
    const request = orderRequestSequence.current;
    try {
      const params = new URLSearchParams({ salesRepId: salesRepUser.id, window: 'older', limit: '20', pendingFirst: '1', orderMonth });
      if (olderOrdersCursor) params.set('cursor', olderOrdersCursor);
      const res = await fetchOrderWrite(`/api/orders?${params.toString()}`);
      if (!res.ok) return res.status >= 500 ? null : false;
      const payload = await res.json();
      if (orderMonth !== orderMonthRef.current || request !== orderRequestSequence.current) return null;
      const page: OrderRecord[] = Array.isArray(payload) ? payload : payload.orders || [];
      setOrders(current => {
        const ids = new Set(current.map(order => order.id));
        return [...current, ...page.filter(order => !ids.has(order.id))];
      });
      const hasMore = Boolean(payload.hasMore);
      setHasOlderOrders(hasMore);
      setOlderOrdersCursor(payload.nextCursor || null);
      setTotalOrderCount(Number(payload.totalMatches ?? totalOrderCount));
      if (payload.factoryOrderCounts) setFactoryOrderCounts(payload.factoryOrderCounts);
      return hasMore;
    } catch (error) {
      console.warn('Unable to load older sales order history:', error);
      return null;
    } finally {
      setLoadingOlderOrders(false);
    }
  };

  const loadOlderCustomers = async (): Promise<boolean | null> => {
    if (!salesRepUser?.id || !hasMoreCustomers || !customerCursor) return false;
    if (loadingMoreCustomers) return null;
    setLoadingMoreCustomers(true);
    try {
      const params = new URLSearchParams({ salesRepId: salesRepUser.id, limit: '50', cursor: customerCursor });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const response = await fetch(`/api/customers?${params.toString()}`);
      if (!response.ok) return response.status >= 500 ? null : false;
      const data = await response.json();
      const page: Customer[] = Array.isArray(data) ? data : data.records || [];
      setCustomers(current => [...current, ...page.filter(item => !current.some(existing => existing.id === item.id))]);
      setCustomerCursor(data.nextCursor || null);
      const more = Boolean(data.hasMore); setHasMoreCustomers(more); setCustomerTotalCount(Number(data.totalMatches ?? customerTotalCount)); return more;
    } catch { return null; } finally { setLoadingMoreCustomers(false); }
  };

  const loadOlderInquiries = async (): Promise<boolean | null> => {
    if (!salesRepUser?.id || !hasMoreInquiries || !inquiryCursor) return false;
    if (loadingMoreInquiries) return null;
    setLoadingMoreInquiries(true);
    try {
      const params = new URLSearchParams({ salesRepId: salesRepUser.id, limit: '50', cursor: inquiryCursor });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const response = await fetch(`/api/crm/enquiries?${params.toString()}`);
      if (!response.ok) return response.status >= 500 ? null : false;
      const data = await response.json();
      const page: EnquiryRecord[] = data.records || [];
      setInquiries(current => [...current, ...page.filter(item => !current.some(existing => existing.id === item.id))]);
      setInquiryCursor(data.nextCursor || null);
      const more = Boolean(data.hasMore); setHasMoreInquiries(more); return more;
    } catch { return null; } finally { setLoadingMoreInquiries(false); }
  };


  useEffect(() => {
    if (!salesRepUser) return;
    const timer = window.setTimeout(() => { void loadRepData(false); }, searchQuery.trim() ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [searchQuery, salesRepUser?.id]);

  const updateInquiryStatus = async (
    inquiryId: string, 
    status: EnquiryStatus,
    rejectionReason?: string,
    rejectionNotes?: string
  ) => {
    // If inquiry requires Estimate PI and PI is not yet verified/accepted, lock all ahead stages
    const targetInq = inquiries.find(i => i.id === inquiryId);
    if (isInquiryPiAwaitingApproval(targetInq)) {
      if (status !== 'pending' && status !== 'contacted') {
        alert('Please approve the Proforma Invoice and share the price with the customer. After approval, Share Price to Customer and all next stages will unlock.');
        return;
      }
    }

    try {
      const res = await fetch(`/api/crm/enquiries/${inquiryId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          status, 
          rejectionReason, 
          rejectionNotes 
        })
      });
      if (res.ok) {
        setInquiries(prev => prev.map(inq => 
          inq.id === inquiryId 
            ? { 
                ...inq, 
                status, 
                rejectionReason: status === 'rejected' ? rejectionReason : undefined,
                rejectionNotes: status === 'rejected' ? rejectionNotes : undefined
              } 
            : inq
        ));
        const previousStage = String(targetInq?.status || 'pending').toLowerCase();
        const nextStage = String(status || 'pending').toLowerCase();
        if (previousStage !== nextStage) {
          setInquiryStageCounts(current => ({
            ...current,
            [previousStage]: Math.max(0, (current[previousStage] || 0) - 1),
            [nextStage]: (current[nextStage] || 0) + 1
          }));
        }
      } else {
        const d = await res.json();
        alert(d.error || 'Failed to update status');
      }
    } catch {
      alert('Network error updating status');
    }
  };

  const handleOpenRejectModal = (inq: EnquiryRecord) => {
    setRejectingInquiry(inq);
    setSelectedRejectReason(inq.rejectionReason || REJECTION_REASONS[0]);
    setRejectNotes(inq.rejectionNotes || '');
  };

  const handleConfirmRejection = async () => {
    if (!rejectingInquiry) return;
    setIsSubmittingReject(true);
    await updateInquiryStatus(rejectingInquiry.id, 'rejected', selectedRejectReason, rejectNotes);
    setIsSubmittingReject(false);
    setRejectingInquiry(null);
  };

  const getNextStage = (currStatus: EnquiryStatus): EnquiryStatus | null => {
    switch (currStatus) {
      case 'pending': return 'contacted';
      case 'contacted': return 'pricing_shared';
      case 'pricing_shared': return 'followup_1';
      case 'followup_1': return 'followup_2';
      case 'followup_2': return 'followup_3';
      case 'followup_3': return 'converted';
      default: return null;
    }
  };

  const getNextStageLabel = (currStatus: EnquiryStatus): string => {
    switch (currStatus) {
      case 'pending': return '→ Contacted';
      case 'contacted': return '→ Share Pricing';
      case 'pricing_shared': return '→ Follow-up 1';
      case 'followup_1': return '→ Follow-up 2';
      case 'followup_2': return '→ Follow-up 3';
      case 'followup_3': return '✓ Mark Converted';
      default: return 'Next Stage';
    }
  };

  const updateOrderStatus = async (orderId: string, orderStatus: 'pending' | 'confirmed' | 'dispatched' | 'completed') => {
    try {
      const currentOrder = orders.find(o => o.id === orderId);
      const payload = { orderStatus, version: Number((currentOrder as any)?.version) || 1 };
      const res = await fetchOrderWrite(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({} as any));
      if (res.status === 409) {
        alert(data.error || 'Order changed elsewhere. Refresh the order before trying again.');
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Failed to update order status');
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, orderStatus, version: Number(data.order?.version) || (Number((currentOrder as any)?.version) || 1) + 1 } : o));
    } catch {
      alert('Failed to update order status');
    }
  };

  const handleWonDecision = async (orderId: string, makePi: boolean) => {
    const currentOrder = orders.find(order => order.id === orderId);
    try {
      const res = await fetchOrderWrite(`/api/orders/${orderId}/won-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          makePi,
          version: Number(currentOrder?.version) || 1,
          userRole: 'SALES_REPRESENTATIVE',
          userName: salesRepUser?.name
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOrders(prev => prev.map(o => o.id === orderId ? data.order : o));
      } else {
        alert(data.error || 'Failed to update WON decision');
      }
    } catch {
      alert('Network error recording WON decision');
    }
  };

  const handleVerifyPi = async (orderId: string, visibleToCustomer: boolean) => {
    const currentOrder = orders.find(order => order.id === orderId) || piApprovalBlockerOrders.find(order => order.id === orderId);
    if (piApprovalInFlightRef.current.has(orderId)) return;
    piApprovalInFlightRef.current.add(orderId);
    setPiApprovalSubmitting(true);

    try {
      const authToken = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_rep_token') || '';
      const res = await fetchOrderWrite(`/api/orders/${orderId}/pi-decision`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}`, 'x-auth-token': authToken } : {})
        },
        body: JSON.stringify({
          decision: 'APPROVE',
          version: Number(currentOrder?.version) || 1,
          visibleToCustomer,
          actorName: salesRepUser?.name || 'Sales Representative'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setApprovingPiOrder(null);
        setShareApprovedPiWithCustomer(false);
        const approvedOrder = data.order || currentOrder;
        startTransition(() => {
          setOrders(prev => prev.some(o => o.id === orderId)
            ? prev.map(o => o.id === orderId ? approvedOrder! : o)
            : [...prev, approvedOrder!]);
        });
        setPiApprovalBlockerOrders(prev => prev.filter(order => order.id !== orderId));
        if (approvedOrder) setPiBlockerCompletionOrder(approvedOrder);
        setCopyToast('PI approved successfully.');
        window.setTimeout(() => setCopyToast(''), 3500);
      } else {
        alert(data.error || 'Failed to approve PI');
      }
    } catch {
      alert('Network error approving PI');
    } finally {
      piApprovalInFlightRef.current.delete(orderId);
      setPiApprovalSubmitting(false);
    }
  };

  const handleRejectPi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingPiOrder) return;
    const finalReason = piRejectCustomNotes.trim()
      ? `${piRejectReasonSelect}: ${piRejectCustomNotes.trim()}`
      : piRejectReasonSelect;

    setPiRejectSubmitting(true);
    setPiRejectError('');
    try {
      const res = await fetchOrderWrite(`/api/orders/${rejectingPiOrder.id}/pi-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'REJECT',
          reason: finalReason,
          version: Number(rejectingPiOrder.version) || 1,
          actorName: salesRepUser?.name || 'Sales Representative'
        })
      });
      const data = await res.json();
      setPiRejectSubmitting(false);
      if (res.ok && data.success) {
        const rejectedOrder = data.order || rejectingPiOrder;
        setOrders(prev => prev.some(o => o.id === rejectingPiOrder.id)
          ? prev.map(o => o.id === rejectingPiOrder.id ? rejectedOrder : o)
          : [...prev, rejectedOrder]);
        setPiApprovalBlockerOrders(prev => prev.map(order => order.id === rejectingPiOrder.id ? rejectedOrder : order));
        setRejectingPiOrder(null);
        setPiRejectCustomNotes('');
        void refreshPiApprovalBlockers();
        alert('PI Rejected and returned to Accounting queue for revision.');
      } else {
        setPiRejectError(data.error || 'Failed to reject PI');
      }
    } catch {
      setPiRejectSubmitting(false);
      setPiRejectError('Network error rejecting PI');
    }
  };

  // Inquiry PI Verification & Acceptance by Sales Rep (Unlocks ahead stages)
  const handleVerifyInquiryPi = async (inq: EnquiryRecord) => {
    try {
      const res = await fetch(`/api/crm/enquiries/${inq.id}/pi-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'ACCEPT',
          repName: salesRepUser?.name || 'Sales Representative'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInquiries(prev => prev.map(i => i.id === inq.id ? { ...i, inquiryPiStatus: 'VERIFIED' } : i));
        alert('Inquiry PI Accepted! All ahead stages (Pricing Shared, Follow-ups, Won) are now unlocked.');
      } else {
        alert(data.error || 'Failed to accept Inquiry PI');
      }
    } catch {
      alert('Network error accepting Inquiry PI');
    }
  };

  // Inquiry PI Rejection by Sales Rep (Returns to Accounting Inquiry PI Pending queue)
  const handleConfirmInquiryPiReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingInquiryForPi) return;
    const finalReason = inquiryPiRejectCustomNotes.trim()
      ? `${inquiryPiRejectReasonSelect}: ${inquiryPiRejectCustomNotes.trim()}`
      : inquiryPiRejectReasonSelect;

    setInquiryPiRejectSubmitting(true);
    setInquiryPiRejectError('');
    try {
      const res = await fetch(`/api/crm/enquiries/${rejectingInquiryForPi.id}/pi-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'REJECT',
          reason: finalReason,
          repName: salesRepUser?.name || 'Sales Representative'
        })
      });
      const data = await res.json();
      setInquiryPiRejectSubmitting(false);
      if (res.ok && data.success) {
        setInquiries(prev => prev.map(i => i.id === rejectingInquiryForPi.id ? { ...i, inquiryPiStatus: 'REJECTED', inquiryPiRejectionReason: finalReason } : i));
        setRejectingInquiryForPi(null);
        setInquiryPiRejectCustomNotes('');
        alert('Inquiry PI Rejected and sent back to Accounting Inquiry PI Pending queue.');
      } else {
        setInquiryPiRejectError(data.error || 'Failed to reject Inquiry PI');
      }
    } catch {
      setInquiryPiRejectSubmitting(false);
      setInquiryPiRejectError('Network error rejecting Inquiry PI');
    }
  };

  const handleOpenFactoryOrderWhatsApp = (order: OrderRecord) => {
    const message = buildFactoryOrderWhatsAppMessage(order);
    void shareContent({ title: `Factory order #${order.id}`, text: message });
  };

  const handleShareApprovedPiWhatsApp = async (order: OrderRecord) => {
    try {
      const res = await fetchOrderWrite(`/api/orders/${order.id}/pi/share-data`);
      const data = await res.json();
      if (res.ok && data.success) {
        const paymentMessage = formatPiSplitShareMessage(data.paymentBreakdown);
        const shareMessage = paymentMessage;
        openDocumentViewer({
          url: data.piFileUrl,
          title: `Approved PI for order #${order.id}`,
          orderNumber: order.masterOrderId || order.id,
          customerName: order.customerShopName || order.customerName,
          customerPhone: data.customerMobile || order.customerMobile,
          documentType: 'PI',
          shareMessage
        });
      } else {
        alert(data.error || 'No approved PI available to share.');
      }
    } catch {
      alert('Network error fetching PI share payload');
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    alert(`${label} copied to clipboard!`);
  };

  const handleOpenEditCustomer = (cust: Customer) => {
    setEditingCustomer(cust);
  };

  const handleToggleCustomerStatus = async (cust: Customer) => {
    const newStatus = cust.status === 'inactive' ? 'active' : 'inactive';
    setTogglingCustomerId(cust.id);
    try {
      const res = await fetch(`/api/customers/${cust.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus,
          editorName: salesRepUser?.name,
          editorRole: 'sales_rep'
        })
      });
      const data = await res.json();
      if (res.ok && data.customer) {
        setCustomers(prev => prev.map(c => c.id === cust.id ? { ...c, status: newStatus } : c));
      } else {
        alert(data.error || 'Failed to update customer status');
      }
    } catch {
      alert('Network error while updating customer status');
    } finally {
      setTogglingCustomerId(null);
    }
  };

  const handleRepChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setRepPassError('');
    setRepPassSuccess('');

    if (!repOldPassword.trim()) {
      setRepPassError('Please enter your current password.');
      return;
    }
    if (repNewPassword.trim().length < 4) {
      setRepPassError('New password must be at least 4 characters long.');
      return;
    }
    if (repNewPassword !== repConfirmPassword) {
      setRepPassError('New password and confirm password do not match.');
      return;
    }

    setRepPassLoading(true);
    try {
      const res = await fetch('/api/auth/sales-rep/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repId: salesRepUser?.id,
          oldPassword: repOldPassword.trim(),
          newPassword: repNewPassword.trim()
        })
      });
      const data = await res.json();
      setRepPassLoading(false);

      if (res.ok) {
        setRepPassSuccess('Password updated successfully! Please remember your new password.');
        setRepOldPassword('');
        setRepNewPassword('');
        setRepConfirmPassword('');
      } else {
        setRepPassError(data.error || 'Failed to update password. Please check your current password.');
      }
    } catch (e) {
      setRepPassLoading(false);
      setRepPassError('Network error while updating password.');
    }
  };

  // Filtered lists for the chosen month filter, sorted default NEWEST FIRST
  const monthInquiries = (selectedMonth === 'ALL' 
    ? inquiries 
    : inquiries.filter(i => isItemInSelectedMonth(i, selectedMonth))
  ).slice().sort(sortByNewestFirst);

  const monthOrders = (selectedMonth === 'ALL' 
    ? orders 
    : orders.filter(o => isItemInSelectedMonth(o, selectedMonth))
  ).slice().sort(sortByNewestFirst);

  const orderStatusDistributionData = useMemo(() => getOrderStatusDistribution(orders), [orders]);

  const dueFilteredOrders = useMemo(() => {
    const matched = filterOrdersByDueDays(orders, dueDaysFilter);
    return dueDaysFilter !== 'ALL' ? sortOrdersByUrgency(matched) : matched;
  }, [orders, dueDaysFilter]);

  const filteredOrders = useMemo(() => {
    const list = dueFilteredOrders.filter(ord => {
      if (classifyFactoryOrderTab(ord) !== 'running' && getYearMonth(ord) !== orderMonth) return false;
      // 1. Specific status/stage filter from pie chart or pills
      if (orderStatusFilter !== 'ALL') {
        const isCancelled = isOrderCancelled(ord);
        if (orderStatusFilter === 'cancelled') {
          if (!isCancelled) return false;
        } else if (orderStatusFilter === 'HOLD') {
          if (!ord.isHold && ord.orderStatus !== 'HOLD' && ord.holdStatus !== 'ON_HOLD') return false;
        } else {
          const statusMatch = ord.orderStatus === orderStatusFilter;
          const stageMatch = ord.factoryStage === orderStatusFilter;
          if (!statusMatch && !stageMatch) return false;
        }
      } else {
        // 2. Three Independent Factory Order Tabs classification
        const tab = classifyFactoryOrderTab(ord);
        if (tab !== factoryOrderSubTab) return false;
      }

      // 3. Search query filter
      if (orderSearchQuery.trim()) {
        const q = orderSearchQuery.toLowerCase().trim();
        const oid = String(ord.id || '').toLowerCase();
        const mid = String(ord.masterOrderId || '').toLowerCase();
        const shop = String(ord.shopName || ord.customerShopName || '').toLowerCase();
        const cname = String(ord.customerName || '').toLowerCase();
        const phone = String(ord.customerMobile || '').toLowerCase();
        const city = String(ord.customerCity || '').toLowerCase();
        const itemMatch = (ord.items || []).some((it: any) => 
          String(it.modelNumber || '').toLowerCase().includes(q) ||
          String(it.productName || '').toLowerCase().includes(q) ||
          String(it.variant || '').toLowerCase().includes(q)
        );
        if (!oid.includes(q) && !mid.includes(q) && !shop.includes(q) && !cname.includes(q) && !phone.includes(q) && !city.includes(q) && !itemMatch) {
          return false;
        }
      }

      return true;
    });

    return sortOrdersUniversally(list, orderSortOption);
  }, [dueFilteredOrders, orderMonth, orderStatusFilter, factoryOrderSubTab, orderSearchQuery, orderSortOption]);

  const filteredBilledValue = useMemo(() => filteredOrders.reduce((sum, order: any) => {
    const invoiceValue = Number(order.invoiceAmount || order.finalInvoiceAmount || order.billedAmount) || 0;
    const splitInvoiceValue = Array.isArray(order.deliveryParts)
      ? order.deliveryParts.reduce((partSum: number, part: any) => partSum + (Number(part.invoiceAmount) || 0), 0)
      : 0;
    return sum + (invoiceValue || splitInvoiceValue);
  }, 0), [filteredOrders]);

  const activeSalesQueueCount = activeTab !== 'orders' ? 0 :
    factoryOrderSubTab === 'running' ? factoryOrderCounts.running :
    factoryOrderSubTab === 'completed' ? factoryOrderCounts.completed :
    factoryOrderCounts.cancelled + factoryOrderCounts.rejected;
  useEnsureQueueRows({
    queueKey: `sales-rep:${activeTab}:${factoryOrderSubTab}:${orderMonth}`,
    expectedCount: activeSalesQueueCount,
    visibleCount: filteredOrders.length,
    hasMore: hasOlderOrders,
    loadingMore: loadingOlderOrders,
    searchActive: orderStatusFilter !== 'ALL' || Boolean(orderSearchQuery.trim()) || dueDaysFilter !== 'ALL',
    loadMore: loadOlderOrders
  });

  if (!salesRepUser) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 text-white">
        <div className="text-center space-y-3">
          <Briefcase className="w-12 h-12 text-amber-500 mx-auto animate-pulse" />
          <p className="text-base font-semibold">Sales Representative authentication required.</p>
          <button
            onClick={() => {
              if (setCurrentView) setCurrentView('auth');
              else window.location.hash = '#auth';
            }}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs"
          >
            Go to Portal Login
          </button>
        </div>
      </div>
    );
  }


  const salesCardNotices = useSyncExternalStore(subscribeSalesCardNotices, getSalesCardNotices, getSalesCardNotices);
  const pendingActionNow = new Date();
  const pendingActionDate = `${pendingActionNow.getFullYear()}-${String(pendingActionNow.getMonth() + 1).padStart(2, '0')}-${String(pendingActionNow.getDate()).padStart(2, '0')}`;
  const pendingActionItems = [
    ...orders.flatMap(order => [...orderPendingActions(order), ...noticesForOrder(salesCardNotices, order)]
      .map(action => ({ kind: 'order' as const, order, action }))),
    ...inquiries.flatMap(inquiry => inquiryPendingActions(inquiry, pendingActionDate)
      .map(action => ({ kind: 'inquiry' as const, inquiry, action })))
  ];

  // Targets
  const inquiryTarget = salesRepUser.monthlyInquiryTarget ?? 50;
  const orderTarget = salesRepUser.monthlyOrderTarget ?? 20;
  const amountTarget = salesRepUser.monthlyAmountTarget ?? 500000;
  const monthOptions = reportMonthOptions(availableDashboardMonths).length ? reportMonthOptions(availableDashboardMonths) : [selectedMonth];
  const crmRepTarget = monthlyCrmAnalytics?.targets?.find((target: any) => String(target.id) === String(salesRepUser.id));
  const callTarget = Number(crmRepTarget?.targets?.calls ?? salesRepUser.monthlyTarget ?? 30);
  const visitTarget = Number(crmRepTarget?.targets?.visits ?? salesRepUser.monthlyVisitTarget ?? 0);
  const callAchieved = Number(crmRepTarget?.achieved?.calls ?? 0);
  const visitAchieved = Number(crmRepTarget?.achieved?.visits ?? 0);

  // Achievements in the chosen month - Strictly counted ONLY when final billing is completed by Accounts
  const inquiryAchieved = monthInquiries.length;
  const monthlyOrderSummary = monthlyOrderSummaries.find(summary => summary.month === selectedMonth);
  const orderAchieved = monthlyOrderSummary?.count ?? monthOrders.length;
  
  const amountAchieved = monthlyOrderSummary?.billedAmount ?? 0;

  // Percentage Progresses
  const inquiryProgress = Math.min(100, Math.round((inquiryAchieved / inquiryTarget) * 100)) || 0;
  const orderProgress = Math.min(100, Math.round((orderAchieved / orderTarget) * 100)) || 0;
  const amountProgress = Math.min(100, Math.round((amountAchieved / amountTarget) * 100)) || 0;
  const callProgress = callTarget > 0 ? Math.min(100, Math.round(callAchieved * 100 / callTarget)) : callAchieved > 0 ? 100 : 0;
  const visitProgress = visitTarget > 0 ? Math.min(100, Math.round(visitAchieved * 100 / visitTarget)) : visitAchieved > 0 ? 100 : 0;

  // Calculate Metrics
  const totalCustomers = customerTotalCount || customers.length;
  const totalInquiries = fullInquiryCount || monthInquiries.length;
  const convertedInquiries = inquiryStageCounts.converted ?? monthInquiries.filter(i => i.status === 'converted').length;
  const contactedInquiries = inquiryStageCounts.contacted ?? monthInquiries.filter(i => i.status === 'contacted').length;
  const pricingSharedInquiries = inquiryStageCounts.pricing_shared ?? monthInquiries.filter(i => i.status === 'pricing_shared').length;
  const followupInquiries = (inquiryStageCounts.followup_1 ?? 0) + (inquiryStageCounts.followup_2 ?? 0) + (inquiryStageCounts.followup_3 ?? 0) || monthInquiries.filter(i => ['followup_1', 'followup_2', 'followup_3'].includes(i.status)).length;
  const rejectedInquiries = inquiryStageCounts.rejected ?? monthInquiries.filter(i => i.status === 'rejected').length;
  const pendingInquiries = allTimeInquiryStageCounts.pending ?? inquiries.filter(i => i.status === 'pending' || !i.status).length;
  const conversionRate = totalInquiries > 0 ? Math.round((convertedInquiries / totalInquiries) * 100) : 0;
  const monthlyTarget = salesRepUser.monthlyTarget ?? 30;
  const targetAchieved = (inquiryStageCounts.converted ?? 0) + (monthlyOrderSummary?.completedCount ?? 0);
  const targetProgress = Math.min(100, Math.round((targetAchieved / monthlyTarget) * 100));

  // Filtered Lists
  const filteredCustomers = sortCustomersAZ(customers.filter(c => 
    String(c.fullName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    String(c.shopName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    String(c.city || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    String(c.mobile || '').includes(searchQuery)
  ));

  const filteredInquiries = inquiries
    .filter(inq => {
      if (searchQuery.trim() && ![inq.id, inq.customerName, inq.customerShopName, inq.companyName, inq.city].some(value => String(value || '').toLowerCase().includes(searchQuery.toLowerCase()))) return false;
      if (inquiryStatusFilter === 'all') return true;
      if (inquiryStatusFilter === 'pending') return inq.status === 'pending' || !inq.status;
      return inq.status === inquiryStatusFilter;
    })
    .slice()
    .sort(sortByNewestFirst);

  const navItems = [
    { id: 'order_search', label: 'Universal Order Search', icon: Search },
    { id: 'overview', label: 'Overview & Target', icon: LayoutDashboard, badge: `${targetProgress}%` },
    { id: 'crm', label: 'Sales CRM Master', icon: Phone, badge: 'New' },
    { id: 'inquiries', label: 'CRM Pipeline', icon: MessageSquare, badge: pendingInquiries > 0 ? `${pendingInquiries} new` : undefined },
    { id: 'orders', label: 'Factory Orders', icon: ShoppingBag, badge: totalOrderCount > 0 ? totalOrderCount : undefined },
    { id: 'company_running_orders', label: 'Company Running Orders', icon: Boxes, badge: 'Stock Planning' },
    { id: 'customers', label: 'Retailers & Passwords', icon: Users, badge: totalCustomers },
    ...(isSalesHead ? [
      { id: 'team', label: 'Sales Team & Overview', icon: Users, badge: undefined as string | undefined },
    ] : []),
    { id: 'notifications', label: 'Notifications', icon: Bell },
  ];

  return (
    <div className="min-h-screen md:h-dvh md:overflow-hidden overflow-x-clip flex flex-col" id="rep-layout" data-theme-scope={isSalesHead ? 'salesHead' : 'salesRep'}>
      {onBackToAdmin && (
        <div className="bg-slate-900 border-b border-amber-500/40 px-4 py-2.5 sm:px-6 flex items-center justify-between text-white sticky top-0 z-50 shadow-md">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-black uppercase bg-amber-500 text-slate-950 tracking-wider">
              Admin View Mode
            </span>
            <span className="text-xs sm:text-sm font-bold text-white">
              Pipeline for: <strong className="text-amber-400 font-extrabold">{salesRepUser.name}</strong> <span className="text-slate-400 font-normal">({salesRepUser.city})</span>
            </span>
          </div>
          <button
            onClick={onBackToAdmin}
            className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 text-xs font-black rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-xs shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sales Rep List</span>
          </button>
        </div>
      )}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row md:overflow-hidden">
      {/* Real-time Alert Toast */}
      {realtimeAlert && (
        <div className="fixed top-4 right-4 z-50 max-w-sm bg-slate-900 border-2 border-amber-400 text-white p-4 rounded-2xl shadow-2xl animate-bounce-once flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-amber-400 text-sm">
              <Bell className="w-4 h-4 animate-spin text-amber-400" />
              <span>{realtimeAlert.title}</span>
            </div>
            <p className="text-xs text-slate-200">{realtimeAlert.subtitle}</p>
            <div className="pt-1 flex gap-2">
              <button
                onClick={() => {
                  if (realtimeAlert.type === 'inquiry') {
                    setActiveTab('inquiries');
                    setInquiryStatusFilter('all');
                  } else {
                    setActiveTab('orders');
                  }
                  setRealtimeAlert(null);
                }}
                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] rounded-lg cursor-pointer"
              >
                View Now
              </button>
              <button
                onClick={() => setRealtimeAlert(null)}
                className="px-2 py-1 bg-slate-800 text-slate-300 text-[11px] rounded-lg hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>
          <button 
            onClick={() => setRealtimeAlert(null)}
            className="text-slate-400 hover:text-white p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Top Header */}
      <div data-theme-navigation data-theme-role-header="true" className="md:hidden bg-slate-950 text-white p-3 flex items-center justify-between border-b border-slate-800 sticky top-0 z-40">
        <div className="flex min-w-0 items-center gap-2">
          <HeaderBrandLogo />
          <span data-theme-foreground="navigation" className="min-w-0 truncate font-bold text-xs text-[var(--theme-navigation-text,#ffffff)]">{isSalesHead ? 'Sales Head CRM' : 'Sales CRM'}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              window.location.hash = '';
              if (setCurrentView) setCurrentView('home');
            }}
            data-vista-live-site-link="true"
            className="px-2.5 py-1 text-xs rounded-lg font-semibold transition-colors cursor-pointer flex items-center gap-1"
          >
            <Globe className="w-3 h-3" />
            <span>Live Site</span>
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="shrink-0 rounded-full transition-colors cursor-pointer"
            aria-label="Toggle Navigation Menu"
            aria-expanded={mobileMenuOpen}
            data-shared-header-menu="true"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5 text-amber-400" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <aside data-theme-navigation className={`
        ${mobileMenuOpen ? 'fixed inset-x-0 top-14 bottom-0 flex' : 'hidden'}
        md:static md:flex w-full md:w-64 max-h-[calc(100dvh-3.5rem)] md:h-full md:max-h-full md:min-h-0 bg-slate-950 text-white flex-col justify-between shrink-0 border-r border-slate-800 z-40 md:z-30 overflow-y-auto overscroll-contain touch-pan-y md:sticky md:top-0
      `}>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 md:p-4 space-y-3.5 md:space-y-4">
          {/* Logo Brand Header */}
          <div className="hidden md:block pb-3 border-b border-slate-800/80">
            <div data-brand-logo-panel style={{ background: "#fff", backgroundColor: "#fff", backgroundImage: "none", color: "#0f172a", opacity: 1, filter: "none", mixBlendMode: "normal" }} className="bg-white p-3 rounded-xl flex items-center justify-between gap-2 shadow-xs min-h-[58px]">
              <div className="flex-1 flex items-center justify-center">
                <DynamicBrandLogo type="hoc" className="h-8.5 sm:h-9 w-auto max-w-[95px] object-contain" />
              </div>
              <div className="h-7 w-px bg-slate-200 shrink-0" />
              <div className="flex-1 flex items-center justify-center">
                <DynamicBrandLogo type="lacto" className="h-10 sm:h-11 w-auto max-w-[125px] object-contain scale-110" showSubtitle={false} />
              </div>
            </div>
            <div className="flex items-center justify-between px-1 mt-2">
              <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">
                {isSalesHead ? 'Sales Head CRM' : 'Sales Rep CRM'}
              </span>
              <span className="text-[10px] text-slate-400">
                {salesRepUser.city}
              </span>
            </div>
          </div>

          {/* Sales Rep User Mini Profile Card */}
          <button
            type="button"
            data-vista-profile-card="true"
            onClick={() => {
              setActiveTab('profile');
              setMobileMenuOpen(false);
            }}
            aria-label={`Open account and password settings for ${salesRepUser.name}`}
            className="w-full text-left bg-slate-900/90 p-3 rounded-xl border border-slate-800 hover:border-amber-500/70 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 flex items-center gap-3 transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-black text-sm shrink-0">
              {salesRepUser.name.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="font-bold text-xs text-white truncate">{salesRepUser.name}</h4>
              <p className="text-[10px] text-amber-400 font-mono font-medium">{salesRepUser.employeeId}</p>
              <p className="text-[10px] text-slate-400 truncate">Ref: +91 {salesRepUser.mobile}</p>
            </div>
          </button>

          {/* Menu Items */}
          <nav className="operational-nav-menu">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    if (item.id === 'notifications') {
                      window.dispatchEvent(new Event('hoc-open-notification-shade'));
                    } else {
                      setActiveTab(item.id as any);
                    }
                    setMobileMenuOpen(false);
                  }}
                  className={`operational-nav-item ${
                    isActive ? 'operational-nav-item-active' : 'operational-nav-item-inactive'
                  }`}
                >
                  <div className="flex items-center gap-3 md:gap-2.5 min-w-0">
                    <Icon className={`operational-nav-icon ${isActive ? 'text-slate-950' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span className={`operational-nav-badge ${
                      isActive ? 'bg-slate-950 text-amber-400' : 'bg-slate-800 text-slate-300'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer Controls */}
        <div data-theme-navigation-footer="true" className="p-3.5 md:p-4 border-t border-slate-800/80 space-y-2 pb-8 md:pb-4 shrink-0 bg-slate-950">
          <button
            data-vista-live-site-link="true"
            onClick={() => {
              window.location.hash = '';
              if (setCurrentView) setCurrentView('home');
              setMobileMenuOpen(false);
            }}
            className="w-full flex min-h-[46px] md:min-h-8 items-center gap-3 md:gap-2 px-3.5 py-2.5 md:px-3 md:py-2 text-sm md:text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 rounded-xl transition-colors cursor-pointer"
          >
            <Globe className="w-5 h-5 md:w-4 md:h-4 text-amber-400 shrink-0" />
            <span>Live Website</span>
          </button>

          <button
            onClick={() => {
              loadRepData(true);
              setMobileMenuOpen(false);
            }}
            data-theme-button="primary" className="w-full flex min-h-[46px] md:min-h-8 items-center justify-between px-3.5 py-2.5 md:px-3 md:py-2 text-sm md:text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 rounded-xl transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 md:gap-2">
              <RefreshCw className={`w-5 h-5 md:w-4 md:h-4 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
              <span>Sync CRM Data</span>
            </div>
            {loading && <span className="text-xs md:text-[10px] text-amber-400">Syncing...</span>}
          </button>

          <button
            onClick={() => {
              logout();
              setMobileMenuOpen(false);
            }}
            data-theme-button="logout" className="w-full flex min-h-[46px] md:min-h-8 items-center gap-3 md:gap-2 px-3.5 py-2.5 md:px-3 md:py-2 text-sm md:text-xs font-bold text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5 md:w-4 md:h-4 text-rose-400" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main id="sales-rep-dashboard-main" data-theme-surface-level="1" className="flex-1 min-w-0 min-h-0 overflow-x-clip px-1.5 pt-3 pb-24 sm:p-6 lg:p-8 max-w-none mx-auto w-full md:h-full md:overflow-y-auto md:overscroll-contain">
        {/* Top Header Bar */}
        {activeTab !== 'company_running_orders' && (
        <div data-theme-surface-level="2" hidden={activeTab === 'crm' || activeTab === 'order_search'} className="mb-4 flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 rounded-2xl border shadow-2xs">
          <h2 className="text-base sm:text-xl font-black text-slate-900 md:pl-[5.5rem] min-w-0 truncate">
              {activeTab === 'overview' && 'Performance & Target Dashboard'}
            {activeTab === 'crm' && 'Sales Activity CRM Master'}
            {activeTab === 'order_search' && 'Universal Order Search'}
            {activeTab === 'inquiries' && 'CRM Pipeline & WhatsApp Inquiries'}
            {activeTab === 'customers' && 'Registered Retailers & Passwords'}
            {activeTab === 'orders' && 'Direct Customer Orders'}
              {activeTab === 'team' && 'Sales Team Targets & Pipeline'}
            {activeTab === 'profile' && 'My Account & Password Settings'}
          </h2>
          {activeTab === 'orders' && (
            <div className="shrink-0">
              <MonthSelect value={orderMonth} options={orderMonthOptions} label="Select customer order month" onChange={month => {
                setHasOlderOrders(false);
                setOlderOrdersCursor(null);
                prevOrderCountRef.current = null;
                setFactoryOrderCounts(counts => ({ ...counts, completed: 0, cancelled: 0, rejected: 0 }));
                setOrderMonth(month);
              }} />
            </div>
          )}
        </div>

        )}

        {shouldShowPendingActionCount(isSalesHead ? 'SALES_HEAD' : 'SALES_REPRESENTATIVE') && pendingActionItems.length > 0 &&
          !['crm', 'order_search', 'company_running_orders'].includes(activeTab) && (
          <section aria-label="Pending Actions" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-amber-950">Pending Action</h3>
              <span className="rounded-full bg-amber-200 px-2.5 py-1 text-xs font-black text-amber-950">{pendingActionItems.length}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {pendingActionItems.slice(0, 8).map((entry, index) => (
                <button key={entry.kind === 'order' ? `order-${entry.order.id}-${entry.action.key}-${index}` : `inquiry-${entry.inquiry.id}-${entry.action.key}-${index}`}
                  type="button"
                  onClick={() => {
                    if (entry.action.key === 'order-pi' && entry.kind === 'order') setViewingPiOrder(entry.order);
                    else if (entry.action.key === 'notification' && entry.kind === 'order') window.dispatchEvent(new CustomEvent('hoc-open-notification-shade', { detail: { noticeId: entry.action.noticeId } }));
                    else if (entry.action.key === 'inquiry-pi' && entry.kind === 'inquiry') setViewingPiInquiry(entry.inquiry);
                    else if (entry.action.key === 'contact' && entry.kind === 'inquiry') void updateInquiryStatus(entry.inquiry.id, 'contacted');
                    else if (entry.action.key === 'followup' && entry.kind === 'inquiry') setReminderInquiry(entry.inquiry);
                  }}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100">
                  {entry.kind === 'order' ? String(entry.order.shopName || entry.order.customerName || entry.order.id) : String(entry.inquiry.customerName || entry.inquiry.shopName || entry.inquiry.id)}
                  <span className="ml-1.5 font-semibold text-amber-700">· {entry.action.label}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* TAB: SALES CRM MASTER */}
        {activeTab === 'crm' && (
          <SalesCrmMasterHub currentUser={salesRepUser} isSalesHead={isSalesHead} />
        )}

        {/* TAB: UNIVERSAL ORDER SEARCH */}
        {activeTab === 'order_search' && (
          <div className="space-y-4">
            <UniversalOrderSearchPage
              setCurrentView={setCurrentView}
              onBack={() => setActiveTab('overview')}
              staffRole={isSalesHead ? 'SALES_HEAD' : 'SALES_REPRESENTATIVE'}
              staffName={salesRepUser.name}
            />
          </div>
        )}

        {/* TAB 0: OVERVIEW & TARGETS */}
        {activeTab === 'overview' && (
          <div className="space-y-4 sm:space-y-6">
            {/* Sales Rep Welcome Banner */}
            <div data-theme-surface-level="2" className="rounded-2xl p-3 sm:p-6 shadow-md border">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <UserAvatar
                    src={salesRepUser.photoUrl || salesRepUser.avatarUrl}
                    name={salesRepUser.name}
                    size="lg"
                    status={salesRepUser.status}
                    className="shrink-0"
                  />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg sm:text-xl font-black text-[var(--theme-heading)]">{salesRepUser.name}</h2>
                      {salesRepUser.employeeId?.trim() && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono">
                        {salesRepUser.employeeId}
                      </span>}
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${salesRepUser.status === 'active' ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-red-600 text-white border-red-700'}`} data-theme-foreground="fixed">
                        {salesRepUser.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">
                      Territory: <strong className="text-[var(--theme-heading)]">{salesRepUser.city}</strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => setIsAddCustomerModalOpen(true)}
                    data-theme-button="success" className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Customer</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('inquiries')}
                    data-theme-button="primary" className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>View Inquiries</span>
                  </button>
                </div>
              </div>
            </div>

            {/* KPI Performance Metrics Grid (Overall Pipeline Stats) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
              <div onClick={() => setActiveTab('customers')} data-theme-surface-level="2" className="group grid min-h-[4.25rem] grid-cols-[minmax(0,1fr)_auto] grid-rows-2 items-center gap-x-2 rounded-2xl border p-2 shadow-2xs transition-all cursor-pointer hover:border-[var(--theme-accent)] sm:block sm:min-h-0 sm:p-3.5">
                <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--theme-heading)] sm:text-[11px]"><Users className="h-3.5 w-3.5 shrink-0 text-[var(--theme-muted)]" />Customers</span>
                <p className="col-start-2 row-span-2 row-start-1 text-2xl font-black text-[var(--theme-heading)] sm:mt-1">{totalCustomers}</p>
                <span className="col-start-1 row-start-2 block text-[11px] leading-tight text-[var(--theme-muted)] sm:text-[10px]">Assigned Retailers →</span>
              </div>

              <div onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('all'); }} data-theme-surface-level="2" className="group grid min-h-[4.25rem] grid-cols-[minmax(0,1fr)_auto] grid-rows-2 items-center gap-x-2 rounded-2xl border p-2 shadow-2xs transition-all cursor-pointer hover:border-[var(--theme-accent)] sm:block sm:min-h-0 sm:p-3.5">
                <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--theme-heading)] sm:text-[11px]"><MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--theme-muted)]" />Inquiries</span>
                <p className="col-start-2 row-span-2 row-start-1 text-2xl font-black text-amber-600 sm:mt-1">{totalInquiries}</p>
                <span className="col-start-1 row-start-2 block text-[11px] leading-tight font-semibold text-[var(--theme-accent)] sm:text-[10px]">{pendingInquiries} Pending →</span>
              </div>

              <div onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('contacted'); }} data-theme-surface-level="2" className="group grid min-h-[4.25rem] grid-cols-[minmax(0,1fr)_auto] grid-rows-2 items-center gap-x-2 rounded-2xl border p-2 shadow-2xs transition-all cursor-pointer hover:border-[var(--theme-accent)] sm:block sm:min-h-0 sm:p-3.5">
                <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--theme-heading)] sm:text-[11px]"><Phone className="h-3.5 w-3.5 shrink-0 text-[var(--theme-muted)]" />Contacted</span>
                <p className="col-start-2 row-span-2 row-start-1 text-2xl font-black text-blue-600 sm:mt-1">{contactedInquiries}</p>
                <span className="col-start-1 row-start-2 block text-[11px] leading-tight text-[var(--theme-muted)] sm:text-[10px]">Calls Done →</span>
              </div>

              <div onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('followup_1'); }} data-theme-surface-level="2" className="group grid min-h-[4.25rem] grid-cols-[minmax(0,1fr)_auto] grid-rows-2 items-center gap-x-2 rounded-2xl border p-2 shadow-2xs transition-all cursor-pointer hover:border-[var(--theme-accent)] sm:block sm:min-h-0 sm:p-3.5">
                <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--theme-heading)] sm:text-[11px]"><Clock className="h-3.5 w-3.5 shrink-0 text-[var(--theme-muted)]" />Follow-ups</span>
                <p className="col-start-2 row-span-2 row-start-1 text-2xl font-black text-purple-600 sm:mt-1">{followupInquiries}</p>
                <span className="col-start-1 row-start-2 block text-[11px] leading-tight text-[var(--theme-muted)] sm:text-[10px]">In Pipeline →</span>
              </div>

              <div onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('converted'); }} data-theme-surface-level="2" className="group grid min-h-[4.25rem] grid-cols-[minmax(0,1fr)_auto] grid-rows-2 items-center gap-x-2 rounded-2xl border p-2 shadow-2xs transition-all cursor-pointer hover:border-[var(--theme-accent)] sm:block sm:min-h-0 sm:p-3.5">
                <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--theme-heading)] sm:text-[11px]"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--theme-muted)]" />Converted</span>
                <p className="col-start-2 row-span-2 row-start-1 text-2xl font-black text-emerald-600 sm:mt-1">{convertedInquiries}</p>
                <span className="col-start-1 row-start-2 block text-[11px] leading-tight text-[var(--theme-muted)] sm:text-[10px]">{conversionRate}% Won Rate</span>
              </div>

              <div onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('rejected'); }} data-theme-surface-level="2" className="group grid min-h-[4.25rem] grid-cols-[minmax(0,1fr)_auto] grid-rows-2 items-center gap-x-2 rounded-2xl border p-2 shadow-2xs transition-all cursor-pointer hover:border-[var(--theme-accent)] sm:block sm:min-h-0 sm:p-3.5">
                <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--theme-heading)] sm:text-[11px]"><XCircle className="h-3.5 w-3.5 shrink-0 text-[var(--theme-muted)]" />Rejected</span>
                <p className="col-start-2 row-span-2 row-start-1 text-2xl font-black text-red-600 sm:mt-1">{rejectedInquiries}</p>
                <span className="col-start-1 row-start-2 block text-[11px] leading-tight text-[var(--theme-muted)] sm:text-[10px]">With Reasons →</span>
              </div>
            </div>

            {/* Dynamic Monthly Performance & Targets Panel */}
            <div data-theme-surface-level="2" className="bg-slate-50 rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                    <Target className="w-4 h-4 text-amber-500" />
                    <span>Monthly Sales Targets & Performance Achievements</span>
                  </h3>
                </div>

                {/* Month Dropdown Filter */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 whitespace-nowrap">Select Month:</span>
                  <MonthSelect value={selectedMonth} options={monthOptions.map(month => ({ value: month, label: formatReportMonth(month) }))} onChange={setSelectedMonth} />
                </div>
              </div>

              {/* Targets Progress Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {/* Call target */}
                <div data-theme-surface-level="3" className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
                  <div className="flex items-center justify-between"><span className="text-xs font-bold text-slate-600 uppercase">📞 Monthly Calling Target</span><span className="text-xs font-mono font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">{callProgress}%</span></div>
                  <div className="flex items-baseline justify-between"><div><div className="text-[10px] text-slate-400">Achieved / Target</div><div className="text-lg font-black text-slate-900">{callAchieved} / {callTarget} <span className="text-xs font-medium text-slate-400">Calls</span></div></div><div className="text-right"><div className="text-[10px] text-slate-400">Pending Goal</div><div className="text-sm font-bold text-amber-600">{Math.max(0, callTarget - callAchieved)} Remaining</div></div></div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden"><div className="bg-blue-600 h-2 rounded-full transition-all duration-500" style={{ width: `${callProgress}%` }} /></div>
                </div>
                {/* Shop visit target */}
                <div data-theme-surface-level="3" className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
                  <div className="flex items-center justify-between"><span className="text-xs font-bold text-slate-600 uppercase">📍 Monthly Visit Target</span><span className="text-xs font-mono font-bold text-violet-600 bg-violet-50 px-2 py-0.5 rounded-full">{visitProgress}%</span></div>
                  <div className="flex items-baseline justify-between"><div><div className="text-[10px] text-slate-400">Achieved / Target</div><div className="text-lg font-black text-slate-900">{visitAchieved} / {visitTarget} <span className="text-xs font-medium text-slate-400">Visits</span></div></div><div className="text-right"><div className="text-[10px] text-slate-400">Pending Goal</div><div className="text-sm font-bold text-amber-600">{Math.max(0, visitTarget - visitAchieved)} Remaining</div></div></div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden"><div className="bg-violet-600 h-2 rounded-full transition-all duration-500" style={{ width: `${visitProgress}%` }} /></div>
                </div>
                {/* 1. Inquiries Target */}
                <div data-theme-surface-level="3" className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600 uppercase flex items-center gap-1">
                      🔍 Inquiries Pipeline
                    </span>
                    <span className="text-xs font-mono font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                      {inquiryProgress}%
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <div>
                      <div className="text-[10px] text-slate-400">Achieved / Target</div>
                      <div className="text-lg font-black text-slate-900">
                        {inquiryAchieved} / {inquiryTarget} <span className="text-xs font-medium text-slate-400">Inqs</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400">Pending Goal</div>
                      <div className="text-sm font-bold text-amber-600">
                        {Math.max(0, inquiryTarget - inquiryAchieved)} Remaining
                      </div>
                    </div>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-indigo-500 h-2 rounded-full transition-all duration-500" 
                      style={{ width: `${inquiryProgress}%` }}
                    />
                  </div>
                </div>

                {/* 2. Orders Target */}
                <div data-theme-surface-level="3" className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600 uppercase flex items-center gap-1">
                      📦 Orders Completed
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                      {orderProgress}%
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <div>
                      <div className="text-[10px] text-slate-400">Achieved / Target</div>
                      <div className="text-lg font-black text-slate-900">
                        {orderAchieved} / {orderTarget} <span className="text-xs font-medium text-slate-400">Orders</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400">Pending Goal</div>
                      <div className="text-sm font-bold text-amber-600">
                        {Math.max(0, orderTarget - orderAchieved)} Remaining
                      </div>
                    </div>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-emerald-500 h-2 rounded-full transition-all duration-500" 
                      style={{ width: `${orderProgress}%` }}
                    />
                  </div>
                </div>

                {/* 3. Revenue Target */}
                <div data-theme-surface-level="3" className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600 uppercase flex items-center gap-1">
                      💰 Monthly Sales Revenue
                    </span>
                    <span className="text-xs font-mono font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                      {amountProgress}%
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <div>
                      <div className="text-[10px] text-slate-400">Achieved / Target</div>
                      <div className="text-lg font-black text-slate-900 font-mono">
                        ₹{amountAchieved.toLocaleString()} / <span className="text-xs font-medium text-slate-400">₹{amountTarget.toLocaleString()}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400">Pending Goal</div>
                      <div className="text-sm font-bold text-amber-600 font-mono">
                        ₹{Math.max(0, amountTarget - amountAchieved).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-amber-500 h-2 rounded-full transition-all duration-500" 
                      style={{ width: `${amountProgress}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Target & Pipeline Highlights */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div data-theme-surface-level="2" className="lg:col-span-2 rounded-2xl border p-3 sm:p-5 shadow-2xs space-y-2 sm:space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-amber-500" />
                    <span>Pipeline Distribution</span>
                  </h3>
                  <button
                    onClick={() => setActiveTab('inquiries')}
                    className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                  >
                    <span>Manage All</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2.5">
                  {PIPELINE_STAGES.filter(s => s.id !== 'all').map(stage => {
                    const count = inquiries.filter(i => (stage.id === 'pending' ? (i.status === 'pending' || !i.status) : i.status === stage.id)).length;
                    return (
                      <div 
                        key={stage.id} 
                        onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter(stage.id); }}
                        data-theme-surface-level="3"
                        style={{ backgroundColor: 'color-mix(in srgb, var(--theme-surface-3) 84%, var(--theme-accent) 16%)' }}
                        className="p-2 sm:p-3 rounded-xl border cursor-pointer transition-all hover:border-[var(--theme-accent)]"
                      >
                        <span className={`text-[13px] sm:text-sm font-bold block leading-tight ${stage.color}`}>{stage.labelEn}</span>
                        <span className="mt-0.5 block text-xl font-black text-[var(--theme-heading)]">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div data-theme-surface-level="2" className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-500" />
                  <span>Quick Actions</span>
                </h3>
                <div className="space-y-2 text-xs">
                  <button
                    data-theme-button="secondary"
                    onClick={() => setIsAddCustomerModalOpen(true)}
                    className="w-full p-2.5 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-900 border border-slate-200 rounded-xl font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-emerald-600" />
                      <span>Register New Trade Retailer</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                  <button
                    data-theme-button="secondary"
                    onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('pending'); }}
                    className="w-full p-2.5 bg-slate-50 hover:bg-amber-50 hover:text-amber-900 border border-slate-200 rounded-xl font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-amber-600" />
                      <span>Follow Up Pending Inquiries</span>
                    </span>
                    <span className="px-2 py-0.5 bg-amber-200 rounded-full font-bold text-[10px] text-slate-950">
                      {pendingInquiries}
                    </span>
                  </button>
                  <button
                    data-theme-button="secondary"
                    onClick={() => setActiveTab('customers')}
                    className="w-full p-2.5 bg-slate-50 hover:bg-blue-50 hover:text-blue-900 border border-slate-200 rounded-xl font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Key className="w-4 h-4 text-blue-600" />
                      <span>Lookup Customer Passwords</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                  <button
                    data-theme-button="secondary"
                    onClick={() => setActiveTab('profile')}
                    className="w-full p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-slate-600" />
                      <span>Change Login Password</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}



        {activeTab !== 'overview' && (
        <div data-theme-surface-level="2" className="bg-white rounded-2xl shadow-2xs border border-slate-200 p-1.5 sm:p-5 mt-4 sm:mt-6">

          {/* TAB 1: 8-STAGE INQUIRIES PIPELINE */}
          {activeTab === 'inquiries' && (
            <div className="space-y-3">
              {/* Clean compact header with Month Filter */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                    Inquiries Pipeline
                  </h3>
                  <span className="text-xs font-bold text-slate-500">
                    Total: {getFullInquiryStageCount(inquiryStatusFilter)} {getFullInquiryStageCount(inquiryStatusFilter) === 1 ? 'Inquiry' : 'Inquiries'}
                  </span>
                </div>
              </div>

              {/* 1. MOBILE VIEW: Horizontally Scrollable Single Row for 9 Stages */}
              <div
                ref={inquiryStageTabsRef}
                onScroll={rememberInquiryStageScroll}
                className="md:hidden overflow-x-auto pb-1.5 scrollbar-none -mx-1 px-1"
              >
                <div data-theme-surface-level="3" role="tablist" aria-label="Inquiry pipeline stages" className="flex items-center gap-1.5 min-w-max p-1 rounded-xl border">
                  {PIPELINE_STAGES.map((st) => {
                    const count = getFullInquiryStageCount(st.id);
                    const isActive = inquiryStatusFilter === st.id;

                    return (
                      <button
                        key={st.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        data-theme-stage-tab="true"
                        onClick={() => preserveInquiryStageScroll(() => setInquiryStatusFilter(st.id))}
                        className={`px-3 py-1.5 rounded-lg text-center flex items-center gap-1.5 whitespace-nowrap text-xs transition-all cursor-pointer border ${
                          isActive ? 'font-black shadow-xs' : 'font-bold'
                        }`}
                      >
                        <span>{st.labelEn}</span>
                        <span className="pipeline-stage-tab-count px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. DESKTOP VIEW: 9-Stage Button Grid Untouched */}
              <div data-theme-surface-level="3" role="tablist" aria-label="Inquiry pipeline stages" className="hidden md:grid md:grid-cols-9 gap-1 p-1 rounded-xl border">
                {PIPELINE_STAGES.map((st) => {
                  const count = getFullInquiryStageCount(st.id);
                  const isActive = inquiryStatusFilter === st.id;

                  return (
                    <button
                      key={st.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      data-theme-stage-tab="true"
                      onClick={() => setInquiryStatusFilter(st.id)}
                      className={`px-1 py-1 rounded-lg text-center flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer border ${
                        isActive ? 'font-black shadow-xs' : 'font-bold'
                      }`}
                      title={st.labelEn}
                    >
                      <span className="text-[10px] sm:text-[11px] leading-tight truncate w-full">{st.labelEn}</span>
                      <span className="pipeline-stage-tab-count px-1.5 py-0.2 rounded-full text-[9px] font-black shrink-0">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Follow-up Reminder Banner (Office Hours 10:00 to 19:00 Alert) */}
              <FollowupReminderBanner
                inquiries={inquiries}
                onOpenReminderModal={(inq) => {
                  setReminderInquiry(inq);
                  setIsReminderModalOpen(true);
                }}
                onAdvanceStage={(inquiryId, nextStage) => {
                  updateInquiryStatus(inquiryId, nextStage);
                }}
                onCompleteReminder={handleCompleteReminder}
                salesRepName={salesRepUser?.name}
              />

              {/* Inquiries List */}
              {filteredInquiries.length === 0 ? (
                <div className="text-center py-10 text-slate-400 text-xs sm:text-sm bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  No inquiries found in "{PIPELINE_STAGES.find(s => s.id === inquiryStatusFilter)?.labelEn}".
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredInquiries.map((inq, inquiryIndex) => {
                    const custMobile = inq.phone || inq.customerMobile;
                    const cleanPhone = custMobile?.replace(/[^0-9]/g, '').slice(-10);
                    const inquiryItems = Array.isArray(inq.inquiryItems) ? inq.inquiryItems : [];
                    const inquiryItemLines = inquiryItems.map((item: any) => {
                      const supplyType = item.supplyType || item.itemType || item.modelNumber || 'Item';
                      const productName = item.productName || item.description || item.modelNumber || 'Inquiry item';
                      const variant = item.variant && item.variant !== productName ? ` · ${item.variant}` : '';
                      const quantity = item.quantity !== undefined ? ` — ${item.quantity} ${item.unit || 'Pcs'}` : '';
                      return `• ${supplyType}: ${productName}${variant}${quantity}`;
                    });
                    const inquiryDetails = inquiryItemLines.length
                      ? inquiryItemLines.join('\n')
                      : [
                          inq.modelNumber || inq.productModel ? `Model: ${inq.modelNumber || inq.productModel}` : '',
                          inq.productName || '',
                          inq.selectedVariant || ''
                        ].filter(Boolean).join('\n');
                    const inquiryNotes = String(inq.message || '').trim();
                    const waText = [
                      `Hello ${inq.customerShopName || inq.shopName || inq.customerName || inq.name || 'Client'},`,
                      '',
                      `I am ${salesRepUser.name}, your assigned Sales Representative from Lacto Enterprise & HOC Lighting.`,
                      '',
                      `Regarding your inquiry #ENQ-${inq.id}:`,
                      inquiryDetails,
                      inquiryNotes && (!inquiryDetails || !inquiryNotes.includes(inquiryDetails)) ? `Customer notes: ${inquiryNotes}` : '',
                      inq.shareInstructions ? `Instructions: ${inq.shareInstructions}` : ''
                    ].filter(Boolean).join('\n');
                    const currentStatus = (inq.status || 'pending') as EnquiryStatus;
                    const isNewInquiry = currentStatus === 'pending' || !inq.status;

                    const shortInqId = formatShortInquiryId(inq);

                    return (
                      <div 
                        key={inq.id} 
                        id={`enquiry-card-${inq.id}`}
                        className={`${getAlternatingOrderCardClass(inquiryIndex)} hover:bg-slate-100 rounded-2xl p-2 sm:p-3.5 shadow-xs transition-colors space-y-1 md:space-y-2`}
                      >
                        {/* Primary Card Title: Shop Logo + Shop Name (or Customer Name for Walk-in) + City */}
                        <div className="pb-1 md:pb-1.5 border-b border-slate-300">
                          <ShopCardTitle
                            shopName={inq.customerShopName || inq.shopName || inq.companyName || inq.customerName || inq.visitorName || 'Trade Buyer Shop'}
                            shopLogoUrl={(inq as any).shopLogoUrl || (inq as any).customerPhotoUrl}
                            city={inq.city}
                          />
                        </div>

                        {/* 1. SECOND ROW: [New round badge] -> [Short Inquiry ID Badge #EN...] -> [WhatsApp Icon] -> [Call Icon] -> [Stage Dropdown] -> [Matrix] */}
                        <div className="flex items-center gap-1 md:gap-1.5 flex-wrap pb-1 md:pb-1.5 border-b border-slate-300">
                          {/* Small round green "New" badge / button */}
                          {isNewInquiry && (
                            <button
                              type="button"
                              onClick={() => updateInquiryStatus(inq.id, 'contacted')}
                              className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px] sm:text-[11px] shadow-xs shrink-0 flex items-center justify-center cursor-pointer transition-transform active:scale-95 ring-2 ring-emerald-200"
                              title="New - Click to mark Contacted"
                            >
                              new
                            </button>
                          )}

                          {/* Short Inquiry ID Label (#EN...) */}
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-slate-200 text-slate-800 font-mono font-extrabold text-[11px] sm:text-xs border border-slate-300 shrink-0 whitespace-nowrap" title={`Inquiry ID: #${shortInqId}`}>
                            <span>#{shortInqId}</span>
                          </div>

                          {/* WhatsApp Reply Icon Button */}
                          <button
                            type="button"
                            onClick={() => {
                              void shareContent({ title: `Inquiry #${shortInqId}`, text: waText });
                              if (currentStatus === 'pending') {
                                updateInquiryStatus(inq.id, 'contacted');
                              }
                            }}
                            className="w-7 h-7 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center justify-center shadow-xs cursor-pointer transition-colors shrink-0"
                            title="Share this inquiry on WhatsApp"
                            aria-label={`Share inquiry ${shortInqId} on WhatsApp`}
                          >
                            <svg aria-hidden="true" viewBox="0 0 32 32" className="h-4.5 w-4.5">
                              <circle cx="16" cy="16" r="15" fill="#25D366" />
                              <path fill="#fff" d="M23.4 8.6A10.4 10.4 0 0 0 6.9 21.1L5.5 26.5l5.5-1.4A10.4 10.4 0 0 0 23.4 8.6ZM16 24.7a8.6 8.6 0 0 1-4.4-1.2l-.3-.2-3.3.9.9-3.2-.2-.3A8.6 8.6 0 1 1 16 24.7Zm4.7-6.4c-.3-.1-1.6-.8-1.9-.9-.3-.1-.5-.1-.7.2l-.9 1.1c-.2.2-.3.2-.6.1a7 7 0 0 1-2.1-1.3 7.7 7.7 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.3-.5c.1-.2 0-.4 0-.5l-.8-1.9c-.2-.5-.5-.4-.7-.4h-.6c-.2 0-.5.1-.8.4s-1 1-1 2.3 1 2.6 1.1 2.8c.1.2 2 3 4.8 4.2 1.8.8 2.5.9 3.4.8.5-.1 1.6-.7 1.8-1.3.2-.6.2-1.1.2-1.3-.1-.2-.3-.3-.5-.4Z" />
                            </svg>
                          </button>

                          {/* Call Icon Button */}
                          {cleanPhone && (
                            <a
                              href={`tel:+91${cleanPhone}`}
                              data-theme-button="success"
                              className="w-7 h-7 bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-600 rounded-lg flex items-center justify-center shadow-xs transition-colors shrink-0"
                              title={`Call +91 ${cleanPhone}`}
                              aria-label={`Call +91 ${cleanPhone}`}
                            >
                              <Phone className="w-3.5 h-3.5 text-white" />
                            </a>
                          )}

                          {/* Stage Dropdown Selector OR Locked Converted Badge */}
                          {currentStatus === 'converted' || inq.wonOrderId ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] sm:text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg shadow-2xs shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>✓ Won</span>
                            </span>
                          ) : (
                            <select
                              value={currentStatus}
                              onChange={(e) => {
                                const val = e.target.value as EnquiryStatus;
                                if (inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED') {
                                  if (val !== 'pending' && val !== 'contacted' && val !== 'rejected') {
                                    alert('Stage Locked: This inquiry requires an Estimate PI. It is locked in Contacted stage until Account Department shares the PI and you verify/accept it.');
                                    return;
                                  }
                                }
                                if (val === 'rejected') {
                                  handleOpenRejectModal(inq);
                                } else if (val === 'converted') {
                                  setConvertingInquiry(inq);
                                } else {
                                  updateInquiryStatus(inq.id, val);
                                }
                              }}
                              className="text-[11px] sm:text-xs px-1.5 py-1 border border-slate-300 rounded-lg bg-white font-semibold outline-none cursor-pointer max-w-[100px] sm:max-w-none truncate shrink-0"
                            >
                              <option value="pending" className="text-[11px] sm:text-xs py-0.5">1. New</option>
                              <option value="contacted" className="text-[11px] sm:text-xs py-0.5">2. Contacted</option>
                              <option value="pricing_shared" disabled={inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED'} className="text-[11px] sm:text-xs py-0.5">
                                3. Pricing Shared {inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED' ? '🔒' : ''}
                              </option>
                              <option value="followup_1" disabled={inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED'} className="text-[11px] sm:text-xs py-0.5">
                                4. Follow-up 1 {inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED' ? '🔒' : ''}
                              </option>
                              <option value="followup_2" disabled={inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED'} className="text-[11px] sm:text-xs py-0.5">
                                5. Follow-up 2 {inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED' ? '🔒' : ''}
                              </option>
                              <option value="followup_3" disabled={inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED'} className="text-[11px] sm:text-xs py-0.5">
                                6. Follow-up 3 {inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED' ? '🔒' : ''}
                              </option>
                              <option value="converted" disabled={inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED'} className="text-[11px] sm:text-xs py-0.5">
                                7. Won / Converted ✓ {inq.inquiryPiRequired && inq.inquiryPiStatus !== 'VERIFIED' ? '🔒' : ''}
                              </option>
                              <option value="rejected" className="text-[11px] sm:text-xs py-0.5">8. Rejected ✗</option>
                            </select>
                          )}

                          {/* RELOCATED Itemized Matrix Button: Placed in top right header next to stage dropdown */}
                          <button
                            type="button"
                            onClick={() => setViewingPiInquiry(inq)}
                            className="px-2 py-1 sm:px-2.5 sm:py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] sm:text-xs rounded-lg shadow-2xs flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                            title="View Itemized Matrix"
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span className="hidden xs:inline sm:inline">Itemized</span>
                            <span>Matrix</span>
                          </button>

                          {/* 🔔 Follow-up Alarm / Reminder Button: ONLY in pricing_shared, followup_1, followup_2, followup_3 */}
                          {['pricing_shared', 'followup_1', 'followup_2', 'followup_3'].includes(currentStatus) && (
                            <button
                              type="button"
                              onClick={() => {
                                setReminderInquiry(inq);
                                setIsReminderModalOpen(true);
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-lg border shadow-2xs transition-all cursor-pointer ${
                                inq.reminderDate && inq.reminderStatus !== 'completed'
                                  ? inq.reminderDate <= todayStr
                                    ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 animate-pulse ring-2 ring-rose-300'
                                    : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300 ring-1 ring-amber-400'
                                  : inq.reminderStatus === 'completed'
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : 'bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-900 border-slate-300'
                              }`}
                              title={inq.reminderDate ? `Follow-up set for: ${inq.reminderDate}. Click to view or edit notes` : 'Set Follow-up Alarm & Notes'}
                            >
                              <Bell className={`w-3.5 h-3.5 ${
                                inq.reminderDate && inq.reminderStatus !== 'completed'
                                  ? inq.reminderDate <= todayStr ? 'text-white' : 'text-amber-600'
                                  : 'text-amber-600'
                              }`} />
                              <span>
                                {inq.reminderDate && inq.reminderStatus !== 'completed'
                                  ? inq.reminderDate <= todayStr
                                    ? `🔔 Due Today: ${inq.reminderDate.slice(5)}`
                                    : `🔔 Alarm: ${inq.reminderDate.slice(5)}`
                                  : inq.reminderStatus === 'completed'
                                  ? `✓ Done (${inq.reminderDate?.slice(5)})`
                                  : '🔔 Set Alarm'}
                              </span>
                            </button>
                          )}
                        </div>

                        {/* 2. Structured Items & Full-Width Single-Row Item Table */}
                        {(() => {
                          const rawItems = inq.inquiryItems && inq.inquiryItems.length > 0
                            ? inq.inquiryItems
                            : parseInquiryItemsFromText(inq.message, inq.modelNumber || inq.productModel, inq.productName, inq.selectedVariant, inq.quantity);

                          const orderInstructions = extractOrderInstructions(inq);
                          const estPi = extractEstimatePiInfo(inq);
                          const activeCount = rawItems.filter((i: any) => i.status !== 'rejected').length;
                          const totalActiveQty = rawItems.filter((i: any) => i.status !== 'rejected').reduce((sum: number, it: any) => sum + (Number(it.quantity) || 0), 0);

                          return (
                            <div className="space-y-2 pt-1">
                              {/* Item Rows Container - Full Width Single-Row Items */}
                              <div className="bg-white rounded-xl border border-slate-300 overflow-hidden shadow-2xs">
                                {/* Table Summary Bar */}
                                <div className="bg-slate-100 px-3 py-1.5 border-b border-slate-200 flex items-center justify-between text-[11px] font-bold text-slate-700">
                                  <span>
                                    Requested Items ({rawItems.length} {rawItems.length === 1 ? 'Line' : 'Lines'})
                                  </span>
                                  <span className="font-mono text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full text-[10px] font-bold border border-amber-200">
                                    Active Qty: {totalActiveQty} {rawItems.length === 1 && rawItems[0]?.unit ? rawItems[0].unit : (rawItems.length > 0 && rawItems.every((it: any) => it.unit === rawItems[0]?.unit) && rawItems[0]?.unit ? rawItems[0].unit : 'Units')} {rawItems.length > activeCount && `(${rawItems.length - activeCount} rejected)`}
                                  </span>
                                </div>

                                {/* Internal Responsive Table Container */}
                                <div className="overflow-x-auto min-w-full">
                                  <div className={editingItemKey?.startsWith(`${inq.id}-`) ? 'min-w-[440px]' : 'min-w-0 w-full'}>
                                    {/* Table Column Headers: # -> Description -> Qty -> Unit -> Action */}
                                    <div className="bg-slate-50/90 px-2 sm:px-3 py-1.5 border-b border-slate-200 flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-black text-slate-600 uppercase tracking-wider">
                                      <div className="w-6 sm:w-8 shrink-0 text-center">#</div>
                                      <div className="flex-1 min-w-0 px-1 sm:px-2 truncate">Description (Model & Specs)</div>
                                      <div className="w-11 sm:w-16 shrink-0 text-center">Qty</div>
                                      <div className="w-11 sm:w-16 shrink-0 text-center">Unit</div>
                                      <div className="w-20 sm:w-24 shrink-0 text-right pr-1 sm:pr-2">Action</div>
                                    </div>

                                    {/* Single Row Item Lines (Sr No -> Description -> Qty -> Unit -> Action Buttons) */}
                                    <div className="divide-y divide-slate-100 text-xs">
                                  {rawItems.map((item: any, idx: number) => {
                                    const rowKey = `${inq.id}-${idx}`;
                                    const isEditing = editingItemKey === rowKey;
                                    const isRejected = Boolean(item.isRejected || item.rejected || item.status === 'rejected');
                                    const isSaving = savingItemKey === rowKey;

                                    return (
                                      <div
                                        key={item.id || idx}
                                        className={`px-2 sm:px-3 flex flex-wrap items-center transition-colors ${isEditing ? 'py-1 gap-x-1.5 gap-y-0.5' : 'py-1.5 sm:py-2 gap-1.5 sm:gap-2.5'} ${
                                          isRejected
                                            ? 'bg-rose-50/40 text-slate-400'
                                            : isEditing
                                            ? 'bg-amber-50/40'
                                            : 'hover:bg-slate-50/80'
                                        }`}
                                      >
                                        {isEditing ? (
                                          <>
                                            <div className="flex w-full items-center gap-1.5">
                                              <span className="shrink-0 text-center font-bold">{idx + 1}</span>
                                              <select aria-label="Supply type" className="order-line-control min-w-0 flex-1 rounded-xl border px-2"
                                                value={editInquirySupplyType} onChange={event => {
                                                  setEditInquirySupplyType(event.target.value);
                                                  setEditInquiryTax(null);
                                                  setEditItemUnit(getDefaultOrderUnit(event.target.value, editItemFullString));
                                                }}>
                                                {[...new Set([...orderSupplyTypes, editInquirySupplyType])].map(type => <option key={type}>{type}</option>)}
                                              </select>
                                            </div>
                                            <div className="flex w-full items-center gap-1.5">
                                              <OrderItemSuggestionInput
                                                supplyType={editInquirySupplyType}
                                                value={editItemFullString}
                                                onChange={setEditItemFullString}
                                                taxPercentage={editInquiryTax}
                                                onTaxPercentageChange={setEditInquiryTax}
                                                onUnitChange={setEditItemUnit}
                                                placeholder="Item description / specifications"
                                                className="relative min-w-0 flex-1"
                                              />
                                              <span className="shrink-0 rounded-lg border px-2 py-1">Tax {editInquiryTax == null ? '—' : editInquiryTax + '%'}</span>
                                            </div>
                                            <div className="flex w-full items-center gap-1.5">
                                              {/* 3. Quantity Input */}
                                              <div className="w-16 shrink-0">
                                                <input
                                                  type="text"
                                                  inputMode="numeric"
                                                  pattern="[0-9]*"
                                                  autoComplete="off"
                                                  placeholder="Qty"
                                                  value={editItemQuantity}
                                                  onKeyDown={blockNonIntegerQuantityKeys}
                                                  onChange={(e) => setEditItemQuantity(sanitizeIntegerQuantityInput(e.target.value))}
                                                  className="w-full text-center px-1.5 py-1 bg-white border border-amber-300 rounded text-xs font-mono font-bold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                                                />
                                              </div>

                                              {/* 4. Unit Dropdown */}
                                              <div className="w-[4.75rem] shrink-0">
                                                <input
                                                  data-unit-select="true"
                                                  aria-label="Inquiry item unit"
                                                  value={normalizeShortUnit(editItemUnit)}
                                                  readOnly
                                                  className="w-full px-2 py-1 bg-white border border-amber-300 rounded text-xs font-bold text-center text-slate-800 cursor-default"
                                                />
                                              </div>

                                              {/* 5. Same Row Right Buttons: Cancel, Save, Reject */}
                                              <div className="ml-auto shrink-0 flex items-center justify-end gap-1">
                                                <button
                                                  type="button"
                                                  onClick={handleCancelEditItem}
                                                  className="p-1 sm:p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200 cursor-pointer transition-colors"
                                                  title="Cancel Editing"
                                                >
                                                  <X className="w-3.5 h-3.5" />
                                                </button>

                                                <button
                                                  type="button"
                                                  onClick={() => handleSaveItemEdit(inq, idx, rawItems)}
                                                  disabled={isSaving}
                                                  className="p-1 sm:p-1.5 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 cursor-pointer shadow-2xs transition-colors"
                                                  title="Save Changes"
                                                >
                                                  {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                                </button>

                                                <button
                                                  type="button"
                                                  onClick={() => handleToggleItemReject(inq, idx, rawItems)}
                                                  disabled={isSaving}
                                                  className="p-1 sm:p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                                                  title="Reject Item"
                                                >
                                                  <X className="w-3.5 h-3.5" />
                                                </button>
                                              </div>
                                            </div>
                                            <div className="basis-full flex flex-wrap gap-x-5 gap-y-2 border-t border-amber-200 pt-2">
                                              <label className="flex items-center gap-2 text-[11px] font-bold text-slate-800">
                                                <input type="checkbox" checked={needChangeInquiryPi} onChange={event => { setNeedChangeInquiryPi(event.target.checked); if (!event.target.checked) setGenerateInquiryPiHere(false); }} className="h-4 w-4 rounded border-slate-400 text-amber-600" />
                                                Need to Change in Proforma Invoice
                                              </label>
                                              <label className="flex items-center gap-2 text-[11px] font-bold text-emerald-800">
                                                <input type="checkbox" checked={generateInquiryPiHere} onChange={event => { setGenerateInquiryPiHere(event.target.checked); if (event.target.checked) setNeedChangeInquiryPi(true); }} className="h-4 w-4 rounded border-slate-400 text-emerald-600" />
                                                Generate PI Here
                                              </label>
                                            </div>
                                          </>
                                        ) : (
                                          /* Single Row View Mode */
                                          <>
                                            {/* 1. Sr No. */}
                                            <div className="w-6 sm:w-8 shrink-0 text-center">
                                              <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-md bg-slate-900 text-amber-400 font-mono font-bold text-[11px] sm:text-xs inline-flex items-center justify-center">
                                                {idx + 1}
                                              </span>
                                            </div>

                                            {/* 2. Description - Unified Plain Text Format */}
                                            <div className="flex-1 min-w-0">
                                              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                                                <span className={`text-[11px] sm:text-xs font-semibold text-slate-900 truncate ${isRejected ? 'line-through opacity-60' : ''}`}>
                                                  {formatUniversalItemLine(item, { includeIndex: false, includeQuantity: false })}
                                                </span>
                                              {item.quotedPrice && <span className="shrink-0 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800 border border-indigo-200">₹{item.quotedPrice}</span>}
                                                {isRejected && (
                                                  <span className="no-underline px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-rose-100 text-rose-700 border border-rose-200 uppercase shrink-0">
                                                    REJECTED
                                                  </span>
                                                )}
                                              </div>
                                            </div>

                                            {/* 3. Quantity */}
                                            <div className="w-11 sm:w-16 shrink-0 text-center font-mono font-bold text-[11px] sm:text-xs text-slate-900 bg-slate-50 py-1 rounded border border-slate-200">
                                              {item.quantity || 1}
                                            </div>

                                            {/* 4. Unit */}
                                            <div className="w-11 sm:w-16 shrink-0 text-center text-[10px] sm:text-xs font-semibold text-slate-700 bg-slate-50 py-1 rounded border border-slate-200">
                                              {item.unit || 'PCS'}
                                            </div>

                                            {/* 5. Same Row Right Buttons: Edit, Save (disabled in view), Reject */}
                                            <div className="w-20 sm:w-24 shrink-0 flex items-center justify-end gap-0.5 sm:gap-1">
                                              <button
                                                type="button"
                                                onClick={() => handleStartEditItem(inq.id, idx, item)}
                                                disabled={isRejected || isSaving}
                                                className={`p-1 sm:p-1.5 rounded transition-all cursor-pointer ${
                                                  isRejected
                                                    ? 'text-slate-300 cursor-not-allowed'
                                                    : 'text-slate-500 hover:text-amber-600 hover:bg-amber-50'
                                                }`}
                                                title="Edit Item Details"
                                              >
                                                <Pencil className="w-3.5 h-3.5" />
                                              </button>

                                              <button
                                                type="button"
                                                disabled={true}
                                                className="p-1 sm:p-1.5 rounded text-slate-300 cursor-not-allowed"
                                                title="Save (Active only in Edit mode)"
                                              >
                                                <Save className="w-3.5 h-3.5" />
                                              </button>

                                              <button
                                                type="button"
                                                onClick={() => handleToggleItemReject(inq, idx, rawItems)}
                                                disabled={isSaving}
                                                className={`p-1 sm:p-1.5 rounded transition-all cursor-pointer ${
                                                  isRejected
                                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 ring-1 ring-emerald-300'
                                                    : 'text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 ring-1 ring-rose-300'
                                                }`}
                                                title={isRejected ? 'Restore Item (Unmark Rejected)' : 'Reject Item (Cross out)'}
                                              >
                                                {isRejected ? <RotateCcw className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5 stroke-[2.5]" />}
                                              </button>
                                            </div>
                                          </>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            {/* Add Item Row Button inside container footer */}
                            <div className="p-2 bg-slate-50/70 border-t border-slate-100 flex items-center justify-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setTargetInquiryForNewItem(inq);
                                  setNewItemModel('');
                                  setNewItemVariant('');
                                  setNewItemQuantity('');
                                  setIsAddItemModalOpen(true);
                                }}
                                className="w-full py-1.5 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-dashed border-amber-300 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                              >
                                <Plus className="w-3.5 h-3.5 text-amber-700" />
                                <span>Add Item / Row to Inquiry</span>
                              </button>
                            </div>
                          </div>

                              {/* Single-Row Order Instructions (With Add & Edit) */}
                              <div className="space-y-1">
                                {orderInstructions || editingInstructionInqId === inq.id ? (
                                  <div className="p-2.5 bg-amber-50/70 border border-amber-200/80 rounded-xl text-xs flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-slate-800 shadow-2xs">
                                    <div className="flex items-center gap-2 flex-1 min-w-0">
                                      <Truck className="w-4 h-4 text-amber-700 shrink-0" />
                                      <div className="flex-1 min-w-0">
                                        <span className="font-bold text-amber-900">{getInstructionAuthor(inq, orderInstructions, 'INQUIRY') || (inq as any).createdByName || 'Legacy record'} (Inquiry): </span>
                                        {editingInstructionInqId === inq.id ? (
                                          <input
                                            type="text"
                                            value={instructionDraft}
                                            onChange={(e) => setInstructionDraft(e.target.value)}
                                            className="w-full mt-1 px-2.5 py-1 bg-white border border-amber-400 rounded-lg text-xs text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-medium"
                                            placeholder="e.g. Confirm delivery address before dispatch"
                                            autoFocus
                                          />
                                        ) : (
                                          <span className="text-slate-700">{orderInstructions}</span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                                      {editingInstructionInqId === inq.id ? (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => handleSaveInstruction(inq)}
                                            disabled={isSavingInstruction}
                                            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                          >
                                            {isSavingInstruction ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                                            <span>Save</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setEditingInstructionInqId(null)}
                                            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded cursor-pointer"
                                            title="Cancel"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingInstructionInqId(inq.id);
                                            setInstructionDraft(orderInstructions || '');
                                          }}
                                          className="p-1.5 text-slate-400 hover:text-amber-800 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer"
                                          title="Edit Instructions"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingInstructionInqId(inq.id);
                                      setInstructionDraft('');
                                    }}
                                    className="w-full py-1.5 px-3 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 border border-dashed border-slate-300 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Truck className="w-3.5 h-3.5 text-slate-400" />
                                    <span>+ Add Order Delivery Instructions</span>
                                  </button>
                                )}
                              </div>

                              {/* Estimate PI Single-Row Summary Block */}
                              <div className="p-2.5 bg-blue-50/70 border border-blue-200/80 rounded-xl text-xs space-y-1 text-slate-800 shadow-2xs">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                                    <span className="font-bold text-blue-950">Estimate PI:</span>
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                                      inq.inquiryPiFileUrl || inq.inquiryPiStatus === 'GENERATED'
                                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                        : estPi.requested || inq.inquiryPiRequired
                                        ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                                    }`}>
                                      {inq.inquiryPiFileUrl || inq.inquiryPiStatus === 'GENERATED' ? 'PI Ready' : estPi.requested || inq.inquiryPiRequired ? 'Requested (Yes)' : 'Standard Inquiry'}
                                    </span>
                                    {estPi.terms && (
                                      <span className="text-[11px] text-slate-600 italic">
                                        Terms: "{estPi.terms}"
                                      </span>
                                    )}
                                  </div>

                                  {/* If Estimate PI photo is attached by Accounts */}
                                  {inq.inquiryPiFileUrl && (
                                    <button
                                      type="button"
                                      onClick={() => openDocumentViewer({
                                        url: inq.inquiryPiFileUrl!,
                                        title: `Estimate Proforma Invoice - ${inq.shopName || inq.customerShopName || inq.name || 'Commercial Client'}`,
                                        subtitle: `Model: ${inq.modelNumber} • Created: ${new Date(inq.createdAt).toLocaleDateString()}`,
                                        customerName: inq.shopName || inq.customerShopName || inq.name,
                                        shareMessage: formatPiSplitShareMessage((inq as any).inquiryPiPaymentBreakdown),
                                        paymentBreakdown: (inq as any).inquiryPiPaymentBreakdown,
                                        readOnly: !['VERIFIED', 'ACCEPTED'].includes(String(inq.inquiryPiStatus || '').toUpperCase()),
                                        documentType: 'PI'
                                      })}
                                      className="px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-blue-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs shrink-0 ml-auto"
                                      title="View Estimate Proforma Invoice in unified gallery viewer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>View PI</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                              {/* Inquiry PI Review & Verification Section (For Inquiries with PI Required) */}
                              {inq.inquiryPiRequired && (
                                <div className="space-y-2">
                                  {/* 1. PI Ready for Review: Shared by Accounts */}
                                  {inq.inquiryPiStatus === 'GENERATED' && (
                                    <div className="p-3 bg-gradient-to-r from-blue-50 via-indigo-50 to-emerald-50 border-2 border-blue-400 rounded-xl space-y-2 text-xs shadow-xs">
                                      <div className="flex items-center justify-between flex-wrap gap-2">
                                        <div className="flex items-center gap-2">
                                          <span className="relative flex h-3 w-3">
                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                                            <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-600"></span>
                                          </span>
                                          <span className="font-black text-blue-950 text-sm">
                                            Your inquiry PI is ready for review.
                                          </span>
                                        </div>
                                        <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-blue-100 text-blue-800 border border-blue-300">
                                          Shared by Accounting Hub
                                        </span>
                                      </div>

                                      <p className="text-slate-600 text-xs">
                                        Accounting department has uploaded the Estimate PI. Please review rates and terms. Accept PI to unlock all ahead pipeline stages, or Reject PI to request revision.
                                      </p>

                                      {inq.inquiryPiNotes && (
                                        <div className="text-slate-700 italic bg-white p-2 rounded-lg border border-blue-200">
                                          <strong className="text-slate-900 not-italic font-bold">Accounting Notice / Terms: </strong>
                                          "{inq.inquiryPiNotes}"
                                        </div>
                                      )}

                                      <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                                        {inq.inquiryPiFileUrl && (inq as any).inquiryPiPaymentBreakdown && (
                                          <p className="w-full rounded-lg border border-blue-100 bg-white px-2 py-1.5 text-[12px] font-semibold text-slate-800 whitespace-pre-line">
                                            {formatPiSplitShareMessage((inq as any).inquiryPiPaymentBreakdown)}
                                          </p>
                                        )}
                                        {inq.inquiryPiFileUrl && (
                                          <button
                                            type="button"
                                            onClick={() => openDocumentViewer({
                                              url: inq.inquiryPiFileUrl!,
                                              title: `Estimate Proforma Invoice - ${inq.shopName || inq.customerShopName || inq.name || 'Commercial Client'}`,
                                              subtitle: `Inquiry #${inq.id} • Created: ${new Date(inq.createdAt).toLocaleDateString()}`,
                                              customerName: inq.shopName || inq.customerShopName || inq.name,
                                              shareMessage: formatPiSplitShareMessage((inq as any).inquiryPiPaymentBreakdown),
                                              paymentBreakdown: (inq as any).inquiryPiPaymentBreakdown,
                                              readOnly: !['VERIFIED', 'ACCEPTED'].includes(String(inq.inquiryPiStatus || '').toUpperCase()),
                                              documentType: 'PI'
                                            })}
                                            className="px-3 py-1.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-300 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                                          >
                                            <Eye className="w-3.5 h-3.5" />
                                            <span>View Shared PI</span>
                                          </button>
                                        )}

                                        <div className="flex items-center gap-2 ml-auto flex-wrap">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setRejectingInquiryForPi(inq);
                                              setInquiryPiRejectReasonSelect('Price Mismatch / Incorrect Rates');
                                              setInquiryPiRejectCustomNotes('');
                                              setInquiryPiRejectError('');
                                            }}
                                            className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
                                          >
                                            <X className="w-3.5 h-3.5 text-rose-600" />
                                            <span>Reject PI</span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => handleVerifyInquiryPi(inq)}
                                            className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 ring-2 ring-emerald-200"
                                          >
                                            <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                                            <span>Verify & Accept PI</span>
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}

                                  {/* 2. PI Rejected State: Sent back to Accounting */}
                                  {inq.inquiryPiStatus === 'REJECTED' && (
                                    <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-xl space-y-1 text-xs text-rose-900 shadow-2xs">
                                      <div className="flex items-center gap-2 font-bold">
                                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                                        <span>Inquiry PI Rejected & Sent to Accounting Pending Queue</span>
                                      </div>
                                      <p className="text-slate-700 text-[11px] pl-6 italic">
                                        Rejection Reason: "{inq.inquiryPiRejectionReason || 'Price/Specification revision requested'}". Ahead pipeline stages remain locked until Accounting department shares a revised PI and you verify it.
                                      </p>
                                    </div>
                                  )}

                                  {/* 4. PI Accepted & Verified: All Ahead Stages Unlocked */}
                                  {inq.inquiryPiStatus === 'VERIFIED' && (
                                    <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between gap-2 text-xs text-emerald-900 shadow-2xs">
                                      <div className="flex items-center gap-2 font-bold">
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span>✓ Inquiry PI Accepted & Verified — All Ahead Stages Unlocked</span>
                                      </div>
                                      {inq.inquiryPiFileUrl && (
                                        <button
                                          type="button"
                                          onClick={() => openDocumentViewer({
                                            url: inq.inquiryPiFileUrl!,
                                            title: `Verified Estimate PI - ${inq.shopName || inq.customerShopName || inq.name || 'Commercial Client'}`,
                                            subtitle: `Inquiry #${inq.id}`,
                                            customerName: inq.shopName || inq.customerShopName || inq.name,
                                            shareMessage: formatPiSplitShareMessage((inq as any).inquiryPiPaymentBreakdown),
                                            documentType: 'PI'
                                          })}
                                          className="text-emerald-700 hover:text-emerald-800 underline font-semibold flex items-center gap-1 cursor-pointer"
                                        >
                                          <Eye className="w-3.5 h-3.5" />
                                          <span>View Verified PI</span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {/* Follow-up Alarm Conversation Details / Instruction Notes */}
                        {['pricing_shared', 'followup_1', 'followup_2', 'followup_3'].includes(currentStatus) && inq.reminderDescription && (
                          <div className="p-2.5 bg-amber-50/80 border border-amber-200/90 rounded-xl text-xs flex items-start justify-between gap-2 text-slate-800 shadow-2xs">
                            <div className="flex items-start gap-2 flex-1 min-w-0">
                              <Bell className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-amber-950">Follow-up Alarm Notes:</span>
                                  {inq.reminderDate && (
                                    <span className="text-[10px] font-mono font-bold bg-amber-200 text-amber-900 px-1.5 py-0.2 rounded">
                                      Due: {inq.reminderDate}
                                    </span>
                                  )}
                                  {inq.reminderStatus === 'completed' && (
                                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded">
                                      ✓ Follow-up Taken
                                    </span>
                                  )}
                                </div>
                                <p className="text-slate-700 italic mt-0.5 whitespace-pre-wrap">{inq.reminderDescription}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setReminderInquiry(inq);
                                setIsReminderModalOpen(true);
                              }}
                              className="p-1 text-slate-400 hover:text-amber-800 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer shrink-0"
                              title="Edit Follow-up Alarm & Notes"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {/* Rejection Details Display */}
                        {currentStatus === 'rejected' && inq.rejectionReason && (
                          <div className="bg-red-50 text-red-800 p-2 rounded-lg border border-red-200 text-xs space-y-0.5">
                            <p className="font-bold flex items-center gap-1 text-red-900">
                              <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                              <span>Rejection Reason: {inq.rejectionReason}</span>
                            </p>
                            {inq.rejectionNotes && (
                              <p className="text-red-700 italic">Notes: "{inq.rejectionNotes}"</p>
                            )}
                          </div>
                        )}

                        {/* Footer Timestamp */}
                        <div className="text-[11px] text-slate-400 flex items-center gap-2 pt-1 border-t border-slate-200/60">
                          <span>Received: {inq.date || inq.createdAt?.slice(0, 10)} {inq.time}</span>
                          {inq.lastFollowupDate && (
                            <span>• Last Follow-up: {inq.lastFollowupDate}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'inquiries' && <InlineLoadMoreButton hasMore={hasMoreInquiries} loading={loadingMoreInquiries} onClick={() => { void loadOlderInquiries(); }} label="Load more inquiries" loadingLabel="Loading inquiries…" />}

      {/* TAB 2: REGISTERED CUSTOMER DIRECTORY & PASSWORDS */}
          {activeTab === 'customers' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Registered Customer Directory & Credentials</h3>
                  <p className="text-xs text-slate-500">
                    Retailers, contractors, and distributors registered with your Reference ID (+91 {salesRepUser.mobile}). Passwords and login details visible for instant support.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsAddCustomerModalOpen(true)}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
                    id="btn-register-new-customer-tab"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Customer</span>
                  </button>

                  <div className="relative w-full sm:w-56">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search shop, name, city..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none"
                    />
                  </div>
                </div>
              </div>

              {filteredCustomers.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No customers found. Share your Reference ID (+91 {salesRepUser.mobile}) with new clients or click "+ Add Customer".
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredCustomers.map((cust) => {
                    const custPass = cust.plainPassword || cust.mobile;
                    const custShareText = encodeURIComponent(
                      `*Lacto Enterprise & HOC Lighting - B2B Access*\n` +
                      `----------------------------------------\n` +
                      `Hello ${cust.fullName} (${cust.shopName}),\n` +
                      `Your B2B trade account is now active.\n\n` +
                      `👤 *Login ID / Mobile:* ${cust.mobile}\n` +
                      `🔑 *Password:* ${custPass}\n` +
                      `🌐 *Login Link:* ${window.location.origin}/#auth\n\n` +
                      `Your Assigned Sales Representative: ${salesRepUser.name} (+91 ${salesRepUser.mobile})\n` +
                      `----------------------------------------`
                    );
                    const waShareUrl = `https://wa.me/91${cust.mobile}?text=${custShareText}`;

                    return (
                      <div key={cust.id} className="p-4 rounded-xl border border-slate-200 hover:border-amber-400 bg-slate-50/50 hover:bg-white transition-all space-y-3 shadow-2xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar
                              src={cust.photoUrl || cust.shopLogoUrl}
                              name={cust.shopName}
                              size="md"
                              status={cust.status === 'active' ? 'active' : 'inactive'}
                              className="shrink-0"
                            />
                            <div className="min-w-0">
                              <h4 className="font-bold text-sm text-slate-900 truncate">
                                {cust.shopName}
                              </h4>
                              <p className="text-xs text-slate-600 font-medium truncate">
                                Contact: {cust.fullName}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleCustomerStatus(cust)}
                              disabled={togglingCustomerId === cust.id}
                              className={`record-status-badge cursor-pointer transition-colors ${cust.status === 'active' ? 'record-status-active' : 'record-status-inactive'}`}
                              title={`Click to mark ${cust.status === 'active' ? 'Inactive' : 'Active'}`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              <span>{cust.status === 'active' ? 'Active' : 'Inactive'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenEditCustomer(cust)}
                              className="p-1 bg-white hover:bg-amber-50 text-slate-600 hover:text-amber-800 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                              title="Edit Customer Details"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="text-xs text-slate-600 space-y-1">
                          <p>📍 {cust.address}, {cust.area}, {cust.city} - {cust.pincode}</p>
                          <p>📞 +91 {cust.mobile} • ✉️ {cust.email}</p>
                          {cust.gstNumber && <p className="font-mono text-[11px] text-slate-500">GST: {cust.gstNumber}</p>}
                        </div>

                        {/* Customer Login Credentials Box */}
                        <div className="bg-amber-50/80 p-2.5 rounded-xl border border-amber-200/80 flex items-center justify-between text-xs">
                          <div>
                            <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">
                              Portal Credentials
                            </span>
                            <div className="mt-0.5 font-mono text-[11px] text-slate-800 flex items-center gap-2 flex-wrap">
                              <span>ID: <strong>{cust.mobile}</strong></span>
                              <span>•</span>
                              <span>Pass: <strong className="text-amber-900 font-bold">{custPass}</strong></span>
                            </div>
                          </div>
                          
                          <button
                            type="button"
                            onClick={() => copyToClipboard(`ID: ${cust.mobile} | Password: ${custPass}`, 'Credentials')}
                            className="p-1.5 bg-white hover:bg-slate-100 border border-amber-300 rounded-lg text-slate-700 cursor-pointer transition-colors"
                            title="Copy Login & Password"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                          <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                            Joined: {cust.createdAt?.slice(0, 10)}
                          </span>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenEditCustomer(cust)}
                              className="h-8 px-2.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold rounded-lg text-xs flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                              title="Edit Customer Details"
                            >
                              <Edit2 className="w-3.5 h-3.5 text-amber-600" />
                              <span>Edit</span>
                            </button>

                            {/* Send Credentials WhatsApp Icon Button */}
                            <a
                              href={waShareUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="w-8 h-8 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center justify-center shadow-2xs shrink-0 transition-colors"
                              title="Send ID and Password to Customer on WhatsApp"
                              aria-label="Send ID and Password to Customer on WhatsApp"
                            >
                              <svg aria-hidden="true" viewBox="0 0 32 32" className="h-5 w-5">
                                <circle cx="16" cy="16" r="15" fill="#25D366" />
                                <path fill="#fff" d="M23.4 8.6A10.4 10.4 0 0 0 6.9 21.1L5.5 26.5l5.5-1.4A10.4 10.4 0 0 0 23.4 8.6ZM16 24.7a8.6 8.6 0 0 1-4.4-1.2l-.3-.2-3.3.9.9-3.2-.2-.3A8.6 8.6 0 1 1 16 24.7Zm4.7-6.4c-.3-.1-1.6-.8-1.9-.9-.3-.1-.5-.1-.7.2l-.9 1.1c-.2.2-.3.2-.6.1a7 7 0 0 1-2.1-1.3 7.7 7.7 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.3-.5c.1-.2 0-.4 0-.5l-.8-1.9c-.2-.5-.5-.4-.7-.4h-.6c-.2 0-.5.1-.8.4s-1 1-1 2.3 1 2.6 1.1 2.8c.1.2 2 3 4.8 4.2 1.8.8 2.5.9 3.4.8.5-.1 1.6-.7 1.8-1.3.2-.6.2-1.1.2-1.3-.1-.2-.3-.3-.5-.4Z" />
                              </svg>
                            </a>
                            <a
                              href={`tel:+91${cust.mobile}`}
                              data-theme-button="success"
                              className="w-8 h-8 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center justify-center shadow-2xs shrink-0 transition-colors"
                              title={`Call +91 ${cust.mobile}`}
                              aria-label={`Call +91 ${cust.mobile}`}
                            >
                              <Phone className="w-4 h-4 text-white" />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'customers' && <InlineLoadMoreButton hasMore={hasMoreCustomers} loading={loadingMoreCustomers} onClick={() => { void loadOlderCustomers(); }} label="Load more customer accounts" loadingLabel="Loading customer accounts…" />}

      {/* TAB 3: CUSTOMER ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              {/* Three Independent Factory Order Tabs: Running, Completed, Cancelled/Rejected */}
              <div data-theme-surface-level="2" className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 sm:p-4 rounded-2xl border shadow-3xs">
                <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-thin" role="tablist" aria-label="Order lifecycle tabs">
                  <button
                    type="button"
                    role="tab"
                    data-theme-stage-tab="true"
                    aria-selected={factoryOrderSubTab === 'running'}
                    aria-pressed={factoryOrderSubTab === 'running'}
                    onClick={() => {
                      setFactoryOrderSubTab('running');
                      setOrderStatusFilter('ALL');
                    }}
                    className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                      factoryOrderSubTab === 'running' ? 'shadow-sm' : ''
                    }`}
                  >
                    <span>Running</span>
                    <span className="pipeline-stage-tab-count px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-mono font-bold">
                      {factoryOrderCounts.running}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    data-theme-stage-tab="true"
                    aria-selected={factoryOrderSubTab === 'completed'}
                    aria-pressed={factoryOrderSubTab === 'completed'}
                    onClick={() => {
                      setFactoryOrderSubTab('completed');
                      setOrderStatusFilter('ALL');
                    }}
                    className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                      factoryOrderSubTab === 'completed' ? 'shadow-sm' : ''
                    }`}
                  >
                    <span>Completed</span>
                    <span className="pipeline-stage-tab-count px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-mono font-bold">
                      {factoryOrderCounts.completed}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    data-theme-stage-tab="true"
                    aria-selected={factoryOrderSubTab === 'cancelled_rejected'}
                    aria-pressed={factoryOrderSubTab === 'cancelled_rejected'}
                    onClick={() => {
                      setFactoryOrderSubTab('cancelled_rejected');
                      setOrderStatusFilter('ALL');
                    }}
                    className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                      factoryOrderSubTab === 'cancelled_rejected' ? 'shadow-sm' : ''
                    }`}
                  >
                    <span>Cancelled</span>
                    <span className="pipeline-stage-tab-count px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-mono font-bold">
                      {factoryOrderCounts.cancelled + factoryOrderCounts.rejected}
                    </span>
                  </button>
                </div>

                <div className="text-xs text-slate-500 font-medium">
                  {factoryOrderSubTab === 'running' 
                    ? 'Active pipeline: confirmed, production, QC, packing & dispatch.' 
                    : factoryOrderSubTab === 'completed'
                    ? 'Genuinely completed factory orders with billing & history.'
                    : 'Terminal cancelled and rejected orders.'}
                </div>
              </div>

              {/* Universal Mobile & Desktop Filter Bar */}
              <UniversalOrderFilterBar
                search={orderSearchQuery}
                onSearchChange={setOrderSearchQuery}
                searchPlaceholder="Search order #, customer shop, city, product model..."
                sortOption={orderSortOption}
                onSortChange={setOrderSortOption}
                dueDaysFilter={dueDaysFilter}
                onDueDaysChange={handleDueDaysChange}
                compact
              />

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700">
                <span>Filtered orders: {filteredOrders.length}</span>
                <span>Filtered billed value: ₹{filteredBilledValue.toLocaleString('en-IN')}</span>
              </div>

              {/* Recharts Pie Chart - Order Status Distribution */}
              {orderStatusDistributionData.length > 0 && (
                <div data-theme-surface-level="2" className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-black text-sm sm:text-base text-slate-900 flex items-center gap-2">
                      <span>My Running Orders Status Distribution</span>
                      <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">Interactive Pie</span>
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
                  <p className="text-xs text-slate-500 mb-2">Click on any chart segment or legend item to instantly filter and view your running orders for that stage.</p>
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

              {filteredOrders.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No orders found for the selected stage.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredOrders.map((ord, orderIndex) => {
                    const latestRevision = ord.piRevisions && ord.piRevisions.length > 0 
                      ? ord.piRevisions[ord.piRevisions.length - 1] 
                      : ord.currentApprovedPi;
                    const isPiPending = ord.piRequired && ord.piStatus === 'PI_PENDING';
                    const isPiRevisionRequired = ord.piRequired && ord.piStatus === 'PI_REVISION_REQUIRED';
                    const isPiNeedsVerification = ord.piRequired && (ord.piStatus === 'PI_CREATED' || ord.piStatus === 'PI_VERIFICATION_PENDING');
                    const isPiApproved = ord.piRequired && ord.piStatus === 'PI_APPROVED';

                    return (
                      <div key={ord.id} id={`order-card-${ord.id}`} data-order-id={ord.masterOrderId || ord.id} data-theme-order-card="true" {...getOrderCardStateAttributes(ord)} className={`space-y-1.5 rounded-xl border border-slate-200 p-2.5 shadow-sm relative overflow-hidden xl:rounded-2xl xl:p-4 xl:space-y-3 ${getAlternatingOrderCardClass(orderIndex)}`}>
                        <div className="flex flex-col gap-1.5 border-b border-slate-100 pb-1.5">
                          <div className="flex min-w-0 items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const oid = String(ord.masterOrderId || ord.id);
                                    navigator.clipboard.writeText(oid);
                                    setCopyToast(`✓ Order ID #${oid} copied to clipboard!`);
                                    setTimeout(() => setCopyToast(''), 2500);
                                  }}
                                  title="Tap to copy Order ID"
                                  className={`shrink-0 font-mono text-[13px] font-extrabold text-amber-900 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 border border-amber-300 px-2 py-0.5 rounded cursor-pointer transition-colors ${isOrderCancelled(ord) ? 'cancelled-order-id' : ''}`}
                                >
                                  Order #{ord.id}
                                </button>
                                {ord.masterOrderId && ord.masterOrderId !== ord.id && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const oid = String(ord.masterOrderId);
                                      navigator.clipboard.writeText(oid);
                                      setCopyToast(`✓ Master Order ID #${oid} copied!`);
                                      setTimeout(() => setCopyToast(''), 2500);
                                    }}
                                    title="Tap to copy Master Order ID"
                                    className={`min-w-0 truncate text-[11px] font-mono text-slate-600 bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded cursor-pointer transition-colors ${isOrderCancelled(ord) ? 'cancelled-order-id' : ''}`}
                                  >
                                    Master #{ord.masterOrderId}
                                  </button>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                <OrderRouteBadge order={ord} />
                                <MixedPartStatuses order={ord} />
                              </div>
                              <div className="mt-1 truncate text-[15px] font-bold leading-tight text-slate-900">
                                {ord.shopName || ord.customerShopName || (ord.customerName ? `${ord.customerName} (+91 ${ord.customerMobile})` : ord.customerMobile || 'Customer Shop')}
                              </div>
                              {(ord.holdStatus === 'ON_HOLD' || ord.orderStatus === 'HOLD') && (
                                <span className="mt-0.5 inline-flex max-w-full truncate rounded border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                                  HOLD: {ord.holdReason || 'Operations Paused'}
                                </span>
                              )}
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                Placed: {ord.date} {ord.time} {ord.customerCity ? `• ${ord.customerCity}` : ''}
                              </p>
                            </div>
                            {(() => {
                              const status = getOrderStatusPresentation(ord);
                              const blockers = getOrderBlockingTaskDetails(ord);
                              return <div className="flex max-w-[52%] min-w-0 shrink-0 flex-col items-end gap-1">
                                <span
                                  className={`max-w-full break-words rounded px-2 py-1 text-right text-[10px] font-bold uppercase leading-tight ${status.className}`}
                                  title={`Current order status: ${status.label}`}
                                >
                                  {status.label}{status.key === 'completed' ? ' ✓' : ''}
                                </span>
                                {blockers.length > 0 && <>
                                  <div data-order-pending-blocker-chips className="flex max-w-full flex-wrap justify-end gap-1">
                                    {blockers.slice(0, 2).map((item, index) => <span key={`${item.code}-${index}`} className="max-w-full rounded-full border px-2 py-0.5 text-[9px] font-semibold leading-tight">
                                      Pending: {formatPendingBlockerLabel(item)}
                                    </span>)}
                                    {blockers.length > 2 && <span className="rounded-full border px-2 py-0.5 text-[9px] font-semibold">+{blockers.length - 2} more</span>}
                                  </div>
                                  <details className="max-w-full text-left">
                                    <summary data-order-pending-blocker-heading className="cursor-pointer text-[10px] font-semibold">Why This Order Is Still Running</summary>
                                    <section data-order-pending-blocker-panel className="mt-1 space-y-2 rounded-xl border p-2">
                                      {blockers.map((item, index) => <div key={`${item.code}-detail-${index}`} className="flex min-w-0 flex-col gap-0.5 text-[10px]">
                                        <div className="font-semibold">{formatPendingBlockerLabel(item)}</div>
                                        <p>{item.isLegacyDiagnostic ? 'Needs Admin review — no automatic clear action.' : item.actionHint}</p>
                                        {!item.isLegacyDiagnostic && <span data-order-pending-blocker-muted>Waiting on {item.ownerLabel}</span>}
                                      </div>)}
                                    </section>
                                  </details>
                                </>}
                              </div>;
                            })()}
                          </div>

                          <div className="flex min-w-0 items-center gap-1.5 flex-nowrap">
                            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
                            {!isOrderCancelled(ord) && (isPendingFactoryAcceptance(ord) || salesRepUser?.canEditOrders) ? (
                              <button
                                type="button"
                                onClick={() => handleStartEditOrder(ord)}
                                className="shrink-0 whitespace-nowrap px-2 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black rounded-lg shadow-2xs flex items-center gap-1 cursor-pointer transition-colors active:scale-95"
                                title={isPendingFactoryAcceptance(ord) ? "Edit Order items & instructions before Factory Acceptance" : "Edit running order items (Admin Rights)"}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit Order</span>
                              </button>
                            ) : (
                              <span className="shrink-0 whitespace-nowrap px-2 py-1 text-[10px] font-bold text-slate-500 bg-slate-100 rounded-lg border border-slate-200 flex items-center gap-1">
                                <Lock className="w-3 h-3 text-slate-400" />
                                <span>{isOrderCancelled(ord) ? 'Cancelled' : 'Locked'}</span>
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (setCurrentView) {
                                  setCurrentView('order-detail', ord.id);
                                } else {
                                  window.location.hash = `order-detail/${encodeURIComponent(String(ord.id))}`;
                                }
                              }}
                              className="shrink-0 whitespace-nowrap px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded-lg border border-slate-300 flex items-center gap-1 cursor-pointer transition-colors"
                              title="View Full Lifecycle & Audit Timestamps"
                            >
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              <span>Timeline</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setViewingPiOrder(ord)}
                              className="shrink-0 whitespace-nowrap px-2 py-1.5 bg-white hover:bg-amber-50 text-amber-800 text-[11px] font-bold rounded-lg border border-amber-300 flex items-center gap-1 cursor-pointer transition-colors"
                              title="View itemized order matrix"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Item Matrix</span>
                            </button>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenFactoryOrderWhatsApp(ord);
                              }}
                              title="Share this order with the customer on WhatsApp"
                              aria-label={`Share order ${ord.id} on WhatsApp`}
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-emerald-300 bg-white transition-colors hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                            >
                              <svg aria-hidden="true" viewBox="0 0 32 32" className="h-7 w-7">
                                <circle cx="16" cy="16" r="15" fill="#25D366" />
                                <path fill="#fff" d="M23.4 8.6A10.4 10.4 0 0 0 6.9 21.1L5.5 26.5l5.5-1.4A10.4 10.4 0 0 0 23.4 8.6ZM16 24.7a8.6 8.6 0 0 1-4.4-1.2l-.3-.2-3.3.9.9-3.2-.2-.3A8.6 8.6 0 1 1 16 24.7Zm4.7-6.4c-.3-.1-1.6-.8-1.9-.9-.3-.1-.5-.1-.7.2l-.9 1.1c-.2.2-.3.2-.6.1a7 7 0 0 1-2.1-1.3 7.7 7.7 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.3-.5c.1-.2 0-.4 0-.5l-.8-1.9c-.2-.5-.5-.4-.7-.4h-.6c-.2 0-.5.1-.8.4s-1 1-1 2.3 1 2.6 1.1 2.8c.1.2 2 3 4.8 4.2 1.8.8 2.5.9 3.4.8.5-.1 1.6-.7 1.8-1.3.2-.6.2-1.1.2-1.3-.1-.2-.3-.3-.5-.4Z" />
                              </svg>
                            </button>
                          </div>
                        </div>
                        <OrderCardItemMatrix order={ord} compact showTotalQuantity showQuotedPrice />

                        {/* COMMERCIAL DECISION / PI WORKFLOW PANEL */}
                        <details className="rounded-lg border border-slate-200 bg-slate-50">
                          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2 py-1 text-[12px] font-bold text-slate-700">
                            <span>Commercial / PI Actions</span>
                            <span className="min-w-0 max-w-[45%] truncate text-right font-mono text-[11px] text-slate-500">{ord.piStatus || (ord.piRequired ? 'PI required' : 'Not required')}</span>
                          </summary>
                        <div className="px-1 pb-1 pt-1">
                          {/* 1. Unassigned / Needs WON Decision */}
                          {(!ord.piRequired && ord.piStatus !== 'PI_NOT_REQUIRED') ? (
                            <div className="bg-amber-50 border border-amber-200 p-2 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <span className="text-[14px] font-bold text-amber-950 flex items-center gap-1.5">
                                  <FileText className="w-4 h-4 text-amber-600" />
                                  Mark WON & Route to Factory Floor
                                </span>
                                <p className="text-[13px] text-amber-800 mt-0.5">
                                  Factory dispatch is mandatory. Check "Make PI" if commercial payment milestones & accounting notice are required.
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                <label className="flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1 rounded-lg border border-amber-300 text-[14px] font-bold text-slate-800 shadow-2xs select-none">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(makePiChoices[ord.id])}
                                    onChange={(e) => setMakePiChoices(prev => ({ ...prev, [ord.id]: e.target.checked }))}
                                    className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                                  />
                                  <span>Make PI (Accounting Required)</span>
                                </label>

                                <button
                                  type="button"
                                  onClick={() => handleWonDecision(ord.id, Boolean(makePiChoices[ord.id]))}
                                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-[14px] rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
                                  <span>SEND TO FACTORY</span>
                                </button>
                              </div>
                            </div>
                          ) : ord.piStatus === 'PI_NOT_REQUIRED' ? (
                            <div className="flex items-center gap-2 text-[14px] font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                              <Package className="w-3.5 h-3.5 text-slate-500" />
                              <span>Direct Factory Order — Dispatched to Factory floor (No PI Required)</span>
                            </div>
                          ) : null}

                          {/* 2. PI In Progress / Review States */}
                          {ord.piRequired && (
                            <div className="mt-1 space-y-1">
                              {isPiPending && (
                                <div className="p-2 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2 text-[14px] text-amber-800 flex-wrap">
                                  <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-amber-600 animate-spin" />
                                    <span className="font-semibold">Queued in Accounting: Waiting for PI document generation & payment terms.</span>
                                  </div>
                                </div>
                              )}

                              {isPiRevisionRequired && (
                                <div className="p-2 bg-rose-50 border border-rose-200 rounded-xl space-y-1 text-[14px] text-rose-800">
                                  <div className="flex items-center gap-2 font-bold text-rose-900">
                                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                                    <span>PI Revision Required by Accounting</span>
                                  </div>
                                  <p className="text-slate-700 text-[13px] pl-6 italic">
                                    Reason: "{ord.piRejectionReason || (ord.piRevisions && ord.piRevisions[ord.piRevisions.length - 1]?.changeReason) || 'Order terms or pricing revision requested'}"
                                  </p>
                                </div>
                              )}

                              {isPiNeedsVerification && latestRevision && (
                                <div className="p-2 bg-blue-50 border border-blue-200 rounded-xl space-y-1 text-[14px]">
                                  <PiLinePriceTable revision={latestRevision} />
                                  {formatPiSplitShareMessage(latestRevision.paymentBreakdown) && (
                                    <p className="rounded-lg border border-blue-100 bg-white px-2 py-1 text-[13px] font-semibold text-slate-800 whitespace-pre-line">
                                      {formatPiSplitShareMessage(latestRevision.paymentBreakdown)}
                                    </p>
                                  )}
                                  <div className="flex items-center justify-between flex-wrap gap-2">
                                    <div className="flex items-center gap-1.5 font-bold text-blue-900">
                                      <FileText className="w-4 h-4 text-blue-600" />
                                      <span>New PI Revision #{latestRevision.revisionNumber} Ready for Verification</span>
                                    </div>
                                    <span className="text-[12px] text-slate-500">
                                      By: {latestRevision.createdBy} • {new Date(latestRevision.createdAt).toLocaleDateString()}
                                    </span>
                                  </div>

                                  <div className="bg-white p-1.5 rounded-lg border border-blue-100 space-y-1 text-slate-700">
                                    <div className="flex items-center justify-between">
                                      <span className="font-semibold">PI Document:</span>
                                      <button
                                        type="button"
                                        onClick={() => openDocumentViewer({
                                          url: latestRevision.piFileUrl,
                                          title: `Proforma Invoice (Rev #${latestRevision.revisionNumber})`,
                                          orderNumber: ord.masterOrderId || ord.id,
                                          customerName: ord.customerShopName || ord.customerName,
                                          shareMessage: formatPiSplitShareMessage(latestRevision.paymentBreakdown),
                                          paymentBreakdown: latestRevision.paymentBreakdown,
                                          readOnly: true,
                                          documentType: 'PI'
                                        })}
                                        className="text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 font-mono font-bold cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>View PI Document</span>
                                      </button>
                                    </div>
                                    <div>
                                      <span className="font-semibold block text-[13px] text-slate-500">Accounting Terms / Notice:</span>
                                      <p className="text-slate-800 italic bg-slate-50 p-1.5 rounded border border-slate-100 mt-0.5">
                                        "{latestRevision.accountingMessage}"
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex justify-between items-center gap-2 pt-1 flex-wrap">

                                    <div className="flex items-center gap-2 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRejectingPiOrder(ord);
                                          setPiRejectReasonSelect('Price Mismatch / Incorrect Rates');
                                          setPiRejectCustomNotes('');
                                          setPiRejectError('');
                                        }}
                                        className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-[14px] rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
                                      >
                                        <X className="w-3.5 h-3.5 text-rose-600" />
                                        <span>PI Reject</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setShareApprovedPiWithCustomer(false);
                                          setApprovingPiOrder(ord);
                                        }}
                                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[14px] rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 ring-2 ring-emerald-200"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>PI Accept</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {isPiApproved && latestRevision && (
                                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1 text-[14px]">
                                  <div className="flex items-center justify-between flex-wrap gap-2">
                                    <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                      <span>PI Revision #{latestRevision.revisionNumber} Approved ✓</span>
                                    </div>
                                    <span className="text-[12px] text-emerald-700 font-medium">
                                      Verified by {latestRevision.verifiedBy || 'Sales Rep'}
                                    </span>
                                  </div>

                                  <div className="bg-white p-1.5 rounded-lg border border-emerald-100 text-slate-700 space-y-1">
                                    <p className="text-[13px] text-slate-500 font-medium">Notice to customer:</p>
                                    <p className="text-slate-800 italic bg-slate-50 p-1.5 rounded border border-slate-100">
                                      "{latestRevision.accountingMessage}"
                                    </p>
                                  </div>

                                  <div className="flex justify-between items-center pt-1 flex-wrap gap-2">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => openDocumentViewer({
                                          url: latestRevision.piFileUrl,
                                          title: `Approved Proforma Invoice (Rev #${latestRevision.revisionNumber})`,
                                          orderNumber: ord.masterOrderId || ord.id,
                                          customerName: ord.customerShopName || ord.customerName,
                                          shareMessage: formatPiSplitShareMessage(latestRevision.paymentBreakdown),
                                          documentType: 'PI'
                                        })}
                                        className="text-[14px] text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 font-bold cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>View PI File</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        </details>

                        {/* FACTORY STAGE PROGRESS & PHOTO ASSETS */}
                        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            {/* Stage Photos Grid (Packing, Parcel, Bilty, Material) */}
                            <OrderStagePhotosGrid thumbnailPreviewsOnly 
                              order={ord} 
                              variant="compact" 
                              showTitle={false} 
                            />
                          </div>

                          {/* Billing & Invoices: Strictly show only Final Billed Tax Invoices */}
                          {ord.deliveryParts && ord.deliveryParts.length > 0 ? (
                            <div className="flex items-center gap-1.5 text-xs text-indigo-800 font-bold bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200">
                              <span>Split Billing: {ord.deliveryParts.length} Parts</span>
                              <span>(Final Inv Total: ₹{ord.deliveryParts.reduce((sum, p) => sum + (p.invoiceAmount || 0), 0).toLocaleString('en-IN')})</span>
                            </div>
                          ) : ord.invoiceNumber && ord.invoiceAmount ? (
                            <div className="flex items-center gap-1.5 text-xs text-emerald-800 font-bold bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                              <span>Invoice #{ord.invoiceNumber}</span>
                              <span>• Final Billed: ₹{ord.invoiceAmount.toLocaleString('en-IN')}</span>
                              {ord.invoicePdfUrl && (
                                <button
                                  type="button"
                                  onClick={() => openDocumentViewer({
                                    url: ord.invoicePdfUrl,
                                    title: `Tax Invoice #${ord.invoiceNumber}`,
                                    orderNumber: ord.masterOrderId || ord.id,
                                    customerName: ord.customerShopName || ord.customerName,
                                    documentType: 'INVOICE'
                                  })}
                                  className="text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer font-bold ml-1 text-xs"
                                  title="View Invoice in Gallery Viewer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Invoice</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                              <Clock className="w-3 h-3 text-slate-400" />
                              <span>Billing Pending (Accounts Department)</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'orders' && <InlineLoadMoreButton hasMore={hasOlderOrders} loading={loadingOlderOrders} onClick={() => { void loadOlderOrders(); }} label="Load more orders" loadingLabel="Loading orders…" />}

      {/* TAB 5: PROFILE & CHANGE PASSWORD */}
          {activeTab === 'profile' && (
            <StaffProfileSettingsSection roleName="Sales Representative" />
          )}

          {/* TAB 6: ALL COMPANY RUNNING ORDERS (STOCK PLANNING REFERENCE) */}
          {activeTab === 'company_running_orders' && (
            <CompanyRunningOrdersTab isSalesHead={isSalesHead} />
          )}

          {/* TAB 7: SALES HEAD TEAM OVERVIEW */}
          {activeTab === 'team' && isSalesHead && (
            <SalesHeadTeamOverview setCurrentView={setCurrentView} />
          )}

        </div>
        )}

      </main>

      {/* Add Customer Modal */}
      <AddCustomerModal
        isOpen={isAddCustomerModalOpen}
        onClose={() => setIsAddCustomerModalOpen(false)}
        onCustomerAdded={(newCustomer) => {
          setCustomers(prev => [newCustomer, ...prev]);
        }}
        currentRep={salesRepUser}
      />

      {/* Rejection Modal */}
      {rejectingInquiry && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain my-auto sm:my-0 p-6 space-y-4 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-red-600">
                <XCircle className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">Reject Inquiry</h3>
              </div>
              <button
                type="button"
                onClick={() => setRejectingInquiry(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1 text-xs text-slate-600">
              <p>
                <strong>Inquiry:</strong> Model {rejectingInquiry.modelNumber || rejectingInquiry.productModel} - {rejectingInquiry.productName}
              </p>
              <p>
                <strong>Customer:</strong> {rejectingInquiry.shopName || rejectingInquiry.name} (+91 {rejectingInquiry.phone || rejectingInquiry.customerMobile})
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Rejection Reason *
                </label>
                <select
                  value={selectedRejectReason}
                  onChange={(e) => setSelectedRejectReason(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-xl bg-white font-semibold outline-none focus:ring-2 focus:ring-red-500"
                >
                  {REJECTION_REASONS.map((r, i) => (
                    <option key={i} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Additional Remarks / Notes
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Client purchased 50W from ABC Lighting due to 5% price difference..."
                  value={rejectNotes}
                  onChange={(e) => setRejectNotes(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingInquiry(null)}
                data-theme-button="danger" className="px-4 py-2 rounded-xl border border-rose-700 bg-rose-600 text-white hover:bg-rose-700 font-semibold text-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingReject}
                onClick={handleConfirmRejection}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isSubmittingReject ? 'Saving...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shared customer edit form also used by Accounting customer management */}
      {editingCustomer && (
        <CustomerEditModal
          customer={editingCustomer}
          currentRep={salesRepUser}
          editorName={salesRepUser?.name}
          editorRole="sales_rep"
          onClose={() => setEditingCustomer(null)}
          onSaved={(updatedCustomer) => {
            setCustomers(prev => prev.map(customer =>
              customer.id === updatedCustomer.id ? { ...customer, ...updatedCustomer } : customer
            ));
            setEditingCustomer(null);
          }}
        />
      )}

      {approvingPiOrder && (
        <div className="fixed inset-0 z-[90] flex items-start sm:items-center justify-center bg-slate-950/70 p-2 sm:p-4 pt-14 sm:pt-4 backdrop-blur-sm overflow-y-auto">
          <form
            onSubmit={async event => {
              event.preventDefault();
              await handleVerifyPi(approvingPiOrder.id, shareApprovedPiWithCustomer);
            }}
            className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain my-auto sm:my-0 space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 text-slate-900 shadow-2xl"
          >
            <div>
              <div className="text-[10px] font-black uppercase tracking-wide text-emerald-700">Final PI Approval</div>
              <h3 className="mt-1 text-lg font-black">Approve PI for {approvingPiOrder.customerShopName || approvingPiOrder.customerName || 'Customer'}</h3>
              <p className="mt-1 text-xs text-slate-600">Order #{approvingPiOrder.masterOrderId || approvingPiOrder.id}</p>
            </div>

            <label className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-slate-800">
              <input
                type="checkbox"
                checked={shareApprovedPiWithCustomer}
                onChange={event => setShareApprovedPiWithCustomer(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-blue-700"
              />
              <span><strong>Allow customer to view this approved PI in their account.</strong><br />The Admin master control must also be ON. Invoice amounts remain hidden from the customer account.</span>
            </label>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button type="button" disabled={piApprovalSubmitting} onClick={() => setApprovingPiOrder(null)} data-theme-button="danger" className="rounded-lg border border-rose-700 bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700">Cancel</button>
              <button type="submit" disabled={piApprovalSubmitting} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-black text-white hover:bg-emerald-800 disabled:opacity-50">{piApprovalSubmitting ? 'Approving…' : 'Approve PI'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Reject PI & Request Revision Modal */}
      {rejectingPiOrder && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 z-[90] overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain my-auto sm:my-0 p-5 space-y-4 shadow-2xl border border-rose-200 text-slate-900 animate-in fade-in-50 zoom-in-95 duration-150">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 text-rose-800 border border-rose-200">
                    PI Rejection Gate
                  </span>
                  <span className="font-mono text-xs text-slate-500 font-bold">
                    Order #{rejectingPiOrder.masterOrderId || rejectingPiOrder.id}
                  </span>
                </div>
                <h3 className="font-bold text-base text-slate-900 mt-1">
                  Reject PI & Request Revision
                </h3>
                <p className="text-xs text-slate-500">
                  This PI will be rejected and sent back to Accounting as a high-priority revision request.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setRejectingPiOrder(null)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRejectPi} className="space-y-3.5">
              {piRejectError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{piRejectError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Primary Rejection Reason <span className="text-rose-500">*</span>
                </label>
                <select
                  value={piRejectReasonSelect}
                  onChange={(e) => setPiRejectReasonSelect(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-rose-500 font-semibold cursor-pointer"
                >
                  <option value="Price Mismatch / Incorrect Rates">Price Mismatch / Incorrect Rates</option>
                  <option value="Quantity / Item Specification Error">Quantity / Item Specification Error</option>
                  <option value="Customer Requested Spec Change">Customer Requested Spec Change</option>
                  <option value="Payment Terms Need Amendment">Payment Terms Need Amendment</option>
                  <option value="Delivery Lead Time Unacceptable">Delivery Lead Time Unacceptable</option>
                  <option value="Missing Tax / GST Details">Missing Tax / GST Details</option>
                  <option value="Other Discrepancy">Other Discrepancy</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Specific Remarks & Instructions for Accounting <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={piRejectCustomNotes}
                  onChange={(e) => setPiRejectCustomNotes(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-rose-500"
                  placeholder="Explain exactly what needs to be changed in the revised PI (e.g., Change rate of HOC-STR-100W from ₹1,450 to ₹1,380 as agreed)..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRejectingPiOrder(null)}
                  data-theme-button="danger" className="px-4 py-2 rounded-xl border border-rose-700 bg-rose-600 text-white hover:bg-rose-700 font-semibold text-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={piRejectSubmitting}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {piRejectSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending to Accounting...</span>
                    </>
                  ) : (
                    <span>Confirm Rejection & Send to Accounting</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Inquiry PI & Request Revision Modal */}
      {rejectingInquiryForPi && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain my-auto sm:my-0 p-5 space-y-4 shadow-2xl border border-rose-200 text-slate-900 animate-in fade-in-50 zoom-in-95 duration-150">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 text-rose-800 border border-rose-200">
                    Inquiry PI Rejection
                  </span>
                  <span className="font-mono text-xs text-slate-500 font-bold">
                    Inquiry #{rejectingInquiryForPi.id}
                  </span>
                </div>
                <h3 className="font-bold text-base text-slate-900 mt-1">
                  Reject Inquiry PI & Request Revision
                </h3>
                <p className="text-xs text-slate-500">
                  This Estimate PI will be returned to Accounting "Inquiry PI Pending" queue for revision. Ahead pipeline stages will remain locked.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setRejectingInquiryForPi(null)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmInquiryPiReject} className="space-y-3.5">
              {inquiryPiRejectError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{inquiryPiRejectError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Primary Rejection Reason <span className="text-rose-500">*</span>
                </label>
                <select
                  value={inquiryPiRejectReasonSelect}
                  onChange={(e) => setInquiryPiRejectReasonSelect(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-rose-500 font-semibold cursor-pointer"
                >
                  <option value="Price Mismatch / Incorrect Rates">Price Mismatch / Incorrect Rates</option>
                  <option value="Quantity / Item Specification Error">Quantity / Item Specification Error</option>
                  <option value="Customer Requested Rate Revision">Customer Requested Rate Revision</option>
                  <option value="Payment Terms Need Amendment">Payment Terms Need Amendment</option>
                  <option value="Delivery Lead Time Unacceptable">Delivery Lead Time Unacceptable</option>
                  <option value="Missing Tax / GST Details">Missing Tax / GST Details</option>
                  <option value="Other Discrepancy">Other Discrepancy</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Specific Remarks & Instructions for Accounting <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={inquiryPiRejectCustomNotes}
                  onChange={(e) => setInquiryPiRejectCustomNotes(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-rose-500"
                  placeholder="Explain why the Inquiry PI is rejected and what Accounting needs to correct (e.g. Rate for 50W flood light should be ₹820 instead of ₹950)..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRejectingInquiryForPi(null)}
                  data-theme-button="danger" className="px-4 py-2 rounded-xl border border-rose-700 bg-rose-600 text-white hover:bg-rose-700 font-semibold text-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inquiryPiRejectSubmitting}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {inquiryPiRejectSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending to Accounting...</span>
                    </>
                  ) : (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>Reject & Send to Accounting</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert Inquiry to Factory Order Modal */}
      <ConvertInquiryModal
        isOpen={!!convertingInquiry}
        onClose={() => setConvertingInquiry(null)}
        enquiry={convertingInquiry}
        onConverted={(newOrder) => {
          if (newOrder) {
            setOrders(prev => [newOrder, ...prev]);
          }
          if (convertingInquiry) {
            setInquiries(prev => prev.map(i => i.id === convertingInquiry.id ? { ...i, status: 'converted' } : i));
          }
          setConvertingInquiry(null);
          loadRepData(false);
        }}
        userRole="sales_rep"
        userName={salesRepUser?.name || 'Sales Representative'}
      />

      {/* Quick Modal: Add Item / Row to Inquiry */}
      {isAddItemModalOpen && targetInquiryForNewItem && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 z-50 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[calc(100dvh-2rem)] my-auto sm:my-0 overflow-y-auto overscroll-contain shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150">
            <div className="bg-slate-950 text-white p-4 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-white">+ Add Item to Inquiry</h3>
                  <p className="text-[11px] text-slate-400">
                    {targetInquiryForNewItem.customerShopName || targetInquiryForNewItem.customerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddItemModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddNewItemToInquiry} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Supply Type *
                </label>
                <select
                  aria-label="New inquiry item supply type"
                  value={newItemSupplyType}
                  onChange={(e) => {
                    const supplyType = normalizeSupplyType(e.target.value);
                    setNewItemSupplyType(supplyType);
                    setNewItemUnit(getDefaultOrderUnit(supplyType, newItemVariant));
                  }}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-black uppercase tracking-wide text-slate-900 cursor-pointer"
                >
                  {orderSupplyTypes.map(st => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Model Number / Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={newItemModel}
                  onChange={(e) => setNewItemModel(e.target.value)}
                  placeholder="e.g. Model 103 or 208 TRIMLESS"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-bold text-slate-900"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Specifications / Variant (Optional)
                </label>
                <OrderItemSuggestionInput supplyType={newItemSupplyType} value={newItemVariant} onChange={setNewItemVariant} onUnitChange={setNewItemUnit} placeholder="e.g. 18W · Round · White Body · 3IN1 CCT" className="relative w-full" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Quantity *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    required
                    placeholder="Qty"
                    value={newItemQuantity}
                    onKeyDown={blockNonIntegerQuantityKeys}
                    onChange={(e) => setNewItemQuantity(sanitizeIntegerQuantityInput(e.target.value))}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Unit *
                  </label>
                  <input
                    data-unit-select="true"
                    aria-label="New inquiry item unit"
                    value={normalizeShortUnit(newItemUnit)}
                    readOnly
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-center text-slate-800 cursor-default"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddItemModalOpen(false)}
                  data-theme-button="danger" className="px-4 py-2 rounded-xl border border-rose-700 bg-rose-600 text-white hover:bg-rose-700 font-semibold text-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingItem || !newItemModel.trim() || !(parseInt(newItemQuantity, 10) >= 1)}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isAddingItem ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Add Item Row</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}



      {/* Modal: View Itemized Proforma Invoice Matrix for Inquiry */}
      {viewingPiInquiry && (
        <div 
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 z-50 animate-in fade-in duration-150 overflow-y-auto"
          onClick={() => setViewingPiInquiry(null)}
        >
          <div 
            className="bg-white rounded-3xl max-w-4xl w-full my-auto sm:my-0 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] overflow-hidden shadow-2xl border border-slate-300 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-950 text-white p-3 sm:px-4 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-400" />
                <h3 className="font-extrabold text-sm sm:text-base text-white">
                  Master Order Product Matrix - Inquiry #{viewingPiInquiry.id}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingPiInquiry(null)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              <ProformaInvoiceMatrixView
                title="Master Order Product Matrix"
                referenceId={viewingPiInquiry.id}
                customerName={viewingPiInquiry.customerName}
                customerShopName={viewingPiInquiry.customerShopName || viewingPiInquiry.companyName}
                customerCity={viewingPiInquiry.city}
                customerMobile={viewingPiInquiry.customerMobile || viewingPiInquiry.customerPhone}
                salesRepName={viewingPiInquiry.salesRepName}
                date={viewingPiInquiry.date}
                time={viewingPiInquiry.time}
                statusBadge={viewingPiInquiry.inquiryPiStatus || 'DELIVERABLE MATRIX'}
                items={
                  viewingPiInquiry.inquiryItems && viewingPiInquiry.inquiryItems.length > 0
                    ? viewingPiInquiry.inquiryItems
                    : [{
                        productName: viewingPiInquiry.productName || viewingPiInquiry.productModel || 'Standard Commercial Fitting',
                        modelNumber: viewingPiInquiry.modelNumber || 'HOC-SPEC-01',
                        variant: viewingPiInquiry.selectedVariant || (viewingPiInquiry as any).specs,
                        quantity: Number(viewingPiInquiry.quantity) || 1,
                        isRejected: false
                      }]
                }
                terms={viewingPiInquiry.inquiryPiInstructions}
                shareMessage={formatPiSplitShareMessage((viewingPiInquiry as any).inquiryPiPaymentBreakdown)}
                piFileUrl={viewingPiInquiry.inquiryPiFileUrl}
              />
            </div>

            <div className="bg-slate-50 p-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingPiInquiry(null)}
                className="px-5 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl shadow-xs hover:bg-slate-800 transition-colors"
              >
                Close Matrix
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: View Itemized Proforma Invoice Matrix for Master Order */}
      {viewingPiOrder && (
        <div 
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 z-50 animate-in fade-in duration-150 overflow-y-auto"
          onClick={() => setViewingPiOrder(null)}
        >
          <div 
            className="bg-white rounded-3xl max-w-4xl w-full my-auto sm:my-0 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] overflow-hidden shadow-2xl border border-slate-300 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-950 text-white p-4 px-5 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-400" />
                <h3 className="font-extrabold text-sm sm:text-base text-white">
                  Master Order Product Matrix - Order #{viewingPiOrder.masterOrderId || viewingPiOrder.id}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingPiOrder(null)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              <ProformaInvoiceMatrixView
                title="Master Order Product Matrix"
                referenceId={viewingPiOrder.masterOrderId || viewingPiOrder.id}
                customerName={viewingPiOrder.customerName}
                customerShopName={viewingPiOrder.customerShopName || viewingPiOrder.shopName}
                customerCity={viewingPiOrder.customerCity || viewingPiOrder.city}
                customerMobile={viewingPiOrder.customerMobile}
                salesRepName={viewingPiOrder.salesRepName}
                date={viewingPiOrder.date}
                time={viewingPiOrder.time}
                statusBadge={viewingPiOrder.piStatus || 'CONFIRMED MATRIX'}
                items={viewingPiOrder.items || []}
                terms={viewingPiOrder.piRevisions?.[viewingPiOrder.piRevisions.length - 1]?.accountingMessage || viewingPiOrder.piInstructions}
                shareMessage={formatPiSplitShareMessage(viewingPiOrder.piRevisions?.[viewingPiOrder.piRevisions.length - 1]?.paymentBreakdown)}
                piFileUrl={viewingPiOrder.piRevisions?.[viewingPiOrder.piRevisions.length - 1]?.piFileUrl}
              />
            </div>

            <div className="bg-slate-50 p-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingPiOrder(null)}
                className="px-5 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl shadow-xs hover:bg-slate-800 transition-colors"
              >
                Close Matrix
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Order Pre-Factory Acceptance */}
      {editingOrder && (
        <div 
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 z-50 animate-in fade-in duration-150 overflow-y-auto"
          onClick={() => {
            if (!isSavingOrderEdit) setEditingOrder(null);
          }}
        >
          <div 
            className="bg-white rounded-3xl max-w-4xl w-full my-auto sm:my-0 max-h-[calc(100dvh-4.5rem)] lg:max-h-[88vh] overflow-hidden shadow-2xl border border-slate-300 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div data-theme-navigation className="bg-slate-950 text-white p-4 px-5 flex items-center justify-between border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Pencil className="w-4 h-4 text-amber-400" />
                  <h3 className="font-extrabold text-sm sm:text-base text-white">
                    Edit Order #{editingOrder.id}
                  </h3>
                  <span data-theme-foreground="fixed" className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Pre-Factory Stage
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Client: <strong className="text-slate-200">{editingOrder.customerShopName || editingOrder.customerName}</strong> • Editing allowed prior to Factory floor acceptance.
                </p>
              </div>
              <button
                type="button"
                data-theme-button="close"
                aria-label="Close edit order modal"
                onClick={() => {
                  if (!isSavingOrderEdit) setEditingOrder(null);
                }}
                disabled={isSavingOrderEdit}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveOrderEdit} className="p-3 sm:p-4 overflow-y-auto space-y-3 flex-1 text-xs">
              {orderEditError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{orderEditError}</span>
                </div>
              )}

              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-1">
                <label className="font-extrabold text-amber-950 text-xs block">Select Customer for Order #{editingOrder.masterOrderId || editingOrder.id}</label>
                <select data-edit-order-customer-select="true" value={editCustomerId} onChange={event => setEditCustomerId(event.target.value)} className="w-full min-h-11 px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-sm text-slate-900">
                  <option value="__current__">{editingOrder.customerShopName || editingOrder.shopName || editingOrder.customerName || 'Keep current customer'}</option>
                  {sortCustomersAZ(editCustomerOptions.filter(customer => customer.status !== 'inactive' || customer.id === editingOrder.customerId)).map(customer => (
                    <option key={customer.id} value={customer.id}>{customer.shopName || customer.fullName || 'Customer'} · {customer.city || 'City not set'} · {customer.mobile || 'No mobile'}</option>
                  ))}
                </select>
                <p className="text-[10px] text-amber-800 font-medium">Choose a customer account to update the customer details on this order.</p>
              </div>

              <OrderEditItemsEditor items={editOrderItems} onItemsChange={setEditOrderItems} showPriceFields={showPriceFields} onShowPriceFieldsChange={setShowPriceFields} />
              {/* Instructions */}
              <div>
                <label className="font-extrabold text-slate-900 text-xs block mb-1">
                  Production, Packaging & Delivery Instructions
                </label>
                <textarea
                  rows={3}
                  value={editOrderInstructions}
                  onChange={(e) => setEditOrderInstructions(e.target.value)}
                  placeholder="Add specific packaging, dispatch dates, or custom remarks..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-medium focus:bg-white focus:ring-1 focus:ring-amber-500 outline-none text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 pt-2 text-xs font-bold">
                <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={needChangeInPi} onChange={event => { setNeedChangeInPi(event.target.checked); if (!event.target.checked) setGeneratePiHere(false); }} className="h-4 w-4" />Need to Change in Proforma Invoice</label>
                <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={generatePiHere} onChange={event => { setGeneratePiHere(event.target.checked); if (event.target.checked) setNeedChangeInPi(true); }} className="h-4 w-4" />Generate PI Here</label>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  disabled={isSavingOrderEdit}
                  data-theme-button="danger" className="px-4 py-2 rounded-xl border border-rose-700 bg-rose-600 text-white hover:bg-rose-700 font-bold text-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingOrderEdit || editOrderItems.length === 0}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5 transition-all"
                >
                  {isSavingOrderEdit ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Order Updates</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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

      {copyToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-950 text-amber-300 border border-amber-500/50 px-4 py-3 rounded-2xl shadow-2xl text-xs font-bold flex items-center gap-2.5 animate-in slide-in-from-bottom duration-200">
          <Copy className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{copyToast}</span>
        </div>
      )}

      {/* Floating Place Custom Order Modal for Sales Representative */}
      <CustomOrderFloatingModal />
      {piFlowTarget && (
        <GenerateHerePIFlow
          target={piFlowTarget}
          actorName={salesRepUser?.name || 'Sales Representative'}
          onComplete={() => loadRepData(false)}
          onDismiss={() => setPiFlowTarget(null)}
        />
      )}
      {piBlockerCompletionOrder ? (
        <div data-sales-pi-full-page-blocker="approved" className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/90 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="pi-blocker-approved-title" className="w-full max-w-xl rounded-3xl border border-emerald-300 bg-white p-6 text-slate-900 shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><CheckCircle2 className="h-9 w-9" /></div>
            <h2 id="pi-blocker-approved-title" className="text-center text-xl font-black">Proforma Invoice Approved</h2>
            <p className="mt-2 text-center text-sm text-slate-600">Order #{piBlockerCompletionOrder.masterOrderId || piBlockerCompletionOrder.id} is approved. You may share the approved PI with the customer or continue to your dashboard.</p>
            <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => { void handleShareApprovedPiWhatsApp(piBlockerCompletionOrder); }} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-blue-700 bg-blue-700 px-4 py-3 text-sm font-bold text-white"><FileText className="h-4 w-4" />Share PI with Customer</button>
              <button type="button" onClick={() => { setPiBlockerCompletionOrder(null); void refreshPiApprovalBlockers(); }} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-900 bg-slate-900 px-4 py-3 text-sm font-bold text-white">Continue to Dashboard <ChevronRight className="h-4 w-4" /></button>
            </div>
          </section>
        </div>
      ) : piApprovalBlockerOrders.length > 0 ? (() => {
        const order = piApprovalBlockerOrders[0];
        const latestRevision = Array.isArray(order.piRevisions) && order.piRevisions.length ? order.piRevisions[order.piRevisions.length - 1] : undefined;
        const piUrl = latestRevision?.piFileUrl || order.piFileUrl;
        const piStatus = String(order.piStatus || '').toUpperCase();
        const readyForSalesReview = Boolean(piUrl) &&
          !['PI_PENDING', 'PI_REVISION_REQUIRED', 'PI_REJECTED'].includes(piStatus) &&
          (latestRevision
            ? !(latestRevision.verified && latestRevision.isCurrentApproved)
            : piStatus !== 'PI_APPROVED');
        const waitingForAccounting = !readyForSalesReview;
        return (
          <div data-sales-pi-full-page-blocker="pending" className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/90 p-3 sm:p-6 backdrop-blur-sm">
            <section role="dialog" aria-modal="true" aria-labelledby="pi-blocker-title" className="w-full max-w-2xl rounded-3xl border border-amber-300 bg-white p-5 text-slate-900 shadow-2xl sm:p-7">
              <div className="mb-4 flex items-center justify-center gap-2 text-amber-700"><Lock className="h-5 w-5" /><span className="text-xs font-black uppercase tracking-[0.16em]">Action Required · Dashboard Locked</span></div>
              <h2 id="pi-blocker-title" className="text-center text-xl font-black sm:text-2xl">Proforma Invoice Approval Pending</h2>
              <p className="mx-auto mt-2 max-w-xl text-center text-sm leading-relaxed text-slate-600">This order has reached Dispatch / Delivery, but its latest Proforma Invoice has not been approved. Complete the PI review before continuing to other dashboard work.</p>
              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><div className="text-[10px] font-bold uppercase text-slate-500">Order Reference</div><div className="mt-1 font-mono text-lg font-black">#{order.masterOrderId || order.id}</div></div>
                  <span className="rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-[10px] font-black uppercase text-amber-900">{piStatus.replace(/_/g, ' ')}</span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                  <div><span className="text-slate-500">Customer</span><div className="font-bold">{order.customerShopName || order.customerName || 'Customer'}</div></div>
                  <div><span className="text-slate-500">Assigned Sales Rep</span><div className="font-bold">{order.salesRepName || 'Sales Team'}</div></div>
                </div>
                {order.piRejectionReason && <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-800"><strong>Previous rejection:</strong> {order.piRejectionReason}</p>}
              </div>
              {waitingForAccounting ? (
                <div role="status" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-center text-sm font-semibold text-amber-950">
                  {piStatus === 'PI_REVISION_REQUIRED' || piStatus === 'PI_REJECTED'
                    ? 'The previous PI was rejected and returned to Accounting. The dashboard will remain locked until Accounting issues a revised PI and you approve it.'
                    : 'Accounting has not issued the PI yet. The dashboard will remain locked until the PI is issued and approved.'}
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button type="button" disabled={!piUrl} onClick={() => piUrl && openDocumentViewer({ url: piUrl, title: `Proforma Invoice · Order #${order.masterOrderId || order.id}`, orderNumber: order.masterOrderId || order.id, customerName: order.customerShopName || order.customerName, customerPhone: order.customerMobile, paymentBreakdown: (latestRevision as any)?.paymentBreakdown || order.piPaymentBreakdown, documentType: 'PI', readOnly: true })} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-400 bg-white px-3 py-3 text-sm font-bold text-slate-800 disabled:cursor-not-allowed disabled:opacity-40"><Eye className="h-4 w-4" />View PI</button>
                  <button type="button" onClick={() => { setOrders(prev => prev.some(item => item.id === order.id) ? prev.map(item => item.id === order.id ? order : item) : [...prev, order]); setApprovingPiOrder(order); setShareApprovedPiWithCustomer(false); }} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-700 bg-emerald-700 px-3 py-3 text-sm font-bold text-white"><CheckCircle2 className="h-4 w-4" />Accept PI</button>
                  <button type="button" onClick={() => { setRejectingPiOrder(order); setPiRejectReasonSelect('Price Mismatch / Incorrect Rates'); setPiRejectCustomNotes(''); setPiRejectError(''); }} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-rose-700 bg-rose-700 px-3 py-3 text-sm font-bold text-white"><XCircle className="h-4 w-4" />Reject PI</button>
                </div>
              )}
              <p className="mt-4 text-center text-[11px] text-slate-500">This blocking notice applies only to dispatched/delivered orders in your authorized sales scope. It will clear after the latest PI revision is approved.</p>
            </section>
          </div>
        );
      })() : null}
      <NotificationCenter />
      </div>
    </div>
  );
};


