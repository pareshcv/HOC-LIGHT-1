Warning: truncated output (original token count: 69872)
Total output lines: 4861

import { getDefaultItemTaxPercentage, parseItemTaxPercentage, type ItemTaxPercentage } from '../utils/orderItemTax';
import { fetchOrderWrite } from '../utils/orderWriteIdempotency';
import { useEnsureQueueRows } from '../hooks/useEnsureQueueRows';
import { InlineLoadMoreButton } from '../components/common/InlineLoadMoreButton';
import { MonthSelect } from '../components/dashboard/MonthSelect';
import { onAppDataRefresh, registerBackgroundRefresh } from '../utils/appDataRefresh';
import { useHorizontalScrollRetention } from '../hooks/useHorizontalScrollRetention';
import { PiLinePriceTable } from '../components/dashboard/PiLinePriceTable';
import { formatPiSplitShareMessage } from '../utils/piShareMessage';
import React, { useState, useEffect, useRef, useMemo, startTransition } from 'react';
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
    const lockedStages = ['packing', 'packed', 'parcel_packed', 'dispatch', 'completed'];
    if (salesRepUser?.canEditOrders && (lockedStages.includes(ord.factoryStage || '') || ord.orderStatus === 'dispatched' || ord.orderStatus === 'completed')) {
      alert("Order is locked in packing, dispatch, or completed stage and cannot be modified.");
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
      const hasMore = Boole…39872 tokens truncated…ocus-visible:outline-emerald-600"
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
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 z-50 overflow-y-auto">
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
      <NotificationCenter />
      </div>
    </div>
  );
};


