import { PiLinePriceTable } from '../components/dashboard/PiLinePriceTable';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useDocumentViewer } from '../context/DocumentViewerContext';
import { Customer, EnquiryRecord, OrderRecord, EnquiryStatus } from '../types';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { CustomOrderFloatingModal } from '../components/CustomOrderFloatingModal';
import { 
  usePipelineMonthFilter, 
  isItemInSelectedMonth, 
  sortByOldestFirst,
  sortByNewestFirst,
  getItemTimestamp
} from '../utils/pipelineDateUtils';
import { UniversalOrderFilterBar } from '../components/dashboard/UniversalOrderFilterBar';
import { CompanyRunningOrdersTab } from '../components/dashboard/CompanyRunningOrdersTab';
import { UniversalOrderSortOption, sortOrdersUniversally } from '../utils/orderSortingUtils';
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
import { DynamicBrandLogo } from '../components/logos/DynamicBrandLogo';
import { ConvertInquiryModal } from '../components/ConvertInquiryModal';
import { ProformaInvoiceMatrixView } from '../components/dashboard/ProformaInvoiceMatrixView';
import { EnquiryReminderModal } from '../components/EnquiryReminderModal';
import { FollowupReminderBanner } from '../components/dashboard/FollowupReminderBanner';
import { NotificationCenter } from '../components/dashboard/NotificationCenter';
import { getNotificationCategory, getNotificationCategoryForTab, highlightNotificationTarget, useNotificationCategoryRead, useNotificationTargetListener } from '../utils/notificationNavigation';
import { PhotoUploadInput } from '../components/common/PhotoUploadInput';
import { UserAvatar } from '../components/common/UserAvatar';
import { OrderStagePhotosGrid } from '../components/dashboard/OrderStagePhotosGrid';
import { ShopCardTitle } from '../components/dashboard/ShopCardTitle';
import { UniversalOrderSearchPage } from './UniversalOrderSearchPage';
import { normalizeSupplyType, SupplyType, formatUniversalItemLine, parseUniversalItemLine, isOrderCancelled } from '../utils/universalOrderItemUtils';
import { getAlternatingOrderCardClass } from '../utils/universalOrderItemUtils';
import { getOrderStatusDistribution, getOrderStatusPresentation, classifyFactoryOrderTab } from '../utils/crmOrderStatusUtils';
import { SalesHeadTeamOverview } from './SalesHeadTeamOverview';
import { SalesCrmMasterHub } from '../components/crm/SalesCrmMasterHub';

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

export const DEFAULT_UNITS = [
  'Pcs',
  'Mtrs',
  'Kgs',
  'Ft',
  'Gms',
  'Sets',
  'Kits',
  'Boxes',
  'Rolls'
];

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
      const isCustom = fallbackModel === 'Finish' || fallbackModel === 'SKD' || fallbackModel === 'Housing' || fallbackModel.toUpperCase().startsWith('CUSTOM-');
      const unitMatch = fallbackVariant?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i);
      const resolvedSupply = fallbackModel === 'Housing' ? 'Housing' : (fallbackModel === 'SKD' ? 'SKD' : 'Finish');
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

    let itemType = 'Finish';
    if (/^(?:Complete\s+SKD|SKD)\b/i.test(content)) {
      itemType = 'SKD';
      content = content.replace(/^(?:Complete\s+SKD|SKD)\s*[·•|:-]?\s*/i, '').trim();
    } else if (/^Finish\b/i.test(content)) {
      itemType = 'Finish';
      content = content.replace(/^Finish\s*[·•|:-]?\s*/i, '').trim();
    } else if (/^Housing\b/i.test(content)) {
      itemType = 'Housing';
      content = content.replace(/^Housing\s*[·•|:-]?\s*/i, '').trim();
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
    const isCustom = fallbackModel === 'Finish' || fallbackModel === 'SKD' || fallbackModel === 'Housing' || fallbackModel.toUpperCase().startsWith('CUSTOM-');
    const unitMatch = fallbackVariant?.match(/\b(\d+)\s*(Mtrs|Mtr|Meter|Meters|Kgs|Kg|Ft|Gms|Sets|Set|Kits|Kit|Boxes|Box|Rolls|Roll|Pcs|Pieces)\b/i);
    const resolvedSupply = fallbackModel === 'Housing' ? 'Housing' : (fallbackModel === 'SKD' ? 'SKD' : 'Finish');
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
  const { salesRepUser: authRepUser, logout } = useCustomerAuth();
  const salesRepUser = overrideSalesRep || authRepUser;
  const { openDocumentViewer } = useDocumentViewer();

  const [activeTab, setActiveTab] = useState<'overview' | 'inquiries' | 'customers' | 'orders' | 'profile' | 'order_search' | 'team' | 'company_running_orders' | 'crm'>('overview');
  useNotificationCategoryRead('SALES_REPRESENTATIVE', getNotificationCategoryForTab('SALES_REPRESENTATIVE', activeTab));
  useNotificationTargetListener(['rep-dashboard', 'sales-head-dashboard'], target => {
    const category = getNotificationCategory({ ...target, role: 'SALES_REPRESENTATIVE' });
    setActiveTab(category === 'inquiries' ? 'inquiries' : 'orders');
    const identifier = target.masterOrderId || target.orderId || target.enquiryId;
    if (identifier) setSearchQuery(String(identifier));
    highlightNotificationTarget(target);
  });
  const [factoryOrderSubTab, setFactoryOrderSubTab] = useState<'running' | 'completed' | 'cancelled_rejected'>('running');
  const [orderSortOption, setOrderSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [inquiries, setInquiries] = useState<EnquiryRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  // Month-Year Filter state (defaults dynamically to current running month, auto-updating on rollover)
  const { selectedMonth, setSelectedMonth, monthOptions } = usePipelineMonthFilter();
  const [dueDaysFilter, setDueDaysFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');

  const handleDueDaysChange = (val: string) => {
    setDueDaysFilter(val);
    if (val !== 'ALL') {
      setSelectedMonth('ALL');
    }
  };
  const [inquiryStatusFilter, setInquiryStatusFilter] = useState<EnquiryStatus | 'all'>('pending');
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
  const [editItemQuantity, setEditItemQuantity] = useState<number>(1);
  const [editItemUnit, setEditItemUnit] = useState<string>('PCS');
  const [savingItemKey, setSavingItemKey] = useState<string | null>(null);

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
    setEditingItemKey(`${inqId}-${idx}`);
    const lineStr = formatUniversalItemLine(item, { includeIndex: false, includeQuantity: false });
    setEditItemFullString(lineStr);
    setEditItemQuantity(Number(item.quantity) || 1);
    setEditItemUnit(item.unit || 'PCS');
  };

  const handleCancelEditItem = () => {
    setEditingItemKey(null);
  };

  // Pre-Factory Order Editing Modal State
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [editCustomerShopName, setEditCustomerShopName] = useState<string>('');
  const [showPriceFields, setShowPriceFields] = useState<boolean>(false);
  const [editOrderItems, setEditOrderItems] = useState<any[]>([]);
  const [editOrderInstructions, setEditOrderInstructions] = useState<string>('');
  const [isSavingOrderEdit, setIsSavingOrderEdit] = useState<boolean>(false);
  const [orderEditError, setOrderEditError] = useState<string>('');

  const isPendingFactoryAcceptance = (ord: OrderRecord): boolean => {
    return !ord.factoryDivision && 
           ord.factoryAcceptanceStatus !== 'FULL_ACCEPTED' && 
           (ord.factoryStage === 'order_confirmed' || ord.factoryStage === 'new_order' || !ord.factoryStage);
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
    setEditCustomerShopName(ord.customerShopName || ord.shopName || ord.customerName || '');
    setShowPriceFields(false);
    setEditOrderItems(JSON.parse(JSON.stringify(ord.items || [])));
    setEditOrderInstructions(getCleanOrderInstructions(ord) || '');
    setOrderEditError('');
  };

  const handleSaveOrderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    setIsSavingOrderEdit(true);
    setOrderEditError('');
    try {
      const isRunningEdit = !isPendingFactoryAcceptance(editingOrder);
      const endpoint = isRunningEdit ? `/api/admin/orders/${editingOrder.id}/modify-items` : `/api/orders/${editingOrder.id}/edit-pre-factory`;
      const payload = isRunningEdit ? {
        items: editOrderItems,
        customerShopName: editCustomerShopName,
        updatedBy: salesRepUser?.name || 'Sales Rep',
        isSalesRep: true
      } : {
        items: editOrderItems,
        customerShopName: editCustomerShopName,
        factoryInstructions: editOrderInstructions.trim() || undefined,
        shareInstructions: editOrderInstructions.trim() || undefined,
        notes: editOrderInstructions.trim() || undefined,
        updatedBy: salesRepUser?.name || 'Sales Rep'
      };

      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update order.');
      }
      if (isRunningEdit) {
        alert(`Changes notification sent to ${data.targetDepartmentName || 'Running Department'} - OK`);
      }
      setEditingOrder(null);
      loadRepData(false);
    } catch (err: any) {
      setOrderEditError(err.message || 'Error updating order.');
    } finally {
      setIsSavingOrderEdit(false);
    }
  };

  const handleToggleEditOrderItemReject = (index: number) => {
    setEditOrderItems(prev => prev.map((it, i) => {
      if (i !== index) return it;
      const isCurrentlyRejected = Boolean(it.isRejected || it.status === 'rejected');
      return {
        ...it,
        isRejected: !isCurrentlyRejected,
        status: !isCurrentlyRejected ? 'rejected' : 'active'
      };
    }));
  };

  const handleAddEditOrderItem = () => {
    setEditOrderItems(prev => [
      ...prev,
      {
        id: `item-${Date.now()}`,
        modelNumber: 'NEW-MODEL',
        productName: 'Custom Luminaire Specification',
        variant: 'Standard',
        quantity: 1,
        unit: 'Pcs',
        isRejected: false,
        status: 'active'
      }
    ]);
  };

  const handleSaveItemEdit = async (inq: EnquiryRecord, idx: number, currentItems: any[]) => {
    const key = `${inq.id}-${idx}`;
    setSavingItemKey(key);
    const updated = [...currentItems];
    const cleanFullStr = editItemFullString.trim();
    const parsed = parseUniversalItemLine(cleanFullStr);
    const supplyType = parsed?.supplyType ? normalizeSupplyType(parsed.supplyType) : normalizeSupplyType(updated[idx].supplyType || updated[idx].supply_type || updated[idx].supplyPrefix || (updated[idx].supplyMode === 'skd' ? 'SKD' : updated[idx].supplyMode === 'housing' ? 'Housing' : undefined) || updated[idx].itemType || 'Finish');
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
      quantity: Math.max(1, Number(editItemQuantity) || 1),
      unit: editItemUnit.trim() || updated[idx].unit || 'PCS'
    };

    try {
      const res = await fetch(`/api/crm/enquiries/${inq.id}/items`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: updated })
      });
      if (res.ok) {
        const data = await res.json();
        setInquiries(prev => prev.map(e => e.id === inq.id ? { ...e, inquiryItems: updated, quantity: data.enquiry?.quantity ?? e.quantity } : e));
        setEditingItemKey(null);
      }
    } catch (e) {
      console.error('Failed to save item edit:', e);
    } finally {
      setSavingItemKey(null);
    }
  };

  const handleToggleItemReject = async (inq: EnquiryRecord, idx: number, currentItems: any[]) => {
    const key = `${inq.id}-${idx}`;
    setSavingItemKey(key);
    const updated = [...currentItems];
    const isCurrentlyRejected = updated[idx].status === 'rejected';
    updated[idx] = {
      ...updated[idx],
      status: isCurrentlyRejected ? 'active' : 'rejected'
    };

    try {
      const res = await fetch(`/api/crm/enquiries/${inq.id}/items`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: updated })
      });
      if (res.ok) {
        const data = await res.json();
        setInquiries(prev => prev.map(e => e.id === inq.id ? { ...e, inquiryItems: updated, quantity: data.enquiry?.quantity ?? e.quantity } : e));
      }
    } catch (e) {
      console.error('Failed to toggle item rejection:', e);
    } finally {
      setSavingItemKey(null);
    }
  };

  // Add Item Row Modal State
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [targetInquiryForNewItem, setTargetInquiryForNewItem] = useState<EnquiryRecord | null>(null);
  const [newItemSupplyType, setNewItemSupplyType] = useState<SupplyType>('Housing');
  const [newItemModel, setNewItemModel] = useState('');
  const [newItemVariant, setNewItemVariant] = useState('');
  const [newItemQuantity, setNewItemQuantity] = useState<number>(50);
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
    if (!targetInquiryForNewItem || !newItemModel.trim()) return;

    setIsAddingItem(true);
    const addedItem = {
      id: `item-${Date.now()}`,
      supplyType: newItemSupplyType,
      itemType: newItemSupplyType,
      modelNumber: newItemModel.trim(),
      productName: newItemModel.trim(),
      variant: `${newItemSupplyType} · ${newItemModel.trim()}${newItemVariant.trim() ? ` · ${newItemVariant.trim()}` : ''}`,
      quantity: Math.max(1, Number(newItemQuantity) || 1),
      unit: newItemUnit.trim() || 'Pcs',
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
        setNewItemQuantity(50);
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
    const rawMobile = inq.customerMobile || inq.customerPhone || '';
    const cleanDigits = rawMobile.replace(/[^0-9]/g, '').slice(-10);
    const waUrl = cleanDigits ? `https://wa.me/91${cleanDigits}` : `https://wa.me/`;

    try {
      const res = await fetch(photoUrl);
      const blob = await res.blob();
      
      if (navigator.clipboard && window.ClipboardItem) {
        const itemType = blob.type.includes('png') ? 'image/png' : (blob.type.includes('jpeg') || blob.type.includes('jpg') ? 'image/jpeg' : blob.type);
        await navigator.clipboard.write([
          new ClipboardItem({ [itemType]: blob })
        ]);
        setCopyToast('✓ PI Photo copied to clipboard! Opening WhatsApp (Paste with Ctrl+V / Long-press)...');
      } else {
        setCopyToast('Opening WhatsApp to send PI...');
      }
    } catch (err) {
      console.warn('Clipboard write prevented or unsupported, opening WhatsApp:', err);
      setCopyToast('Opening WhatsApp...');
    }

    setTimeout(() => {
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => setCopyToast(''), 4500);
    }, 600);
  };

  // PI Rejection Modal State
  const [rejectingPiOrder, setRejectingPiOrder] = useState<OrderRecord | null>(null);
  const [approvingPiOrder, setApprovingPiOrder] = useState<OrderRecord | null>(null);
  const [shareApprovedPiWithCustomer, setShareApprovedPiWithCustomer] = useState(false);
  const [piApprovalSubmitting, setPiApprovalSubmitting] = useState(false);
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
  const [editShopName, setEditShopName] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editState, setEditState] = useState('Gujarat');
  const [editPincode, setEditPincode] = useState('');
  const [editGstNumber, setEditGstNumber] = useState('');
  const [editBusinessType, setEditBusinessType] = useState('Retailer / Dealer');
  const [editPassword, setEditPassword] = useState('');
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState('');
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
      setSelectedMonth('ALL');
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
    const interval = setInterval(() => {
      loadRepData(false);
    }, 15000);
    return () => clearInterval(interval);
  }, [salesRepUser]);

  const loadRepData = async (isInitial = false) => {
    if (!salesRepUser) return;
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
        fetch(`/api/customers?salesRepId=${salesRepUser.id}`).catch(() => null),
        fetch(`/api/crm/enquiries?salesRepId=${salesRepUser.id}`).catch(() => null),
        fetch(`/api/orders?salesRepId=${salesRepUser.id}`).catch(() => null)
      ]);

      if (custRes) {
        const d = await safeJson(custRes);
        if (d) setCustomers(d);
      }

      if (inqRes) {
        const inqData: EnquiryRecord[] = await safeJson(inqRes);
        if (inqData) {
          // Detect new incoming inquiries
          if (hasInitializedRef.current && prevInquiryCountRef.current !== null && inqData.length > prevInquiryCountRef.current) {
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
          prevInquiryCountRef.current = inqData.length;
          setInquiries(inqData);
        }
      }

      if (ordRes) {
        const ordData: OrderRecord[] = await safeJson(ordRes);
        if (ordData) {
          // Detect new incoming orders
          if (hasInitializedRef.current && prevOrderCountRef.current !== null && ordData.length > prevOrderCountRef.current) {
            const newestOrd = ordData[0];
            playNotificationSound();
            setRealtimeAlert({
              id: newestOrd.id,
              type: 'order',
              title: '📦 New Order Received!',
              subtitle: `${newestOrd.shopName} (${newestOrd.customerName})`,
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

  const updateInquiryStatus = async (
    inquiryId: string, 
    status: EnquiryStatus,
    rejectionReason?: string,
    rejectionNotes?: string
  ) => {
    // If inquiry requires Estimate PI and PI is not yet verified/accepted, lock all ahead stages
    const targetInq = inquiries.find(i => i.id === inquiryId);
    if (targetInq?.inquiryPiRequired && !['VERIFIED', 'ACCEPTED'].includes(String(targetInq.inquiryPiStatus || ''))) {
      if (status !== 'pending' && status !== 'contacted' && status !== 'rejected') {
        alert('Stage Locked: This inquiry requires an Estimate PI. It is locked in Contacted stage until Account Department shares the PI and you verify/accept it.');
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
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderStatus })
      });
      if (res.ok) {
        setOrders(prev => prev.map(o => o.id === orderId ? { ...o, orderStatus } : o));
      }
    } catch {
      alert('Failed to update order status');
    }
  };

  const handleWonDecision = async (orderId: string, makePi: boolean) => {
    try {
      const res = await fetch(`/api/orders/${orderId}/won-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          makePi,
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
    try {
      const authToken = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_rep_token') || '';
      const res = await fetch(`/api/orders/${orderId}/pi-decision`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}`, 'x-auth-token': authToken } : {})
        },
        body: JSON.stringify({
          decision: 'APPROVE',
          visibleToCustomer,
          actorName: salesRepUser?.name || 'Sales Representative'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOrders(prev => prev.map(o => o.id === orderId ? (data.order || o) : o));
        setApprovingPiOrder(null);
        setShareApprovedPiWithCustomer(false);
        alert('PI approved.');
      } else {
        alert(data.error || 'Failed to approve PI');
      }
    } catch {
      alert('Network error approving PI');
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
      const res = await fetch(`/api/orders/${rejectingPiOrder.id}/pi-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'REJECT',
          reason: finalReason,
          actorName: salesRepUser?.name || 'Sales Representative'
        })
      });
      const data = await res.json();
      setPiRejectSubmitting(false);
      if (res.ok && data.success) {
        setOrders(prev => prev.map(o => o.id === rejectingPiOrder.id ? (data.order || o) : o));
        setRejectingPiOrder(null);
        setPiRejectCustomNotes('');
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

  const handleShareApprovedPiWhatsApp = async (order: OrderRecord) => {
    try {
      const res = await fetch(`/api/orders/${order.id}/pi/share-data`);
      const data = await res.json();
      if (res.ok && data.success) {
        // STRICT ZERO-SLOP RULE: Strictly the uploaded PI link and exact accounting message!
        const message = [data.piFileUrl, data.accountingMessage].filter(Boolean).join('\n\n');
        const cleanMobile = (data.customerMobile || order.customerMobile || '').replace(/[^0-9]/g, '');
        const targetNumber = cleanMobile.startsWith('91') ? cleanMobile : `91${cleanMobile.slice(-10)}`;
        const waUrl = `https://wa.me/${targetNumber}?text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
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
    setEditShopName(cust.shopName || '');
    setEditFullName(cust.fullName || '');
    setEditMobile(cust.mobile || '');
    const existingEmail = String(cust.email || '').trim();
    const generatedEmail = `${String(cust.mobile || '').trim()}@hocclient.in`;
    // Older customer records may contain the former mobile-derived placeholder.
    // Treat that generated value as blank so edits do not preserve it accidentally.
    setEditEmail(existingEmail.toLowerCase() === generatedEmail.toLowerCase() ? '' : existingEmail);
    setEditCity(cust.city || '');
    setEditAddress(cust.address || '');
    setEditArea(cust.area || '');
    setEditState(cust.state || 'Gujarat');
    setEditPincode(cust.pincode || '');
    setEditGstNumber(cust.gstNumber || '');
    setEditBusinessType(cust.businessType || '');
    // Blank means keep the current password, matching the optional password field on Add Customer.
    setEditPassword('');
    setEditPhotoUrl(cust.photoUrl || cust.shopLogoUrl || '');
    setEditError('');
  };

  const handleSaveCustomerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    if (!editShopName.trim() || !editMobile.trim() || !editAddress.trim() || !editCity.trim() || !editBusinessType.trim()) {
      setEditError('Shop name, mobile/login ID, shop address, city, and business type are required. Customer full name is optional.');
      return;
    }
    const cleanMobile = editMobile.replace(/[^0-9]/g, '').slice(-10);
    if (cleanMobile.length !== 10) {
      setEditError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setEditLoading(true);
    setEditError('');
    try {
      const res = await fetch(`/api/customers/${editingCustomer.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopName: editShopName.trim(),
          fullName: editFullName.trim(),
          mobile: cleanMobile,
          email: editEmail.trim(),
          city: editCity.trim(),
          address: editAddress.trim(),
          area: editArea.trim(),
          state: editState.trim(),
          pincode: editPincode.trim(),
          gstNumber: editGstNumber.trim().toUpperCase(),
          businessType: editBusinessType,
          ...(editPassword.trim() ? { password: editPassword.trim() } : {}),
          photoUrl: editPhotoUrl.trim() || undefined,
          shopLogoUrl: editPhotoUrl.trim() || undefined,
          editorName: salesRepUser?.name,
          editorRole: 'sales_rep'
        })
      });
      const data = await res.json();
      setEditLoading(false);
      if (res.ok && data.customer) {
        // Map updated properties including password returned by server
        const updatedPlainPass = editPassword.trim();
        setCustomers(prev => prev.map(c => c.id === editingCustomer.id ? { 
          ...c, 
          ...data.customer, 
          photoUrl: editPhotoUrl.trim() || undefined,
          shopLogoUrl: editPhotoUrl.trim() || undefined,
          plainPassword: updatedPlainPass || c.plainPassword 
        } : c));
        setEditingCustomer(null);
      } else {
        setEditError(data.error || 'Failed to update customer details.');
      }
    } catch {
      setEditLoading(false);
      setEditError('Network error while updating customer details.');
    }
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

  // Filtered lists for the chosen month filter, sorted default NEWEST FIRST
  const monthInquiries = (selectedMonth === 'ALL' 
    ? inquiries 
    : inquiries.filter(i => isItemInSelectedMonth(i, selectedMonth))
  ).slice().sort(sortByNewestFirst);

  const monthOrders = (selectedMonth === 'ALL' 
    ? orders 
    : orders.filter(o => isItemInSelectedMonth(o, selectedMonth))
  ).slice().sort(sortByNewestFirst);

  const orderStatusDistributionData = useMemo(() => getOrderStatusDistribution(monthOrders), [monthOrders]);

  const dueFilteredOrders = useMemo(() => {
    const matched = filterOrdersByDueDays(monthOrders, dueDaysFilter);
    return dueDaysFilter !== 'ALL' ? sortOrdersByUrgency(matched) : matched;
  }, [monthOrders, dueDaysFilter]);

  const filteredOrders = useMemo(() => {
    const list = dueFilteredOrders.filter(ord => {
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
  }, [dueFilteredOrders, orderStatusFilter, factoryOrderSubTab, orderSearchQuery, orderSortOption]);

  // Targets
  const inquiryTarget = salesRepUser.monthlyInquiryTarget ?? 50;
  const orderTarget = salesRepUser.monthlyOrderTarget ?? 20;
  const amountTarget = salesRepUser.monthlyAmountTarget ?? 500000;

  // Achievements in the chosen month - Strictly counted ONLY when final billing is completed by Accounts
  const inquiryAchieved = monthInquiries.length;
  const orderAchieved = monthOrders.length;
  
  const amountAchieved = monthOrders.reduce((sum, ord) => {
    // Strictly count ONLY final billing invoice amounts submitted by the Accounts Department
    let finalBilledTotal = 0;
    if (ord.invoiceAmount && typeof ord.invoiceAmount === 'number' && ord.invoiceAmount > 0) {
      finalBilledTotal = ord.invoiceAmount;
    } else if ((ord as any).finalInvoiceAmount && typeof (ord as any).finalInvoiceAmount === 'number' && (ord as any).finalInvoiceAmount > 0) {
      finalBilledTotal = (ord as any).finalInvoiceAmount;
    } else if ((ord as any).billedAmount && typeof (ord as any).billedAmount === 'number' && (ord as any).billedAmount > 0) {
      finalBilledTotal = (ord as any).billedAmount;
    } else if (Array.isArray(ord.deliveryParts) && ord.deliveryParts.length > 0) {
      const partsTotal = ord.deliveryParts.reduce((pSum: number, part: any) => pSum + (Number(part.invoiceAmount) || 0), 0);
      if (partsTotal > 0) finalBilledTotal = partsTotal;
    }
    
    // Unbilled orders contribute strictly 0 to revenue (no estimated pricing)
    return sum + finalBilledTotal;
  }, 0);

  // Percentage Progresses
  const inquiryProgress = Math.min(100, Math.round((inquiryAchieved / inquiryTarget) * 100)) || 0;
  const orderProgress = Math.min(100, Math.round((orderAchieved / orderTarget) * 100)) || 0;
  const amountProgress = Math.min(100, Math.round((amountAchieved / amountTarget) * 100)) || 0;

  // Calculate Metrics
  const totalCustomers = customers.length;
  const totalInquiries = monthInquiries.length;
  const convertedInquiries = monthInquiries.filter(i => i.status === 'converted').length;
  const contactedInquiries = monthInquiries.filter(i => i.status === 'contacted').length;
  const pricingSharedInquiries = monthInquiries.filter(i => i.status === 'pricing_shared').length;
  const followupInquiries = monthInquiries.filter(i => ['followup_1', 'followup_2', 'followup_3'].includes(i.status)).length;
  const rejectedInquiries = monthInquiries.filter(i => i.status === 'rejected').length;
  const pendingInquiries = monthInquiries.filter(i => i.status === 'pending' || !i.status).length;
  const conversionRate = totalInquiries > 0 ? Math.round((convertedInquiries / totalInquiries) * 100) : 0;
  const monthlyTarget = salesRepUser.monthlyTarget ?? 30;
  const targetAchieved = convertedInquiries + monthOrders.filter(o => o.orderStatus === 'completed' || o.orderStatus === 'confirmed').length;
  const targetProgress = Math.min(100, Math.round((targetAchieved / monthlyTarget) * 100));

  // Filtered Lists
  const filteredCustomers = customers.filter(c => 
    c.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.shopName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.mobile.includes(searchQuery)
  );

  const filteredInquiries = monthInquiries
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
    { id: 'orders', label: 'Factory Orders', icon: ShoppingBag, badge: orders.length > 0 ? orders.length : undefined },
    { id: 'company_running_orders', label: 'Company Running Orders', icon: Boxes, badge: 'Stock Planning' },
    { id: 'customers', label: 'Retailers & Passwords', icon: Users, badge: totalCustomers },
    ...(isSalesHead ? [
      { id: 'team', label: 'Sales Team & Overview', icon: Users, badge: undefined as string | undefined },
    ] : []),
    { id: 'notifications', label: 'Notifications', icon: Bell },
  ];

  return (
    <div className="min-h-screen md:h-dvh md:overflow-hidden bg-slate-100 flex flex-col text-slate-900" id="rep-layout">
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
      <div className="md:hidden bg-slate-950 text-white p-3 flex items-center justify-between border-b border-slate-800 sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <div className="bg-white px-2 py-1 rounded-lg flex items-center gap-1.5 shadow-2xs">
            <DynamicBrandLogo type="hoc" className="h-4 w-auto max-w-[70px]" />
          </div>
          <span className="font-bold text-xs text-amber-400">{isSalesHead ? 'Sales Head CRM' : 'Sales CRM'}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              window.location.hash = '';
              if (setCurrentView) setCurrentView('home');
            }}
            className="px-2.5 py-1 text-xs bg-slate-800 text-amber-300 rounded-lg hover:text-white flex items-center gap-1 font-semibold"
          >
            <Globe className="w-3 h-3" />
            <span>Live Site</span>
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white cursor-pointer"
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5 text-amber-400" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation */}
      <aside className={`
        ${mobileMenuOpen ? 'fixed inset-x-0 top-14 bottom-0 flex' : 'hidden'}
        md:static md:flex w-full md:w-64 max-h-[calc(100dvh-3.5rem)] md:h-full md:max-h-full md:min-h-0 bg-slate-950 text-white flex-col justify-between shrink-0 border-r border-slate-800 z-40 md:z-30 overflow-y-auto overscroll-contain touch-pan-y md:sticky md:top-0
      `}>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 md:p-4 space-y-3.5 md:space-y-4">
          {/* Logo Brand Header */}
          <div className="hidden md:block pb-3 border-b border-slate-800/80">
            <div className="bg-white p-3 rounded-xl flex items-center justify-between gap-2 shadow-xs min-h-[58px]">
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
        <div className="p-3.5 md:p-4 border-t border-slate-800/80 space-y-2 pb-8 md:pb-4 shrink-0 bg-slate-950">
          <button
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
            className="w-full flex min-h-[46px] md:min-h-8 items-center justify-between px-3.5 py-2.5 md:px-3 md:py-2 text-sm md:text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 rounded-xl transition-colors cursor-pointer"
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
            className="w-full flex min-h-[46px] md:min-h-8 items-center gap-3 md:gap-2 px-3.5 py-2.5 md:px-3 md:py-2 text-sm md:text-xs font-bold text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5 md:w-4 md:h-4 text-rose-400" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 min-h-0 px-1.5 py-3 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full md:h-full md:overflow-y-auto md:overscroll-contain">
        {/* Top Header Bar */}
        <div className="mb-4 flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-2xs">
          <h2 className="text-lg sm:text-xl font-black text-slate-900">
              {activeTab === 'overview' && 'Performance & Target Dashboard'}
            {activeTab === 'crm' && 'Sales Activity CRM Master'}
            {activeTab === 'order_search' && 'Universal Order Search'}
            {activeTab === 'inquiries' && 'CRM Pipeline & WhatsApp Inquiries'}
            {activeTab === 'customers' && 'Registered Retailers & Passwords'}
            {activeTab === 'orders' && 'Direct Customer Orders'}
              {activeTab === 'team' && 'Sales Team Targets & Pipeline'}
            {activeTab === 'profile' && 'My Account & Password Settings'}
          </h2>
        </div>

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
          <div className="space-y-6">
            {/* Sales Rep Welcome Banner */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 text-white rounded-2xl p-5 sm:p-6 shadow-md border border-slate-700">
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
                      <h2 className="text-lg sm:text-xl font-black">{salesRepUser.name}</h2>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono">
                        {salesRepUser.employeeId}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/20 text-emerald-400">
                        {salesRepUser.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">
                      Territory: <strong className="text-white">{salesRepUser.city}</strong> • Reference Mobile: <strong className="text-amber-400 font-mono">+91 {salesRepUser.mobile}</strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => setIsAddCustomerModalOpen(true)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ Add Customer</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('inquiries')}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>View Inquiries</span>
                  </button>
                </div>
              </div>
            </div>

            {/* KPI Performance Metrics Grid (Overall Pipeline Stats) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div 
                onClick={() => setActiveTab('customers')} 
                className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-400 transition-all cursor-pointer group"
              >
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 group-hover:text-amber-600">
                  <Users className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-500" /> Customers
                </span>
                <p className="text-2xl font-black text-slate-900 mt-1">{totalCustomers}</p>
                <span className="text-[10px] text-slate-400 font-medium">Assigned Retailers →</span>
              </div>

              <div 
                onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('all'); }} 
                className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs hover:border-amber-400 transition-all cursor-pointer group"
              >
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 group-hover:text-amber-600">
                  <MessageSquare className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-500" /> Inquiries
                </span>
                <p className="text-2xl font-black text-amber-600 mt-1">{totalInquiries}</p>
                <span className="text-[10px] text-amber-700 font-bold">{pendingInquiries} Pending →</span>
              </div>

              <div 
                onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('contacted'); }} 
                className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs hover:border-blue-400 transition-all cursor-pointer group"
              >
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 group-hover:text-blue-600">
                  <Phone className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500" /> Contacted
                </span>
                <p className="text-2xl font-black text-blue-600 mt-1">{contactedInquiries}</p>
                <span className="text-[10px] text-blue-700 font-medium">Calls Done →</span>
              </div>

              <div 
                onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('followup_1'); }} 
                className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs hover:border-purple-400 transition-all cursor-pointer group"
              >
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 group-hover:text-purple-600">
                  <Clock className="w-3.5 h-3.5 text-slate-400 group-hover:text-purple-500" /> Follow-ups
                </span>
                <p className="text-2xl font-black text-purple-600 mt-1">{followupInquiries}</p>
                <span className="text-[10px] text-purple-700 font-medium">In Pipeline →</span>
              </div>

              <div 
                onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('converted'); }} 
                className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs hover:border-emerald-400 transition-all cursor-pointer group"
              >
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 group-hover:text-emerald-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-500" /> Converted
                </span>
                <p className="text-2xl font-black text-emerald-600 mt-1">{convertedInquiries}</p>
                <span className="text-[10px] text-emerald-700 font-bold">{conversionRate}% Won Rate</span>
              </div>

              <div 
                onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter('rejected'); }} 
                className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs hover:border-red-400 transition-all cursor-pointer group"
              >
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 group-hover:text-red-600">
                  <XCircle className="w-3.5 h-3.5 text-slate-400 group-hover:text-red-500" /> Rejected
                </span>
                <p className="text-2xl font-black text-red-600 mt-1">{rejectedInquiries}</p>
                <span className="text-[10px] text-red-700 font-medium">With Reasons →</span>
              </div>
            </div>

            {/* Dynamic Monthly Performance & Targets Panel */}
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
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
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="bg-white border border-slate-200 text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-lg outline-none cursor-pointer focus:border-amber-500 shadow-2xs"
                  >
                    {monthOptions.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Targets Progress Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* 1. Inquiries Target */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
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
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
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
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-3xs space-y-3">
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
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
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

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {PIPELINE_STAGES.filter(s => s.id !== 'all').map(stage => {
                    const count = inquiries.filter(i => (stage.id === 'pending' ? (i.status === 'pending' || !i.status) : i.status === stage.id)).length;
                    return (
                      <div 
                        key={stage.id} 
                        onClick={() => { setActiveTab('inquiries'); setInquiryStatusFilter(stage.id); }}
                        className={`p-3 rounded-xl border border-slate-200/80 hover:border-amber-400 cursor-pointer transition-all ${stage.bg}/30`}
                      >
                        <span className={`text-[11px] font-bold block ${stage.color}`}>{stage.labelEn}</span>
                        <span className="text-xl font-black text-slate-900 mt-1 block">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-500" />
                  <span>Quick Actions</span>
                </h3>
                <div className="space-y-2 text-xs">
                  <button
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



        <div className="bg-white rounded-2xl shadow-2xs border border-slate-200 p-1.5 sm:p-5 mt-4 sm:mt-6">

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
                    Total: {filteredInquiries.length} {filteredInquiries.length === 1 ? 'Inquiry' : 'Inquiries'}
                  </span>
                </div>

                {/* Month Dropdown Filter */}
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-slate-500 whitespace-nowrap">Filter Month:</span>
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="bg-white border border-slate-200 text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-lg outline-none cursor-pointer focus:border-amber-500 shadow-2xs"
                  >
                    {monthOptions.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 1. MOBILE VIEW: Horizontally Scrollable Single Row for 9 Stages */}
              <div className="md:hidden overflow-x-auto pb-1.5 scrollbar-none -mx-1 px-1">
                <div className="flex items-center gap-1.5 min-w-max p-1 bg-slate-200/70 rounded-xl border border-slate-300/80">
                  {PIPELINE_STAGES.map((st) => {
                    const count = st.id === 'all' 
                      ? monthInquiries.length 
                      : monthInquiries.filter(i => (st.id === 'pending' ? (i.status === 'pending' || !i.status) : i.status === st.id)).length;
                    const isActive = inquiryStatusFilter === st.id;

                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setInquiryStatusFilter(st.id)}
                        className={`px-3 py-1.5 rounded-lg text-center flex items-center gap-1.5 whitespace-nowrap text-xs transition-all cursor-pointer ${
                          isActive
                            ? 'bg-slate-900 text-amber-400 font-black shadow-xs ring-1 ring-amber-400/50'
                            : 'bg-white hover:bg-slate-50 text-slate-700 font-bold border border-slate-200/80'
                        }`}
                      >
                        <span>{st.labelEn}</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                          isActive ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. DESKTOP VIEW: 9-Stage Button Grid Untouched */}
              <div className="hidden md:grid md:grid-cols-9 gap-1 p-1 bg-slate-200/70 rounded-xl border border-slate-300/80">
                {PIPELINE_STAGES.map((st) => {
                  const count = st.id === 'all' 
                    ? monthInquiries.length 
                    : monthInquiries.filter(i => (st.id === 'pending' ? (i.status === 'pending' || !i.status) : i.status === st.id)).length;
                  const isActive = inquiryStatusFilter === st.id;

                  return (
                    <button
                      key={st.id}
                      onClick={() => setInquiryStatusFilter(st.id)}
                      className={`px-1 py-1 rounded-lg text-center flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-amber-400 font-black shadow-xs ring-1 ring-amber-400/50'
                          : 'bg-white hover:bg-slate-50 text-slate-700 font-bold border border-slate-200/80'
                      }`}
                      title={st.labelEn}
                    >
                      <span className="text-[10px] sm:text-[11px] leading-tight truncate w-full">{st.labelEn}</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black shrink-0 ${
                        isActive ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 text-slate-700'
                      }`}>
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
                    const waText = encodeURIComponent(
                      `Hello ${inq.shopName || inq.customerShopName || inq.name || 'Client'},\n\n` +
                      `I am ${salesRepUser.name}, your assigned Sales Representative from Lacto Enterprise & HOC Lighting.\n\n` +
                      `Regarding your inquiry for Model ${inq.modelNumber || inq.productModel}: ${inq.productName}${inq.selectedVariant ? ` (${inq.selectedVariant})` : ''}.\n\n` +
                      `I am sharing the wholesale commercial rates and ready stock availability.`
                    );
                    const waLink = `https://wa.me/91${cleanPhone}?text=${waText}`;
                    const currentStatus = (inq.status || 'pending') as EnquiryStatus;
                    const isNewInquiry = currentStatus === 'pending' || !inq.status;

                    return (
                      <div 
                        key={inq.id} 
                        id={`enquiry-card-${inq.id}`}
                        className={`${getAlternatingOrderCardClass(inquiryIndex)} hover:bg-slate-100 rounded-2xl p-3 sm:p-3.5 shadow-xs transition-colors space-y-2.5`}
                      >
                        {/* Primary Card Title: Shop Logo + Big Shop Name */}
                        <div className="pb-2 border-b border-slate-300">
                          <ShopCardTitle
                            shopName={inq.customerShopName || inq.shopName || inq.companyName || inq.customerName || 'Trade Buyer Shop'}
                            contactPerson={inq.customerName || inq.visitorName}
                            createdByName={inq.createdByName}
                            shopLogoUrl={(inq as any).shopLogoUrl || (inq as any).customerPhotoUrl}
                            city={inq.city}
                          />
                        </div>

                        {/* 1. SECOND ROW: [New round badge] -> [Inquiry ID Badge] -> [WhatsApp Icon] -> [Call Icon] -> [Stage Dropdown] */}
                        <div className="flex items-center gap-1.5 flex-wrap pb-2 border-b border-slate-300">
                          {/* Small round green "New" badge / button */}
                          {isNewInquiry && (
                            <button
                              type="button"
                              onClick={() => updateInquiryStatus(inq.id, 'contacted')}
                              className="w-7 h-7 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] shadow-xs shrink-0 flex items-center justify-center cursor-pointer transition-transform active:scale-95 ring-2 ring-emerald-200"
                              title="New - Click to mark Contacted"
                            >
                              new
                            </button>
                          )}

                          {/* Inquiry ID Label */}
                          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 text-slate-800 font-mono font-extrabold text-xs border border-slate-300 shrink-0">
                            <span>#ENQ-{inq.id}</span>
                          </div>

                          {/* WhatsApp Reply Icon Button */}
                          <a
                            href={waLink}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => {
                              if (currentStatus === 'pending') {
                                updateInquiryStatus(inq.id, 'contacted');
                              }
                            }}
                            className="w-7 h-7 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center justify-center shadow-xs cursor-pointer transition-colors shrink-0"
                            title="WhatsApp Reply"
                          >
                            <MessageSquare className="w-3.5 h-3.5 fill-white" />
                          </a>

                          {/* Call Icon Button */}
                          {cleanPhone && (
                            <a
                              href={`tel:+91${cleanPhone}`}
                              className="w-7 h-7 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg flex items-center justify-center shadow-xs transition-colors shrink-0"
                              title={`Call +91 ${cleanPhone}`}
                            >
                              <Phone className="w-3.5 h-3.5 text-slate-600" />
                            </a>
                          )}

                          {/* Stage Dropdown Selector OR Locked Converted Badge */}
                          {currentStatus === 'converted' || inq.wonOrderId ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg shadow-2xs">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>✓ Won / Converted</span>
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
                              className="text-[11px] sm:text-xs px-1.5 py-1 border border-slate-300 rounded-lg bg-white font-semibold outline-none cursor-pointer max-w-[105px] sm:max-w-none truncate shrink-0"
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
                            <FileText className="w-3.5 h-3.5" />
                            <span>Itemized Matrix</span>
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

                                {/* Internal Horizontally Scrollable Table Container for Mobile Responsiveness */}
                                <div className="overflow-x-auto min-w-full">
                                  <div className="min-w-[500px]">
                                    {/* Table Column Headers: # -> Description -> Qty -> Unit -> Action */}
                                    <div className="bg-slate-50/90 px-3 py-1.5 border-b border-slate-200 flex items-center text-[10px] sm:text-[11px] font-black text-slate-600 uppercase tracking-wider">
                                      <div className="w-8 shrink-0 text-center">#</div>
                                      <div className="flex-1 min-w-0 px-2">Description (Model & Specs)</div>
                                      <div className="w-16 sm:w-20 shrink-0 text-center">Qty</div>
                                      <div className="w-16 sm:w-20 shrink-0 text-center">Unit</div>
                                      <div className="w-24 shrink-0 text-right pr-2">Action</div>
                                    </div>

                                    {/* Single Row Item Lines (Sr No -> Description -> Qty -> Unit -> Action Buttons) */}
                                    <div className="divide-y divide-slate-100 text-xs">
                                  {rawItems.map((item: any, idx: number) => {
                                    const rowKey = `${inq.id}-${idx}`;
                                    const isEditing = editingItemKey === rowKey;
                                    const isRejected = item.status === 'rejected';
                                    const isSaving = savingItemKey === rowKey;

                                    return (
                                      <div
                                        key={item.id || idx}
                                        className={`px-3 py-2 flex items-center gap-2 sm:gap-3 transition-colors ${
                                          isRejected
                                            ? 'bg-rose-50/40 text-slate-400'
                                            : isEditing
                                            ? 'bg-amber-50/40'
                                            : 'hover:bg-slate-50/80'
                                        }`}
                                      >
                                        {isEditing ? (
                                          /* Single Row Edit Mode */
                                          <>
                                            {/* 1. Sr No. */}
                                            <div className="w-8 shrink-0 text-center">
                                              <span className="w-6 h-6 rounded-md bg-amber-500 text-slate-950 font-mono font-bold text-xs inline-flex items-center justify-center shadow-2xs">
                                                {idx + 1}
                                              </span>
                                            </div>

                                            {/* 2. Description - Single Text Input without separate tags/dropdowns */}
                                            <div className="flex-1 min-w-0">
                                              <input
                                                type="text"
                                                value={editItemFullString}
                                                onChange={(e) => setEditItemFullString(e.target.value)}
                                                placeholder="Finish 102 12W Round White RoseGold 3000K Philips"
                                                className="w-full px-2.5 py-1 bg-white border border-amber-300 rounded text-xs font-semibold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500 shadow-2xs"
                                              />
                                            </div>

                                            {/* 3. Quantity Input */}
                                            <div className="w-16 sm:w-20 shrink-0">
                                              <input
                                                type="number"
                                                min="1"
                                                value={editItemQuantity}
                                                onChange={(e) => setEditItemQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                                                className="w-full text-center px-1.5 py-1 bg-white border border-amber-300 rounded text-xs font-mono font-bold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                                              />
                                            </div>

                                            {/* 4. Unit Dropdown */}
                                            <div className="w-16 sm:w-20 shrink-0">
                                              <select
                                                value={editItemUnit}
                                                onChange={(e) => setEditItemUnit(e.target.value)}
                                                className="w-full px-1.5 py-1 bg-white border border-amber-300 rounded text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500 cursor-pointer"
                                              >
                                                {DEFAULT_UNITS.map(u => (
                                                  <option key={u} value={u}>{u}</option>
                                                ))}
                                              </select>
                                            </div>

                                            {/* 5. Same Row Right Buttons: Cancel, Save, Reject */}
                                            <div className="w-24 shrink-0 flex items-center justify-end gap-1">
                                              <button
                                                type="button"
                                                onClick={handleCancelEditItem}
                                                className="p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200 cursor-pointer transition-colors"
                                                title="Cancel Editing"
                                              >
                                                <X className="w-3.5 h-3.5" />
                                              </button>

                                              <button
                                                type="button"
                                                onClick={() => handleSaveItemEdit(inq, idx, rawItems)}
                                                disabled={isSaving}
                                                className="p-1.5 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 cursor-pointer shadow-2xs transition-colors"
                                                title="Save Changes"
                                              >
                                                {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                              </button>

                                              <button
                                                type="button"
                                                onClick={() => handleToggleItemReject(inq, idx, rawItems)}
                                                disabled={isSaving}
                                                className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                                                title="Reject Item"
                                              >
                                                <X className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          </>
                                        ) : (
                                          /* Single Row View Mode */
                                          <>
                                            {/* 1. Sr No. */}
                                            <div className="w-8 shrink-0 text-center">
                                              <span className="w-6 h-6 rounded-md bg-slate-900 text-amber-400 font-mono font-bold text-xs inline-flex items-center justify-center">
                                                {idx + 1}
                                              </span>
                                            </div>

                                            {/* 2. Description - Unified Plain Text Format */}
                                            <div className="flex-1 min-w-0">
                                              <div className="flex items-center gap-1.5 truncate">
                                                <span className={`text-xs font-semibold text-slate-900 truncate ${isRejected ? 'line-through opacity-60' : ''}`}>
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
                                            <div className="w-16 sm:w-20 shrink-0 text-center font-mono font-bold text-xs text-slate-900 bg-slate-50 py-1 rounded border border-slate-200">
                                              {item.quantity || 1}
                                            </div>

                                            {/* 4. Unit */}
                                            <div className="w-16 sm:w-20 shrink-0 text-center text-xs font-semibold text-slate-700 bg-slate-50 py-1 rounded border border-slate-200">
                                              {item.unit || 'PCS'}
                                            </div>

                                            {/* 5. Same Row Right Buttons: Edit, Save (disabled in view), Reject */}
                                            <div className="w-24 shrink-0 flex items-center justify-end gap-1">
                                              <button
                                                type="button"
                                                onClick={() => handleStartEditItem(inq.id, idx, item)}
                                                disabled={isRejected || isSaving}
                                                className={`p-1.5 rounded transition-all cursor-pointer ${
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
                                                className="p-1.5 rounded text-slate-300 cursor-not-allowed"
                                                title="Save (Active only in Edit mode)"
                                              >
                                                <Save className="w-3.5 h-3.5" />
                                              </button>

                                              <button
                                                type="button"
                                                onClick={() => handleToggleItemReject(inq, idx, rawItems)}
                                                disabled={isSaving}
                                                className={`p-1.5 rounded transition-all cursor-pointer ${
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
                                  setNewItemQuantity(50);
                                  setIsAddItemModalOpen(true);
                                }}
                                className="w-full py-1.5 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-dashed border-amber-300 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                              >
                                <Plus className="w-3.5 h-3.5 text-amber-700" />
                                <span>+ Add Item / Row to Inquiry</span>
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
                                        <span className="font-bold text-amber-900">Order Instructions: </span>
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
                                        {inq.inquiryPiFileUrl && (
                                          <button
                                            type="button"
                                            onClick={() => openDocumentViewer({
                                              url: inq.inquiryPiFileUrl!,
                                              title: `Estimate Proforma Invoice - ${inq.shopName || inq.customerShopName || inq.name || 'Commercial Client'}`,
                                              subtitle: `Inquiry #${inq.id} • Created: ${new Date(inq.createdAt).toLocaleDateString()}`,
                                              customerName: inq.shopName || inq.customerShopName || inq.name,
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
                    <span>+ Add Customer</span>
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
                              status={cust.status}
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

                        <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                          <span className="text-[11px] text-slate-400">
                            Joined: {cust.createdAt?.slice(0, 10)}
                          </span>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditCustomer(cust)}
                              className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold rounded-lg text-xs flex items-center gap-1 cursor-pointer transition-colors"
                              title="Edit Customer Details"
                            >
                              <Edit2 className="w-3 h-3 text-amber-600" />
                              <span>Edit</span>
                            </button>

                            {/* Send Credentials WhatsApp Button */}
                            <a
                              href={waShareUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg flex items-center gap-1 shadow-2xs"
                              title="Send ID and Password to Customer on WhatsApp"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>WhatsApp Pass</span>
                            </a>
                            <a
                              href={`tel:+91${cust.mobile}`}
                              className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs"
                            >
                              Call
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

          {/* TAB 3: CUSTOMER ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              {/* Three Independent Factory Order Tabs: Running, Completed, Cancelled/Rejected */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-3xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFactoryOrderSubTab('running');
                      setOrderStatusFilter('ALL');
                    }}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                      factoryOrderSubTab === 'running'
                        ? 'bg-slate-900 text-amber-400 shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span>Running Orders</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-mono font-bold ${
                      factoryOrderSubTab === 'running' ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {monthOrders.filter(o => classifyFactoryOrderTab(o) === 'running').length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFactoryOrderSubTab('completed');
                      setOrderStatusFilter('ALL');
                    }}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                      factoryOrderSubTab === 'completed'
                        ? 'bg-emerald-800 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span>Completed Orders</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-mono font-bold ${
                      factoryOrderSubTab === 'completed' ? 'bg-emerald-950 text-emerald-200' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {monthOrders.filter(o => classifyFactoryOrderTab(o) === 'completed').length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFactoryOrderSubTab('cancelled_rejected');
                      setOrderStatusFilter('ALL');
                    }}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                      factoryOrderSubTab === 'cancelled_rejected'
                        ? 'bg-rose-800 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span>Cancelled / Rejected</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-mono font-bold ${
                      factoryOrderSubTab === 'cancelled_rejected' ? 'bg-rose-950 text-rose-200' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {monthOrders.filter(o => classifyFactoryOrderTab(o) === 'cancelled_rejected').length}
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
                selectedMonth={selectedMonth}
                onMonthChange={setSelectedMonth}
                monthOptions={monthOptions}
                activeStatusPill={orderStatusFilter}
                onStatusPillChange={setOrderStatusFilter}
                statusPills={[
                  { id: 'ALL', label: 'All', count: filteredOrders.length },
                  { id: 'HOLD', label: 'On Hold', count: monthOrders.filter(o => o.isHold || o.orderStatus === 'HOLD' || o.holdStatus === 'ON_HOLD').length, colorClass: 'bg-amber-50 text-amber-800 border border-amber-200' },
                  { id: 'cancelled', label: 'Cancelled', count: monthOrders.filter(isOrderCancelled).length, colorClass: 'bg-rose-50 text-rose-700 border border-rose-200' }
                ]}
              />

              {/* Recharts Pie Chart - Order Status Distribution */}
              {orderStatusDistributionData.length > 0 && (
                <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-sm">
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
                  No orders found for the selected stage / month ({monthOptions.find(o => o.value === selectedMonth)?.label}).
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
                      <div key={ord.id} id={`order-card-${ord.id}`} data-order-id={ord.masterOrderId || ord.id} className={`py-4 space-y-3 hover:bg-slate-100 p-3 sm:p-4 rounded-xl border transition-colors shadow-2xs relative overflow-hidden ${getAlternatingOrderCardClass(orderIndex, isOrderCancelled(ord))}`}>
                        {isOrderCancelled(ord) && <div className="absolute top-3 right-3 z-10 rotate-[-10deg] border-2 border-rose-600 bg-rose-50/95 px-2 py-1 rounded-lg text-[10px] font-black tracking-wider text-rose-800 pointer-events-none">CANCELLED</div>}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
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
                                className={`font-mono font-bold text-sm text-amber-900 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 border border-amber-300 px-2 py-0.5 rounded cursor-pointer transition-colors ${isOrderCancelled(ord) ? 'cancelled-order-id' : ''}`}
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
                                  className={`text-[11px] font-mono text-slate-600 bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded cursor-pointer transition-colors ${isOrderCancelled(ord) ? 'cancelled-order-id' : ''}`}
                                >
                                  Master #{ord.masterOrderId}
                                </button>
                              )}
                              <span className="text-xs font-bold text-slate-800">
                                • {ord.shopName || ord.customerShopName || (ord.customerName ? `${ord.customerName} (+91 ${ord.customerMobile})` : ord.customerMobile || 'Customer Shop')}
                              </span>
                              {(ord.holdStatus === 'ON_HOLD' || ord.orderStatus === 'HOLD') && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-300">
                                  HOLD: {ord.holdReason || 'Operations Paused'}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Placed: {ord.date} {ord.time} {ord.customerCity ? `• ${ord.customerCity}` : ''}
                            </p>
                          </div>

                          {/* Order actions & status */}
                          {/* Order actions & status */}
                          <div className="flex items-center gap-2 flex-wrap">
                            {/* Pre-Factory Edit Button OR Locked Badge */}
                            {!isOrderCancelled(ord) && (isPendingFactoryAcceptance(ord) || salesRepUser?.canEditOrders) ? (
                              <button
                                type="button"
                                onClick={() => handleStartEditOrder(ord)}
                                className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-lg shadow-2xs flex items-center gap-1 cursor-pointer transition-colors active:scale-95"
                                title={isPendingFactoryAcceptance(ord) ? "Edit Order items & instructions before Factory Acceptance" : "Edit running order items (Admin Rights)"}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>{isPendingFactoryAcceptance(ord) ? 'Edit Order' : 'Edit Running Order'}</span>
                              </button>
                            ) : (
                              <span className="px-2 py-1 text-[11px] font-bold text-slate-500 bg-slate-100 rounded-lg border border-slate-200 flex items-center gap-1">
                                <Lock className="w-3 h-3 text-slate-400" />
                                <span>{isOrderCancelled(ord) ? 'Cancelled — editing disabled' : 'Locked (Factory Accepted)'}</span>
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (setCurrentView) {
                                  setCurrentView('order-detail', ord.id);
                                } else {
                                  window.location.hash = `order-detail/${ord.id}`;
                                }
                              }}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg border border-slate-300 flex items-center gap-1 cursor-pointer transition-colors"
                              title="View Full Lifecycle & Audit Timestamps"
                            >
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              <span>Timeline & Audit</span>
                            </button>

                            <div className="flex items-center gap-1.5">
                              <label className="text-xs text-slate-500 font-semibold">Status:</label>
                              {(() => {
                                const status = getOrderStatusPresentation(ord);
                                return <span className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border shadow-2xs ${status.className}`}>
                                  {status.label}{status.key === 'completed' ? ' ✓' : ''}
                                </span>;
                              })()}
                            </div>
                          </div>
                        </div>

                        {/* Items summary with strikethrough for rejected items */}
                        <div className="bg-slate-50 p-3 rounded-lg text-xs space-y-1.5 border border-slate-200">
                          {ord.items.map((it, idx) => {
                            const isRej = Boolean(it.isRejected || it.status === 'rejected');
                            return (
                              <div 
                                key={idx} 
                                className={`flex justify-between items-center p-1.5 rounded transition-colors ${
                                  isRej ? 'bg-rose-50/70 text-slate-400 line-through opacity-65' : 'text-slate-700'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 flex-wrap">
                                  {(() => {
                                    const isCustom = Boolean(
                                      it.isCustom || 
                                      it.itemType || 
                                      it.modelNumber === 'Finish' || 
                                      it.modelNumber === 'SKD' || 
                                      it.modelNumber?.toUpperCase().startsWith('CUSTOM-')
                                    );
                                    const customType = it.itemType || (it.modelNumber === 'SKD' ? 'SKD' : 'Finish');
                                    let displayDesc = it.productName || it.description || it.variant || '';
                                    if (displayDesc === 'Finish' || displayDesc === 'SKD' || displayDesc === 'CUSTOM-FACTORY-ORDER' || displayDesc.startsWith('Model custom')) {
                                      displayDesc = it.description || it.variant || '';
                                    }
                                    displayDesc = displayDesc.replace(/^(?:Finish|SKD)\s*[·•|-]?\s*/i, '').replace(/^Model\s+custom-\d+\s*[·•|-]?\s*/i, '').trim();
                                    if (!displayDesc) displayDesc = 'Custom Item';

                                    if (isCustom) {
                                      return (
                                        <>
                                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shrink-0 ${
                                            customType === 'SKD'
                                              ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                              : 'bg-amber-100 text-amber-900 border border-amber-300'
                                          }`}>
                                            {customType}
                                          </span>
                                          <strong className="text-slate-900">{displayDesc}</strong>
                                        </>
                                      );
                                    }

                                    return (
                                      <>
                                        <strong>Model {it.modelNumber}</strong> ({it.productName})
                                        {it.variant && ` - ${it.variant}`}
                                      </>
                                    );
                                  })()}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-slate-900 font-mono">
                                    Qty: {it.quantity} {it.unit || 'Pcs'}
                                  </span>
                                  {it.quotedPrice && <span className="rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800">Price: ₹{it.quotedPrice}</span>}
                                  {isRej && (
                                    <span className="no-underline px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-100 text-rose-700 border border-rose-200 uppercase tracking-wider">
                                      REJECTED
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {(() => {
                          const cleanInst = getCleanOrderInstructions(ord);
                          if (!cleanInst) return null;
                          return (
                            <div className="bg-amber-50/70 border border-amber-200/90 rounded-lg p-2.5 flex items-start gap-2 text-xs text-amber-950">
                              <FileText className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                              <div className="flex-1 min-w-0">
                                <span className="font-extrabold text-amber-900 block text-[10px] uppercase tracking-wide">
                                  Production, Packaging & Dispatch Instructions:
                                </span>
                                <p className="whitespace-pre-line text-slate-800 font-medium">
                                  {cleanInst}
                                </p>
                              </div>
                            </div>
                          );
                        })()}

                        {/* COMMERCIAL DECISION / PI WORKFLOW PANEL */}
                        <div className="pt-2">
                          {/* 1. Unassigned / Needs WON Decision */}
                          {(!ord.piRequired && ord.piStatus !== 'PI_NOT_REQUIRED') ? (
                            <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div>
                                <span className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                                  <FileText className="w-4 h-4 text-amber-600" />
                                  Mark WON & Route to Factory Floor
                                </span>
                                <p className="text-[11px] text-amber-800 mt-0.5">
                                  Factory dispatch is mandatory. Check "Make PI" if commercial payment milestones & accounting notice are required.
                                </p>
                              </div>
                              <div className="flex items-center gap-3 shrink-0 flex-wrap">
                                <label className="flex items-center gap-1.5 cursor-pointer bg-white px-3 py-1.5 rounded-lg border border-amber-300 text-xs font-bold text-slate-800 shadow-2xs select-none">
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
                                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
                                  <span>SEND TO FACTORY</span>
                                </button>
                              </div>
                            </div>
                          ) : ord.piStatus === 'PI_NOT_REQUIRED' ? (
                            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
                              <Package className="w-3.5 h-3.5 text-slate-500" />
                              <span>Direct Factory Order — Dispatched to Factory floor (No PI Required)</span>
                            </div>
                          ) : null}

                          {/* 2. PI In Progress / Review States */}
                          {ord.piRequired && (
                            <div className="mt-2 space-y-2">
                              {isPiPending && (
                                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-800 flex-wrap">
                                  <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-amber-600 animate-spin" />
                                    <span className="font-semibold">Queued in Accounting: Waiting for PI document generation & payment terms.</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setViewingPiOrder(ord)}
                                    className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                                    title="View Itemized Matrix"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>Itemized Matrix</span>
                                  </button>
                                </div>
                              )}

                              {isPiRevisionRequired && (
                                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1 text-xs text-rose-800">
                                  <div className="flex items-center gap-2 font-bold text-rose-900">
                                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                                    <span>PI Revision Required by Accounting</span>
                                  </div>
                                  <p className="text-slate-700 text-[11px] pl-6 italic">
                                    Reason: "{ord.piRejectionReason || (ord.piRevisions && ord.piRevisions[ord.piRevisions.length - 1]?.changeReason) || 'Order terms or pricing revision requested'}"
                                  </p>
                                </div>
                              )}

                              {isPiNeedsVerification && latestRevision && (
                                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl space-y-2 text-xs">
                                  <PiLinePriceTable revision={latestRevision} />
                                  <div className="flex items-center justify-between flex-wrap gap-2">
                                    <div className="flex items-center gap-1.5 font-bold text-blue-900">
                                      <FileText className="w-4 h-4 text-blue-600" />
                                      <span>New PI Revision #{latestRevision.revisionNumber} Ready for Verification</span>
                                    </div>
                                    <span className="text-[10px] text-slate-500">
                                      By: {latestRevision.createdBy} • {new Date(latestRevision.createdAt).toLocaleDateString()}
                                    </span>
                                  </div>

                                  <div className="bg-white p-2.5 rounded-lg border border-blue-100 space-y-1.5 text-slate-700">
                                    <div className="flex items-center justify-between">
                                      <span className="font-semibold">PI Document:</span>
                                      <button
                                        type="button"
                                        onClick={() => openDocumentViewer({
                                          url: latestRevision.piFileUrl,
                                          title: `Proforma Invoice (Rev #${latestRevision.revisionNumber})`,
                                          orderNumber: ord.masterOrderId || ord.id,
                                          customerName: ord.customerShopName || ord.customerName,
                                          documentType: 'PI'
                                        })}
                                        className="text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 font-mono font-bold cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>View PI Document</span>
                                      </button>
                                    </div>
                                    <div>
                                      <span className="font-semibold block text-[11px] text-slate-500">Accounting Terms / Notice:</span>
                                      <p className="text-slate-800 italic bg-slate-50 p-2 rounded border border-slate-100 mt-0.5">
                                        "{latestRevision.accountingMessage}"
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex justify-between items-center gap-2 pt-1 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => setViewingPiOrder(ord)}
                                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition-all"
                                      title="View Itemized Matrix"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>Itemized Matrix</span>
                                    </button>

                                    <div className="flex items-center gap-2 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRejectingPiOrder(ord);
                                          setPiRejectReasonSelect('Price Mismatch / Incorrect Rates');
                                          setPiRejectCustomNotes('');
                                          setPiRejectError('');
                                        }}
                                        className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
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
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 ring-2 ring-emerald-200"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>PI Accept</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {isPiApproved && latestRevision && (
                                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2 text-xs">
                                  <div className="flex items-center justify-between flex-wrap gap-2">
                                    <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                      <span>PI Revision #{latestRevision.revisionNumber} Approved ✓</span>
                                    </div>
                                    <span className="text-[10px] text-emerald-700 font-medium">
                                      Verified by {latestRevision.verifiedBy || 'Sales Rep'}
                                    </span>
                                  </div>

                                  <div className="bg-white p-2.5 rounded-lg border border-emerald-100 text-slate-700 space-y-1">
                                    <p className="text-[11px] text-slate-500 font-medium">Notice to customer:</p>
                                    <p className="text-slate-800 italic bg-slate-50 p-2 rounded border border-slate-100">
                                      "{latestRevision.accountingMessage}"
                                    </p>
                                  </div>

                                  <div className="flex justify-between items-center pt-1 flex-wrap gap-2">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setViewingPiOrder(ord)}
                                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition-all"
                                        title="View Itemized Matrix"
                                      >
                                        <FileText className="w-3.5 h-3.5" />
                                        <span>Itemized Matrix</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openDocumentViewer({
                                          url: latestRevision.piFileUrl,
                                          title: `Approved Proforma Invoice (Rev #${latestRevision.revisionNumber})`,
                                          orderNumber: ord.masterOrderId || ord.id,
                                          customerName: ord.customerShopName || ord.customerName,
                                          documentType: 'PI'
                                        })}
                                        className="text-xs text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 font-bold cursor-pointer"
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

                        {/* FACTORY STAGE PROGRESS & PHOTO ASSETS */}
                        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                              Factory Stage:
                            </span>
                            <span className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                              ord.factoryStage === 'completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : ord.factoryStage === 'dispatch'
                                ? 'bg-indigo-100 text-indigo-800'
                                : ord.factoryStage === 'packing' || ord.factoryStage === 'packed'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}>
                              {getOrderStatusPresentation(ord).label}
                            </span>

                            {/* Stage Photos Grid (Packing, Parcel, Bilty, Material) */}
                            <OrderStagePhotosGrid 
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
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full my-auto sm:my-0 p-6 space-y-4 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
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
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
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

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full my-auto sm:my-0 p-6 space-y-4 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-amber-600">
                <Edit2 className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">Edit Customer Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveCustomerEdit} className="space-y-3">
              {/* Same customer profile fields as Add Customer. The internal record ID stays stable. */}
              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-800">Assigned Representative: {editingCustomer.assignedSalesRepName || salesRepUser?.name || 'Sales Desk'}</span>
                <span className="font-mono text-amber-900 font-bold">Customer / Shop ID: {editingCustomer.id}</span>
                <span className="font-mono text-amber-900 font-bold">Ref ID: +91 {editingCustomer.referenceId || salesRepUser?.mobile || ''}</span>
              </div>
              <PhotoUploadInput
                label="Shop Logo / Customer Photo"
                subLabel="Upload client store logo or photo (Optional)"
                value={editPhotoUrl}
                onChange={setEditPhotoUrl}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Shop / Firm Name *</label>
                  <input type="text" required value={editShopName} onChange={(e) => setEditShopName(e.target.value)} className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-semibold" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Customer Full Name (Optional)</label>
                  <input type="text" value={editFullName} onChange={(e) => setEditFullName(e.target.value)} className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-semibold" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Login ID / WhatsApp Mobile * (10 Digits)
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email Address (Optional)</label>
                  <input
                    type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Shop Address *</label>
                <textarea
                  rows={2} required value={editAddress} onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                  <input type="text" required value={editCity} onChange={(e) => setEditCity(e.target.value)} className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Area / Landmark</label>
                  <input type="text" value={editArea} onChange={(e) => setEditArea(e.target.value)} className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
                  <input type="text" value={editState} onChange={(e) => setEditState(e.target.value)} className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Pincode</label>
                  <input type="text" maxLength={6} value={editPincode} onChange={(e) => setEditPincode(e.target.value.replace(/[^0-9]/g, ''))} className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-mono" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Business Type *</label>
                  <select required value={editBusinessType} onChange={(e) => setEditBusinessType(e.target.value)} className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none bg-white font-medium">
                    <option value="" disabled>Select business type *</option>
                    <option value="Retailer / Dealer">Lighting Retailer / Dealer</option>
                    <option value="Electrical Contractor">Electrical Contractor</option>
                    <option value="Architect / Interior Designer">Architect / Interior Designer</option>
                    <option value="Wholesaler / Distributor">Wholesaler / Distributor</option>
                    <option value="Corporate / Project Client">Corporate / Project Client</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GST Number (Optional)</label>
                  <input type="text" value={editGstNumber} onChange={(e) => setEditGstNumber(e.target.value.toUpperCase())} className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-mono" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Password (Optional — leave blank to keep current password)</label>
                <input type="text" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} className="w-full text-xs p-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 font-mono" />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingCustomer(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {editLoading ? 'Saving...' : 'Save Customer Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {approvingPiOrder && (
        <div className="fixed inset-0 z-[90] flex items-start sm:items-center justify-center bg-slate-950/70 p-2 sm:p-4 pt-14 sm:pt-4 backdrop-blur-sm overflow-y-auto">
          <form
            onSubmit={async event => {
              event.preventDefault();
              setPiApprovalSubmitting(true);
              await handleVerifyPi(approvingPiOrder.id, shareApprovedPiWithCustomer);
              setPiApprovalSubmitting(false);
            }}
            className="w-full max-w-lg my-auto sm:my-0 space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 text-slate-900 shadow-2xl"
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
              <button type="button" disabled={piApprovalSubmitting} onClick={() => setApprovingPiOrder(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={piApprovalSubmitting} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-black text-white hover:bg-emerald-800 disabled:opacity-50">{piApprovalSubmitting ? 'Approving…' : 'Approve PI'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Reject PI & Request Revision Modal */}
      {rejectingPiOrder && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full my-auto sm:my-0 p-5 space-y-4 shadow-2xl border border-rose-200 text-slate-900 animate-in fade-in-50 zoom-in-95 duration-150">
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
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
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
          <div className="bg-white rounded-2xl max-w-lg w-full my-auto sm:my-0 p-5 space-y-4 shadow-2xl border border-rose-200 text-slate-900 animate-in fade-in-50 zoom-in-95 duration-150">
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
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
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
          <div className="bg-white rounded-3xl max-w-md w-full my-auto sm:my-0 overflow-hidden shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150">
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
                <div className="grid grid-cols-3 gap-2">
                  {(['Housing', 'SKD', 'Finish'] as const).map(st => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setNewItemSupplyType(st)}
                      className={`py-2 px-3 rounded-xl text-xs font-black uppercase border cursor-pointer transition-all ${
                        newItemSupplyType === st
                          ? st === 'Housing'
                            ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-xs'
                            : st === 'SKD'
                            ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                            : 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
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
                <input
                  type="text"
                  value={newItemVariant}
                  onChange={(e) => setNewItemVariant(e.target.value)}
                  placeholder="e.g. 18W · Round · White Body · 3IN1 CCT"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newItemQuantity}
                    onChange={(e) => setNewItemQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Unit *
                  </label>
                  <select
                    value={newItemUnit}
                    onChange={(e) => setNewItemUnit(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-bold text-slate-800 cursor-pointer"
                  >
                    {DEFAULT_UNITS.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddItemModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingItem || !newItemModel.trim()}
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
            <div className="bg-slate-950 text-white p-4 px-5 flex items-center justify-between border-b border-slate-800">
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
            className="bg-white rounded-3xl max-w-2xl w-full my-auto sm:my-0 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] overflow-hidden shadow-2xl border border-slate-300 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-slate-950 text-white p-4 px-5 flex items-center justify-between border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-amber-400" />
                  <h3 className="font-extrabold text-sm sm:text-base text-white">
                    Edit Order #{editingOrder.id}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Pre-Factory Stage
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Client: <strong className="text-slate-200">{editingOrder.customerShopName || editingOrder.customerName}</strong> • Editing allowed prior to Factory floor acceptance.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isSavingOrderEdit) setEditingOrder(null);
                }}
                disabled={isSavingOrderEdit}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveOrderEdit} className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 text-xs">
              {orderEditError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{orderEditError}</span>
                </div>
              )}

              {/* Party Name Correction */}
              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-1">
                <label className="font-extrabold text-amber-950 text-xs block">
                  Party / Customer Shop Name (Correction for Order #{editingOrder.masterOrderId || editingOrder.id})
                </label>
                <input
                  type="text"
                  value={editCustomerShopName}
                  onChange={(e) => setEditCustomerShopName(e.target.value)}
                  placeholder="e.g. Paramount Lighting Works"
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl font-bold text-xs text-slate-900 focus:ring-1 focus:ring-amber-500 outline-none"
                />
                <p className="text-[10px] text-amber-800 font-medium">
                  Modifies party name for this specific order only. Does not alter master customer account or other orders.
                </p>
              </div>

              {/* Items List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="font-extrabold text-slate-900 text-xs">
                    Order Line Items ({editOrderItems.length})
                  </label>

                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer bg-slate-100 hover:bg-slate-200/80 px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-800 transition-colors select-none">
                      <input
                        type="checkbox"
                        checked={showPriceFields}
                        onChange={(e) => setShowPriceFields(e.target.checked)}
                        className="w-3.5 h-3.5 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                      />
                      <span>Add / Edit Price for Order Items</span>
                    </label>

                    <button
                      type="button"
                      onClick={handleAddEditOrderItem}
                      className="px-2.5 py-1 text-[11px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 rounded-lg border border-amber-300 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add Item</span>
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100 bg-slate-50/50">
                  {editOrderItems.map((item, idx) => {
                    const isRej = Boolean(item.isRejected || item.status === 'rejected');
                    return (
                      <div 
                        key={item.id || idx} 
                        className={`p-3 space-y-2 transition-colors ${
                          isRej ? 'bg-rose-50/50 text-slate-400' : 'bg-white hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-xs text-slate-500">
                            #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleEditOrderItemReject(idx)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-all ${
                              isRej 
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border border-emerald-300' 
                                : 'bg-rose-100 text-rose-700 hover:bg-rose-200 border border-rose-200'
                            }`}
                          >
                            {isRej ? 'Restore Item ✓' : 'Reject Item ✗'}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Model Number</label>
                            <input
                              type="text"
                              value={item.modelNumber || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditOrderItems(prev => prev.map((it, i) => i === idx ? { ...it, modelNumber: val } : it));
                              }}
                              placeholder="e.g. Model 101"
                              className={`w-full px-2.5 py-1.5 bg-white border rounded-lg font-bold text-xs ${
                                isRej ? 'line-through text-slate-400 border-slate-200' : 'text-slate-900 border-slate-300'
                              }`}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Specifications / Variant</label>
                            <input
                              type="text"
                              value={item.variant || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditOrderItems(prev => prev.map((it, i) => i === idx ? { ...it, variant: val } : it));
                              }}
                              placeholder="e.g. 18W · Black Body · 3K"
                              className={`w-full px-2.5 py-1.5 bg-white border rounded-lg text-xs ${
                                isRej ? 'line-through text-slate-400 border-slate-200' : 'text-slate-800 border-slate-300'
                              }`}
                            />
                          </div>
                        </div>

                        <div className={`grid ${showPriceFields ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Quantity</label>
                            <input
                              type="number"
                              min="1"
                              value={item.quantity || 1}
                              onChange={(e) => {
                                const val = Math.max(1, parseInt(e.target.value) || 1);
                                setEditOrderItems(prev => prev.map((it, i) => i === idx ? { ...it, quantity: val } : it));
                              }}
                              className={`w-full px-2.5 py-1.5 bg-white border rounded-lg font-mono font-bold text-xs ${
                                isRej ? 'line-through text-slate-400 border-slate-200' : 'text-slate-900 border-slate-300'
                              }`}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Unit</label>
                            <select
                              value={item.unit || 'Pcs'}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditOrderItems(prev => prev.map((it, i) => i === idx ? { ...it, unit: val } : it));
                              }}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-xs text-slate-800 cursor-pointer"
                            >
                              {DEFAULT_UNITS.map(u => (
                                <option key={u} value={u}>{u}</option>
                              ))}
                            </select>
                          </div>
                          {showPriceFields && (
                            <div>
                              <label className="text-[10px] font-extrabold text-amber-800 block mb-0.5">Quoted Price (₹)</label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={item.quotedPrice !== undefined && item.quotedPrice !== null ? item.quotedPrice : ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const num = parseFloat(val);
                                  const finalPrice = val === '' ? undefined : (!isNaN(num) && num >= 0 ? num : undefined);
                                  setEditOrderItems(prev => prev.map((it, i) => i === idx ? { ...it, quotedPrice: finalPrice } : it));
                                }}
                                placeholder="e.g. 350"
                                className="w-full px-2.5 py-1.5 bg-amber-50/80 border border-amber-300 rounded-lg text-xs font-mono font-bold text-amber-900 focus:bg-white"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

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

              {/* Footer */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  disabled={isSavingOrderEdit}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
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
      <NotificationCenter />
      </div>
    </div>
  );
};


